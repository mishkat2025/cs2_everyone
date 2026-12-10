// A Fenwick tree (binary indexed tree). Positions run from 1 to n, and
// tree[i] holds the sum of the last (i & −i) values up to position i. A prefix
// sum hops down by clearing the lowest 1 bit of i; adding to a value hops up
// by adding it. Both take O(log n) hops. No React here.

import { show, type Command } from './input';
import type { LabStep, LabTrace } from './LabPage';
import type { Tone } from './parts';

/** The lowest 1 bit of i: 6 = 0110 gives 2 = 0010. */
export const lowbit = (i: number) => i & -i;

export interface Jump {
  from: number;
  to: number;
  /** Down for a prefix sum (i − low), up for an add (i + low). */
  dir: 'down' | 'up';
}

export interface FenState {
  /** a[1] ... a[n], stored from index 0. */
  values: number[];
  /** tree[1] ... tree[n], stored from index 1; index 0 is unused. Undefined before the build has written it. */
  tree: (number | undefined)[];
  cells: Tone[];
  bars: Tone[];
  /** The index the loop is at, if any. */
  at?: number;
  jumps: Jump[];
  /** The running sum of the prefix loop, and the range being asked about. */
  sum?: number;
  range?: { l: number; r: number };
  /** Hops made by the current operation. */
  hops: number;
}

export const fenwickPseudocode = [
  'build(a):',
  '  tree ← a copy of a (positions 1 to n)',
  '  for i from 1 to n:',
  '    j ← i + (i & −i); if j ≤ n: tree[j] ← tree[j] + tree[i]',
  'prefix(i):',
  '  sum ← 0',
  '  while i > 0:',
  '    sum ← sum + tree[i]',
  '    i ← i − (i & −i)',
  '  return sum',
  'range(l, r):',
  '  return prefix(r) − prefix(l − 1)',
  'add(i, v):',
  '  while i ≤ n:',
  '    tree[i] ← tree[i] + v',
  '    i ← i + (i & −i)',
];

export const MAX_FENWICK_VALUES = 16;

/** How many binary digits the positions need. */
export const bitsFor = (n: number) => Math.floor(Math.log2(n)) + 1;

