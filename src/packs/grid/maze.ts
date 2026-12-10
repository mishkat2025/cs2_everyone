// Carving a perfect maze (exactly one route between any two cells), then
// solving it. A maze of w by h cells is drawn as a grid of 2w + 1 by 2h + 1
// squares: cell (r, c) is the square at (2r + 1, 2c + 1), and the squares
// between cells are walls until the carving knocks them down.
//
// Two ways to carve: the recursive backtracker, a depth-first walk that keeps
// a stack of the cells it came through, and randomised Prim, which grows the
// maze from a frontier of cells next to it. Both use a seeded random number
// generator, so a seed always gives the same maze.

import { listWords, plural, seededPick } from './grid';

export type MazeMethod = 'backtracker' | 'prim';

/** What a square of the maze picture is at one moment. */
export const ROCK = 0; // wall, or a wall between cells that is still standing
export const UNCARVED = 1; // a cell the carving has not reached
export const CARVED = 2; // part of the maze
export const WAITING = 3; // on the backtracker's stack, or in Prim's frontier
export const SEEN = 4; // reached by the solver
export const ROUTE = 5; // on the solved route
export type MazeMark = 0 | 1 | 2 | 3 | 4 | 5;

export const backtrackerPseudocode = [
  'backtracker(maze):',
  '  mark the start cell visited, push it on the stack',
  '  while the stack is not empty:',
  '    current ← the cell on top of the stack',
  '    if current has unvisited neighbours:',
  '      next ← one of them, chosen at random',
  '      knock down the wall between current and next',
  '      mark next visited, push it on the stack',
  '    else:',
  '      pop current off the stack (back up)',
];

export const primPseudocode = [
  'prim(maze):',
  '  put the start cell in the maze, its neighbours in the frontier',
  '  while the frontier is not empty:',
  '    cell ← take a random cell out of the frontier',
  '    next ← a random neighbour of cell already in the maze',
  '    knock down the wall between cell and next',
  '    put cell in the maze',
  '    add its neighbours not yet seen to the frontier',
];

export interface MazeStep {
  /** Line of the carving pseudocode, or -1 while solving. */
  line: number;
  note: string;
  phase: 'carve' | 'solve';
  /** Squares that change in this step: [square, new mark]. */
  changes: [number, MazeMark][];
  /** The square of the cell being worked on, or -1. */
  current: number;
  /** The wall knocked down in this step, or -1. */
  knocked: number;
  /** Totals after this step. */
  carved: number;
  waiting: number;
  deadEnds: number;
}

export interface MazeTrace {
  /** Maze size in cells, and picture size in squares. */
  w: number;
  h: number;
  cols: number;
  rows: number;
  steps: MazeStep[];
  /** The finished maze: true where a square is open. */
  open: boolean[];
  /** The route from the top-left cell to the bottom-right cell, as squares. */
  route: number[];
  error?: string;
}

export const MIN_SIZE = 2;
export const MAX_W = 20;
export const MAX_H = 12;

/**
 * Neighbouring cells of cell (r, c), in the order up, right, down, left.
 * Each comes with the square of the wall between them.
 */
function cellNeighbours(cell: number, w: number, h: number): { cell: number; dir: number }[] {
  const r = Math.floor(cell / w);
  const c = cell % w;
  const out: { cell: number; dir: number }[] = [];
  if (r > 0) out.push({ cell: cell - w, dir: 0 });
  if (c < w - 1) out.push({ cell: cell + 1, dir: 1 });
  if (r < h - 1) out.push({ cell: cell + w, dir: 2 });
  if (c > 0) out.push({ cell: cell - 1, dir: 3 });
  return out;
}

