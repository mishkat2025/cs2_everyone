// The simplest recursion: factorial, and the sum of a list. Each call that
// cannot answer straight away makes a smaller call and waits for it. The
// trace records every call (a frame pushed on the way down) and every return
// (a frame popped on the way up, carrying its answer).

export type RecursionMode = 'factorial' | 'sum';

export const MAX_FACTORIAL = 10;
export const MAX_SUM_ITEMS = 8;

/** One call of the run. Row k is the call made k levels deep. */
export interface CallRow {
  /** How the call is written, for example "factorial(4)" or "sum_from(a, 2)". */
  name: string;
  /** What it works out before it can return, for example "4 × factorial(3)". */
  waitsFor: string;
  /** How the answer is put together once the call below has returned, for example "4 × 6". */
  combine: (below: number) => string;
  base: boolean;
}

export type RecursionKind = 'call' | 'return';

export interface RecursionStep {
  kind: RecursionKind;
  note: string;
  line: number;
  /** How many calls are on the stack after this step. The top one is running. */
  depth: number;
  /** The value each call returned, once it has returned, or null. */
  returned: (number | null)[];
  calls: number;
}

export interface RecursionTrace {
  mode: RecursionMode;
  rows: CallRow[];
  steps: RecursionStep[];
  answer: number;
  /** The list being added up (sum only). */
  list: number[];
}

export const recursionPseudocode: Record<RecursionMode, string[]> = {
  factorial: ['factorial(n):', '  if n <= 1: return 1', '  return n * factorial(n - 1)'],
  sum: ['sum_from(a, i):', '  if i == length of a: return 0', '  return a[i] + sum_from(a, i + 1)'],
};

/** Builds the rows of the run: one call for each level, ending at the base case. */
function rowsFor(mode: RecursionMode, n: number, list: number[]): CallRow[] {
  if (mode === 'factorial') {
    const rows: CallRow[] = [];
    for (let k = n; ; k--) {
      const base = k <= 1;
      rows.push({ name: `factorial(${k})`, waitsFor: base ? `${k} ≤ 1, so 1` : `${k} × factorial(${k - 1})`, combine: (below) => `${k} × ${below}`, base });
      if (base) return rows;
    }
  }
  return Array.from({ length: list.length + 1 }, (_, i) => {
    const base = i === list.length;
    return {
      name: `sum_from(a, ${i})`,
      waitsFor: base ? `i is ${i}, the length, so 0` : `a[${i}] + sum_from(a, ${i + 1})`,
      combine: (below: number) => `${list[i]} + ${below < 0 ? `(${below})` : below}`,
      base,
    };
  });
}

/** Runs factorial(n) or sum_from(list, 0) and records every call and return. */
export function runRecursion(mode: RecursionMode, n: number, list: number[] = []): RecursionTrace {
  const rows = rowsFor(mode, n, list);
  const steps: RecursionStep[] = [];
  const returned: (number | null)[] = rows.map(() => null);
  let calls = 0;

  const snap = (kind: RecursionKind, line: number, depth: number, note: string) => steps.push({ kind, line, depth, note, returned: [...returned], calls });

  // Going down: one call per row.
  rows.forEach((row, k) => {
    calls++;
    if (k === 0) {
      snap(
        'call',
        0,
        1,
        mode === 'factorial'
          ? `Call ${row.name}. A new frame goes on the call stack to hold its n, which is ${n}.`
          : `Call ${row.name} to add up the whole list [${list.join(', ')}]. A new frame goes on the call stack to hold its i, which is 0.`,
      );
    } else {
      const above = rows[k - 1];
      const why =
        mode === 'factorial'
          ? `${n - k + 1} is more than 1, so ${above.name} is not the base case. It needs ${row.name} first`
          : `i is ${k - 1}, not the length ${list.length}, so ${above.name} is not the base case. It needs ${row.name} first`;
      snap('call', 2, k + 1, `${why}, so it waits while ${row.name} starts on top of the stack.`);
    }
  });

  // Coming back up: the base case answers, then each waiting call finishes in turn.
  let value = 0;
  for (let k = rows.length - 1; k >= 0; k--) {
    const row = rows[k];
    if (row.base) {
      value = mode === 'factorial' ? 1 : 0;
      returned[k] = value;
      const first = k === 0 ? ' It was the first call, so that is the answer.' : '';
      snap(
        'return',
        1,
        k,
        mode === 'factorial'
          ? `${row.name} is the base case: ${n === 0 ? '0' : '1'} is 1 or less, so it returns 1 straight away without another call. Its frame comes off the stack.${first}`
          : `${row.name} is the base case: i has reached the end of the list, so there is nothing left to add and it returns 0. Its frame comes off the stack.${first}`,
      );
    } else {
      const below = value;
      value = mode === 'factorial' ? (n - k) * below : list[k] + below;
      returned[k] = value;
      const done = k === 0 ? ` The stack is empty again, and the answer is ${value}.` : '';
      snap('return', 2, k, `${row.name} gets ${below} back from ${rows[k + 1].name}, works out ${row.combine(below)} = ${value} and returns it.${done}`);
    }
  }

  return { mode, rows, steps, answer: value, list };
}
