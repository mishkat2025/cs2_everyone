// Replay attacks, and the three usual defences: a nonce (a fresh random
// challenge), a timestamp and a counter. No React here. The run returns the
// rows of a sequence diagram as they stand after every step.

import { hmacSha256, sha256, toHex, utf8 } from '../../lib/hash';

export type Party = 'client' | 'attacker' | 'server';
export type ScenarioId = 'door' | 'payment';

/** The two pretend systems. Only the words differ: the messages are built the same way. */
export interface Scenario {
  id: ScenarioId;
  label: string;
  /** The names at the top of the diagram. */
  client: string;
  server: string;
  attacker: string;
  /** The same two, as they are written inside a sentence. */
  clientNoun: string;
  serverNoun: string;
  /** The command the client sends. */
  command: string;
  /** What the client says to ask for a challenge. */
  hello: string;
  /** What happens when the server accepts the message. */
  effect: string;
  /** The same, when it is the attacker who benefits. */
  harm: string;
  refused: string;
}

export const SCENARIOS: Record<ScenarioId, Scenario> = {
  door: {
    id: 'door',
    label: 'Door lock',
    client: 'Key fob',
    server: 'Door lock',
    clientNoun: 'key fob',
    serverNoun: 'lock',
    attacker: 'Eve, with a radio',
    command: 'open',
    hello: 'I want to open the door',
    effect: 'The door opens',
    harm: 'The door opens for Eve',
    refused: 'The door stays shut',
  },
  payment: {
    id: 'payment',
    label: 'Payment',
    client: 'Banking app',
    server: 'bank.example.com',
    clientNoun: 'app',
    serverNoun: 'bank',
    attacker: 'Eve, on the network',
    command: 'pay 25 to cafe.example.com',
    hello: 'I want to make a payment',
    effect: '25 is paid to the cafe',
    harm: '25 is paid a second time',
    refused: 'No money moves',
  },
};

export interface Defences {
  nonce: boolean;
  timestamp: boolean;
  counter: boolean;
}

/** A message is fresh enough if its timestamp is at most this many seconds from the server's clock. */
export const WINDOW = 30;
export const MAX_DELAY = 86_400;
export const MAX_KEY_CHARS = 40;

/** The server's clock when the real message is sent, and the counter values at the start. */
const START_CLOCK = 1000;
const START_COUNTER = 41;

/** The message on the wire. A field is only there when its defence is switched on. */
export interface Packet {
  command: string;
  nonce?: string;
  time?: number;
  counter?: number;
  /** The first 8 bytes of HMAC-SHA256 over the other fields, in hex. */
  mac: string;
}

/** The exact text the MAC is computed over. */
export function macInput(packet: Omit<Packet, 'mac'>): string {
  const fields = [packet.command];
  if (packet.nonce !== undefined) fields.push(`nonce=${packet.nonce}`);
  if (packet.time !== undefined) fields.push(`time=${packet.time}`);
  if (packet.counter !== undefined) fields.push(`counter=${packet.counter}`);
  return fields.join('|');
}

/** The tag that proves the sender holds the key: HMAC-SHA256, cut to 8 bytes. */
export const macOf = (key: string, packet: Omit<Packet, 'mac'>) => toHex(hmacSha256(utf8(key), utf8(macInput(packet)))).slice(0, 16);

/** The server's "random" challenges. They come from a seed so that a run can be repeated exactly. */
export const challenge = (seed: number, index: number) => toHex(sha256(utf8(`challenge ${seed} ${index}`))).slice(0, 8);

/** What the server keeps between messages. */
export interface ServerState {
  clock: number;
  /** The highest counter it has accepted. */
  lastCounter: number;
  /** The challenge it is waiting for an answer to, if any. */
  pending: string | null;
  /** How many messages it has accepted. */
  accepted: number;
}

export interface CheckLine {
  label: string;
  detail: string;
  ok: boolean;
}

