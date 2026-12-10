// A* search on a small grid, in full detail. Every square seen gets
// g (the cost of the best route to it found so far), h (a guess of the cost
// left to the goal) and f = g + h. The open list holds the squares waiting to
// be looked at, and the one with the lowest f comes out next. With h = 0 for
// every square, A* turns into Dijkstra's algorithm.
//
// The grid is small (at most 12 by 8), so each step keeps a full copy of the
// numbers, which keeps the page simple.

import { type GridMap, WALL, cellName, manhattan, neighbours, plural } from './grid';

export type Heuristic = 'manhattan' | 'zero';

export const astarPseudocode = [
  'a_star(grid, start, goal):',
  '  g[start] ← 0, open ← [start], closed ← {}',
  '  while open is not empty:',
  '    u ← the square in open with the lowest f (then lowest h)',
  '    move u from open to closed',
  '    if u is goal: follow parent back to start, stop',
  '    for each open neighbour v of u that is not closed:',
  '      if v is not in open, or g[u] + 1 < g[v]:',
  '        g[v] ← g[u] + 1, f[v] ← g[v] + h(v), parent[v] ← u',
  '        if v is not in open: add v to open',
  '  return "no path"',
];

export interface AStarStep {
  line: number;
  note: string;
  /** The square taken out of the open list most recently, or -1. */
  current: number;
  /** The neighbour being looked at in this step, or -1. */
  focus: number;
  /** -1 for squares not seen yet. */
  g: number[];
  parent: number[];
  /** The open list in the order squares were added. */
  open: number[];
  closed: number[];
  /** On the last step, if the goal was reached. */
  path?: number[];
}

export interface AStarTrace {
  steps: AStarStep[];
  /** The guess for every square. */
  h: number[];
  path: number[];
  /** Squares in the order they were closed. */
  order: number[];
  error?: string;
}

export const MAX_COLS = 12;
export const MAX_ROWS = 8;

/** The open list sorted the way A* takes from it: lowest f, then lowest h, then the one added first. */
export function openByF(open: number[], g: number[], h: number[]): number[] {
  return open
    .map((cell, index) => ({ cell, index }))
    .sort((a, b) => g[a.cell] + h[a.cell] - (g[b.cell] + h[b.cell]) || h[a.cell] - h[b.cell] || a.index - b.index)
    .map((entry) => entry.cell);
}

export function runAStar(map: GridMap, heuristic: Heuristic): AStarTrace {
  const { cols, rows, terrain, start, goal } = map;
  const n = cols * rows;
  const h = Array.from({ length: n }, (_, cell) => (heuristic === 'manhattan' ? manhattan(cell, goal, cols) : 0));
  if (cols > MAX_COLS || rows > MAX_ROWS) {
    return { steps: [], h, path: [], order: [], error: `This page shows grids up to ${MAX_COLS} by ${MAX_ROWS} squares.` };
  }
  if (terrain[start] === WALL || terrain[goal] === WALL) {
    return { steps: [], h, path: [], order: [], error: 'The start and the goal must be on open squares.' };
  }

  const g = new Array<number>(n).fill(-1);
  const parent = new Array<number>(n).fill(-1);
  const isClosed = new Array<boolean>(n).fill(false);
  const open = [start];
  const closed: number[] = [];
  g[start] = 0;
  const steps: AStarStep[] = [];
  const name = (cell: number) => cellName(cell, cols);
  let current = -1;
  const record = (line: number, note: string, focus = -1, path?: number[]) =>
    steps.push({ line, note, current, focus, g: g.slice(), parent: parent.slice(), open: open.slice(), closed: closed.slice(), path });

  while (open.length > 0) {
    // Take the lowest f, then the lowest h; on a full tie, the square that has waited longest.
    let best = 0;
    for (let i = 1; i < open.length; i++) {
      const a = open[i];
      const b = open[best];
      if (g[a] + h[a] < g[b] + h[b] || (g[a] + h[a] === g[b] + h[b] && h[a] < h[b])) best = i;
    }
    const u = open.splice(best, 1)[0];
    current = u;
    isClosed[u] = true;
    closed.push(u);
    const f = g[u] + h[u];
    // Squares left in the open list with the same f: say why u won.
    const ties = open.filter((v) => g[v] + h[v] === f);
    const sameH = ties.filter((v) => h[v] === h[u]).length;
    const tieNote =
      ties.length === 0
        ? ''
        : sameH === 0
          ? ` ${plural(ties.length, 'other square has', 'other squares have')} the same f, but ${name(u)} has the lowest h: it looks closest to the goal.`
          : ` ${plural(sameH, 'other square ties', 'other squares tie')} with it on ${heuristic === 'manhattan' ? 'both f and h' : 'f'}; ${name(u)} was added to the open list first.`;

    if (u === goal) {
      const path: number[] = [];
      for (let at = goal; at !== -1; at = parent[at]) path.unshift(at);
      record(
        5,
        `Took the goal ${name(u)} out of the open list, with f = ${g[u]} + ${h[u]} = ${f}. Following the parents back gives the cheapest path: ${plural(
          path.length - 1,
          'move',
        )}, found after closing ${plural(closed.length, 'square')}.`,
        -1,
        path,
      );
      return { steps, h, path, order: closed };
    }

    record(
      3,
      `Took ${name(u)}, the lowest f in the open list: f = g + h = ${g[u]} + ${h[u]} = ${f}.${tieNote} It moves to the closed list: its route is final.`,
    );

    for (const v of neighbours(u, cols, rows)) {
      if (terrain[v] === WALL || isClosed[v]) continue;
      const newG = g[u] + 1;
      const fv = `${newG} + ${h[v]} = ${newG + h[v]}`;
      if (g[v] === -1) {
        g[v] = newG;
        parent[v] = u;
        open.push(v);
        record(9, `${name(v)} is new. Through ${name(u)}: g = ${g[u]} + 1 = ${newG}, h = ${h[v]}, f = ${fv}. Added to the open list with ${name(u)} as its parent.`, v);
      } else if (newG < g[v]) {
        const old = g[v];
        g[v] = newG;
        parent[v] = u;
        record(
          8,
          `${name(v)} is already open with g = ${old}, but through ${name(u)} it costs only ${newG}. A better route: g becomes ${newG}, f = ${fv}, and its parent becomes ${name(u)}.`,
          v,
        );
      } else {
        record(7, `${name(v)} is already open with g = ${g[v]}. Through ${name(u)} it would cost ${newG}, which is no better, so it stays as it is.`, v);
      }
    }
  }

  current = -1;
  record(10, `The open list is empty and the goal ${name(goal)} was never taken out: walls cut it off. There is no path.`);
  return { steps, h, path: [], order: closed };
}
