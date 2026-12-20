import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { runCoinChange } from '../../packs/dp/coinChange';
import { runEditDistance } from '../../packs/dp/editDistance';
import { fibValue, memoCalls, recursionCalls, runFib } from '../../packs/dp/fibonacci';
import { nameItems, runKnapsack } from '../../packs/dp/knapsack';
import { runLcs } from '../../packs/dp/lcs';
import { runLis } from '../../packs/dp/lis';
import { MAX_FRAMES } from '../index';
import { COINS, EDIT_WORDS, FIB_N, KNAPSACK, LCS_WORDS, LIS_VALUES, ids, kit, type CallsFrame, type CoinsFrame, type RunsFrame, type TableFrame } from './dp';

const last = <T,>(id: string) => kit.frames(id)!.at(-1) as T;
const greens = (heads: { text: string; tone: string }[]) => heads.filter((head) => head.tone === 'done').map((head) => head.text);

describe('the dynamic programming previews', () => {
  it('answers for the six topics and no others', () => {
    expect(ids).toHaveLength(6);
    expect(kit.frames('no-such-topic')).toBeUndefined();
    expect(kit.frames('constructor')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with only a few characters', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(html.replace(/<[^>]*>/g, '').length).toBeLessThanOrEqual(16);
    }
  });
});

describe('the previews come from the topics\' own steps', () => {
  it('fibonacci: the first call returns fib(4), and the memo leaves two calls unmade', () => {
    const frames = kit.frames('fibonacci') as CallsFrame[];
    expect(frames[0].nodes.filter((node) => node.made)).toHaveLength(1);
    const end = frames.at(-1)!;
    expect(end.answer).toBe(fibValue(FIB_N));
    expect(end.answer).toBe(runFib(FIB_N, 'memo').answer);
    expect(end.nodes).toHaveLength(recursionCalls(FIB_N));
    expect(end.nodes.filter((node) => node.made)).toHaveLength(memoCalls(FIB_N));
    // Every call that was made stands below its caller.
    for (const node of end.nodes) if (node.parent !== null) expect(node.y).toBeGreaterThan(end.nodes[node.parent].y);
  });

  it('longest common subsequence: the corner holds the length and the green letters spell the answer', () => {
    const trace = runLcs(...LCS_WORDS);
    const end = last<TableFrame>('longest-common-subsequence');
    expect(end.mark).toEqual({ row: LCS_WORDS[0].length, col: LCS_WORDS[1].length, text: String(trace.length) });
    expect(greens(end.top).join('')).toBe(trace.answer);
    expect(greens(end.side).join('')).toBe(trace.answer);
    expect(end.cells[end.mark!.row][end.mark!.col]).toBe('done');
    expect(end.cells.flat()).not.toContain('faint');
  });

  it('edit distance: the corner holds the distance and the kept letters are green', () => {
    const trace = runEditDistance(...EDIT_WORDS);
    const end = last<TableFrame>('edit-distance');
    expect(end.mark).toEqual({ row: EDIT_WORDS[0].length, col: EDIT_WORDS[1].length, text: String(trace.distance) });
    const kept = trace.edits.filter((edit) => edit.kind === 'keep').map((edit) => edit.from);
    expect(greens(end.side)).toEqual(kept);
    expect(greens(end.top)).toEqual(kept);
    // Every other letter was replaced, deleted or inserted: as many as the distance.
    const changed = trace.edits.filter((edit) => edit.kind !== 'keep');
    expect(changed).toHaveLength(trace.distance);
    expect([...end.side, ...end.top].filter((head) => head.tone === 'move')).toHaveLength(changed.reduce((n, edit) => n + (edit.from !== null ? 1 : 0) + (edit.to !== null ? 1 : 0), 0));
    // The walk back ends in the top-left corner.
    expect(end.cells[0][0]).toBe('done');
  });

  it('knapsack: the corner holds the best value and the green items are the ones in the bag', () => {
    const items = nameItems(KNAPSACK.weights, KNAPSACK.values);
    const trace = runKnapsack(items, KNAPSACK.capacity);
    const end = last<TableFrame>('knapsack');
    expect(end.mark).toEqual({ row: items.length, col: KNAPSACK.capacity, text: String(trace.best) });
    expect(greens(end.side)).toEqual(trace.chosen.map((k) => items[k].name));
    expect(end.cells).toHaveLength(items.length + 1);
    expect(end.cells[0]).toHaveLength(KNAPSACK.capacity + 1);
  });

  it('coin change: the row ends with the fewest coins for every amount, and the coins used are green', () => {
    const trace = runCoinChange(COINS.coins, COINS.amount);
    const frames = kit.frames('coin-change') as CoinsFrame[];
    expect(frames[0].cells.map((cell) => cell.text)).toEqual(['0', '', '', '', '', '', '']);
    const end = frames.at(-1)!;
    expect(end.cells.map((cell) => cell.text)).toEqual(trace.best.map(String));
    expect(end.cells.at(-1)!.text).toBe(String(trace.answer!.length));
    expect(end.coins.filter((coin) => coin.tone === 'done').map((coin) => coin.value)).toEqual([...new Set(trace.answer)]);
    // The walk back lands on the amounts left after each coin.
    const left = trace.answer!.reduce((amounts, coin) => [...amounts, amounts.at(-1)! - coin], [COINS.amount]);
    expect(end.cells.flatMap((cell, amount) => (cell.tone === 'done' ? [amount] : []))).toEqual([...left].sort((x, y) => x - y));
  });

  it('longest increasing subsequence: the numbers are the run lengths and the green bars are the answer', () => {
    const trace = runLis(LIS_VALUES);
    const frames = kit.frames('longest-increasing-subsequence') as RunsFrame[];
    expect(frames[0].bars.map((bar) => bar.value)).toEqual(LIS_VALUES);
    expect(frames[0].bars.every((bar) => bar.len === 1 && bar.tone === 'idle')).toBe(true);
    const end = frames.at(-1)!;
    expect(end.bars.map((bar) => bar.len)).toEqual(trace.len);
    expect(end.bars.flatMap((bar, k) => (bar.tone === 'done' ? [k] : []))).toEqual(trace.positions);
    expect(end.bars.filter((bar) => bar.tone === 'done').map((bar) => bar.value)).toEqual([3, 4, 5]);
  });
});