/** The server's decision on one packet: one line per check that is switched on. */
export function checkPacket(packet: Packet, key: string, defences: Defences, state: ServerState): { lines: CheckLine[]; accepted: boolean } {
  const { mac, ...fields } = packet;
  const expected = macOf(key, fields);
  const lines: CheckLine[] = [
    {
      label: 'MAC',
      ok: expected === mac,
      detail: expected === mac ? `recomputed ${expected}, the same` : `recomputed ${expected}, got ${mac}`,
    },
  ];
  if (defences.nonce) {
    const ok = state.pending !== null && packet.nonce === state.pending;
    lines.push({ label: 'Nonce', ok, detail: ok ? `${packet.nonce} is the challenge just sent` : `${packet.nonce ?? 'none'} is not the challenge ${state.pending ?? 'none'}` });
  }
  if (defences.timestamp) {
    const age = Math.abs(state.clock - (packet.time ?? -Infinity));
    const ok = age <= WINDOW;
    lines.push({ label: 'Time', ok, detail: ok ? `${age} s old, within ${WINDOW} s` : `${age.toLocaleString('en-GB')} s old, more than ${WINDOW} s` });
  }
  if (defences.counter) {
    const ok = (packet.counter ?? -Infinity) > state.lastCounter;
    lines.push({
      label: 'Counter',
      ok,
      detail: ok ? `${packet.counter} is above ${state.lastCounter}` : `${packet.counter ?? 'none'} is not above ${state.lastCounter}`,
    });
  }
  return { lines, accepted: lines.every((line) => line.ok) };
}

export type MessageTone = 'request' | 'challenge' | 'genuine' | 'replay' | 'forged';

/** One row of the sequence diagram: an arrow, a box of working on one lifeline, or a gap in time. */
export type Row =
  | { kind: 'message'; id: string; from: Party; to: Party; title: string; lines: string[]; tone: MessageTone; recorded?: boolean }
  | { kind: 'work'; id: string; at: Party; title: string; lines: { text: string; ok?: boolean }[]; verdict?: { accepted: boolean; text: string } }
  | { kind: 'gap'; id: string; text: string };

export interface ReplayStep {
  note: string;
  /** The diagram as it stands after this step. */
  rows: Row[];
  /** The id of the row this step added or changed. */
  current: string;
  server: ServerState;
  /** What the attacker has recorded so far. */
  recorded: Packet | null;
  phase: 'genuine' | 'replay' | 'forgery';
}

export interface ReplayTrace {
  scenario: Scenario;
  defences: Defences;
  steps: ReplayStep[];
  /** Did the recording, sent again unchanged, get accepted? */
  replayAccepted: boolean;
  /** The full list of rows, for laying the diagram out once. */
  rows: Row[];
}

export interface ReplayInput {
  scenario: ScenarioId;
  key: string;
  defences: Defences;
  /** Seconds between the real message and the replay. */
  delay: number;
  /** Changes the server's random challenges. */
  seed: number;
}

/** The fields of a packet as lines of text for the diagram. */
export function packetLines(packet: Packet): string[] {
  const lines = [packet.command];
  if (packet.nonce !== undefined) lines.push(`nonce ${packet.nonce}`);
  if (packet.time !== undefined) lines.push(`time ${packet.time}`);
  if (packet.counter !== undefined) lines.push(`counter ${packet.counter}`);
  lines.push(`mac ${packet.mac}`);
  return lines;
}

