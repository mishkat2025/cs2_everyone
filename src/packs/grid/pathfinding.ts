// Five searches on a grid, written as one: a frontier of squares waiting to be
// looked at, and a rule for which square comes out next. A queue gives
// breadth-first search, a stack depth-first, the lowest cost so far Dijkstra,
// the smallest guess of the distance left greedy best-first, and the lowest
// sum of the two A*.
//
// The trace is kept small, because the grid can have 500 squares: each step
// only lists what changed, and stateAt() replays the steps to draw any one.

import { type GridMap, WALL, cellName, costOf, listWords, manhattan, neighbours, plural } from './grid';

export type SearchKind = 'bfs' | 'dfs' | 'dijkstra' | 'greedy' | 'astar';

export const SEARCHES: { id: SearchKind; label: string; short: string }[] = [
  { id: 'bfs', label: 'Breadth-first search', short: 'BFS' },
  { id: 'dfs', label: 'Depth-first search', short: 'DFS' },
  { id: 'dijkstra', label: "Dijkstra's algorithm", short: 'Dijkstra' },
  { id: 'greedy', label: 'Greedy best-first search', short: 'Greedy' },
  { id: 'astar', label: 'A* search', short: 'A*' },
];

/** The searches that keep track of cost and will switch to a cheaper way into a square. */
export const isWeighted = (kind: SearchKind) => kind === 'dijkstra' || kind === 'greedy' || kind === 'astar';

/** Which square leaves the frontier next, as line 3 of the pseudocode says it. */
const TAKE_RULE: Record<SearchKind, string> = {
  bfs: 'u ← the oldest square in frontier (a queue)',
  dfs: 'u ← the newest square in frontier (a stack)',
  dijkstra: 'u ← the square in frontier with the lowest g',
  greedy: 'u ← the square in frontier with the lowest h',
  astar: 'u ← the square in frontier with the lowest f = g + h',
};

export function searchPseudocode(kind: SearchKind): string[] {
  return [
    'search(grid, start, goal):',
    '  frontier ← [start], g[start] ← 0',
    '  while frontier is not empty:',
    `    ${TAKE_RULE[kind]}`,
    '    mark u as visited',
    '    if u is goal: follow came_from back to start, stop',
    '    for each open neighbour v of u that is not visited:',
    '      if v is new, or (weighted and g[u] + cost(v) < g[v]):',
    '        g[v] ← g[u] + cost(v), came_from[v] ← u',
    '        if v is not in frontier: add v to frontier',
    '  return "no path"',
  ];
}

export interface SearchStep {
  line: number;
  note: string;
  /** The square taken out of the frontier in this step, or -1. */
  cell: number;
  /** Squares put into the frontier in this step. */
  added: number[];
  /** Squares already in the frontier that were given a cheaper way in. */
  updated: number[];
  /** Totals after this step. */
  visited: number;
  frontier: number;
  /** On the last step, if the goal was reached: the path from start to goal. */
  path?: number[];
}

export interface SearchTrace {
  steps: SearchStep[];
  /** The path from start to goal, or empty if there is none. */
  path: number[];
  /** What the path costs: 1 for each open square entered, more for mud. */
  cost: number;
  /** The squares in the order they were taken out of the frontier. */
  order: number[];
  error?: string;
}

/** Ties go to the square that has been in the frontier longest. */
function pick(frontier: number[], kind: SearchKind, g: number[], goal: number, cols: number): number {
  if (kind === 'bfs') return 0;
  if (kind === 'dfs') return frontier.length - 1;
  let best = 0;
  let bestKey = Infinity;
  frontier.forEach((v, i) => {
    const h = manhattan(v, goal, cols);
    // A* compares f first and then h, so among equal f it prefers squares nearer the goal.
    const key = kind === 'dijkstra' ? g[v] : kind === 'greedy' ? h : (g[v] + h) * 1000 + h;
    if (key < bestKey) {
      bestKey = key;
      best = i;
    }
  });
  return best;
}

function whyTaken(kind: SearchKind, g: number, h: number, name: string): string {
  switch (kind) {
    case 'bfs':
      return `Took ${name} from the front of the queue: of the squares waiting, it went in first.`;
    case 'dfs':
      return `Took ${name}, the newest square on the stack, so the search keeps going deeper.`;
    case 'dijkstra':
      return `Took ${name}, the frontier square with the lowest cost so far, g = ${g}.`;
    case 'greedy':
      return `Took ${name}, the frontier square that looks closest to the goal, h = ${h}.`;
    case 'astar':
      return `Took ${name}, the frontier square with the lowest f = g + h = ${g} + ${h} = ${g + h}.`;
  }
}

