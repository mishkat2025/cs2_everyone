// Fibonacci numbers worked out three ways: plain recursion, recursion with a
// memo, and a table filled from the bottom up. Each way returns its steps.
// The two recursive ways are drawn on the same tree of calls, so the memo's
// savings show up as branches that are never visited.

export type FibMethod = 'recursion' | 'memo' | 'table';

/** The largest n the page accepts: fib(7) already makes 41 calls, which is as many as the tree can show. */
export const MAX_FIB = 7;

/** One call in the full tree of calls that plain recursion makes. */
export interface CallNode {
  id: number;
  n: number;
  parent: number | null;
  depth: number;
  /** Across position: leaves are 0, 1, 2 ... and a parent sits midway between its two children. */
  x: number;
  children: number[];
}

/**
 * How a call looks in a step. Not called (yet), waiting for the calls it
 * made, the one running now, finished for the first time, finished again
 * (wasted work), or answered from the memo.
 */
export type CallStatus = 'ghost' | 'waiting' | 'current' | 'done' | 'repeat' | 'hit';

export interface FibStep {
  note: string;
  line: number;
  /** Tree methods: the status of every call in the full tree. Empty for the table. */
  status: CallStatus[];
  /** Tree methods: the value each finished call returned, or null. */
  returned: (number | null)[];
  /** How many times fib(k) has been called so far, for k = 0 ... n. */
  callsFor: number[];
  /** The memo or the table: one cell per k, null until it is stored. */
  cells: (number | null)[];
  /** The cell written in this step (yellow), the cells read (blue) and the answer once it is known (green). */
  cellCurrent: number[];
  cellReads: number[];
  cellDone: number[];
  calls: number;
  additions: number;
  hits: number;
}

export interface FibTrace {
  n: number;
  method: FibMethod;
  answer: number;
  tree: CallNode[];
  /** How many leaves the full tree has: its width. */
  leaves: number;
  steps: FibStep[];
}

export const fibValue = (n: number): number => {
  let [a, b] = [0, 1];
  for (let i = 0; i < n; i++) [a, b] = [b, a + b];
  return a;
};

/** Calls that plain recursion makes for fib(n): 2 fib(n + 1) - 1. */
export const recursionCalls = (n: number) => 2 * fibValue(n + 1) - 1;
/** Calls that the memo version makes, counting the ones answered from the memo: 2n - 1 (and 1 for n = 0). */
export const memoCalls = (n: number) => (n === 0 ? 1 : 2 * n - 1);
/** Additions the table needs: one for each of table[2] ... table[n]. */
export const tableAdditions = (n: number) => Math.max(0, n - 1);

/** The full tree of calls fib(n) makes without a memo, laid out for drawing. */
export function callTree(n: number): { nodes: CallNode[]; leaves: number } {
  const nodes: CallNode[] = [];
  let leaves = 0;
  const build = (k: number, parent: number | null, depth: number): number => {
    const id = nodes.length;
    nodes.push({ id, n: k, parent, depth, x: 0, children: [] });
    if (k < 2) {
      nodes[id].x = leaves++;
    } else {
      const left = build(k - 1, id, depth + 1);
      const right = build(k - 2, id, depth + 1);
      nodes[id].children = [left, right];
      nodes[id].x = (nodes[left].x + nodes[right].x) / 2;
    }
    return id;
  };
  build(n, null, 0);
  return { nodes, leaves };
}

const ordinal = (k: number) => (k === 2 ? 'second' : k === 3 ? 'third' : `${k}th`);

export const fibPseudocode: Record<FibMethod, string[]> = {
  recursion: ['fib(n):', '  if n < 2: return n', '  return fib(n - 1) + fib(n - 2)'],
  memo: [
    'fib(n):',
    '  if n is in memo: return memo[n]',
    '  if n < 2: result = n',
    '  else: result = fib(n - 1) + fib(n - 2)',
    '  memo[n] = result',
    '  return result',
  ],
  table: ['table[0] = 0;  table[1] = 1', 'for i from 2 to n:', '  table[i] = table[i - 1] + table[i - 2]', 'return table[n]'],
};

