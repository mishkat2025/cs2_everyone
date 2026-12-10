// The 0/1 knapsack problem: a bag that holds a limited weight, and items with
// a weight and a value. Each item is taken whole or left behind. The table
// holds the best value for the first i items and a bag of capacity c; it is
// filled row by row, then walked back up to read out the items taken.

import { copyGrid, emptyGrid, type Cell, type Grid, type Link, type TableStep } from './table';

export const MAX_ITEMS = 6;
export const MAX_WEIGHT = 12;
export const MAX_ITEM_VALUE = 99;
export const MAX_CAPACITY = 12;

export interface Item {
  name: string;
  weight: number;
  value: number;
}

export interface KnapsackStep extends TableStep {
  /** The item being looked at: row i of the table is item i (1-based). */
  row?: number;
  /** Arrows from the cells read to the cell being worked out, or along the walk back. */
  links: Link[];
  /** Items put in the bag by the walk back so far (0-based indexes into the items). */
  chosen: number[];
}

export interface KnapsackTrace {
  items: Item[];
  capacity: number;
  table: number[][];
  /** Whether each cell's best value takes its row's item. */
  took: boolean[][];
  best: number;
  /** The items in the best bag, 0-based, in item order. */
  chosen: number[];
  steps: KnapsackStep[];
}

export const knapsackPseudocode = [
  'best[0][c] = 0 for every capacity c',
  'for i from 1 to n:',
  '  for c from 0 to W:',
  '    best[i][c] = best[i-1][c]                 (skip item i)',
  '    if w[i] <= c and v[i] + best[i-1][c - w[i]] > best[i][c]:',
  '      best[i][c] = v[i] + best[i-1][c - w[i]]  (take item i)',
  'c = W',
  'for i from n down to 1: if best[i][c] != best[i-1][c]: take item i; c = c - w[i]',
  'return best[n][W]',
];

/** Gives items the names A, B, C ... */
export const nameItems = (weights: number[], values: number[]): Item[] =>
  weights.map((weight, i) => ({ name: String.fromCharCode(65 + i), weight, value: values[i] }));

/** Fills the table for these items and capacity and walks it back, recording every step. */
export function runKnapsack(items: Item[], capacity: number): KnapsackTrace {
  const n = items.length;
  const W = capacity;
  const grid: Grid = emptyGrid(n + 1, W + 1);
  const took = Array.from({ length: n + 1 }, () => Array<boolean>(W + 1).fill(false));
  const steps: KnapsackStep[] = [];
  const best = (i: number, c: number) => grid[i][c]!;

  for (let c = 0; c <= W; c++) grid[0][c] = 0;
  steps.push({
    note: 'Row 0 stands for having no items to choose from yet, so the best value is 0 whatever the capacity.',
    line: 0,
    table: copyGrid(grid),
    current: Array.from({ length: W + 1 }, (_, c): Cell => [0, c]),
    reads: [],
    path: [],
    links: [],
    chosen: [],
  });

  for (let i = 1; i <= n; i++) {
    const { name, weight: w, value: v } = items[i - 1];
    for (let c = 0; c <= W; c++) {
      const skip = best(i - 1, c);
      if (w > c) {
        grid[i][c] = skip;
        steps.push({
          note: `Item ${name} weighs ${w}, more than capacity ${c}, so it cannot go in. Copy the best without it from the cell above: ${skip}.`,
          line: 3,
          table: copyGrid(grid),
          current: [[i, c]],
          reads: [[i - 1, c]],
          path: [],
          links: [],
          chosen: [],
          row: i,
        });
        continue;
      }
      const rest = best(i - 1, c - w);
      const take = v + rest;
      took[i][c] = take > skip;
      grid[i][c] = Math.max(skip, take);
      const verdict = take > skip ? `Taking is better: ${take}.` : take === skip ? `Both give ${skip}, so skip it.` : `Skipping is better: ${skip}.`;
      steps.push({
        note:
          `Item ${name} (weight ${w}, value ${v}) at capacity ${c}. Skip it: ${skip}, from above. ` +
          `Take it: ${v} + the best for the ${c - w} left over without it, ${rest}, makes ${take}. ${verdict}`,
        line: take > skip ? 5 : 3,
        table: copyGrid(grid),
        current: [[i, c]],
        reads: [
          [i - 1, c],
          [i - 1, c - w],
        ],
        path: [],
        links: [{ from: [i - 1, c - w], to: [i, c], tone: 'read' }],
        chosen: [],
        row: i,
      });
    }
  }

  // The walk back up from the bottom-right corner.
  const table = grid.map((row) => row.map((value) => value!));
  let c = W;
  const path: Cell[] = [[n, W]];
  const chosen: number[] = [];
  steps.push({
    note: `The table is full. The best value for a bag of capacity ${W} with all ${n} item${n === 1 ? '' : 's'} is ${table[n][W]}, in the bottom-right corner. Walk back up to see which items give it.`,
    line: 6,
    table: copyGrid(grid),
    current: [[n, W]],
    reads: [],
    path: [],
    links: [],
    chosen: [],
  });
  for (let i = n; i >= 1; i--) {
    const { name, weight: w } = items[i - 1];
    const at: Cell = [i, c];
    let note: string;
    let links: Link[] = [];
    if (table[i][c] !== table[i - 1][c]) {
      chosen.unshift(i - 1);
      note = `${table[i][c]} is more than the ${table[i - 1][c]} just above, so item ${name} was taken. Put it in the bag and move up a row, to capacity ${c} − ${w} = ${c - w}.`;
      links = [{ from: [i, c], to: [i - 1, c - w], tone: 'path' }];
      c -= w;
    } else {
      note = `${table[i][c]} is the same as just above, so item ${name} was not needed. Leave it out and move up a row.`;
    }
    path.push([i - 1, c]);
    steps.push({ note, line: 7, table: copyGrid(grid), current: [at], reads: [], path: [...path], links, chosen: [...chosen], row: i });
  }

  const weight = chosen.reduce((sum, k) => sum + items[k].weight, 0);
  steps.push({
    note:
      chosen.length === 0
        ? `Back at row 0 with nothing taken: no item fits in a bag of capacity ${W}, so the best value is 0.`
        : `Back at row 0. The bag holds ${list(chosen.map((k) => items[k].name))}: weight ${weight} of ${W}, value ${table[n][W]}. No other choice of items that fits is worth more.`,
    line: 8,
    table: copyGrid(grid),
    current: [],
    reads: [],
    path: [...path],
    links: [],
    chosen: [...chosen],
  });

  return { items, capacity, table, took, best: table[n][W], chosen, steps };
}

/** The greedy shortcut for comparison: take items in order of value per unit of weight while they fit. */
export function greedyByRatio(items: Item[], capacity: number): number[] {
  const order = items.map((_, k) => k).sort((x, y) => items[y].value / items[y].weight - items[x].value / items[x].weight || x - y);
  const chosen: number[] = [];
  let room = capacity;
  for (const k of order) {
    if (items[k].weight <= room) {
      chosen.push(k);
      room -= items[k].weight;
    }
  }
  return chosen.sort((x, y) => x - y);
}

/** "A", "A and B", "A, B and C". */
export const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
