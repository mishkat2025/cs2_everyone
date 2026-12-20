// Wraps every cipher's steps (strip, Playfair, grid and permutation views) in the shared trace shape (engine/trace.ts). Nothing is
// recomputed: the cipher's own `run` stays the only place where its steps are made.

import type { Trace, TraceStep } from '../engine/trace';
import type {
  GridStep,
  GridTrace,
  Mode,
  PermStep,
  PermutationTrace,
  PlayfairStep,
  PlayfairTrace,
  StripStep,
  StripTrace,
  Trace as CipherTrace,
} from './types';

export type LetterEvent = { type: 'letter'; from: string; to: string };

/** The picture is the output written so far. */
export type LetterTrace = Trace<{ mode: Mode }, { out: string }, LetterEvent>;

export function letterTrace(id: string, trace: StripTrace, mode: Mode): LetterTrace {
  const total = trace.steps.length;
  const steps = trace.steps.map((step: StripStep, i): TraceStep<{ out: string }, LetterEvent> => ({
    index: i + 1,
    event: { type: 'letter', from: step.inChar, to: step.outChar },
    change: { out: step.out },
    counters: { letters: i + 1 },
    explain: { what: `${step.inChar} becomes ${step.outChar}.`, why: trace.showNumbers ? step.calc : undefined },
    a11y:
      `Letter ${i + 1} of ${total}: ${step.inChar} becomes ${step.outChar}.` +
      (trace.showNumbers ? ` ${step.calc}.` : '') +
      ` The ${mode === 'encrypt' ? 'ciphertext' : 'plaintext'} so far is ${step.out}.`,
  }));
  return {
    id,
    version: 1,
    input: { mode },
    initial: { out: '' },
    steps,
    result: {
      summary: total === 0 ? 'There are no letters to work on.' : `The ${mode === 'encrypt' ? 'ciphertext' : 'plaintext'} is ${trace.output}.`,
      stats: { letters: total },
    },
  };
}

/* ---------- every cipher view ---------- */

const outName = (mode: Mode) => (mode === 'encrypt' ? 'ciphertext' : 'plaintext');
const resultSummary = (mode: Mode, output: string, total: number) =>
  total === 0 ? 'There are no letters to work on.' : `The ${outName(mode)} is ${output}.`;

/**
 * The letter-by-letter view, as letterTrace makes it, plus the key used for each letter (for ciphers whose key
 * changes from letter to letter), the lookup sentence for the table cipher, and what comes next.
 */
export function stripTrace(id: string, trace: StripTrace, mode: Mode): LetterTrace {
  const base = letterTrace(id, trace, mode);
  const total = trace.steps.length;
  const steps = base.steps.map((step, i) => {
    const own = trace.steps[i];
    const following = trace.steps[i + 1];
    const keySentence =
      trace.keyStream !== 'none' && own.keyNum !== undefined
        ? own.keyChar
          ? ` The key for this letter is ${own.keyChar}, which is ${own.keyNum}.`
          : ` The key for this letter is ${own.keyNum}.`
        : '';
    // The table cipher has no arithmetic, so its sentence is the lookup itself.
    const lookup = trace.showNumbers ? '' : ` ${own.calc[0].toUpperCase()}${own.calc.slice(1)}.`;
    const next = following
      ? `Next comes the letter ${following.inChar}` +
        (trace.keyStream !== 'none' && following.keyChar ? `, with the key ${following.keyChar}.` : '.')
      : 'That was the last letter.';
    return {
      ...step,
      explain: {
        what: step.explain.what,
        // The sum ends with a full stop here, so the key sentence after it reads as its own sentence.
        why: ((trace.showNumbers ? `${own.calc}.` : '') + keySentence + lookup).trim() || undefined,
        next,
      },
      a11y:
        `Letter ${i + 1} of ${total}: ${own.inChar} becomes ${own.outChar}.` +
        (trace.showNumbers ? ` ${own.calc}.` : lookup) +
        keySentence +
        ` The ${outName(mode)} so far is ${own.out}.`,
    };
  });
  return { ...base, steps };
}

