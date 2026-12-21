// Wraps the grid pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each page's
// own `run` function stays the only place where its steps are made. The picture of a step is the step itself
// (what changed in it and the totals after it), which is all each page reads, with its own replay helper, to
// draw the grid. Counters are running totals the steps already hold, or counted from the steps in order.
// The sentences come from the steps' own notes; where a step ends with a path or a route, its squares are
// listed too, so the text version says what the picture colours in.

import type { Trace, TraceStep } from '../../engine/trace';
import type { AStarStep, AStarTrace, Heuristic } from './astar';
import type { FloodStep, FloodTrace, Order } from './floodFill';
import { type GridMap, cellName, plural } from './grid';
import { SEEN, type MazeMethod, type MazeStep, type MazeTrace } from './maze';
import { SEARCHES, type SearchKind, type SearchStep, type SearchTrace } from './pathfinding';

/** One trace step: the step itself as the picture, its note as the sentence. */
function wrapStep<S extends { note: string }, E>(
  step: S,
  i: number,
  total: number,
  event: E,
  counters: Record<string, number>,
  extra = '',
  next?: string,
  phase?: string,
): TraceStep<S, E> {
  const what = extra ? `${step.note} ${extra}` : step.note;
  return {
    index: i + 1,
    event,
    change: step,
    counters,
    explain: next ? { what, next } : { what },
    a11y: `Step ${i + 1} of ${total}: ${what}`,
    ...(phase ? { phase } : {}),
  };
}

const pathWords = (path: number[], cols: number) => path.map((cell) => cellName(cell, cols)).join(', ');

// ---------------------------------------------------------------- Pathfinding on a grid

export type SearchEvent = { type: 'take' | 'goal' | 'no-path'; cell: number; added: number[]; updated: number[] };
export type PathfindingTrace = Trace<{ kind: SearchKind; cols: number; rows: number; start: number; goal: number }, SearchStep, SearchEvent>;

