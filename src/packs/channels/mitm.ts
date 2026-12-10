// Man in the middle: a Diffie-Hellman exchange in which every message passes
// through an attacker (Mallory). Without authentication she swaps in her own
// public value and ends up sharing one key with each side. With signed key
// shares the same swap is caught. No React here: the run returns every step.

import { LabError, diffieHellman, modPow, rsaKeys } from '../../labs/numberTheory';
import type { Holding, SeqRow } from './seq';
import { bytesText, checkSignature, messageProblem, sign, textBytes, xorCipher } from './toy';

/** The largest prime the page accepts, so every number fits in its box. */
export const MAX_PRIME = 9973;
export const MAX_MESSAGE = 20;

/** The long-term signing keys of the defence. Each side knows the other's public half in advance. */
export const ALICE_KEY = rsaKeys(61, 53, 17);
export const BOB_KEY = rsaKeys(53, 59, 3);

export interface MitmInput {
  p: number;
  g: number;
  /** The private numbers of Alice, Bob and Mallory. */
  a: number;
  b: number;
  m: number;
  /** What Alice writes, and what Mallory turns it into. */
  message: string;
  forged: string;
  /** The defence: key shares are signed and checked. */
  signed: boolean;
}

/** One stage of the message's journey, drawn as a strip of bytes. */
export interface MitmStage {
  title: string;
  hint: string;
  bytes: number[];
  tone: 'plain' | 'cipher' | 'danger';
  show: 'text' | 'hex';
  /** The step that adds it. */
  since: number;
}

export interface MitmStep {
  note: string;
  row: SeqRow;
  /** A check failed in this step. */
  error?: boolean;
}

export interface MitmTrace {
  steps: MitmStep[];
  holdings: Holding[];
  stages: MitmStage[];
  /** The public values of Alice, Bob and Mallory. */
  A: number;
  B: number;
  M: number;
  /** The key each side ends up with. */
  keyAlice: number;
  keyBob: number;
  /** The keys Mallory holds: one shared with Alice and one with Bob. Null when the defence kept her out. */
  malloryKeys: { withAlice: number; withBob: number } | null;
  /** The swap was caught by a signature check. */
  detected: boolean;
  /** The text Bob reads at the end. */
  received: string;
  /** What travelled from Alice to Mallory, and from Mallory to Bob. */
  wireToMallory: number[];
  wireToBob: number[];
}

const ALICE = 0;
const MALLORY = 1;
const BOB = 2;

