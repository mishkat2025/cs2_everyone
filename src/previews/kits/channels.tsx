// The previews for the secure-channel topics. Each one is a miniature of the topic's own run:
//
//   tls-handshake      a tiny sequence diagram: two readable messages, then only encrypted ones
//   man-in-the-middle  three parties in a row, a packet that stops at the middle one, and the keys they end with
//   certificate-chain  the certificates as boxes in a row, their checks ticking off up to the trusted root
//   forward-secrecy    recorded sessions under two designs, and which of them open once the key is stolen
//
// All the numbers are the toy numbers the pages themselves use. Nothing here is a real key or a real message.

import { CHAINS, TRUSTED, runChain, type CertStep, type CertTrace } from '../../packs/channels/certs';
import { runForward, type FsSession, type FsTrace } from '../../packs/channels/forward';
import { runMitm } from '../../packs/channels/mitm';
import type { Holding, SeqRow, SeqTone } from '../../packs/channels/seq';
import { runTls } from '../../packs/channels/tls';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Label, Line, type Tone } from '../parts';

export const ids = ['tls-handshake', 'man-in-the-middle', 'certificate-chain', 'forward-secrecy'];

/** The colours of the pack's sequence diagrams, as preview tones. */
const toneOf: Record<SeqTone, Tone> = { plain: 'plain', cipher: 'cipher', key: 'key', danger: 'danger', neutral: 'idle' };

type MessageRow = Extract<SeqRow, { kind: 'message' }>;

/** The steps that send a message, with the number of each step (counted from 1, as the holdings count them). */
function messages(steps: { row: SeqRow }[]): { row: MessageRow; step: number }[] {
  return steps.flatMap((step, i) => (step.row.kind === 'message' ? [{ row: step.row, step: i + 1 }] : []));
}

/** Whether a party holds a value with this label at this step. */
const holds = (holdings: Holding[], party: number, label: string, step: number) =>
  holdings.some((item) => item.party === party && item.label === label && item.since <= step && (item.gone === undefined || item.gone > step));

/* ---------- TLS handshake ---------- */

// The page's first example: a normal handshake with p = 23. It sends eight messages, which is one frame each.
export const TLS_INPUT = { p: 23, g: 5, a: 6, b: 15, request: 'GET /basket', fault: 'none' as const };

export interface TlsFrame {
  kind: 'tls';
  /** Every message of the handshake, top to bottom. */
  rows: { toServer: boolean; tone: Tone }[];
  /** The message being sent, or -1 before the first. */
  at: number;
  /** Both sides hold the application key. */
  open: boolean;
}

function tlsFrames(): TlsFrame[] | undefined {
  const { trace } = runTls(TLS_INPUT);
  if (!trace) return undefined;
  const sent = messages(trace.steps);
  const rows = sent.map(({ row }) => ({ toServer: row.to > row.from, tone: toneOf[row.tone] }));
  const open = (step: number) => holds(trace.holdings, 0, 'application key', step) && holds(trace.holdings, 2, 'application key', step);
  return sample([{ kind: 'tls', rows, at: -1, open: false }, ...sent.map(({ step }, i) => ({ kind: 'tls' as const, rows, at: i, open: open(step) }))]);
}

function TlsPicture({ frame }: { frame: TlsFrame }) {
  const { rows, at, open } = frame;
  const y = (i: number) => 9 + (i * 38) / Math.max(rows.length - 1, 1);
  const now = rows[Math.max(at, 0)];
  return (
    <Canvas>
      {/* The client on the left and the server on the right. They turn green once both hold the data key. */}
      <Box x={6} y={6} w={10} h={44} tone={open ? 'key' : 'idle'} text="C" />
      <Box x={64} y={6} w={10} h={44} tone={open ? 'key' : 'idle'} text="S" />
      {/* One line per message: blue can be read on the wire, orange is encrypted. */}
      {rows.map((row, i) => (
        <Line key={i} from={[20, y(i)]} to={[60, y(i)]} tone={i <= at ? row.tone : 'faint'} width={i === at ? 1.6 : 1.2} opacity={i <= at ? (i === at ? 1 : 0.6) : 1} />
      ))}
      {/* The message itself, at the end it arrives at. */}
      <Box key="packet" w={5} h={4} tone={at < 0 ? 'faint' : now.tone} slide={{ x: now.toServer ? 55 : 20, y: y(Math.max(at, 0)) - 2 }} opacity={at < 0 ? 0 : 1} />
    </Canvas>
  );
}