/** Works out fib(n) the chosen way and records every step. */
export function runFib(n: number, method: FibMethod): FibTrace {
  const { nodes, leaves } = callTree(n);
  const steps: FibStep[] = [];
  const status: CallStatus[] = nodes.map(() => 'ghost');
  const returned: (number | null)[] = nodes.map(() => null);
  const callsFor = Array<number>(n + 1).fill(0);
  const cells: (number | null)[] = Array<number | null>(n + 1).fill(null);
  let calls = 0;
  let additions = 0;
  let hits = 0;

  const snap = (note: string, line: number, cellCurrent: number[] = [], cellReads: number[] = [], cellDone: number[] = []) => {
    steps.push({
      note,
      line,
      status: method === 'table' ? [] : [...status],
      returned: method === 'table' ? [] : [...returned],
      callsFor: [...callsFor],
      cells: [...cells],
      cellCurrent,
      cellReads,
      cellDone,
      calls,
      additions,
      hits,
    });
  };

  if (method === 'recursion') {
    const visit = (id: number): number => {
      const k = nodes[id].n;
      calls++;
      callsFor[k]++;
      const again = callsFor[k] > 1;
      const already = again ? ` fib(${k}) has now been called ${callsFor[k]} times.` : '';
      status[id] = 'current';
      if (k < 2) {
        returned[id] = k;
        snap(`Call fib(${k}). It is a base case, so it returns ${k} straight away.${already}`, 1);
        status[id] = again ? 'repeat' : 'done';
        return k;
      }
      snap(`Call fib(${k}). It is not a base case, so it must call fib(${k - 1}) and then fib(${k - 2}).${already}`, 2);
      status[id] = 'waiting';
      const a = visit(nodes[id].children[0]);
      const b = visit(nodes[id].children[1]);
      additions++;
      status[id] = 'current';
      returned[id] = a + b;
      let note = `Back in fib(${k}): fib(${k - 1}) + fib(${k - 2}) = ${a} + ${b} = ${a + b}.`;
      if (again) note += ` That is the ${ordinal(callsFor[k])} time fib(${k}) has been worked out from scratch.`;
      if (id === 0) {
        // The last step: say how much of the work was repeated.
        const worst = callsFor.reduce((best, count, value) => (value >= 2 && count > callsFor[best] ? value : best), Math.min(2, n));
        note += ` Done: ${calls} calls in all`;
        note += n >= 3 ? `, and fib(${worst}) alone was worked out ${callsFor[worst]} times.` : '.';
      }
      snap(note, 2);
      status[id] = again ? 'repeat' : 'done';
      return a + b;
    };
    visit(0);
  } else if (method === 'memo') {
    const visit = (id: number): number => {
      const k = nodes[id].n;
      calls++;
      callsFor[k]++;
      const stored = cells[k];
      if (stored !== null) {
        hits++;
        status[id] = 'hit';
        returned[id] = stored;
        const skipped = k >= 2 ? ` The calls below it in the faint tree are never made.` : '';
        snap(`Call fib(${k}). It is already in the memo, so it returns memo[${k}] = ${stored} at once and calls nothing.${skipped}`, 1, [], [k]);
        return stored;
      }
      status[id] = 'current';
      if (k < 2) {
        cells[k] = k;
        returned[id] = k;
        snap(`Call fib(${k}). It is not in the memo yet. It is a base case, so the result is ${k}: store memo[${k}] = ${k}.`, 4, [k]);
        status[id] = 'done';
        return k;
      }
      snap(`Call fib(${k}). It is not in the memo and not a base case, so it calls fib(${k - 1}) and then fib(${k - 2}).`, 3);
      status[id] = 'waiting';
      const a = visit(nodes[id].children[0]);
      const b = visit(nodes[id].children[1]);
      additions++;
      cells[k] = a + b;
      returned[id] = a + b;
      status[id] = 'current';
      let note = `Back in fib(${k}): ${a} + ${b} = ${a + b}. Store memo[${k}] = ${a + b}, so any later call for fib(${k}) is answered at once.`;
      if (id === 0) note += ` Done: ${calls} calls in all, ${hits} of them answered from the memo.`;
      snap(note, 4, [k]);
      status[id] = 'done';
      return a + b;
    };
    visit(0);
  } else {
    cells[0] = 0;
    if (n >= 1) cells[1] = 1;
    snap(
      n >= 1
        ? 'Start the table with the two values we know: table[0] = 0 and table[1] = 1.'
        : 'Start the table with the value we know: table[0] = 0.',
      0,
      n >= 1 ? [0, 1] : [0],
    );
    for (let i = 2; i <= n; i++) {
      const [a, b] = [cells[i - 1]!, cells[i - 2]!];
      cells[i] = a + b;
      additions++;
      snap(`table[${i}] = table[${i - 1}] + table[${i - 2}] = ${a} + ${b} = ${a + b}. Both values were already in the table, so nothing is worked out twice.`, 2, [i], [i - 1, i - 2]);
    }
    snap(
      `The answer is table[${n}] = ${cells[n]}. It took ${additions} addition${additions === 1 ? '' : 's'} and no calls at all.`,
      3,
      [],
      [],
      [n],
    );
  }

  return { n, method, answer: fibValue(n), tree: nodes, leaves, steps };
}