export function runMitm(input: MitmInput): { trace?: MitmTrace; error?: string } {
  const { p, g, a, b, m, message, forged, signed } = input;
  if (![p, g, a, b, m].every(Number.isInteger)) return { error: 'Every number box needs a whole number.' };
  if (p > MAX_PRIME) return { error: `Keep the prime p at ${MAX_PRIME} or below so the numbers fit in the picture.` };
  try {
    diffieHellman(p, g, a, b);
  } catch (caught) {
    if (caught instanceof LabError) return { error: caught.message };
    throw caught;
  }
  if (m < 1 || m > p - 2) return { error: `Mallory's private number must be between 1 and ${p - 2}.` };
  const problem = messageProblem(message, "Alice's message", MAX_MESSAGE) ?? messageProblem(forged, "Mallory's replacement", MAX_MESSAGE);
  if (problem) return { error: problem };

  const A = modPow(g, a, p);
  const B = modPow(g, b, p);
  const M = modPow(g, m, p);
  if (M === A || M === B) {
    return {
      error: `With m = ${m}, Mallory's public value ${M} is the same as ${M === A ? "Alice's" : "Bob's"}, so there would be nothing to swap. Give her a different private number.`,
    };
  }

  const steps: MitmStep[] = [];
  const holdings: Holding[] = [];
  const stages: MitmStage[] = [];
  /** Adds a step, then the values the parties gain in it. */
  const add = (step: MitmStep, ...gained: Omit<Holding, 'since'>[]) => {
    steps.push(step);
    for (const item of gained) holdings.push({ ...item, since: steps.length });
  };
  const stage = (item: Omit<MitmStage, 'since'>) => stages.push({ ...item, since: steps.length });

  for (const party of [ALICE, MALLORY, BOB]) holdings.push({ party, label: 'public p, g', value: `${p}, ${g}`, tone: 'plain', since: 0 });
  if (signed) {
    holdings.push(
      { party: ALICE, label: 'her signing key d', value: String(ALICE_KEY.d), tone: 'key', since: 0 },
      { party: ALICE, label: "Bob's public key (e, n)", value: `${BOB_KEY.e}, ${BOB_KEY.n}`, tone: 'plain', since: 0 },
      { party: BOB, label: 'his signing key d', value: String(BOB_KEY.d), tone: 'key', since: 0 },
      { party: BOB, label: "Alice's public key (e, n)", value: `${ALICE_KEY.e}, ${ALICE_KEY.n}`, tone: 'plain', since: 0 },
    );
  }

  const plainBytes = textBytes(message);

  add(
    {
      note: `Alice picks a private number a = ${a} and works out her public value A = ${g}^${a} mod ${p} = ${A}. Only A will be sent.`,
      row: { kind: 'note', lane: ALICE, lines: [`private a = ${a}`, `A = g^a mod p = ${A}`], tone: 'neutral' },
    },
    { party: ALICE, label: 'private a', value: String(a), tone: 'key' },
    { party: ALICE, label: 'her public A', value: String(A), tone: 'plain' },
  );

  if (!signed) {
    /* ---------- nobody checks who they are talking to ---------- */
    add(
      {
        note: `Alice sends A = ${A} to Bob. The wire runs through Mallory, who keeps the value instead of passing it on.`,
        row: { kind: 'message', from: ALICE, to: MALLORY, label: `A = ${A}`, sub: 'in the clear, meant for Bob', tone: 'plain' },
      },
      { party: MALLORY, label: "Alice's A", value: String(A), tone: 'plain' },
    );
    add(
      {
        note: `Mallory picks her own private number m = ${m} and computes M = ${g}^${m} mod ${p} = ${M}, exactly as an honest party would.`,
        row: { kind: 'note', lane: MALLORY, lines: [`private m = ${m}`, `M = g^m mod p = ${M}`], tone: 'danger' },
      },
      { party: MALLORY, label: 'private m', value: String(m), tone: 'danger' },
      { party: MALLORY, label: 'her public M', value: String(M), tone: 'danger' },
    );
    add(
      {
        note: `Mallory sends M = ${M} to Bob in place of A. A bare number carries no name, so Bob cannot tell it did not come from Alice.`,
        row: { kind: 'message', from: MALLORY, to: BOB, label: `M = ${M}`, sub: 'swapped in for A', tone: 'danger' },
      },
      { party: BOB, label: 'value "from Alice"', value: String(M), tone: 'danger' },
    );
    add(
      {
        note: `Bob picks b = ${b} and computes his public value B = ${g}^${b} mod ${p} = ${B}.`,
        row: { kind: 'note', lane: BOB, lines: [`private b = ${b}`, `B = g^b mod p = ${B}`], tone: 'neutral' },
      },
      { party: BOB, label: 'private b', value: String(b), tone: 'key' },
      { party: BOB, label: 'his public B', value: String(B), tone: 'plain' },
    );
    add(
      {
        note: `Bob sends B = ${B} back towards Alice. Mallory catches this one too.`,
        row: { kind: 'message', from: BOB, to: MALLORY, label: `B = ${B}`, sub: 'in the clear, meant for Alice', tone: 'plain' },
      },
      { party: MALLORY, label: "Bob's B", value: String(B), tone: 'plain' },
    );
    add(
      {
        note: `Mallory sends her M = ${M} on to Alice in place of B. Both sides now hold Mallory's value and believe it is the other's.`,
        row: { kind: 'message', from: MALLORY, to: ALICE, label: `M = ${M}`, sub: 'swapped in for B', tone: 'danger' },
      },
      { party: ALICE, label: 'value "from Bob"', value: String(M), tone: 'danger' },
    );

    const keyAlice = modPow(M, a, p);
    const keyBob = modPow(M, b, p);
    add(
      {
        note: `Alice computes her key from what she received: ${M}^${a} mod ${p} = ${keyAlice}. She believes only Bob can know it.`,
        row: { kind: 'note', lane: ALICE, lines: [`K = M^a mod p = ${keyAlice}`, 'thinks: shared with Bob'], tone: 'key' },
      },
      { party: ALICE, label: 'key K', value: String(keyAlice), tone: 'key' },
    );
    add(
      {
        note: `Bob does the same with the value he received: ${M}^${b} mod ${p} = ${keyBob}. ${keyBob === keyAlice ? 'By chance it equals the key Alice has.' : 'It is not the key Alice has.'}`,
        row: { kind: 'note', lane: BOB, lines: [`K = M^b mod p = ${keyBob}`, 'thinks: shared with Alice'], tone: 'key' },
      },
      { party: BOB, label: 'key K', value: String(keyBob), tone: 'key' },
    );
    const withAlice = modPow(A, m, p);
    const withBob = modPow(B, m, p);
    add(
      {
        note: `Mallory computes both keys with her m: ${A}^${m} mod ${p} = ${withAlice} matches Alice's key, and ${B}^${m} mod ${p} = ${withBob} matches Bob's.`,
        row: { kind: 'note', lane: MALLORY, lines: [`A^m mod p = ${withAlice}`, `B^m mod p = ${withBob}`], tone: 'danger' },
      },
      { party: MALLORY, label: 'key with Alice', value: String(withAlice), tone: 'danger' },
      { party: MALLORY, label: 'key with Bob', value: String(withBob), tone: 'danger' },
    );

    const wireToMallory = xorCipher(plainBytes, keyAlice);
    add({
      note: `Alice encrypts "${message}" with her key ${keyAlice} and sends the ${wireToMallory.length} bytes. On the wire they look like noise.`,
      row: {
        kind: 'message',
        from: ALICE,
        to: MALLORY,
        label: `${wireToMallory.length} bytes under key ${keyAlice}`,
        sub: 'encrypted, meant for Bob',
        tone: 'cipher',
      },
    });
    stage({ title: 'Alice writes', hint: 'plain text', bytes: plainBytes, tone: 'plain', show: 'text' });
    stage({ title: 'Alice sends', hint: `encrypted with key ${keyAlice}`, bytes: wireToMallory, tone: 'cipher', show: 'hex' });

    const read = xorCipher(wireToMallory, withAlice);
    add({
      note: `Mallory decrypts the bytes with the key she shares with Alice (${withAlice}) and reads "${bytesText(read)}".`,
      row: { kind: 'note', lane: MALLORY, lines: [`decrypts with key ${withAlice}`, 'reads every word'], tone: 'danger' },
    });
    stage({ title: 'Mallory reads', hint: `decrypted with key ${withAlice}`, bytes: read, tone: 'danger', show: 'text' });

    const forgedBytes = textBytes(forged);
    add({
      note: `Mallory writes a message of her own: "${forged}".`,
      row: { kind: 'note', lane: MALLORY, lines: ['changes the message'], tone: 'danger' },
    });
    stage({ title: 'Mallory changes it to', hint: 'plain text', bytes: forgedBytes, tone: 'danger', show: 'text' });

    const wireToBob = xorCipher(forgedBytes, withBob);
    add({
      note: `Mallory encrypts her version with the key she shares with Bob (${withBob}) and sends it on.`,
      row: {
        kind: 'message',
        from: MALLORY,
        to: BOB,
        label: `${wireToBob.length} bytes under key ${withBob}`,
        sub: 'forged and re-encrypted',
        tone: 'danger',
      },
    });
    stage({ title: 'Mallory sends', hint: `encrypted with key ${withBob}`, bytes: wireToBob, tone: 'cipher', show: 'hex' });

    const received = xorCipher(wireToBob, keyBob);
    add({
      note: `Bob decrypts with his key ${keyBob} and reads "${bytesText(received)}". It decrypts cleanly, so nothing looks wrong to him.`,
      row: { kind: 'note', lane: BOB, lines: [`decrypts with key ${keyBob}`, 'nothing looks wrong'], tone: 'danger' },
    });
    stage({ title: 'Bob reads', hint: `decrypted with key ${keyBob}`, bytes: received, tone: 'danger', show: 'text' });

    add({
      note: 'The attack is complete. Alice and Bob each share a key with Mallory and none with each other, so she can read and rewrite everything they send.',
      row: { kind: 'banner', lines: ['Mallory read the message and changed it. Nobody noticed.'], tone: 'danger' },
    });

    return {
      trace: {
        steps,
        holdings,
        stages,
        A,
        B,
        M,
        keyAlice,
        keyBob,
        malloryKeys: { withAlice, withBob },
        detected: false,
        received: bytesText(received),
        wireToMallory,
        wireToBob,
      },
    };
  }

  /* ---------- the defence: signed key shares ---------- */

  const sigA = sign(`alice:${A}`, ALICE_KEY.d, ALICE_KEY.n);
  const sigB = sign(`bob:${B}`, BOB_KEY.d, BOB_KEY.n);
  const swapped = checkSignature(`alice:${M}`, sigA, ALICE_KEY.e, ALICE_KEY.n);
  if (swapped.ok) {
    return {
      error: `With these numbers the toy hash gives ${swapped.hash} for both A = ${A} and M = ${M}, so the small signature cannot tell them apart. Real hashes are far too large for that. Change one of the private numbers.`,
    };
  }
  const honestA = checkSignature(`alice:${A}`, sigA, ALICE_KEY.e, ALICE_KEY.n);
  const honestB = checkSignature(`bob:${B}`, sigB, BOB_KEY.e, BOB_KEY.n);

  add(
    {
      note: `Alice signs her value: she hashes "alice:${A}" to ${honestA.hash} and raises it to her private exponent d, giving sig = ${sigA}. Only the holder of d can make this number.`,
      row: { kind: 'note', lane: ALICE, lines: ['signs A with her key d', `sig = ${sigA}`], tone: 'key' },
    },
    { party: ALICE, label: 'signature on A', value: String(sigA), tone: 'plain' },
  );
  add(
    {
      note: `Alice sends A = ${A} together with the signature ${sigA}. Mallory intercepts both, as before.`,
      row: { kind: 'message', from: ALICE, to: MALLORY, label: `A = ${A}, sig = ${sigA}`, sub: 'in the clear, meant for Bob', tone: 'plain' },
    },
    { party: MALLORY, label: "Alice's A", value: String(A), tone: 'plain' },
    { party: MALLORY, label: 'signature on A', value: String(sigA), tone: 'plain' },
  );
  add(
    {
      note: `Mallory computes her own M = ${g}^${m} mod ${p} = ${M}. She needs a signature for it, but she does not have Alice's private exponent.`,
      row: { kind: 'note', lane: MALLORY, lines: [`private m = ${m}`, `M = g^m mod p = ${M}`], tone: 'danger' },
    },
    { party: MALLORY, label: 'private m', value: String(m), tone: 'danger' },
    { party: MALLORY, label: 'her public M', value: String(M), tone: 'danger' },
  );
  add({
    note: `Mallory tries the swap anyway: she sends M = ${M} with the only signature she has, the one Alice made for ${A}.`,
    row: { kind: 'message', from: MALLORY, to: BOB, label: `M = ${M}, sig = ${sigA}`, sub: 'swapped in, with the old signature', tone: 'danger' },
  });
  add({
    note: `Bob checks with Alice's public key: ${sigA}^${ALICE_KEY.e} mod ${ALICE_KEY.n} = ${swapped.opened}, but the hash of "alice:${M}" is ${swapped.hash}. They differ, so Alice never signed ${M}. Bob throws the value away.`,
    row: { kind: 'note', lane: BOB, lines: [`sig^e mod n = ${swapped.opened}`, `hash(M) = ${swapped.hash}: no match`], tone: 'danger' },
    error: true,
  });
  add({
    note: 'The swap is detected. Mallory can still block the line, but to get a key share accepted her only choice is to pass on the real one.',
    row: { kind: 'banner', lines: ['Swap detected: Bob refuses the value Mallory sent.'], tone: 'key' },
  });
  add(
    {
      note: `Mallory gives up the swap and forwards what Alice really sent: A = ${A} with signature ${sigA}.`,
      row: { kind: 'message', from: MALLORY, to: BOB, label: `A = ${A}, sig = ${sigA}`, sub: 'passed on unchanged', tone: 'plain' },
    },
    { party: BOB, label: "Alice's A", value: String(A), tone: 'plain' },
  );
  add({
    note: `Bob checks again: ${sigA}^${ALICE_KEY.e} mod ${ALICE_KEY.n} = ${honestA.opened}, and the hash of "alice:${A}" is ${honestA.hash}. They match, so this value came from Alice.`,
    row: { kind: 'note', lane: BOB, lines: [`sig^e mod n = ${honestA.opened}`, `hash(A) = ${honestA.hash}: match`], tone: 'key' },
  });
  add(
    {
      note: `Bob picks b = ${b} and computes B = ${g}^${b} mod ${p} = ${B}.`,
      row: { kind: 'note', lane: BOB, lines: [`private b = ${b}`, `B = g^b mod p = ${B}`], tone: 'neutral' },
    },
    { party: BOB, label: 'private b', value: String(b), tone: 'key' },
    { party: BOB, label: 'his public B', value: String(B), tone: 'plain' },
  );
  add(
    {
      note: `Bob signs "bob:${B}" with his own private exponent: sig = ${sigB}.`,
      row: { kind: 'note', lane: BOB, lines: ['signs B with his key d', `sig = ${sigB}`], tone: 'key' },
    },
    { party: BOB, label: 'signature on B', value: String(sigB), tone: 'plain' },
  );
  add(
    {
      note: `Bob sends B = ${B} with its signature. Mallory sees both.`,
      row: { kind: 'message', from: BOB, to: MALLORY, label: `B = ${B}, sig = ${sigB}`, sub: 'in the clear, meant for Alice', tone: 'plain' },
    },
    { party: MALLORY, label: "Bob's B", value: String(B), tone: 'plain' },
  );
  add(
    {
      note: 'A swap here would fail in the same way, so Mallory passes the pair on untouched.',
      row: { kind: 'message', from: MALLORY, to: ALICE, label: `B = ${B}, sig = ${sigB}`, sub: 'passed on unchanged', tone: 'plain' },
    },
    { party: ALICE, label: "Bob's B", value: String(B), tone: 'plain' },
  );
  add({
    note: `Alice checks with Bob's public key: ${sigB}^${BOB_KEY.e} mod ${BOB_KEY.n} = ${honestB.opened}, and the hash of "bob:${B}" is ${honestB.hash}. They match.`,
    row: { kind: 'note', lane: ALICE, lines: [`sig^e mod n = ${honestB.opened}`, `hash(B) = ${honestB.hash}: match`], tone: 'key' },
  });

  const keyAlice = modPow(B, a, p);
  const keyBob = modPow(A, b, p);
  add(
    {
      note: `Alice computes the key from Bob's real value: ${B}^${a} mod ${p} = ${keyAlice}.`,
      row: { kind: 'note', lane: ALICE, lines: [`K = B^a mod p = ${keyAlice}`, 'shared with Bob'], tone: 'key' },
    },
    { party: ALICE, label: 'key K', value: String(keyAlice), tone: 'key' },
  );
  add(
    {
      note: `Bob computes ${A}^${b} mod ${p} = ${keyBob}: the same key, and this time it really is shared with Alice.`,
      row: { kind: 'note', lane: BOB, lines: [`K = A^b mod p = ${keyBob}`, 'shared with Alice'], tone: 'key' },
    },
    { party: BOB, label: 'key K', value: String(keyBob), tone: 'key' },
  );

  const wire = xorCipher(plainBytes, keyAlice);
  add({
    note: `Alice encrypts "${message}" with key ${keyAlice} and sends the ${wire.length} bytes.`,
    row: { kind: 'message', from: ALICE, to: MALLORY, label: `${wire.length} bytes under key ${keyAlice}`, sub: 'encrypted, meant for Bob', tone: 'cipher' },
  });
  stage({ title: 'Alice writes', hint: 'plain text', bytes: plainBytes, tone: 'plain', show: 'text' });
  stage({ title: 'Alice sends', hint: `encrypted with key ${keyAlice}`, bytes: wire, tone: 'cipher', show: 'hex' });
  add({
    note: `Mallory holds A = ${A} and B = ${B} but neither a nor b. The key is ${A}^b or ${B}^a, and she has no exponent to put in. The bytes stay noise to her.`,
    row: { kind: 'note', lane: MALLORY, lines: ['has A and B, not a or b', 'cannot work out K'], tone: 'danger' },
  });
  stage({ title: 'Mallory sees', hint: 'no key, so only noise', bytes: wire, tone: 'cipher', show: 'hex' });
  add({
    note: 'All she can do is pass the bytes along.',
    row: { kind: 'message', from: MALLORY, to: BOB, label: `${wire.length} bytes under key ${keyAlice}`, sub: 'passed on unchanged', tone: 'cipher' },
  });
  const received = xorCipher(wire, keyBob);
  add({
    note: `Bob decrypts with key ${keyBob} and reads "${bytesText(received)}", exactly what Alice wrote.`,
    row: { kind: 'note', lane: BOB, lines: [`decrypts with key ${keyBob}`, "reads Alice's own words"], tone: 'key' },
  });
  stage({ title: 'Bob reads', hint: `decrypted with key ${keyBob}`, bytes: received, tone: 'plain', show: 'text' });
  add({
    note: 'The same attacker sat on the same wire, and this time she learned nothing. The signatures did not hide anything: they proved whose key share each number was.',
    row: { kind: 'banner', lines: ['The message arrived unread and unchanged.'], tone: 'key' },
  });

  return {
    trace: {
      steps,
      holdings,
      stages,
      A,
      B,
      M,
      keyAlice,
      keyBob,
      malloryKeys: null,
      detected: true,
      received: bytesText(received),
      wireToMallory: wire,
      wireToBob: wire,
    },
  };
}