/* ---------- Man in the middle ---------- */

// The page's first example: the attack with p = 23 and no signatures. Every key is one or two digits, so the
// four keys fit in the picture and the matching pairs can be read off.
export const MITM_INPUT = { p: 23, g: 5, a: 6, b: 15, m: 13, message: 'pay Bob 10 pounds', forged: 'pay Mal 90 pounds', signed: false };

export interface MitmFrame {
  kind: 'mitm';
  /** The message on the wire in this frame, if there is one. Parties are 0 Alice, 1 Mallory, 2 Bob. */
  packet?: { from: number; to: number; tone: Tone };
  /** The keys held so far: Alice's, Mallory's with Alice, Mallory's with Bob, Bob's. */
  keys: (string | undefined)[];
}

const KEY_SLOTS = [
  { party: 0, label: 'key K' },
  { party: 1, label: 'key with Alice' },
  { party: 1, label: 'key with Bob' },
  { party: 2, label: 'key K' },
];

function mitmFrames(): MitmFrame[] | undefined {
  const { trace } = runMitm(MITM_INPUT);
  if (!trace) return undefined;
  const keys = (step: number) => KEY_SLOTS.map((slot) => trace.holdings.find((item) => item.party === slot.party && item.label === slot.label && item.since <= step)?.value);
  const sent = messages(trace.steps);
  return sample([
    { kind: 'mitm', keys: keys(0) },
    ...sent.map(({ row, step }) => ({ kind: 'mitm' as const, packet: { from: row.from, to: row.to, tone: toneOf[row.tone] }, keys: keys(step) })),
    { kind: 'mitm', keys: keys(trace.steps.length) },
  ]);
}

const PARTY_X = [14, 40, 66];
const KEY_X = [8.5, 28.5, 40.5, 60.5];
const KEY_TONE: Tone[] = ['key', 'danger', 'danger', 'key'];

function MitmPicture({ frame }: { frame: MitmFrame }) {
  const { packet, keys } = frame;
  // Mallory holds a key with each side: both halves of the wire are hers.
  const owned = keys[1] !== undefined && keys[2] !== undefined;
  // The packet rests just before the party it is going to.
  const packetX = packet ? (packet.to > packet.from ? PARTY_X[packet.to] - 15 : PARTY_X[packet.to] + 9) : PARTY_X[0] + 9;
  return (
    <Canvas>
      <Line from={[22, 14]} to={[32, 14]} tone={owned ? 'danger' : 'idle'} />
      <Line from={[48, 14]} to={[58, 14]} tone={owned ? 'danger' : 'idle'} />
      <Box x={7} y={7} w={14} h={14} tone="plain" text="A" />
      <Box x={33} y={7} w={14} h={14} tone="danger" text="M" />
      <Box x={59} y={7} w={14} h={14} tone="plain" text="B" />
      <Box key="packet" w={6} h={5} tone={packet?.tone ?? 'faint'} slide={{ x: packetX, y: 11.5 }} opacity={packet ? 1 : 0} />
      {/* The key each one ends up with. Equal numbers are one shared key: Alice's with Mallory's, Mallory's with Bob's. */}
      {KEY_X.map((x, i) => (
        <Box key={i} x={x} y={33} w={11} h={12} tone={KEY_TONE[i]} text={keys[i] ?? ''} size={7} opacity={keys[i] === undefined ? 0 : 1} />
      ))}
    </Canvas>
  );
}

