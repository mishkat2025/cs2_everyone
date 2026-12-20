// Wraps the block cipher pages' steps in the shared trace shape (engine/trace.ts). Nothing is recomputed:
// sdes.run, aes.run and modes.runChain stay the only places where the steps are made, and every sentence here
// is the step's own title and note.

import type { Trace, TraceStep } from '../../engine/trace';
import type { AesStepKind, AesTrace } from './aes';
import { hexOf, type Bytes } from './bytes';
import type { ChainStepKind, ChainTrace, ModeId } from './modes';
import { text, type Detail, type SdesTrace, type StepId } from './sdes';

/**
 * A step's title and note as a sentence, plus the title of the step after it. `extra` is added to the text version
 * only, for what the picture shows that the note does not say.
 */
function words<S extends { title: string; note: string }>(steps: S[], i: number, extra = '') {
  const step = steps[i];
  const after = steps[i + 1];
  // The text version has no picture, so a note's pointer to the picture is left out of it.
  const note = step.note.replace(/ Follow a wire to see where each bit goes\./, '');
  return {
    explain: { what: `${step.title}.`, why: step.note, next: after ? `${after.title}.` : undefined },
    a11y: `${step.title}. ${note}${extra}`,
  };
}

/* ---------- Simplified DES ---------- */

/** The picture of an S-DES step is its close-up, named by the step. */
export type SdesPicture = { id: StepId; detail: Detail };
export type SdesEvent = { type: StepId; part: SdesTrace['steps'][number]['part'] };

export function sdesTrace(trace: SdesTrace): Trace<{ mode: SdesTrace['mode']; key: string; block: string }, SdesPicture | null, SdesEvent> {
  let roundKeys = 0;
  let rounds = 0;
  const steps = trace.steps.map((step, i): TraceStep<SdesPicture | null, SdesEvent> => {
    if (step.id === 'k1' || step.id === 'k2') roundKeys++;
    if (step.id === 'mix1' || step.id === 'mix2') rounds++;
    return {
      index: i + 1,
      event: { type: step.id, part: step.part },
      change: { id: step.id, detail: step.detail },
      counters: { roundKeys, rounds },
      phase: step.part,
      ...words(trace.steps, i),
    };
  });
  const outName = trace.mode === 'encrypt' ? 'ciphertext' : 'plaintext';
  return {
    id: 's-des',
    version: 1,
    input: { mode: trace.mode, key: text(trace.key), block: text(trace.input) },
    initial: null,
    steps,
    result: {
      summary: `With the key ${text(trace.key)}, the ${trace.mode === 'encrypt' ? 'plaintext' : 'ciphertext'} ${text(trace.input)} becomes the ${outName} ${text(trace.output)}.`,
      stats: { roundKeys, rounds },
    },
  };
}

/* ---------- AES ---------- */

/**
 * The picture of an AES step: which stage it is (the key expansion close-ups differ only by that), how many key
 * words are known, and the state after the step.
 */
export type AesPicture = { kind: AesStepKind; words: number; state: Bytes };
export type AesEvent = { type: AesStepKind; round: number };

export function aesTrace(trace: AesTrace): Trace<{ key: string; plaintext: string }, AesPicture | null, AesEvent> {
  let rounds = 0;
  // The key expansion comes first; the state is only filled from the 'load' step on.
  const firstStateStep = trace.steps.findIndex((step) => step.kind === 'load');
  const steps = trace.steps.map((step, i): TraceStep<AesPicture | null, AesEvent> => {
    if (step.kind === 'add' && step.round > 0) rounds++;
    const isKeyStep = i < firstStateStep;
    // The picture shows the whole state, which the notes give only in part (the output note already has it).
    const state = !isKeyStep && step.kind !== 'output' ? ` The state is now ${hexOf(step.after)}.` : '';
    return {
      index: i + 1,
      event: { type: step.kind, round: step.round },
      change: { kind: step.kind, words: step.words, state: step.after },
      counters: { keyWords: step.words, rounds },
      phase: isKeyStep ? 'key' : `round ${step.round}`,
      ...words(trace.steps, i, state),
    };
  });
  return {
    id: 'aes',
    version: 1,
    input: { key: hexOf(trace.key), plaintext: hexOf(trace.input) },
    // Before the first step nothing is known yet.
    initial: null,
    steps,
    result: {
      summary: `With the key ${hexOf(trace.key)}, the plaintext ${hexOf(trace.input)} becomes the ciphertext ${hexOf(trace.output)}.`,
      stats: { keyWords: steps.at(-1)?.counters.keyWords ?? 0, rounds },
    },
  };
}

/* ---------- Block cipher modes ---------- */

/** The chain picture is drawn from the step number, so a step's own picture data is which block and what kind. */
export type ChainPicture = { kind: ChainStepKind; block: number };
export type ChainEvent = { type: ChainStepKind; block: number };

export function chainTrace(trace: ChainTrace): Trace<{ mode: ModeId; message: string }, ChainPicture | null, ChainEvent> {
  // A block counts as encrypted once its ciphertext is written: after AES in ECB and CBC, after the XOR in CTR.
  const finishing: ChainStepKind = trace.mode === 'ctr' ? 'xor' : 'encrypt';
  let blocks = 0;
  const steps = trace.steps.map((step, i): TraceStep<ChainPicture | null, ChainEvent> => {
    if (step.kind === finishing) blocks++;
    return {
      index: i + 1,
      event: { type: step.kind, block: step.block },
      change: { kind: step.kind, block: step.block },
      counters: { blocks },
      phase: step.block >= 0 ? `block ${step.block + 1}` : step.kind,
      ...words(trace.steps, i),
    };
  });
  return {
    id: 'block-modes',
    version: 1,
    input: { mode: trace.mode, message: hexOf(trace.message) },
    initial: null,
    steps,
    result: {
      summary: `In ${trace.mode.toUpperCase()} mode the ${trace.message.length}-byte message becomes ${trace.cipher.length} ciphertext ${trace.cipher.length === 1 ? 'block' : 'blocks'}: ${hexOf(trace.cipher.flat())}.`,
      stats: { blocks },
    },
  };
}
