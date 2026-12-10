// The TCP three-way handshake, a SYN flood against the server's queue of
// half-open connections, and SYN cookies as the defence. No React here: run()
// returns every step with the messages sent so far and the state of the queue.

import { sha256, utf8 } from '../../lib/hash';
import type { Message } from './wire';

export const MIN_BACKLOG = 2;
export const MAX_BACKLOG = 8;
export const MAX_FORGED = 10;
export const MAX_ISN = 4_294_967_295;

/** The pretend server every client on this page talks to. */
export const SERVER = { name: 'shop.example.com', ip: '192.0.2.10', port: 443 };
const CLIENT_A = { name: 'Client A', ip: '198.51.100.7', port: 51000 };
const CLIENT_B = { name: 'Client B', ip: '198.51.100.23', port: 49152 };

/** The lanes of the sequence diagram, left to right. */
export const LANES = [
  { label: 'Real clients', sub: '198.51.100.x' },
  { label: 'Server', sub: `${SERVER.ip}:${SERVER.port}` },
  { label: 'Attacker', sub: 'forges its address' },
];
const CLIENT = 0;
const SERVER_LANE = 1;
const ATTACKER = 2;

/* ---------- SYN cookies ---------- */

/** What the server keeps to itself. Without it nobody can make a valid cookie. */
const SECRET = 'kept-only-on-the-server';
/** A clock that ticks about once a minute. The simulation happens inside one tick. */
export const CLOCK = 9;
/** The segment sizes a cookie can stand for. Three bits pick one of the eight. */
export const MSS_TABLE = [536, 1024, 1220, 1300, 1380, 1400, 1440, 1460];

export interface Cookie {
  /** The whole 32-bit number, used as the server's first sequence number. */
  value: number;
  /** Top 5 bits: the clock, so that old cookies stop working. */
  clock: number;
  /** Next 3 bits: which maximum segment size the client asked for. */
  mss: number;
  /** Bottom 24 bits: a keyed hash of both addresses and the clock. */
  hash: number;
}

/** The 24 bits only the server can compute: SHA-256 over the secret, both ends and the clock. */
function cookieHash(ip: string, port: number, clock: number): number {
  const digest = sha256(utf8(`${SECRET}|${ip}:${port}|${SERVER.ip}:${SERVER.port}|${clock}`));
  return (digest[0] << 16) | (digest[1] << 8) | digest[2];
}

/** Packs the clock, the segment size and the hash into one sequence number. */
export function makeCookie(ip: string, port: number, clock = CLOCK, mss = MSS_TABLE.length - 1): Cookie {
  const hash = cookieHash(ip, port, clock);
  const value = (((clock % 32) << 27) | (mss << 24) | hash) >>> 0;
  return { value, clock: clock % 32, mss, hash };
}

/**
 * The server's check when an ACK arrives. The ACK acknowledges cookie + 1,
 * so the cookie is `ack - 1`. It is genuine if its clock is the current tick
 * or the one before, and its hash is what the server computes itself.
 */
export function checkCookie(ack: number, ip: string, port: number, now = CLOCK): Cookie | undefined {
  const value = (ack - 1) >>> 0;
  const clock = value >>> 27;
  const fresh = clock === now % 32 || clock === (now + 31) % 32;
  if (!fresh) return undefined;
  const hash = value & 0xffffff;
  if (hash !== cookieHash(ip, port, clock === now % 32 ? now : now - 1)) return undefined;
  return { value, clock, mss: (value >>> 24) & 7, hash };
}

/* ---------- The simulation ---------- */

export interface TcpInput {
  /** Client A's first sequence number. */
  clientIsn: number;
  /** How many half-open connections the server can remember. */
  backlog: number;
  /** How many forged SYNs the attacker sends. */
  forged: number;
  /** The defence: answer with a cookie and remember nothing. */
  cookies: boolean;
}

export interface HalfOpen {
  /** The address the SYN claimed to come from. */
  from: string;
  /** Who really sent it. */
  who: 'client' | 'attacker';
  name: string;
}

export type Phase = 'first' | 'flood' | 'second';