export function pathfindingTrace(map: GridMap, kind: SearchKind, run: SearchTrace): PathfindingTrace {
  const { cols } = map;
  const total = run.steps.length;
  let added = 0;
  let cheaper = 0;
  const steps = run.steps.map((step, i) => {
    added += step.added.length;
    cheaper += step.updated.length;
    const following = run.steps[i + 1];
    const type = step.path ? 'goal' : step.cell < 0 ? 'no-path' : 'take';
    return wrapStep(
      step,
      i,
      total,
      { type, cell: step.cell, added: step.added, updated: step.updated } as SearchEvent,
      { visited: step.visited, addedToFrontier: added, cheaperWays: cheaper },
      step.path ? `The path: ${pathWords(step.path, cols)}.` : '',
      following && following.cell >= 0 ? `Next, ${cellName(following.cell, cols)} comes out of the frontier.` : undefined,
    );
  });
  const label = SEARCHES.find((s) => s.id === kind)!.label;
  const visited = run.order.length;
  return {
    id: 'grid-pathfinding',
    version: 1,
    input: { kind, cols: map.cols, rows: map.rows, start: map.start, goal: map.goal },
    initial: { line: -1, note: '', cell: -1, added: [map.start], updated: [], visited: 0, frontier: 1 },
    steps,
    result: {
      summary:
        run.path.length > 0
          ? `${label} found a path from ${cellName(map.start, cols)} to ${cellName(map.goal, cols)} of ${plural(run.path.length - 1, 'move')} that costs ${
              run.cost
            }, after visiting ${plural(visited, 'square')}.`
          : `${label} visited ${plural(visited, 'square')} and never reached the goal ${cellName(map.goal, cols)}: there is no path.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- A* search

export type AStarEvent = { type: 'take' | 'goal' | 'new' | 'better' | 'no-better' | 'no-path'; cell: number };
export type AStarFullTrace = Trace<{ heuristic: Heuristic; cols: number; rows: number; start: number; goal: number }, AStarStep, AStarEvent>;

const ASTAR_TYPE: Record<number, AStarEvent['type']> = { 3: 'take', 5: 'goal', 9: 'new', 8: 'better', 7: 'no-better', 10: 'no-path' };

export function astarTrace(map: GridMap, heuristic: Heuristic, run: AStarTrace): AStarFullTrace {
  const { cols } = map;
  const total = run.steps.length;
  let checked = 0;
  let added = 0;
  let better = 0;
  const steps = run.steps.map((step, i) => {
    const type = ASTAR_TYPE[step.line];
    if (type === 'new' || type === 'better' || type === 'no-better') checked++;
    if (type === 'new') added++;
    if (type === 'better') better++;
    return wrapStep(
      step,
      i,
      total,
      { type, cell: step.focus >= 0 ? step.focus : step.current },
      { closed: step.closed.length, neighboursChecked: checked, addedToOpen: added, betterRoutes: better },
      step.path ? `The path: ${pathWords(step.path, cols)}.` : '',
    );
  });
  const closed = run.order.length;
  return {
    id: 'a-star',
    version: 1,
    input: { heuristic, cols: map.cols, rows: map.rows, start: map.start, goal: map.goal },
    initial: {
      line: -1,
      note: '',
      current: -1,
      focus: -1,
      g: map.terrain.map((_, i) => (i === map.start ? 0 : -1)),
      parent: map.terrain.map(() => -1),
      open: [map.start],
      closed: [],
    },
    steps,
    result: {
      summary:
        run.path.length > 0
          ? `A* found the cheapest path from ${cellName(map.start, cols)} to ${cellName(map.goal, cols)}: ${plural(run.path.length - 1, 'move')}, after closing ${plural(
              closed,
              'square',
            )}.`
          : `A* closed ${plural(closed, 'square')} and never reached the goal ${cellName(map.goal, cols)}: there is no path.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Flood fill

export type FloodEvent = { type: 'same-colour' | 'seed' | 'take'; cell: number; painted: number[] };
export type FloodFullTrace = Trace<{ cols: number; rows: number; start: number; paint: number; order: Order; diagonal: boolean }, FloodStep, FloodEvent>;

export function floodTrace(
  input: { cols: number; rows: number; start: number; paint: number; order: Order; diagonal: boolean },
  run: FloodTrace,
): FloodFullTrace {
  const total = run.steps.length;
  let taken = 0;
  const steps = run.steps.map((step, i) => {
    const type: FloodEvent['type'] = step.line === 1 ? 'same-colour' : step.line === 2 ? 'seed' : 'take';
    if (type === 'take') taken++;
    return wrapStep(step, i, total, { type, cell: type === 'seed' ? input.start : step.current, painted: step.painted }, { painted: step.count, takenOut: taken });
  });
  const painted = steps.at(-1)!.counters.painted;
  const list = input.order === 'queue' ? 'queue' : 'stack';
  return {
    id: 'flood-fill',
    version: 1,
    input,
    initial: { line: -1, note: '', current: -1, painted: [], todo: [], count: 0 },
    steps,
    result: {
      summary:
        painted === 0
          ? `The square ${cellName(input.start, input.cols)} is already the new colour, so nothing is painted.`
          : `The fill from ${cellName(input.start, input.cols)} painted ${plural(painted, 'square')}, taking each out of the ${list} once, with ${
              input.diagonal ? '8 neighbours, corners included' : '4 neighbours'
            }.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Maze generation

export type MazeEvent = { type: 'carve' | 'back-up' | 'solve'; knocked: number; changes: number };
export type MazeFullTrace = Trace<{ w: number; h: number; method: MazeMethod; seed: number }, MazeStep, MazeEvent>;

export function mazeTrace(run: MazeTrace, method: MazeMethod, seed: number): MazeFullTrace {
  const { w, h, cols } = run;
  const total = run.steps.length;
  /** A square on an odd row and an odd column is a cell; the others are walls or the gaps between cells. */
  const isCell = (square: number) => Math.floor(square / cols) % 2 === 1 && (square % cols) % 2 === 1;
  const cellWords = (squares: number[]) =>
    squares
      .filter(isCell)
      .map((square) => `(${(Math.floor(square / cols) - 1) / 2}, ${((square % cols) - 1) / 2})`)
      .join(', ');
  let knocked = 0;
  let reached = 0;
  const steps = run.steps.map((step, i) => {
    if (step.knocked >= 0) knocked++;
    if (step.phase === 'solve') reached += step.changes.filter(([square, mark]) => mark === SEEN && isCell(square)).length;
    const last = i === total - 1 && step.phase === 'solve';
    const type: MazeEvent['type'] = step.phase === 'solve' ? 'solve' : step.knocked >= 0 || step.line === 1 ? 'carve' : 'back-up';
    return wrapStep(
      step,
      i,
      total,
      { type, knocked: step.knocked, changes: step.changes.length },
      { carved: step.carved, wallsKnocked: knocked, deadEnds: step.deadEnds, cellsReached: reached },
      last ? `The route, cell by cell: ${cellWords(step.changes.map(([square]) => square))}.` : '',
      undefined,
      step.phase,
    );
  });
  const name = method === 'backtracker' ? 'The recursive backtracker' : 'Randomised Prim';
  const moves = (run.route.length - 1) / 2;
  return {
    id: 'maze-generation',
    version: 1,
    input: { w, h, method, seed },
    initial: { line: -1, note: '', phase: 'carve', changes: [], current: -1, knocked: -1, carved: 0, waiting: 0, deadEnds: 0 },
    steps,
    result: {
      summary: `${name} with seed ${seed} carved a perfect maze of ${w} by ${h} cells, knocking down ${plural(knocked, 'wall')}. The only route from (0, 0) to (${
        h - 1
      }, ${w - 1}) is ${plural(moves, 'move')} long.`,
      stats: steps.at(-1)!.counters,
    },
  };
}
