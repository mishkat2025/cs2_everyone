// Wraps a letter-by-letter cipher's steps in the shared trace shape (engine/trace.ts). Nothing is
// recomputed: the cipher's own `run` stays the only place where its steps are made.

import type { Trace, TraceStep } from '../engine/trace';
import type { Mode, StripStep, StripTrace } from './types';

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
