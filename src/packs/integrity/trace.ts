// Wraps the integrity pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// page's own `run` function stays the only place where its steps are made. The picture of a step is the step
// itself (its kind, the row or node it is about, and its counts), which is all the page reads to draw it.
// The sentences come from the steps' own notes.

import type { Trace, TraceStep } from '../../engine/trace';
import { toHex } from '../../lib/hash';
import { valueHex, type BirthdayRun, type BirthdayStep, type BirthdayStepKind } from './birthday';
import type { HmacRun, HmacStep, HmacStepKind } from './hmac';
import type { ExtensionRun, ExtensionStep, ExtensionStepKind } from './lengthExtension';
import type { MerkleRun, MerkleStep, MerkleStepKind } from './merkle';

/** Wraps a list of steps: one sentence per step from its note, and a short "next" from the next step's kind. */
function wrap<S extends { kind: K; note: string }, K extends string, E>(
  steps: S[],
  upNext: Record<K, string>,
  event: (step: S) => E,
  counters: (step: S, i: number) => Record<string, number>,
): TraceStep<S, E>[] {
  const total = steps.length;
  return steps.map((step, i) => {
    const following = steps[i + 1];
    return {
      index: i + 1,
      event: event(step),
      change: step,
      counters: counters(step, i),
      explain: { what: step.note, next: following ? `Next, ${upNext[following.kind]}.` : undefined },
      a11y: `Step ${i + 1} of ${total}: ${step.note}`,
    };
  });
}

/** Running count of the steps so far that are of one of the given kinds. */
function tally<S extends { kind: string }>(steps: S[], kinds: string[]): number[] {
  let count = 0;
  return steps.map((step) => (kinds.includes(step.kind) ? ++count : count));
}

// ---------------------------------------------------------------- HMAC

export type HmacEvent = { type: HmacStepKind; row?: number };
export type HmacTrace = Trace<{ valid: boolean }, HmacStep, HmacEvent>;

const hmacNext: Record<HmacStepKind, string> = {
  key: 'the key is looked at',
  pad: 'the key is filled out to one block',
  ipad: 'the block is XORed with 36, a row at a time',
  'inner-input': 'the message goes after the inner pad',
  'inner-hash': 'the inner hash is worked out',
  opad: 'the block is XORed with 5c, a row at a time',
  'outer-input': 'the inner hash goes after the outer pad',
  tag: 'the tag is worked out',
  send: 'the message and the tag are sent',
  recompute: 'the receiver works out the tag again',
  compare: 'the two tags are compared',
};