/** Builds a Fenwick tree over the values and carries out the commands, recording every step. */
export function runFenwick(input: number[], commands: Command[]): LabTrace<FenState> {
  const n = input.length;
  const bits = bitsFor(n);
  const bin = (i: number) => i.toString(2).padStart(bits, '0');
  const a = [...input];
  const tree: (number | undefined)[] = Array(n + 1).fill(undefined);
  const steps: LabStep<FenState>[] = [];
  let op = -1;
  let cells: Tone[] = a.map(() => 'waiting');
  let bars: Tone[] = Array(n + 1).fill('idle');
  let at: number | undefined;
  let jumps: Jump[] = [];
  let sum: number | undefined;
  let range: { l: number; r: number } | undefined;
  let hops = 0;

  const picture = (): FenState => ({ values: [...a], tree: [...tree], cells: [...cells], bars: [...bars], at, jumps: jumps.map((j) => ({ ...j })), sum, range, hops });
  const snap = (line: number, note: string, extra: { result?: string } = {}) => steps.push({ op, line, note, ...extra, state: picture() });
  const start = picture();
  const covers = (i: number) => (lowbit(i) === 1 ? `a[${i}] alone` : `a[${i - lowbit(i) + 1}] to a[${i}]`);

  // The build: copy, then push each cell's total up to the next cell that covers it.
  for (let i = 1; i <= n; i++) tree[i] = a[i - 1];
  bars = bars.map(() => 'changed');
  snap(1, `Copy the array into the tree. Each tree[i] will end up holding the sum of the last (i & −i) values up to position i.`);
  for (let i = 1; i <= n; i++) {
    const j = i + lowbit(i);
    bars = Array(n + 1).fill('idle');
    at = i;
    bars[i] = 'look';
    if (j <= n) {
      tree[j] = tree[j]! + tree[i]!;
      bars[j] = 'changed';
      snap(
        3,
        `tree[${i}] is finished: it covers ${covers(i)}. Its parent is ${i} + (${i} & −${i}) = ${bin(i)} + ${bin(lowbit(i))} = ${bin(j)} = ${j}, so add ${show(tree[i]!)} to tree[${j}], which becomes ${show(tree[j]!)}.`,
      );
    } else {
      snap(3, `tree[${i}] is finished: it covers ${covers(i)}. ${i} + ${lowbit(i)} = ${j} is past the end, so it has no parent to pass its total to.`);
    }
  }
  bars = Array(n + 1).fill('idle');
  at = undefined;
  snap(0, `The tree is built in one pass, in O(n). Each bar shows the stretch of the array its cell adds up.`);

  /** The hops of prefix(i), adding each cell into the running sum. `tone` is green for a sum kept and red for one taken away. */
  const prefix = (from: number, tone: Tone, line: number, what: string) => {
    let i = from;
    let s = 0;
    let made = 0;
    sum = 0;
    snap(5, `${what}: prefix(${from}) is the sum of a[1] to a[${from}]. Start with sum = 0 at i = ${from} = ${bin(from)}.`);
    while (i > 0) {
      at = i;
      s += tree[i]!;
      sum = s;
      bars[i] = tone;
      for (let k = i - lowbit(i) + 1; k <= i; k++) cells[k - 1] = tone;
      snap(7, `Add tree[${i}] = ${show(tree[i]!)}, which covers ${covers(i)}. The sum is now ${show(s)}.`);
      const next = i - lowbit(i);
      jumps.push({ from: i, to: next, dir: 'down' });
      hops++;
      made++;
      snap(
        8,
        next > 0
          ? `Clear the lowest 1 bit: ${bin(i)} − ${bin(lowbit(i))} = ${bin(next)}, so jump to i = ${next}. ${next + 1 === i ? `Position ${i} is` : `Positions ${next + 1} to ${i} are`} already in the sum.`
          : `Clear the lowest 1 bit: ${bin(i)} − ${bin(lowbit(i))} = ${bin(0)}. i is 0, so the loop ends.`,
      );
      i = next;
    }
    at = undefined;
    snap(line, `prefix(${from}) = ${show(s)}, found from ${made} tree cell${made === 1 ? '' : 's'} instead of ${from} array value${from === 1 ? '' : 's'}.`);
    return s;
  };

  commands.forEach((command, index) => {
    op = index;
    cells = a.map(() => 'waiting');
    bars = Array(n + 1).fill('idle');
    jumps = [];
    sum = undefined;
    range = undefined;
    at = undefined;
    hops = 0;

    if (command.name === 'prefix') {
      const [i] = command.args;
      range = { l: 1, r: i };
      const s = prefix(i, 'done', 9, 'Prefix sum');
      steps[steps.length - 1].result = `prefix ${i} returns ${show(s)}`;
    } else if (command.name === 'range') {
      const [l, r] = command.args;
      range = { l, r };
      snap(11, `The sum of a[${l}] to a[${r}] is everything up to ${r}, minus everything up to ${l - 1}.`);
      const whole = prefix(r, 'done', 11, 'First part');
      let cut = 0;
      if (l > 1) {
        const before = whole;
        cut = prefix(l - 1, 'changed', 11, 'Second part, to take away');
        sum = before - cut;
      } else {
        sum = whole;
      }
      for (let k = l; k <= r; k++) cells[k - 1] = 'done';
      at = undefined;
      snap(
        11,
        l > 1
          ? `prefix(${r}) − prefix(${l - 1}) = ${show(whole)} − ${cut < 0 ? `(${show(cut)})` : show(cut)} = ${show(whole - cut)}. That is the sum of a[${l}] to a[${r}].`
          : `l is 1, so nothing is taken away: the answer is prefix(${r}) = ${show(whole)}.`,
        { result: `range ${l} ${r} returns ${show(whole - cut)}` },
      );
    } else {
      const [i0, v] = command.args;
      a[i0 - 1] += v;
      cells[i0 - 1] = 'changed';
      let i = i0;
      snap(12, `Add ${show(v)} to a[${i0}], which is now ${show(a[i0 - 1])}. Every tree cell whose stretch holds position ${i0} must change too.`);
      while (i <= n) {
        at = i;
        tree[i] = tree[i]! + v;
        bars[i] = 'changed';
        snap(14, `tree[${i}] covers ${covers(i)}, which includes position ${i0}. Add ${show(v)}: it becomes ${show(tree[i]!)}.`);
        const next = i + lowbit(i);
        jumps.push({ from: i, to: next, dir: 'up' });
        hops++;
        snap(
          15,
          `Add the lowest 1 bit: ${bin(i)} + ${bin(lowbit(i))} = ${next.toString(2).padStart(bits, '0')}, so i = ${next}.${next > n ? ` That is past n = ${n}, so the loop ends.` : ''}`,
        );
        i = next;
      }
      at = undefined;
      const changed = jumps.length;
      snap(13, `Done: ${changed} tree cell${changed === 1 ? '' : 's'} changed. No other cell covers position ${i0}.`, { result: `add ${i0} ${show(v)}: done` });
    }
  });

  return { start, steps };
}