/* ---------- Certificate chain ---------- */

// The page's first example: a proper chain of a site certificate and an issuing authority, ending at a root
// the browser already has. The date is the page's own fixed "today".
export const CHAIN_INPUT = { chain: CHAINS.valid.chain, site: 'shop.example.com', today: '2026-06-15', trusted: TRUSTED };

export interface ChainFrame {
  kind: 'chain';
  /** The site certificate first, the trusted root last. Each has one pip per check made on it. */
  nodes: { id: string; tone: Tone; pips: Tone[] }[];
  /** The link from each certificate to the one that signed it. */
  links: Tone[];
  verdict?: string;
}

const FIELDS = ['subject', 'dates', 'issuer', 'signature'];
const markTone = (mark: string | undefined): Tone => (mark === 'pass' ? 'done' : mark === 'fail' ? 'danger' : 'faint');

function chainFrame(trace: CertTrace, step: Pick<CertStep, 'focus' | 'marks' | 'links' | 'anchor' | 'verdict'>): ChainFrame {
  const last = trace.steps[trace.steps.length - 1];
  const certs = CHAIN_INPUT.chain.map((cert) => cert.id);
  const all = trace.anchor ? [...certs, trace.anchor] : certs;
  const nodes = all.map((id) => {
    const isRoot = id === trace.anchor;
    const looked = step.focus.some((focus) => focus.startsWith(`${id}:`));
    const failed = FIELDS.some((field) => step.marks[`${id}:${field}`] === 'fail');
    let tone: Tone = 'idle';
    if (failed) tone = 'danger';
    else if (isRoot && step.verdict === 'trusted') tone = 'done';
    else if (looked) tone = 'look';
    else if (step.links[id] === 'pass') tone = 'done';
    else if (isRoot && step.anchor !== id) tone = 'faint';
    // Only the checks this run really makes on the certificate get a pip.
    const pips = FIELDS.filter((field) => `${id}:${field}` in last.marks).map((field) => markTone(step.marks[`${id}:${field}`]));
    return { id, tone, pips };
  });
  const links = all.slice(0, -1).map((id) => (step.links[id] === 'pass' ? 'done' : step.links[id] === 'fail' ? 'danger' : 'idle') as Tone);
  return { kind: 'chain', nodes, links, verdict: step.verdict };
}

function chainFrames(): ChainFrame[] | undefined {
  const { trace } = runChain(CHAIN_INPUT);
  if (!trace) return undefined;
  const all = [chainFrame(trace, { focus: [], marks: {}, links: {} }), ...trace.steps.map((step) => chainFrame(trace, step))];
  // Some steps only read a field and change nothing in so small a picture. They are left out, so every frame moves.
  const drawn = all.map((frame) => JSON.stringify(frame));
  return sample(all.filter((_, i) => i === 0 || drawn[i] !== drawn[i - 1]));
}

function ChainPicture({ frame }: { frame: ChainFrame }) {
  const { nodes, links } = frame;
  const gap = 7;
  const width = (68 - gap * (nodes.length - 1)) / nodes.length;
  const x = (i: number) => 6 + i * (width + gap);
  return (
    <Canvas>
      {/* Who signed whom: green once the signature has been checked. */}
      {links.map((tone, i) => (
        <Line key={i} from={[x(i) + width + 1.5, 20]} to={[x(i + 1) - 1.5, 20]} tone={tone} width={1.6} />
      ))}
      {nodes.map((node, i) => (
        <g key={node.id}>
          <Box x={x(i)} y={9} w={width} h={22} tone={node.tone} />
          {/* The checks made on this certificate, ticking off one by one. */}
          {node.pips.map((tone, j) => (
            <Box key={j} x={x(i) + width / 2 - (node.pips.length * 4.5 - 1) / 2 + j * 4.5} y={38} w={3.5} h={4} tone={tone} />
          ))}
        </g>
      ))}
    </Canvas>
  );
}