/** Runs the real exchange, the replay and, if the replay fails, an attempt to edit the recording. */
export function runReplay(input: ReplayInput): { trace: ReplayTrace } | { error: string } {
  const { defences, delay, seed } = input;
  const scenario = SCENARIOS[input.scenario];
  const key = input.key;
  if (key.length === 0) return { error: 'Type a shared key, for example fob-key-2291. Any text will do.' };
  if (key.length > MAX_KEY_CHARS) return { error: `The key is too long. Keep it to ${MAX_KEY_CHARS} characters.` };
  if (!Number.isInteger(delay) || delay < 1) return { error: 'The wait before the replay must be a whole number of seconds, 1 or more. Try 60.' };
  if (delay > MAX_DELAY) return { error: `The wait is too long. Keep it to ${MAX_DELAY.toLocaleString('en-GB')} seconds (one day).` };

  const steps: ReplayStep[] = [];
  let rows: Row[] = [];
  let server: ServerState = { clock: START_CLOCK, lastCounter: START_COUNTER, pending: null, accepted: 0 };
  let recorded: Packet | null = null;
  let phase: ReplayStep['phase'] = 'genuine';

  /** Adds a row, or replaces the row with the same id, and records the step. */
  const show = (row: Row, note: string) => {
    rows = rows.some((old) => old.id === row.id) ? rows.map((old) => (old.id === row.id ? row : old)) : [...rows, row];
    steps.push({ note, rows, current: row.id, server: { ...server }, recorded, phase });
  };

  /** The server checks a packet one line at a time, then gives its verdict. Returns whether it accepted. */
  const serverChecks = (id: string, packet: Packet, sender: Party): boolean => {
    const result = checkPacket(packet, key, defences, server);
    const shown: { text: string; ok: boolean }[] = [];
    // A wrong MAC means the message is not from a key holder: nothing else is worth checking.
    const lines = result.lines[0].ok ? result.lines : result.lines.slice(0, 1);
    for (const line of lines) {
      shown.push({ text: `${line.label}: ${line.detail}`, ok: line.ok });
      show({ kind: 'work', id, at: 'server', title: 'Checks the message', lines: [...shown] }, checkNote(line, scenario, sender));
    }
    if (result.accepted) {
      server = { ...server, accepted: server.accepted + 1, pending: null, lastCounter: packet.counter ?? server.lastCounter };
    }
    const text = result.accepted ? (sender === 'client' ? scenario.effect : scenario.harm) : scenario.refused;
    show(
      { kind: 'work', id, at: 'server', title: 'Checks the message', lines: [...shown], verdict: { accepted: result.accepted, text } },
      result.accepted
        ? sender === 'client'
          ? `Every check passed. ${scenario.effect}.${defences.counter ? ` The ${scenario.serverNoun} now remembers counter ${server.lastCounter}.` : ''}${defences.nonce ? ' The challenge is used up and will never be accepted again.' : ''}`
          : `Every check passed, although the sender was Eve. ${scenario.harm}.`
        : `A check failed, so the message is thrown away. ${scenario.refused}.`,
    );
    return result.accepted;
  };

  /* ---------- The real exchange ---------- */
  if (defences.nonce) {
    show(
      { kind: 'message', id: 'hello-1', from: 'client', to: 'server', title: 'Request', lines: [scenario.hello], tone: 'request' },
      `The ${scenario.clientNoun} starts by asking. It sends no secret yet, only "${scenario.hello}".`,
    );
    server = { ...server, pending: challenge(seed, 1) };
    show(
      { kind: 'message', id: 'challenge-1', from: 'server', to: 'client', title: 'Challenge', lines: [`nonce ${server.pending}`], tone: 'challenge' },
      `The ${scenario.serverNoun} answers with a nonce: a random number it has never used before, ${server.pending}. It remembers it and waits for an answer that contains it.`,
    );
  }

  const fields: Omit<Packet, 'mac'> = { command: scenario.command };
  if (defences.nonce) fields.nonce = server.pending ?? undefined;
  if (defences.timestamp) fields.time = server.clock;
  if (defences.counter) fields.counter = START_COUNTER + 1;
  const extras = [defences.nonce && 'the nonce', defences.timestamp && 'the time on its clock', defences.counter && 'its counter, one higher than last time'].filter(
    (part): part is string => Boolean(part),
  );
  show(
    { kind: 'work', id: 'build', at: 'client', title: 'Builds the message', lines: [{ text: macInput(fields) }] },
    extras.length === 0
      ? `The ${scenario.clientNoun} writes its message: just the command "${scenario.command}". Nothing in it says when it was made.`
      : `The ${scenario.clientNoun} writes its message: the command "${scenario.command}" together with ${extras.join(' and ')}.`,
  );
  const genuine: Packet = { ...fields, mac: macOf(key, fields) };
  show(
    { kind: 'work', id: 'build', at: 'client', title: 'Builds the message', lines: [{ text: macInput(fields) }, { text: `mac ${genuine.mac}` }] },
    `It adds a MAC: HMAC-SHA256 of the message under the shared key, cut to 8 bytes. That is ${genuine.mac}. Only a holder of the key can make it, and it covers every field.`,
  );
  recorded = genuine;
  show(
    { kind: 'message', id: 'genuine', from: 'client', to: 'server', title: 'Message', lines: packetLines(genuine), tone: 'genuine', recorded: true },
    `The message travels to the ${scenario.serverNoun}. Eve is listening and records every byte. She cannot read the key out of it, but she now owns a copy.`,
  );
  serverChecks('check-1', genuine, 'client');

  /* ---------- The replay ---------- */
  phase = 'replay';
  server = { ...server, clock: server.clock + delay };
  show(
    { kind: 'gap', id: 'gap', text: `${delay.toLocaleString('en-GB')} ${delay === 1 ? 'second' : 'seconds'} later` },
    `Time passes. The clock now reads ${server.clock.toLocaleString('en-GB')}. The owner has gone, and Eve tries her recording.`,
  );
  if (defences.nonce) {
    show(
      { kind: 'message', id: 'hello-2', from: 'attacker', to: 'server', title: 'Request', lines: [scenario.hello], tone: 'replay' },
      'Eve asks first, as the protocol demands. Anyone can send this request.',
    );
    server = { ...server, pending: challenge(seed, 2) };
    show(
      { kind: 'message', id: 'challenge-2', from: 'server', to: 'attacker', title: 'Challenge', lines: [`nonce ${server.pending}`], tone: 'challenge' },
      `The ${scenario.serverNoun} picks a new random nonce, ${server.pending}. It is not the ${genuine.nonce} that Eve's recording answers.`,
    );
  }
  show(
    { kind: 'message', id: 'replay', from: 'attacker', to: 'server', title: 'Replayed message', lines: packetLines(genuine), tone: 'replay' },
    'Eve sends her recording again, byte for byte. She has not broken anything: she is repeating something that was valid once.',
  );
  const replayAccepted = serverChecks('check-2', genuine, 'attacker');

  /* ---------- If that failed: edit the recording ---------- */
  if (!replayAccepted) {
    phase = 'forgery';
    const edited: Omit<Packet, 'mac'> = { command: scenario.command };
    const changes: string[] = [];
    if (defences.nonce) {
      edited.nonce = server.pending ?? undefined;
      changes.push(`nonce ${genuine.nonce} to ${edited.nonce}`);
    }
    if (defences.timestamp) {
      edited.time = server.clock;
      changes.push(`time ${genuine.time} to ${edited.time}`);
    }
    if (defences.counter) {
      edited.counter = server.lastCounter + 1;
      changes.push(`counter ${genuine.counter} to ${edited.counter}`);
    }
    const forged: Packet = { ...edited, mac: genuine.mac };
    show(
      { kind: 'work', id: 'edit', at: 'attacker', title: 'Edits the recording', lines: [...changes.map((text) => ({ text })), { text: `mac ${genuine.mac}, unchanged` }] },
      `Eve tries again with the fields brought up to date: ${changes.join(', ')}. She cannot make a new MAC without the key, so she keeps the old one.`,
    );
    show(
      { kind: 'message', id: 'forged', from: 'attacker', to: 'server', title: 'Edited message', lines: packetLines(forged), tone: 'forged' },
      'She sends the edited message. Every field now looks fresh.',
    );
    serverChecks('check-3', forged, 'attacker');
  }

  return { trace: { scenario, defences, steps, replayAccepted, rows } };
}