export type PlayfairEvent = { type: 'pair'; rule: PlayfairStep['rule']; from: string; to: string };

/** The picture of each step is the step itself: the pair, its corners in the square, and the output so far. */
export type PairTrace = Trace<{ mode: Mode }, PlayfairStep | null, PlayfairEvent>;

/** Same wording as the rule panel on the page (views/PlayfairView.tsx). */
function playfairRule(rule: PlayfairStep['rule'], mode: Mode) {
  const encrypting = mode === 'encrypt';
  if (rule === 'row') {
    return encrypting
      ? 'Both letters are in the same row, so each is replaced by the letter to its right, going back to the start of the row at the end.'
      : 'Both letters are in the same row, so each is replaced by the letter to its left, going to the end of the row from the start.';
  }
  if (rule === 'column') {
    return encrypting
      ? 'Both letters are in the same column, so each is replaced by the letter below it, going back to the top from the bottom.'
      : 'Both letters are in the same column, so each is replaced by the letter above it, going to the bottom from the top.';
  }
  return 'The letters are in different rows and columns, so they are two corners of a rectangle. Each letter is replaced by the other corner in its own row.';
}

export function playfairTrace(id: string, trace: PlayfairTrace, mode: Mode): PairTrace {
  const total = trace.steps.length;
  const tally = { row: 0, column: 0, rectangle: 0 };
  const steps = trace.steps.map((step, i): TraceStep<PlayfairStep, PlayfairEvent> => {
    tally[step.rule] += 1;
    const why = playfairRule(step.rule, mode);
    const following = trace.steps[i + 1];
    return {
      index: i + 1,
      event: { type: 'pair', rule: step.rule, from: step.input, to: step.result },
      change: step,
      counters: { pairs: i + 1, sameRow: tally.row, sameColumn: tally.column, rectangle: tally.rectangle },
      explain: {
        what: `The pair ${step.input} becomes ${step.result}.`,
        why,
        next: following ? `Next comes the pair ${following.input}.` : 'That was the last pair.',
      },
      a11y: `Pair ${i + 1} of ${total}: ${step.input} becomes ${step.result}. ${why} The ${outName(mode)} so far is ${step.out}.`,
    };
  });
  const last = steps.at(-1)?.counters ?? { pairs: 0, sameRow: 0, sameColumn: 0, rectangle: 0 };
  return {
    id,
    version: 1,
    input: { mode },
    initial: null,
    steps,
    result: {
      summary:
        resultSummary(mode, trace.output, total) +
        (mode === 'decrypt' && total > 0 ? ' Any bogus letters added during encryption are still in it.' : ''),
      stats: last,
    },
  };
}

export type GridEvent = { type: 'write' | 'read'; r: number; c: number; ch: string };

/** The picture of each step is the step itself: the cell, its letter, and the output read so far. */
export type TableTrace = Trace<{ mode: Mode }, GridStep | null, GridEvent>;

