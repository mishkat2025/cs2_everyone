// Forward secrecy with toy numbers. A server talks to a client in several
// sessions while an eavesdropper (Eve) records everything on the wire. Later
// she steals the server's long-term private key. Which recordings can she
// then open?
//
//   RSA key transport: the client picks the session key and sends it encrypted
//   under the server's long-term RSA key. The recording plus the stolen key
//   gives back every session key, so every session opens.
//
//   Ephemeral Diffie-Hellman: each session makes its key from two fresh private
//   numbers that are deleted afterwards. The long-term key only signs the
//   server's share. Stealing it opens nothing that was recorded.
//
// No React here: the run returns every step and the step at which each value
// appears and disappears, so the page only has to draw.

import { LabError, diffieHellman, modPow, rsaKeys } from '../../labs/numberTheory';
import { bytesText, checkSignature, messageProblem, sign, textBytes, xorCipher } from './toy';

export const MAX_PRIME = 9973;
export const MAX_MESSAGE = 20;
export const MAX_SESSIONS = 4;

/** The server's long-term key pair. Its public half is in the server's certificate. */
export const SERVER_KEY = rsaKeys(61, 53, 17);

export type KeyDesign = 'rsa' | 'dhe';

export interface FsInput {
  design: KeyDesign;
  /** The public Diffie-Hellman numbers, used by the second design. */
  p: number;
  g: number;
  /** Starts the generator that picks every "random" number, so a run can be repeated. */
  seed: number;
  /** One message per session. */
  messages: string[];
}

/** Something Eve records from the wire. */
export interface Recorded {
  label: string;
  value: string;
  at: number;
}

/** A secret held by one or both sides during a session, and the step that deletes it. */
export interface Secret {
  label: string;
  value: string;
  who: 'client' | 'server' | 'both';
  at: number;
  gone: number;
}

export interface FsSession {
  /** 1, 2, 3 ... */
  number: number;
  message: string;
  key: number;
  /** The message as it crossed the wire. */
  cipher: number[];
  /** The steps at which the session starts, sends its message, ends, and is attacked. */
  startAt: number;
  sentAt: number;
  endAt: number;
  attackAt: number;
  recorded: Recorded[];
  secrets: Secret[];
  /** RSA design: the numbers of the transport. */
  rsa?: { K: number; c: number };
  /** Diffie-Hellman design: the numbers of the exchange. */
  dhe?: { a: number; b: number; A: number; B: number; signature: number; signatureHash: number; K: number };
  /** What Eve gets once she has the long-term key: the session key and the text, or nothing. */
  opened: { key: number; text: string } | null;
}

export interface FsStep {
  line: number;
  note: string;
  /** The session this step is about (1, 2 ...), or 0 for none. */
  session: number;
}

export interface FsTrace {
  design: KeyDesign;
  steps: FsStep[];
  sessions: FsSession[];
  /** The step at which Eve steals the long-term private key. */
  stolenAt: number;
  openedCount: number;
}

export const pseudocode = [
  'session with RSA key transport:',
  '  client: K ← random; send c = K^e mod n',
  '  server: K ← c^d mod n',
  'session with ephemeral Diffie-Hellman:',
  '  client: a ← random; send A = g^a mod p',
  '  server: b ← random; send B = g^b mod p and s = sign(B) with d',
  '  client: check s with (e, n); K ← B^a mod p',
  '  server: K ← A^b mod p',
  'both: encrypt the messages with K, then delete K (and a, b)',
  'later, Eve has d: for each recorded RSA session, K ← c^d mod n',
  '  for a recorded DH session she has A, B and s, but not a or b: no K',
];

/** The text the server signs in the second design: who it is and its share. */
export const signedShare = (B: number) => `server:${B}`;

/**
 * A small generator for the "random" numbers (multiply by 75, add 74,
 * mod 65537). Not random at all, which is the point: the same seed gives the
 * same run, so the tests and the code samples can repeat it.
 */
export function picker(seed: number) {
  let state = seed % 65536;
  return (low: number, high: number) => {
    state = (state * 75 + 74) % 65537;
    return low + (state % (high - low + 1));
  };
}