export function hmacTrace(run: HmacRun): HmacTrace {
  const rows = tally(run.steps, ['ipad', 'opad']);
  const hashes = tally(run.steps, ['inner-hash', 'tag']);
  const steps = wrap(
    run.steps,
    hmacNext,
    (step) => (step.row === undefined ? { type: step.kind } : { type: step.kind, row: step.row }),
    (_, i) => ({ rowsXored: rows[i], senderHashes: hashes[i] }),
  );
  const wrong = run.matches.filter((same) => !same).length;
  return {
    id: 'hmac',
    version: 1,
    input: { valid: run.valid },
    initial: { kind: 'key', line: -1, note: '' },
    steps,
    result: {
      summary: run.valid
        ? `The tag is ${toHex(run.sender.tag)}. The receiver works out the same tag, so the message is accepted.`
        : `The tag sent is ${toHex(run.sender.tag)}, but the receiver works out ${toHex(run.receiver.tag)}. They differ in ${wrong} of 32 bytes, so the message is rejected.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Merkle tree

export type MerkleEvent = { type: MerkleStepKind; node?: number };
export type MerkleTrace = Trace<{ leaves: number; prove: number }, MerkleStep, MerkleEvent>;

const merkleNext: Record<MerkleStepKind, string> = {
  leaf: 'the next leaf is hashed',
  pair: 'two hashes are joined and hashed',
  root: 'the root is published',
  pick: 'a leaf is chosen to prove',
  sibling: 'the next sibling hash joins the proof',
  'check-leaf': 'the verifier hashes the leaf it was handed',
  'check-pair': 'the verifier joins its hash with the next sibling',
  compare: 'the verifier compares its hash with the root',
};

export function merkleTrace(run: MerkleRun): MerkleTrace {
  const steps = wrap(
    run.steps,
    merkleNext,
    (step) => (step.node === undefined ? { type: step.kind } : { type: step.kind, node: step.node }),
    (step) => ({ built: step.built, gathered: step.gathered, checked: step.checked }),
  );
  const root = toHex(run.tree.root.hash);
  const reached = toHex(run.climbed[run.climbed.length - 1]);
  const proofSize = `${run.proof.length} proof ${run.proof.length === 1 ? 'hash' : 'hashes'}`;
  return {
    id: 'merkle-tree',
    version: 1,
    input: { leaves: run.leaves.length, prove: run.prove },
    initial: { kind: 'leaf', line: -1, note: '', built: 0, gathered: 0, checked: 0 },
    steps,
    result: {
      summary: run.accepted
        ? `The root is ${root}. From leaf ${run.prove} and ${proofSize} the verifier reaches the same root, so the leaf is accepted.`
        : `The root is ${root}, but from what it was handed and ${proofSize} the verifier reaches ${reached}, so the leaf is rejected.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Birthday attack

export type BirthdayEvent = { type: BirthdayStepKind; from: number; to: number };
export type BirthdayTrace = Trace<{ bits: number; seed: number }, BirthdayStep, BirthdayEvent>;

const birthdayNext: Record<BirthdayStepKind, string> = {
  start: 'the table starts empty',
  try: 'one more message is hashed',
  batch: 'a batch of messages is hashed',
  found: 'a value turns up for the second time',
  check: 'the two full hashes are compared',
};

export function birthdayTrace(run: BirthdayRun): BirthdayTrace {
  const steps = wrap(
    run.steps,
    birthdayNext,
    (step) => ({ type: step.kind, from: step.from, to: step.tries }),
    (step) => ({ tries: step.tries }),
  );
  const a = run.tries[run.first];
  const b = run.tries[run.second];
  return {
    id: 'birthday-attack',
    version: 1,
    input: { bits: run.bits, seed: run.seed },
    initial: { kind: 'start', line: -1, note: '', tries: 0, from: 0 },
    steps,
    result: {
      summary: `After ${run.tries.length} tries, "${a.message}" (try ${run.first + 1}) and "${b.message}" (try ${run.second + 1}) both have the ${run.bits}-bit hash ${valueHex(b.value, run.bits)}: a collision.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Length extension attack

export type ExtensionEvent = { type: ExtensionStepKind; block?: number };
export type ExtensionTrace = Trace<{ mode: ExtensionRun['mode']; guess: number }, ExtensionStep, ExtensionEvent>;

const extensionNext: Record<ExtensionStepKind, string> = {
  secret: 'the server tags the message',
  pad: 'SHA-256 pads its input',
  block: 'the next block is mixed into the state',
  publish: 'the message and its tag are sent in the open',
  state: 'the attacker reads the tag back as a state',
  'guess-pad': 'the attacker works out the padding',
  forge: 'the attacker builds the forged message',
  resume: 'the attacker carries on hashing from the tag',
  'forged-tag': 'the forged tag comes out',
  check: 'the server checks the forged message',
};

export function extensionTrace(run: ExtensionRun): ExtensionTrace {
  const blocks = tally(run.steps, ['block']);
  const steps = wrap(
    run.steps,
    extensionNext,
    (step) => (step.block === undefined ? { type: step.kind } : { type: step.kind, block: step.block }),
    (_, i) => ({ serverBlocks: blocks[i] }),
  );
  const how = run.mode === 'plain' ? 'SHA-256(secret + forged message)' : 'the HMAC of the forged message';
  return {
    id: 'length-extension',
    version: 1,
    input: { mode: run.mode, guess: run.guess },
    initial: { kind: 'secret', line: -1, note: '' },
    steps,
    result: {
      summary: run.accepted
        ? `The forged tag ${toHex(run.forgedTag)} equals ${how}, so the server accepts the forgery.`
        : `The forged tag ${toHex(run.forgedTag)} is not ${how}, which is ${toHex(run.serverTag)}, so the server rejects the forgery.`,
      stats: steps.at(-1)!.counters,
    },
  };
}