export function runSearch(map: GridMap, kind: SearchKind): SearchTrace {
  const { cols, rows, terrain, start, goal } = map;
  const n = cols * rows;
  if (terrain[start] === WALL || terrain[goal] === WALL) {
    return { steps: [], path: [], cost: 0, order: [], error: 'The start and the goal must be on open squares.' };
  }
  const g = new Array<number>(n).fill(-1); // -1: not seen yet
  const cameFrom = new Array<number>(n).fill(-1);
  const visited = new Array<boolean>(n).fill(false);
  const frontier = [start];
  g[start] = 0;
  const order: number[] = [];
  const steps: SearchStep[] = [];
  const name = (cell: number) => cellName(cell, cols);
  const weighted = isWeighted(kind);

  while (frontier.length > 0) {
    const u = frontier.splice(pick(frontier, kind, g, goal, cols), 1)[0];
    visited[u] = true;
    order.push(u);
    const taken = whyTaken(kind, g[u], manhattan(u, goal, cols), name(u));

    if (u === goal) {
      const path: number[] = [];
      for (let at = goal; at !== -1; at = cameFrom[at]) path.unshift(at);
      const shortest = kind === 'bfs' || kind === 'dijkstra' || kind === 'astar';
      steps.push({
        line: 5,
        note: `${taken} It is the goal, so the search stops. Following the remembered ways back gives a path of ${plural(path.length - 1, 'move')} that costs ${g[goal]}.${
          shortest ? '' : ' It is not always the cheapest path.'
        }`,
        cell: u,
        added: [],
        updated: [],
        visited: order.length,
        frontier: frontier.length,
        path,
      });
      return { steps, path, cost: g[goal], order };
    }

    const added: number[] = [];
    const updated: number[] = [];
    for (const v of neighbours(u, cols, rows)) {
      if (terrain[v] === WALL || visited[v]) continue;
      const newG = g[u] + costOf(terrain[v]);
      const seen = g[v] !== -1;
      if (!seen || (weighted && newG < g[v])) {
        g[v] = newG;
        cameFrom[v] = u;
        if (!seen) {
          frontier.push(v);
          added.push(v);
        } else updated.push(v);
      }
    }

    const parts = [taken];
    if (added.length > 0) parts.push(`Added ${listWords(added.map(name))} to the frontier.`);
    if (updated.length > 0) parts.push(`Found a cheaper way into ${listWords(updated.map(name))}, already waiting.`);
    if (added.length === 0 && updated.length === 0) parts.push('Every open square next to it has been seen already, so nothing new is added.');
    steps.push({ line: 3, note: parts.join(' '), cell: u, added, updated, visited: order.length, frontier: frontier.length });
  }

  steps.push({
    line: 10,
    note: `The frontier is empty and the goal ${name(goal)} was never reached: walls cut it off. There is no path.`,
    cell: -1,
    added: [],
    updated: [],
    visited: order.length,
    frontier: 0,
  });
  return { steps, path: [], cost: 0, order };
}

/** What a square looks like at one moment of the search. */
export const UNSEEN = 0;
export const FRONTIER = 1;
export const VISITED = 2;
export const PATH = 3;

export interface SearchState {
  /** One of UNSEEN, FRONTIER, VISITED or PATH for every square. */
  marks: Uint8Array;
  /** The square being worked on, or -1. */
  current: number;
  /** Squares whose way in changed in this step. */
  changed: Set<number>;
}

/** Replays the first `step` steps to find what every square looks like. */
export function stateAt(map: GridMap, steps: SearchStep[], step: number): SearchState {
  const marks = new Uint8Array(map.cols * map.rows);
  marks[map.start] = FRONTIER;
  for (let i = 0; i < step && i < steps.length; i++) {
    const s = steps[i];
    if (s.cell >= 0) marks[s.cell] = VISITED;
    for (const v of s.added) marks[v] = FRONTIER;
    if (s.path) for (const v of s.path) marks[v] = PATH;
  }
  const last = step > 0 ? steps[step - 1] : undefined;
  return {
    marks,
    current: last?.cell ?? -1,
    changed: new Set(last ? [...last.added, ...last.updated] : []),
  };
}
