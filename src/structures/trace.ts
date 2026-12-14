// Wraps a data structure's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed:
// the structure's own `run` stays the only place where its steps are made.

import type { Trace, TraceStep } from '../engine/trace';
import { opText, type Op, type Step, type Structure } from './types';

export type OpEvent = { type: 'operation'; operation: string; line: number; failed: boolean };

/** The picture is whatever the structure draws. Before the first step there is none: the page draws the empty structure. */
export type StructureTrace = Trace<{ ops: Op[] }, unknown, OpEvent>;

export function structureTrace(structure: Structure, ops: Op[], steps: Step<unknown>[]): StructureTrace {
  let failures = 0;
  const traceSteps = steps.map((step, i): TraceStep<unknown, OpEvent> => {
    if (step.error) failures++;
    const operation = opText(ops[step.op]);
    // A result such as "search 60: found" already starts with the operation, which the sentence has said.
    const result = step.result?.startsWith(operation + ': ') ? step.result.slice(operation.length + 2) : step.result;
    return {
      index: i + 1,
      event: { type: 'operation', operation, line: step.line, failed: !!step.error },
      change: step.state,
      // An operation counts once its first step has been shown.
      counters: { operations: step.op + 1, failures },
      explain: { what: step.note },
      a11y: `${operation}: ${step.note}` + (result ? ` Result: ${result}.` : ''),
      phase: operation,
    };
  });
  const last = traceSteps[traceSteps.length - 1];
  return {
    id: structure.id,
    version: 1,
    input: { ops },
    initial: undefined,
    steps: traceSteps,
    result: {
      summary: `${ops.length} ${ops.length === 1 ? 'operation' : 'operations'} carried out in ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}.`,
      stats: { operations: last?.counters.operations ?? 0, failures },
    },
  };
}
