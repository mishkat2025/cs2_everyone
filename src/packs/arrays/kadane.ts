// Kadane's algorithm: the largest sum of any run of neighbouring values.
// One pass, remembering the best run that ends at the current position.

import type { Sources } from '../../dsa/code';
import { show } from './parse';

export interface KadaneStep {
  /** The position being looked at. */
  i: number;
  /** What the step did: set up, started a new run, extended the run, compared with the best, or finished. */
  kind: 'first' | 'restart' | 'extend' | 'best' | 'keep' | 'done';
  /** The run that ends at i: where it starts and what it adds up to. */
  runStart: number;
  current: number;
  /** The best run found so far. */
  bestStart: number;
  bestEnd: number;
  best: number;
  /** For a restart: the run that was just dropped, as [start, end]. */
  dropped?: [number, number];
  /** The sum of the best run ending at each position worked out so far. */
  ending: number[];
  note: string;
  line: number;
}

export interface KadaneTrace {
  values: number[];
  best: number;
  bestStart: number;
  bestEnd: number;
  steps: KadaneStep[];
}

export const kadanePseudocode = [
  'current ← a[0],  best ← a[0]',
  'for i from 1 to n − 1:',
  '  if current < 0: current ← a[i]',
  '  else: current ← current + a[i]',
  '  if current > best: best ← current',
  'return best',
];

export const kadaneSources: Sources = {
  python: `
def max_run_sum(a):
    current = best = a[0]  @@0
    for i in range(1, len(a)):  @@1
        if current < 0:  @@2
            current = a[i]  # the old run only drags the sum down  @@2
        else:  @@3
            current += a[i]  # the old run helps, so keep it  @@3
        if current > best:  @@4
            best = current  @@4
    return best  @@5`,
  java: `
static int maxRunSum(int[] a) {
    int current = a[0], best = a[0];  @@0
    for (int i = 1; i < a.length; i++) {  @@1
        if (current < 0) {  @@2
            current = a[i];  // the old run only drags the sum down  @@2
        } else {  @@3
            current += a[i];  // the old run helps, so keep it  @@3
        }
        if (current > best) best = current;  @@4
    }
    return best;  @@5
}`,
  cpp: `
int maxRunSum(const vector<int>& a) {
    int current = a[0], best = a[0];  @@0
    for (int i = 1; i < (int)a.size(); i++) {  @@1
        if (current < 0) {  @@2
            current = a[i];  // the old run only drags the sum down  @@2
        } else {  @@3
            current += a[i];  // the old run helps, so keep it  @@3
        }
        if (current > best) best = current;  @@4
    }
    return best;  @@5
}`,
  c: `
int max_run_sum(const int a[], int n) {
    int current = a[0], best = a[0];  @@0
    for (int i = 1; i < n; i++) {  @@1
        if (current < 0) {  @@2
            current = a[i];  // the old run only drags the sum down  @@2
        } else {  @@3
            current += a[i];  // the old run helps, so keep it  @@3
        }
        if (current > best) best = current;  @@4
    }
    return best;  @@5
}`,
};

const span = (start: number, end: number) => (start === end ? `position ${start}` : `positions ${start} to ${end}`);

/** Runs Kadane's algorithm on at least one value and records every decision. */
export function runKadane(values: number[]): KadaneTrace {
  const a = [...values];
  const steps: KadaneStep[] = [];
  if (a.length === 0) return { values: a, best: 0, bestStart: 0, bestEnd: -1, steps };

  let current = a[0];
  let runStart = 0;
  let best = a[0];
  let bestStart = 0;
  let bestEnd = 0;
  const ending = [a[0]];
  const snap = (step: Pick<KadaneStep, 'i' | 'kind' | 'note' | 'line' | 'dropped'>) =>
    steps.push({ ...step, runStart, current, bestStart, bestEnd, best, ending: [...ending] });

  snap({
    i: 0,
    kind: 'first',
    line: 0,
    note: `Start with the first value. The run is just ${show(a[0])}, and it is also the best run seen so far.`,
  });

  for (let i = 1; i < a.length; i++) {
    if (current < 0) {
      // A run with a negative sum makes anything after it smaller. Drop it.
      const dropped: [number, number] = [runStart, i - 1];
      const old = current;
      current = a[i];
      runStart = i;
      ending.push(current);
      snap({
        i,
        kind: 'restart',
        dropped,
        line: 2,
        note: `The run so far adds up to ${show(old)}, which is below zero. Keeping it would only make the sum smaller, so drop it and start a new run at ${show(a[i])}.`,
      });
    } else {
      const old = current;
      current += a[i];
      ending.push(current);
      snap({
        i,
        kind: 'extend',
        line: 3,
        note: `The run so far adds up to ${show(old)}, which is not below zero, so it helps. Extend it with ${show(a[i])}: ${show(old)} + ${a[i] < 0 ? `(${show(a[i])})` : show(a[i])} = ${show(current)}.`,
      });
    }

    if (current > best) {
      const old = best;
      best = current;
      bestStart = runStart;
      bestEnd = i;
      snap({ i, kind: 'best', line: 4, note: `${show(current)} beats the best so far, ${show(old)}. The best run is now ${span(bestStart, bestEnd)}.` });
    } else {
      snap({ i, kind: 'keep', line: 4, note: `${show(current)} does not beat the best so far, ${show(best)}. The best run stays at ${span(bestStart, bestEnd)}.` });
    }
  }

  snap({
    i: a.length - 1,
    kind: 'done',
    line: 5,
    note: `Every value has been looked at once. The largest sum of any run is ${show(best)}, from ${span(bestStart, bestEnd)}.`,
  });
  return { values: a, best, bestStart, bestEnd, steps };
}