export function gridTrace(id: string, trace: GridTrace, mode: Mode): TableTrace {
  const total = trace.steps.length;
  // Same wording as the step note on the page (views/GridView.tsx).
  const place = (r: number, c: number) =>
    `${(trace.rowLabels?.[r] ?? `Row ${r + 1}`).toLowerCase()}, column ${trace.columnLabels?.[c] ?? c + 1}`;
  const what = (step: GridStep) =>
    step.phase === 'write' ? `Write ${step.ch} at ${place(step.r, step.c)}.` : `Read ${step.ch} from ${place(step.r, step.c)}.`;
  let written = 0;
  let read = 0;
  const steps = trace.steps.map((step, i): TraceStep<GridStep, GridEvent> => {
    if (step.phase === 'write') written += 1;
    else read += 1;
    const following = trace.steps[i + 1];
    const why = step.phase === 'write' ? trace.writeCaption : trace.readCaption;
    const next = !following
      ? 'That was the last step.'
      : following.phase !== step.phase
        ? `Every letter is in. Next, start reading: ${trace.readCaption[0].toLowerCase()}${trace.readCaption.slice(1)}`
        : `Next: ${what(following)[0].toLowerCase()}${what(following).slice(1)}`;
    return {
      index: i + 1,
      event: { type: step.phase, r: step.r, c: step.c, ch: step.ch },
      change: step,
      counters: { written, read },
      explain: { what: what(step), why, next },
      phase: step.phase,
      a11y:
        `Step ${i + 1} of ${total}: ${what(step)[0].toLowerCase()}${what(step).slice(1)}` +
        (step.phase === 'read' ? ` The ${outName(mode)} so far is ${step.out}.` : ''),
    };
  });
  return {
    id,
    version: 1,
    input: { mode },
    initial: null,
    steps,
    result: { summary: resultSummary(mode, trace.output, total), stats: steps.at(-1)?.counters ?? { written: 0, read: 0 } },
  };
}

export type PermEvent = { type: 'move'; block: number; from: number; to: number; ch: string };

/** The picture of each step is the step itself: the block, the two positions, the letter, and the output so far. */
export type ShuffleTrace = Trace<{ mode: Mode }, PermStep | null, PermEvent>;

export function permutationTrace(id: string, trace: PermutationTrace, mode: Mode): ShuffleTrace {
  const total = trace.steps.length;
  const keyName = mode === 'encrypt' ? 'encryption key' : 'decryption key';
  const lastBlock = trace.blocks.length - 1;
  const steps = trace.steps.map((step, i): TraceStep<PermStep, PermEvent> => {
    const following = trace.steps[i + 1];
    // Filler letters sit at the end of the last block, and only encryption adds them.
    const filler = trace.padding > 0 && step.block === lastBlock && step.from >= trace.size - trace.padding;
    const what = `Position ${step.to + 1} of block ${step.block + 1} takes ${step.ch}, the letter from position ${step.from + 1}.`;
    const why =
      `Number ${step.to + 1} of the ${keyName} is ${step.from + 1}.` +
      (filler ? ' This letter is a bogus z, added to fill the last block.' : '');
    return {
      index: i + 1,
      event: { type: 'move', block: step.block, from: step.from, to: step.to, ch: step.ch },
      change: step,
      counters: { letters: i + 1, blocks: step.block + 1 },
      explain: {
        what,
        why,
        next: !following
          ? 'That was the last letter.'
          : following.block !== step.block
            ? `This block is done. Next comes block ${following.block + 1}.`
            : `Next comes position ${following.to + 1}.`,
      },
      a11y: `Letter ${i + 1} of ${total}: ${what[0].toLowerCase()}${what.slice(1)} ${why} The ${outName(mode)} so far is ${step.out}.`,
    };
  });
  const filler = trace.padding === 1 ? ' It ends with 1 bogus z.' : trace.padding > 1 ? ` It ends with ${trace.padding} bogus z letters.` : '';
  return {
    id,
    version: 1,
    input: { mode },
    initial: null,
    steps,
    result: {
      summary: resultSummary(mode, trace.output, total) + (total > 0 ? filler : ''),
      stats: steps.at(-1)?.counters ?? { letters: 0, blocks: 0 },
    },
  };
}

/** The shared trace for any cipher's steps, whichever picture the cipher uses. */
export function cipherTrace(id: string, trace: CipherTrace, mode: Mode): Trace<{ mode: Mode }, unknown, unknown> {
  switch (trace.view) {
    case 'strip':
      return stripTrace(id, trace, mode);
    case 'playfair':
      return playfairTrace(id, trace, mode);
    case 'grid':
      return gridTrace(id, trace, mode);
    case 'permutation':
      return permutationTrace(id, trace, mode);
  }
}
