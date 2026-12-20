// Wraps the steps the three labs already play in the shared trace shape (engine/trace.ts). Nothing is
// recomputed: RSA and Diffie-Hellman read the plain step data in labs/steps.ts, which the pages draw from too,
// and SHA-256 reads the rounds that sha256() recorded. The picture (`change`) is a small projection of what
// the page draws at each step: who holds which number, or the eight working words of the current round.

import type { Trace, TraceStep } from '../engine/trace';
import type { DiffieHellman } from './numberTheory';
import { hex, type Sha256Trace } from './sha256';
import { STAGES, buildRsaBoard, type DhStepData, type Known, type RsaResult, type RsaStepData, type Side, type Slot } from './steps';

const said = (name: string, value: number) => `${name} = ${value}`;

/** The sentence parts every RSA and Diffie-Hellman step shares: what it did, the note, and the step after it. */
function explainStep<S extends { title: string; note?: string }>(steps: S[], i: number) {
  const step = steps[i];
  const next = steps[i + 1];
  return {
    explain: { what: `${step.title}.`, why: step.note, next: next ? `Next: ${next.title}.` : undefined },
    a11y: `Step ${i + 1} of ${steps.length}: ${step.title}.${step.note ? ' ' + step.note : ''}`,
  };
}

/* ---------- RSA ---------- */

export type RsaEvent = { type: 'key-generation' | 'encryption' | 'decryption'; title: string };

/** What Alice, Bob and Eve hold after a step, each as "name = value", and the stage the step belongs to. */
export interface RsaPicture {
  stage: number;
  alice: string[];
  bob: string[];
  eve: string[];
}

export type RsaTrace = Trace<{ p: number; q: number; e: number; m: number }, RsaPicture, RsaEvent>;

/** The picture of the RSA board after `step` steps: the same rule the page uses to fill a box (step ≥ from). */
export function rsaPicture(result: RsaResult, data: RsaStepData[], step: number): RsaPicture {
  const board = buildRsaBoard(result);
  const held = (slots: Slot[]) => slots.filter((slot) => step >= slot.from).map((slot) => said(slot.name, slot.value));
  return {
    stage: step > 0 ? data[step - 1].stage : 0,
    alice: held(board.alice.flatMap((group) => group.slots)),
    bob: held(board.bob.flatMap((group) => group.slots)),
    eve: held(board.eve),
  };
}

const RSA_EVENTS = ['key-generation', 'encryption', 'decryption'] as const;