export function runForward(input: FsInput): { trace?: FsTrace; error?: string } {
  const { design, p, g, seed, messages } = input;
  if (![p, g, seed].every(Number.isInteger)) return { error: 'Every number box needs a whole number.' };
  if (p > MAX_PRIME) return { error: `Keep the prime p at ${MAX_PRIME} or below so the numbers fit in the picture.` };
  if (seed < 1 || seed > 9999) return { error: 'The seed must be between 1 and 9999. Any value works: it only changes which numbers are picked.' };
  if (messages.length < 2 || messages.length > MAX_SESSIONS) return { error: `Choose between 2 and ${MAX_SESSIONS} sessions.` };
  for (let i = 0; i < messages.length; i++) {
    const problem = messageProblem(messages[i], `The message of session ${i + 1}`, MAX_MESSAGE);
    if (problem) return { error: problem };
  }
  try {
    // Only to validate p and g with the same rules as the Diffie-Hellman lab.
    diffieHellman(p, g, 1, 1);
  } catch (caught) {
    if (caught instanceof LabError) return { error: caught.message };
    throw caught;
  }

  const { n, e, d } = SERVER_KEY;
  const random = picker(seed);
  const steps: FsStep[] = [];
  const add = (line: number, session: number, note: string) => {
    steps.push({ line, note, session });
    return steps.length;
  };

  const sessions: FsSession[] = messages.map((message, index) => {
    const number = index + 1;
    const bytes = textBytes(message);
    const recorded: Recorded[] = [];
    const secrets: Secret[] = [];
    const record = (label: string, value: string, at: number) => recorded.push({ label, value, at });
    let key: number;
    let startAt: number;
    let rsa: FsSession['rsa'];
    let dhe: FsSession['dhe'];

    if (design === 'rsa') {
      // A few numbers come out of textbook RSA unchanged (K^e mod n = K). Such a
      // "locked" key would sit on the wire in plain sight, so pick again.
      let K = random(2, n - 1);
      while (modPow(K, e, n) === K) K = random(2, n - 1);
      const c = modPow(K, e, n);
      startAt = add(
        1,
        number,
        `Session ${number} begins. The client picks a fresh session key K = ${K} and locks it with the server's public key: ${K}^${e} mod ${n} = ${c}. Only c = ${c} crosses the wire, and Eve records it.`,
      );
      record('locked key c', String(c), startAt);
      const opened = add(2, number, `The server unlocks it with its long-term private key: ${c}^${d} mod ${n} = ${modPow(c, d, n)}. Both sides now hold K = ${K}, and Eve, with only c, does not.`);
      secrets.push({ label: 'session key K', value: String(K), who: 'both', at: opened, gone: 0 });
      key = K;
      rsa = { K, c };
    } else {
      const a = random(2, p - 2);
      const b = random(2, p - 2);
      const A = modPow(g, a, p);
      const B = modPow(g, b, p);
      const signature = sign(signedShare(B), d, n);
      const check = checkSignature(signedShare(B), signature, e, n);
      const K = modPow(B, a, p);
      startAt = add(4, number, `Session ${number} begins. The client picks a fresh private a = ${a} and sends A = ${g}^${a} mod ${p} = ${A}. Eve records A.`);
      record('client share A', String(A), startAt);
      secrets.push({ label: 'private a', value: String(a), who: 'client', at: startAt, gone: 0 });
      const sent = add(
        5,
        number,
        `The server picks a fresh private b = ${b} and sends B = ${g}^${b} mod ${p} = ${B}, signed with its long-term key: hash("${signedShare(B)}")^${d} mod ${n} = ${signature}. Eve records B and the signature.`,
      );
      record('server share B', String(B), sent);
      record('signature s', String(signature), sent);
      secrets.push({ label: 'private b', value: String(b), who: 'server', at: sent, gone: 0 });
      const checked = add(
        6,
        number,
        `The client checks the signature with the public key: ${signature}^${e} mod ${n} = ${check.opened}, the hash of "${signedShare(B)}". So B really came from the server. Then K = ${B}^${a} mod ${p} = ${K}.`,
      );
      secrets.push({ label: 'session key K', value: String(K), who: 'client', at: checked, gone: 0 });
      const serverKey = modPow(A, b, p);
      const both = add(7, number, `The server works out K = ${A}^${b} mod ${p} = ${serverKey}, the same key. Neither a, b nor K was ever sent.`);
      secrets.push({ label: 'session key K', value: String(serverKey), who: 'server', at: both, gone: 0 });
      key = K;
      dhe = { a, b, A, B, signature, signatureHash: check.hash, K };
    }

    const cipher = xorCipher(bytes, key, 0);
    const sentAt = add(
      8,
      number,
      `The client encrypts "${message}" with K = ${key} and sends ${bytes.length} bytes. Eve records them, though she cannot read them.`,
    );
    record('encrypted message', `${bytes.length} bytes`, sentAt);
    const endAt = add(
      8,
      number,
      design === 'rsa'
        ? `Session ${number} ends and both sides delete K. Eve keeps her recording: c = ${rsa!.c} and the encrypted bytes.`
        : `Session ${number} ends and both sides delete K, a and b. Eve keeps her recording: A = ${dhe!.A}, B = ${dhe!.B}, the signature and the encrypted bytes.`,
    );
    for (const secret of secrets) secret.gone = endAt;
    return { number, message, key, cipher, startAt, sentAt, endAt, attackAt: 0, recorded, secrets, rsa, dhe, opened: null };
  });

  const stolenAt = add(
    -1,
    0,
    `Months later Eve breaks into the server and copies its long-term private key, d = ${d}. She still has every recording. ${
      design === 'rsa' ? 'Each one holds a session key locked with this very key.' : 'But no session key was ever locked with this key.'
    }`,
  );

  let openedCount = 0;
  for (const session of sessions) {
    if (session.rsa) {
      const { c } = session.rsa;
      const K = modPow(c, d, n);
      const text = bytesText(xorCipher(session.cipher, K, 0));
      session.opened = { key: K, text };
      openedCount++;
      session.attackAt = add(
        9,
        session.number,
        `Session ${session.number}: Eve unlocks the recorded c with the stolen key, ${c}^${d} mod ${n} = ${K}, and decrypts the bytes: "${text}". Deleting K at the end of the session did not help, because c and d rebuild it.`,
      );
    } else {
      const { A, B } = session.dhe!;
      session.attackAt = add(
        10,
        session.number,
        `Session ${session.number}: Eve has A = ${A}, B = ${B} and the signature. The key was ${g}^(a×b) mod ${p}, which needs a or b, and both were deleted. The stolen d only makes signatures, so the recording stays sealed.`,
      );
    }
  }

  add(
    -1,
    0,
    design === 'rsa'
      ? `All ${sessions.length} recorded sessions are open. One stolen key exposed everything the server ever said with it, back to the first session.`
      : `None of the ${sessions.length} recorded sessions opens. That is forward secrecy. The stolen key still matters: Eve could now sign as the server in new sessions, so it must be replaced at once.`,
  );

  return { trace: { design, steps, sessions, stolenAt, openedCount } };
}