export function runMaze(w: number, h: number, method: MazeMethod, seed: number, solve = true): MazeTrace {
  const cols = 2 * w + 1;
  const rows = 2 * h + 1;
  const base = { w, h, cols, rows };
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < MIN_SIZE || h < MIN_SIZE || w > MAX_W || h > MAX_H) {
    return {
      ...base,
      steps: [],
      open: [],
      route: [],
      error: `The maze can be from ${MIN_SIZE} to ${MAX_W} cells wide and ${MIN_SIZE} to ${MAX_H} cells high.`,
    };
  }
  if (!Number.isInteger(seed)) {
    return { ...base, steps: [], open: [], route: [], error: 'The seed must be a whole number, for example 7.' };
  }

  /** The square where a cell is drawn, and the square between two cells. */
  const square = (cell: number) => (2 * Math.floor(cell / w) + 1) * cols + 2 * (cell % w) + 1;
  const between = (a: number, b: number) => (square(a) + square(b)) / 2;
  const name = (cell: number) => `(${Math.floor(cell / w)}, ${cell % w})`;

  const pick = seededPick(seed);
  const steps: MazeStep[] = [];
  const open = new Array<boolean>(cols * rows).fill(false);
  const inMaze = new Array<boolean>(w * h).fill(false);
  let carved = 0;
  let deadEnds = 0;
  const push = (step: Omit<MazeStep, 'carved' | 'deadEnds' | 'phase'>) => steps.push({ ...step, phase: 'carve', carved, deadEnds });

  if (method === 'backtracker') {
    const stack = [0];
    inMaze[0] = true;
    open[square(0)] = true;
    carved = 1;
    push({
      line: 1,
      note: 'Start at the top-left cell (0, 0): mark it visited and push it on the stack.',
      changes: [[square(0), WAITING]],
      current: square(0),
      knocked: -1,
      waiting: 1,
    });
    while (stack.length > 0) {
      const current = stack[stack.length - 1];
      const choices = cellNeighbours(current, w, h).filter((nb) => !inMaze[nb.cell]);
      if (choices.length > 0) {
        const next = choices[pick(choices.length)].cell;
        const wall = between(current, next);
        inMaze[next] = true;
        open[wall] = true;
        open[square(next)] = true;
        stack.push(next);
        carved++;
        push({
          line: 6,
          note:
            choices.length === 1
              ? `${name(current)} has one unvisited neighbour, ${name(next)}: knocked down the wall to it and pushed it.`
              : `${name(current)} has ${choices.length} unvisited neighbours: ${listWords(choices.map((nb) => name(nb.cell)))}. Picked ${name(
                  next,
                )} at random, knocked down the wall to it and pushed it.`,
          changes: [
            [wall, WAITING],
            [square(next), WAITING],
          ],
          current: square(next),
          knocked: wall,
          waiting: stack.length,
        });
      } else {
        // Back up past every cell with nowhere left to go, in one step.
        const changes: [number, MazeMark][] = [];
        const popped: number[] = [];
        while (stack.length > 0) {
          const top = stack[stack.length - 1];
          if (cellNeighbours(top, w, h).some((nb) => !inMaze[nb.cell])) break;
          stack.pop();
          popped.push(top);
          changes.push([square(top), CARVED]);
          if (stack.length > 0) changes.push([between(top, stack[stack.length - 1]), CARVED]);
        }
        deadEnds++;
        const top = stack[stack.length - 1];
        push({
          line: 9,
          note:
            stack.length > 0
              ? `${name(current)} is a dead end: every neighbour is visited. Popped ${plural(popped.length, 'cell')} off the stack, backing up to ${name(
                  top,
                )}, which still has an unvisited neighbour.`
              : `${name(current)} is a dead end, and so is every cell on the stack. Popped all ${popped.length}: the stack is empty and every cell is part of the maze.`,
          changes,
          current: stack.length > 0 ? square(top) : -1,
          knocked: -1,
          waiting: stack.length,
        });
      }
    }
  } else {
    const frontier: number[] = [];
    const seen = new Array<boolean>(w * h).fill(false);
    inMaze[0] = true;
    seen[0] = true;
    open[square(0)] = true;
    carved = 1;
    const changes: [number, MazeMark][] = [[square(0), CARVED]];
    for (const nb of cellNeighbours(0, w, h)) {
      seen[nb.cell] = true;
      frontier.push(nb.cell);
      changes.push([square(nb.cell), WAITING]);
    }
    push({
      line: 1,
      note: `Start with the top-left cell (0, 0) in the maze. Its neighbours ${listWords(frontier.map(name))} form the frontier.`,
      changes,
      current: square(0),
      knocked: -1,
      waiting: frontier.length,
    });
    while (frontier.length > 0) {
      const cell = frontier.splice(pick(frontier.length), 1)[0];
      const joined = cellNeighbours(cell, w, h).filter((nb) => inMaze[nb.cell]);
      const next = joined[pick(joined.length)].cell;
      const wall = between(cell, next);
      inMaze[cell] = true;
      open[wall] = true;
      open[square(cell)] = true;
      carved++;
      const stepChanges: [number, MazeMark][] = [
        [wall, CARVED],
        [square(cell), CARVED],
      ];
      const added: number[] = [];
      for (const nb of cellNeighbours(cell, w, h)) {
        if (seen[nb.cell]) continue;
        seen[nb.cell] = true;
        frontier.push(nb.cell);
        added.push(nb.cell);
        stepChanges.push([square(nb.cell), WAITING]);
      }
      push({
        line: 5,
        note: `Took ${name(cell)} from the frontier at random. ${
          joined.length > 1 ? `Of its neighbours in the maze, ${listWords(joined.map((nb) => name(nb.cell)))}, picked ${name(next)}` : `Its one neighbour in the maze is ${name(next)}`
        }: knocked down the wall between them.${added.length > 0 ? ` Added ${listWords(added.map(name))} to the frontier.` : ''}`,
        changes: stepChanges,
        current: square(cell),
        knocked: wall,
        waiting: frontier.length,
      });
    }
  }

  // Solve: breadth-first search from the top-left cell, one ring of cells per step.
  const route: number[] = [];
  const goal = w * h - 1;
  const cameFrom = new Array<number>(w * h).fill(-1);
  const dist = new Array<number>(w * h).fill(-1);
  dist[0] = 0;
  let ring = [0];
  const solveStep = (note: string, changes: [number, MazeMark][], current: number) =>
    steps.push({ line: -1, note, phase: 'solve', changes, current, knocked: -1, carved, waiting: 0, deadEnds });
  if (solve) {
    // Dead ends in the finished maze: cells with exactly one open side. (The
    // backtracker's deadEnds counts the times it backed up, which can miss the
    // start cell, and Prim never backs up at all.)
    let leaves = 0;
    for (let cell = 0; cell < w * h; cell++) {
      if (cellNeighbours(cell, w, h).filter((nb) => open[between(cell, nb.cell)]).length === 1) leaves++;
    }
    solveStep(
      `The maze is finished: ${plural(carved, 'cell')}, ${plural(leaves, 'dead end')}. Now solve it with breadth-first search from the top-left cell (0, 0) to the bottom-right cell ${name(goal)}.`,
      [[square(0), SEEN]],
      square(0),
    );
  }
  let d = 0;
  while (ring.length > 0 && dist[goal] < 0) {
    const nextRing: number[] = [];
    const changes: [number, MazeMark][] = [];
    for (const cell of ring) {
      for (const nb of cellNeighbours(cell, w, h)) {
        if (dist[nb.cell] >= 0 || !open[between(cell, nb.cell)]) continue;
        dist[nb.cell] = d + 1;
        cameFrom[nb.cell] = cell;
        nextRing.push(nb.cell);
        changes.push([between(cell, nb.cell), SEEN], [square(nb.cell), SEEN]);
      }
    }
    d++;
    ring = nextRing;
    if (solve && nextRing.length > 0) {
      solveStep(
        `The search spreads one cell further along every open passage: ${plural(nextRing.length, 'cell is', 'cells are')} ${plural(d, 'move')} from the start.${
          dist[goal] >= 0 ? ' That includes the goal.' : ''
        }`,
        changes,
        nextRing.length === 1 ? square(nextRing[0]) : -1,
      );
    }
  }
  for (let at = goal; at !== -1; at = cameFrom[at]) {
    route.unshift(square(at));
    if (cameFrom[at] !== -1) route.unshift(between(at, cameFrom[at]));
  }
  if (solve) {
    solveStep(
      `Follow the remembered ways back from the goal: the only route through the maze is ${plural(dist[goal], 'move')} long. In a perfect maze there is exactly one route between any two cells.`,
      route.map((s): [number, MazeMark] => [s, ROUTE]),
      -1,
    );
  }
  return { ...base, steps, open, route };
}

/** Replays the first `step` steps: what every square looks like at that moment. */
export function mazeStateAt(trace: MazeTrace, step: number): Uint8Array {
  const marks = new Uint8Array(trace.cols * trace.rows); // all ROCK
  for (let r = 0; r < trace.h; r++) for (let c = 0; c < trace.w; c++) marks[(2 * r + 1) * trace.cols + 2 * c + 1] = UNCARVED;
  for (let i = 0; i < step && i < trace.steps.length; i++) for (const [s, mark] of trace.steps[i].changes) marks[s] = mark;
  return marks;
}

/** The finished maze as rows of text: '#' for wall, '.' for open. */
export function mazeRows(trace: MazeTrace): string[] {
  const out: string[] = [];
  for (let r = 0; r < trace.rows; r++) {
    let line = '';
    for (let c = 0; c < trace.cols; c++) line += trace.open[r * trace.cols + c] ? '.' : '#';
    out.push(line);
  }
  return out;
}