export function rsaTrace(result: RsaResult, data: RsaStepData[]): RsaTrace {
  const { keys, m, encryption, decryption } = result;
  const board = buildRsaBoard(result);
  let powerRows = 0;
  const steps = data.map((step, i): TraceStep<RsaPicture, RsaEvent> => {
    // Square-and-multiply rows done so far: the encryption's in stage 2, the decryption's in stage 3.
    if (step.stage === 1) powerRows += encryption.rows.length;
    if (step.stage === 2) powerRows += decryption.rows.length;
    return {
      index: i + 1,
      event: { type: RSA_EVENTS[step.stage], title: step.title },
      change: rsaPicture(result, data, i + 1),
      counters: { publicValues: board.eve.filter((slot) => i + 1 >= slot.from).length, powerRows },
      phase: STAGES[step.stage].name,
      ...explainStep(data, i),
    };
  });
  return {
    id: 'rsa',
    version: 1,
    input: { p: keys.p, q: keys.q, e: keys.e, m },
    initial: rsaPicture(result, data, 0),
    steps,
    result: {
      summary: `Alice encrypts M = ${m} to C = ${encryption.result} with the public key (${keys.e}, ${keys.n}), and Bob decrypts C with d = ${keys.d} to get back ${decryption.result}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

/* ---------- Diffie-Hellman ---------- */

export type DhEvent = { type: 'exchange-step'; title: string };

/** What each side holds after a step, each as "label = value", and whether the exchange is over. */
export interface DhPicture {
  alice: string[];
  public: string[];
  bob: string[];
  /** After the last step the picture marks Eve's missing key in red. */
  finished: boolean;
}

export type DhTrace = Trace<{ p: number; g: number; a: number; b: number }, DhPicture, DhEvent>;

/** The picture after `step` steps: the same rule the page uses to fill a box (fromStep ≤ step). */
export function dhPicture(board: { known: Known[]; steps: DhStepData[] }, step: number): DhPicture {
  const held = (side: Side) =>
    board.known.filter((item) => item.party === side && item.fromStep <= step).map((item) => said(item.label, item.value));
  return { alice: held('alice'), public: held('public'), bob: held('bob'), finished: step === board.steps.length };
}

export function dhTrace(x: DiffieHellman, board: { known: Known[]; steps: DhStepData[] }): DhTrace {
  // The modular power each step works out, if any: steps 4 to 7, as in the page's working.
  const powers = [undefined, undefined, undefined, x.publicA, x.publicB, x.keyAlice, x.keyBob, undefined];
  let powerRows = 0;
  const steps = board.steps.map((step, i): TraceStep<DhPicture, DhEvent> => {
    powerRows += powers[i]?.rows.length ?? 0;
    return {
      index: i + 1,
      event: { type: 'exchange-step', title: step.title },
      change: dhPicture(board, i + 1),
      counters: {
        publicValues: board.known.filter((item) => item.party === 'public' && item.fromStep <= i + 1).length,
        powerRows,
      },
      ...explainStep(board.steps, i),
    };
  });
  return {
    id: 'diffie-hellman',
    version: 1,
    input: { p: x.p, g: x.g, a: x.a, b: x.b },
    initial: dhPicture(board, 0),
    steps,
    result: {
      summary: `Alice and Bob both arrive at the key K = ${x.keyAlice.result}, and the key itself never crossed the public line.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

/* ---------- SHA-256 ---------- */

export type Sha256Event = { type: 'round'; block: number; round: number };

/** The current block and round (both counted from 1), the eight working words a to h, and the hash once a block is done. */
export interface Sha256Picture {
  block: number;
  round: number;
  words: number[];
  hash?: number[];
}

export type Sha256StepTrace = Trace<{ message: string }, Sha256Picture, Sha256Event>;

export function sha256StepTrace(message: string, trace: Sha256Trace): Sha256StepTrace {
  const blockCount = trace.blocks.length;
  const total = blockCount * 64;
  const steps = trace.blocks.flatMap((block, b) =>
    block.rounds.map((round, r): TraceStep<Sha256Picture, Sha256Event> => {
      const blockDone = r === 63;
      const allDone = blockDone && b === blockCount - 1;
      // The same sentence the page shows under the rounds.
      const what = `The new a is T1 + T2 = ${hex(round.after[0])} and the new e is d + T1 = ${hex(round.after[4])}.`;
      const end = blockDone
        ? allDone
          ? ' Last round done. Adding a to h to the hash so far gives the digest.'
          : ' Block done. a to h are added to the hash so far, and the next block starts from this.'
        : '';
      return {
        index: b * 64 + r + 1,
        event: { type: 'round', block: b + 1, round: r + 1 },
        change: { block: b + 1, round: r + 1, words: round.after, ...(blockDone ? { hash: block.hashAfter } : {}) },
        counters: { rounds: b * 64 + r + 1, blocks: blockDone ? b + 1 : b },
        explain: {
          what,
          why: `This round mixes in message word W${r} = ${hex(round.w)} and round constant K${r} = ${hex(round.k)}.`,
          next: allDone ? undefined : blockDone ? `Block ${b + 2} starts from the new hash.` : `Round ${r + 2} mixes in W${r + 1}.`,
        },
        a11y: `Block ${b + 1}, round ${r + 1} of 64: ${what.charAt(0).toLowerCase() + what.slice(1)} The other six words each move one place to the right.${end}`,
        phase: `Block ${b + 1} of ${blockCount}`,
      };
    }),
  );
  const bytes = trace.padded.messageLength;
  return {
    id: 'sha-256',
    version: 1,
    input: { message },
    initial: { block: 1, round: 0, words: trace.blocks[0].hashBefore },
    steps,
    result: {
      summary: `After ${total} rounds, the SHA-256 digest of the ${bytes === 0 ? 'empty' : bytes === 1 ? '1-byte' : bytes + '-byte'} message is ${trace.digest}.`,
      stats: { rounds: total, blocks: blockCount },
    },
  };
}