function checkNote(line: CheckLine, scenario: Scenario, sender: Party): string {
  const server = scenario.serverNoun;
  if (line.label === 'MAC') {
    return line.ok
      ? sender === 'client'
        ? `The ${server} recomputes the MAC with its own copy of the key and gets the same 8 bytes. The message comes from a key holder and has not been changed.`
        : `The ${server} recomputes the MAC and it matches. Of course it does: the message was made by the real ${scenario.clientNoun}. A MAC proves who wrote a message, not when.`
      : `The ${server} recomputes the MAC over the edited fields and gets different bytes. Changing any field breaks the MAC, so the edit is caught.`;
  }
  if (line.label === 'Nonce') {
    return line.ok
      ? 'The nonce in the message is the one the server has just handed out, so the message was made after the challenge.'
      : `The nonce is wrong. The message answers an old challenge, not the one the ${server} has just sent, so it must be a recording.`;
  }
  if (line.label === 'Time') {
    return line.ok
      ? sender === 'client'
        ? `The timestamp is within ${WINDOW} seconds of the ${server}'s clock, so the message is recent.`
        : `The timestamp is still within ${WINDOW} seconds of the ${server}'s clock. A timestamp alone leaves this short gap in which a recording works.`
      : `The timestamp is more than ${WINDOW} seconds from the ${server}'s clock. The message is too old to be believed.`;
  }
  return line.ok
    ? 'The counter is higher than any the server has accepted before, so this message is new.'
    : 'The counter is not higher than the last one accepted. The server has seen this number already, so it must be a recording.';
}