/* ---------- Forward secrecy ---------- */

// Three sessions, run once under each design with the page's own numbers. Three is enough to see that the
// stolen key opens every RSA recording and none of the Diffie-Hellman ones.
export const FORWARD_INPUT = { p: 2027, g: 2, seed: 42, messages: ['order 17: 2 books', 'address: 1 Elm St', 'reset code 4071'] };

export interface ForwardFrame {
  kind: 'forward';
  /** One recorded session per box: not yet sent, recorded, opened by the thief, or still sealed after the theft. */
  rsa: Tone[];
  dhe: Tone[];
  /** The server's long-term key has been stolen. */
  stolen: boolean;
}

const sessionTone = (session: FsSession, step: number): Tone =>
  step >= session.attackAt ? (session.opened ? 'danger' : 'done') : step >= session.sentAt ? 'cipher' : 'faint';

/** The steps worth a frame: the start, the end of each session, the theft, and the attack on each recording. */
const moments = (trace: FsTrace) => [0, ...trace.sessions.map((session) => session.endAt), trace.stolenAt, ...trace.sessions.map((session) => session.attackAt)];

function forwardFrames(): ForwardFrame[] | undefined {
  const rsa = runForward({ ...FORWARD_INPUT, design: 'rsa' }).trace;
  const dhe = runForward({ ...FORWARD_INPUT, design: 'dhe' }).trace;
  if (!rsa || !dhe) return undefined;
  const rsaAt = moments(rsa);
  const dheAt = moments(dhe);
  return sample(
    rsaAt.map((step, i) => ({
      kind: 'forward' as const,
      rsa: rsa.sessions.map((session) => sessionTone(session, step)),
      dhe: dhe.sessions.map((session) => sessionTone(session, dheAt[i])),
      stolen: step >= rsa.stolenAt,
    })),
  );
}

function ForwardPicture({ frame }: { frame: ForwardFrame }) {
  const { rsa, dhe, stolen } = frame;
  const width = (39 - 2 * (rsa.length - 1)) / rsa.length;
  const x = (i: number) => 23 + i * (width + 2);
  return (
    <Canvas>
      <Label x={6} y={19} text="RSA" size={7} anchor="start" />
      <Label x={6} y={43} text="DH" size={7} anchor="start" />
      {/* The recordings: orange while sealed, red once opened, green if they stay sealed after the theft. */}
      {rsa.map((tone, i) => (
        <Box key={i} x={x(i)} y={9} w={width} h={14} tone={tone} />
      ))}
      {dhe.map((tone, i) => (
        <Box key={i} x={x(i)} y={33} w={width} h={14} tone={tone} />
      ))}
      {/* The server's long-term key d. It turns red when it is stolen. */}
      <Box x={65} y={9} w={9} h={38} tone={stolen ? 'danger' : 'key'} text="d" />
    </Canvas>
  );
}

/* ---------- the kit ---------- */

export type ChannelsFrame = TlsFrame | MitmFrame | ChainFrame | ForwardFrame;

function frames(id: string): ChannelsFrame[] | undefined {
  if (id === 'tls-handshake') return tlsFrames();
  if (id === 'man-in-the-middle') return mitmFrames();
  if (id === 'certificate-chain') return chainFrames();
  if (id === 'forward-secrecy') return forwardFrames();
  return undefined;
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as ChannelsFrame;
  if (one.kind === 'tls') return <TlsPicture frame={one} />;
  if (one.kind === 'mitm') return <MitmPicture frame={one} />;
  if (one.kind === 'chain') return <ChainPicture frame={one} />;
  return <ForwardPicture frame={one} />;
}

export const kit: PreviewKit = { frames, Picture };