export interface TcpStep {
  note: string;
  phase: Phase;
  /** How many of the trace's messages have been sent by the end of this step. */
  shown: number;
  /** One entry per slot of the queue. null is a free slot. */
  queue: (HalfOpen | null)[];
  /** The slot that this step filled or emptied. */
  changed?: number;
  /** Connections that finished the handshake. */
  established: string[];
  /** SYNs the server had to throw away. */
  dropped: number;
  /** The cookie the server is making or checking in this step. */
  cookie?: Cookie & { use: 'made' | 'checked'; for: string };
  /** Set on the step where a real client learns its fate. */
  verdict?: { name: string; connected: boolean };
}

export interface TcpTrace {
  error?: string;
  steps: TcpStep[];
  /** Every message of the run, in the order they are sent. */
  messages: Message[];
  /** Whether the second real client got in. Undefined when there was no flood. */
  secondConnected?: boolean;
}

const add32 = (value: number, by: number) => (value + by) % 4_294_967_296;

/** The made-up address the i-th forged SYN claims to come from. */
export function forgedSource(i: number) {
  return { ip: `203.0.113.${5 + ((i * 23) % 240)}`, port: 1024 + ((i * 977) % 60000) };
}

export function run(input: TcpInput): TcpTrace {
  const { clientIsn, backlog, forged, cookies } = input;
  const bad = (error: string): TcpTrace => ({ error, steps: [], messages: [] });
  if (!Number.isInteger(clientIsn) || clientIsn < 0 || clientIsn > MAX_ISN)
    return bad(`The sequence number must be a whole number from 0 to ${MAX_ISN.toLocaleString('en-GB')}. Try 1000.`);
  if (!Number.isInteger(backlog) || backlog < MIN_BACKLOG || backlog > MAX_BACKLOG)
    return bad(`The queue needs between ${MIN_BACKLOG} and ${MAX_BACKLOG} slots. Try 5.`);
  if (!Number.isInteger(forged) || forged < 0 || forged > MAX_FORGED)
    return bad(`The attacker can send between 0 and ${MAX_FORGED} forged SYNs here. Try 6.`);

  const messages: Message[] = [];
  const steps: TcpStep[] = [];
  const queue: (HalfOpen | null)[] = Array(backlog).fill(null);
  const established: string[] = [];
  let dropped = 0;
  let phase: Phase = 'first';

  const step = (note: string, extra: Partial<TcpStep> = {}) =>
    steps.push({ note, phase, shown: messages.length, queue: [...queue], established: [...established], dropped, ...extra });
  const freeSlot = () => queue.indexOf(null);
  const used = () => queue.filter(Boolean).length;

  /** One real client trying to connect. Returns whether it got in. */
  const connect = (client: typeof CLIENT_A, isn: number, serverIsn: number): boolean => {
    const address = `${client.ip}:${client.port}`;
    const syn: Message = { from: CLIENT, to: SERVER_LANE, label: `SYN seq=${isn}`, sender: 'client' };

    if (cookies) {
      messages.push(syn);
      step(
        `${client.name} wants to connect to port ${SERVER.port}. It sends a SYN ("synchronise") segment carrying its first sequence number, ${isn}.`,
      );
      const cookie = makeCookie(client.ip, client.port);
      messages.push({ from: SERVER_LANE, to: CLIENT, label: `SYN-ACK seq=${cookie.value} ack=${add32(isn, 1)}`, sender: 'server' });
      step(
        `SYN cookies are on, so the server stores nothing. It builds its first sequence number from a keyed hash of both addresses and a clock: ${cookie.value}. It replies SYN-ACK and forgets the client.`,
        { cookie: { ...cookie, use: 'made', for: address } },
      );
      const ack = add32(cookie.value, 1);
      messages.push({ from: CLIENT, to: SERVER_LANE, label: `ACK seq=${add32(isn, 1)} ack=${ack}`, sender: 'client' });
      step(`${client.name} is real, so it answers: ack=${ack} means "I got your ${cookie.value}, I expect ${ack} next".`);
      const checked = checkCookie(ack, client.ip, client.port)!;
      established.push(client.name);
      step(
        `The server takes ack − 1 = ${checked.value}, recomputes the hash from the addresses on the ACK and gets the same 24 bits. The ACK answers a SYN-ACK it really sent, so only now does it create the connection.`,
        { cookie: { ...checked, use: 'checked', for: address }, verdict: { name: client.name, connected: true } },
      );
      return true;
    }

    messages.push(syn);
    const slot = freeSlot();
    if (slot < 0) {
      syn.lost = { reach: 0.94, why: 'queue full' };
      dropped++;
      step(
        `${client.name}, a real customer, sends its SYN. All ${backlog} slots hold half-open connections that will never finish, so the server drops the SYN without a word.`,
      );
      messages.push({ ...syn, label: `SYN seq=${isn} (again)` });
      dropped++;
      step(`${client.name} hears nothing, waits a second and sends the same SYN again. The queue is still full: dropped again.`);
      step(
        `${client.name} gives up: "connection timed out". The attacker sent ${forged} small packets and never finished a handshake, yet the shop is closed to everyone else.`,
        { verdict: { name: client.name, connected: false } },
      );
      return false;
    }

    step(
      `${client.name} wants to connect to port ${SERVER.port}. It sends a SYN ("synchronise") segment carrying its first sequence number, ${isn}.`,
    );
    queue[slot] = { from: address, who: 'client', name: client.name };
    messages.push({ from: SERVER_LANE, to: CLIENT, label: `SYN-ACK seq=${serverIsn} ack=${add32(isn, 1)}`, sender: 'server' });
    step(
      `The server notes the half-open connection in slot ${slot + 1} of its queue, picks its own first number ${serverIsn} and replies SYN-ACK. ack=${add32(isn, 1)} means "I got ${isn}, I expect ${add32(isn, 1)} next".`,
      { changed: slot },
    );
    messages.push({ from: CLIENT, to: SERVER_LANE, label: `ACK seq=${add32(isn, 1)} ack=${add32(serverIsn, 1)}`, sender: 'client' });
    step(
      `${client.name} acknowledges the server's number with ack=${add32(serverIsn, 1)}. Three segments have crossed: that is the three-way handshake.`,
    );
    queue[slot] = null;
    established.push(client.name);
    step(
      `The server finds the matching entry in slot ${slot + 1}, moves the connection to the established list and frees the slot. Data can now flow both ways.`,
      { changed: slot, verdict: { name: client.name, connected: true } },
    );
    return true;
  };

  connect(CLIENT_A, clientIsn, 5000);
  if (forged === 0) return { steps, messages };

  phase = 'flood';
  for (let i = 0; i < forged; i++) {
    const source = forgedSource(i);
    const address = `${source.ip}:${source.port}`;
    const syn: Message = { from: ATTACKER, to: SERVER_LANE, label: `SYN src=${source.ip}`, sender: 'attacker' };
    messages.push(syn);
    const reply: Message = {
      from: SERVER_LANE,
      to: ATTACKER,
      label: `SYN-ACK to ${source.ip}`,
      sender: 'server',
      lost: { reach: 0.6, why: 'nobody there' },
    };

    if (cookies) {
      const cookie = makeCookie(source.ip, source.port);
      step(
        `Forged SYN ${i + 1} claims to come from ${source.ip}, an address the attacker made up. The server works out a cookie for it and stores nothing.`,
        { cookie: { ...cookie, use: 'made', for: address } },
      );
      messages.push(reply);
      step(`The SYN-ACK goes to ${source.ip}. Nobody is there to answer, and it does not matter: the server has nothing to clean up.`);
      continue;
    }

    const slot = freeSlot();
    if (slot < 0) {
      syn.lost = { reach: 0.94, why: 'queue full' };
      dropped++;
      step(`Forged SYN ${i + 1} (from "${source.ip}") finds the queue full and is dropped. The attacker loses nothing: the damage is already done.`);
      continue;
    }
    queue[slot] = { from: address, who: 'attacker', name: `Forged ${i + 1}` };
    step(
      `Forged SYN ${i + 1} claims to come from ${source.ip}, an address the attacker made up. The server cannot tell, so it stores a half-open connection in slot ${slot + 1}: ${used()} of ${backlog} used.`,
      { changed: slot },
    );
    messages.push(reply);
    step(
      `The server sends its SYN-ACK to ${source.ip}. Nobody is there, so the final ACK never comes. Slot ${slot + 1} stays taken while the server waits and retries, for about a minute.`,
    );
  }

  phase = 'second';
  const secondConnected = connect(CLIENT_B, add32(clientIsn, 4242), 9000);
  return { steps, messages, secondConnected };
}
