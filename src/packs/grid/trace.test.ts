// Trace adapters of the grid pack: each trace says the same as the topic's own steps (the shared contract), its
// result is the generator's own answer, and the answers are checked against independent code written here
// (a breadth-first search, Dijkstra with a plain scan, a region fill and a maze walk), never against the pack's
// own helpers. Maps are built with the pack's presets and parser, which are only the input.

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { runAStar, type Heuristic } from './astar';
import { parsePicture, runFlood, type Order, type Picture } from './floodFill';
import { type GridMap, MUD, OPEN, type Terrain, WALL, parseMap, seededPick } from './grid';
import { topics } from './index';
import { runMaze, type MazeMethod } from './maze';
import { GRID_SIZES, PATH_PRESETS, presetMap } from './pathPresets';
import { runSearch, type SearchKind } from './pathfinding';
import { astarTrace, floodTrace, mazeTrace, pathfindingTrace } from './trace';

// ---------------------------------------------------------------- Independent references

/** Squares beside `cell`, worked out here: 4 sides, or 8 with the corners. */
function around(cell: number, cols: number, rows: number, eight = false): number[] {
  const r = Math.floor(cell / cols);
  const c = cell % cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      if (!eight && dr !== 0 && dc !== 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr * cols + nc);
    }
  return out;
}

/** Fewest moves from start to every square, by breadth-first search. Infinity where walls cut it off. */
function bfsDistance(map: GridMap): number[] {
  const dist = new Array<number>(map.cols * map.rows).fill(Infinity);
  dist[map.start] = 0;
  const queue = [map.start];
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    for (const v of around(u, map.cols, map.rows)) {
      if (map.terrain[v] === WALL || dist[v] !== Infinity) continue;
      dist[v] = dist[u] + 1;
      queue.push(v);
    }
  }
  return dist;
}

/** Cheapest cost from start to every square (entering open costs 1, mud 5), by Dijkstra with a plain scan. */
function dijkstraCost(map: GridMap): number[] {
  const n = map.cols * map.rows;
  const cost = new Array<number>(n).fill(Infinity);
  const done = new Array<boolean>(n).fill(false);
  cost[map.start] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && cost[i] < Infinity && (u < 0 || cost[i] < cost[u])) u = i;
    if (u < 0) return cost;
    done[u] = true;
    for (const v of around(u, map.cols, map.rows)) {
      if (map.terrain[v] === WALL) continue;
      const c = cost[u] + (map.terrain[v] === MUD ? 5 : 1);
      if (c < cost[v]) cost[v] = c;
    }
  }
}

/** Checks a path is contiguous, avoids walls, starts at start and ends at goal; returns its moves and cost. */
function checkPath(map: GridMap, path: number[]) {
  expect(path[0]).toBe(map.start);
  expect(path.at(-1)).toBe(map.goal);
  let cost = 0;
  for (let i = 1; i < path.length; i++) {
    expect(around(path[i - 1], map.cols, map.rows)).toContain(path[i]);
    expect(map.terrain[path[i]]).not.toBe(WALL);
    cost += map.terrain[path[i]] === MUD ? 5 : 1;
  }
  return { moves: path.length - 1, cost };
}

/** A random grid with walls and mud, start and goal on open squares. */
function randomMap(pick: (n: number) => number, cols: number, rows: number, mud = true): GridMap {
  const terrain: Terrain[] = [];
  for (let i = 0; i < cols * rows; i++) {
    const roll = pick(100);
    terrain.push(roll < 28 ? WALL : mud && roll < 40 ? MUD : OPEN);
  }
  const start = pick(cols * rows);
  let goal = pick(cols * rows);
  if (goal === start) goal = (start + 1) % (cols * rows);
  terrain[start] = OPEN;
  terrain[goal] = OPEN;
  return { cols, rows, terrain, start, goal };
}

const counterKeysNeverDrop = (steps: { counters: Record<string, number> }[]) => {
  for (let i = 1; i < steps.length; i++)
    for (const [key, value] of Object.entries(steps[i].counters)) expect(value, key).toBeGreaterThanOrEqual(steps[i - 1].counters[key]);
};

// ---------------------------------------------------------------- Pathfinding on a grid

const KINDS: SearchKind[] = ['bfs', 'dfs', 'dijkstra', 'greedy', 'astar'];
const PATH_DEFAULT = presetMap('gap', 31, 17);

describe('grid-pathfinding trace (Pathfinding on a grid)', () => {
  it.each([
    ['default: A* on the wall with a gap', PATH_DEFAULT, 'astar' as SearchKind],
    ['BFS on the small weighted mud grid', presetMap('mud', 15, 9), 'bfs' as SearchKind],
    ['DFS on the maze', presetMap('maze', 15, 9), 'dfs' as SearchKind],
    ['Dijkstra with the goal walled off', parseMap('S.#../..#../###.G')!, 'dijkstra' as SearchKind],
  ])('keeps the contract: %s', (_, map, kind) => {
    const run = runSearch(map, kind);
    const trace = pathfindingTrace(map, kind, run);
    expectTraceContract(trace, 'grid-pathfinding', run.steps);
  });

  it('ends with the generator’s own answer and running totals that never go down, for every search and preset', () => {
    for (const size of GRID_SIZES)
      for (const preset of PATH_PRESETS)
        for (const kind of KINDS) {
          const map = presetMap(preset.id, size.cols, size.rows);
          const run = runSearch(map, kind);
          const trace = pathfindingTrace(map, kind, run);
          const last = trace.steps.at(-1)!;
          expect(last.change).toBe(run.steps.at(-1));
          expect(last.counters.visited).toBe(run.order.length);
          expect(last.counters.addedToFrontier).toBe(run.steps.reduce((t, s) => t + s.added.length, 0));
          expect(trace.result.stats).toEqual(last.counters);
          counterKeysNeverDrop(trace.steps);
          if (run.path.length > 0) {
            expect(trace.result.summary).toContain(`${run.path.length - 1} moves`);
            expect(trace.result.summary).toContain(`costs ${run.cost}`);
            expect(last.a11y).toContain('The path: ');
          } else expect(trace.result.summary).toContain('no path');
        }
  });

  it('BFS finds the fewest moves and Dijkstra and A* the cheapest cost, as an independent search says, on every preset', () => {
    for (const size of GRID_SIZES)
      for (const preset of PATH_PRESETS) {
        const map = presetMap(preset.id, size.cols, size.rows);
        const fewest = bfsDistance(map)[map.goal];
        const cheapest = dijkstraCost(map)[map.goal];
        expect(fewest).toBeLessThan(Infinity);
        for (const kind of KINDS) {
          const run = runSearch(map, kind);
          const { moves, cost } = checkPath(map, run.path);
          expect(cost, `${preset.id} ${kind}`).toBe(run.cost);
          if (kind === 'bfs') expect(moves, `${preset.id} bfs`).toBe(fewest);
          if (kind === 'dijkstra' || kind === 'astar') expect(cost, `${preset.id} ${kind}`).toBe(cheapest);
          if (kind === 'dfs' || kind === 'greedy') expect(cost).toBeGreaterThanOrEqual(cheapest);
        }
      }
  });

  it('agrees with the independent searches on 200 seeded random grids, and says "no path" exactly when there is none', () => {
    const pick = seededPick(2026);
    for (let t = 0; t < 200; t++) {
      const map = randomMap(pick, 3 + pick(10), 3 + pick(7));
      const fewest = bfsDistance(map)[map.goal];
      const cheapest = dijkstraCost(map)[map.goal];
      for (const kind of KINDS) {
        const run = runSearch(map, kind);
        const trace = pathfindingTrace(map, kind, run);
        if (fewest === Infinity) {
          expect(run.path).toEqual([]);
          expect(trace.steps.at(-1)!.event.type).toBe('no-path');
          expect(trace.result.summary).toContain('there is no path');
          continue;
        }
        const { moves, cost } = checkPath(map, run.path);
        if (kind === 'bfs') expect(moves).toBe(fewest);
        if (kind === 'dijkstra' || kind === 'astar') expect(cost).toBe(cheapest);
        counterKeysNeverDrop(trace.steps);
      }
    }
  });

  it('A* visits no more squares than Dijkstra or BFS on every preset at both sizes', () => {
    for (const size of GRID_SIZES)
      for (const preset of PATH_PRESETS) {
        const map = presetMap(preset.id, size.cols, size.rows);
        const astar = runSearch(map, 'astar').order.length;
        expect(astar, `${size.id} ${preset.id}`).toBeLessThanOrEqual(runSearch(map, 'dijkstra').order.length);
        expect(astar, `${size.id} ${preset.id}`).toBeLessThanOrEqual(runSearch(map, 'bfs').order.length);
      }
  });

  it('counts its totals from the step events: each square added once, cheaper ways only for weighted searches', () => {
    for (const preset of PATH_PRESETS)
      for (const kind of KINDS) {
        const map = presetMap(preset.id, 31, 17);
        const run = runSearch(map, kind);
        const trace = pathfindingTrace(map, kind, run);
        const added = run.steps.flatMap((s) => s.added);
        const taken = run.steps.filter((s) => s.cell >= 0).map((s) => s.cell);
        const last = trace.steps.at(-1)!.counters;
        expect(new Set(added).size).toBe(added.length);
        expect(added).not.toContain(map.start);
        expect(last.addedToFrontier).toBe(added.length);
        expect(new Set(taken).size).toBe(taken.length);
        expect(last.visited).toBe(taken.length);
        expect(last.cheaperWays).toBe(run.steps.reduce((t, s) => t + s.updated.length, 0));
        if (kind === 'bfs' || kind === 'dfs') expect(last.cheaperWays).toBe(0);
      }
  });

  it('handles the smallest grid, a walled-in start and the goal right beside the start', () => {
    const tiny = parseMap('SG')!;
    for (const kind of KINDS) {
      const run = runSearch(tiny, kind);
      const trace = pathfindingTrace(tiny, kind, run);
      expectTraceContract(trace, 'grid-pathfinding', run.steps);
      expect(run.path).toEqual([0, 1]);
      expect(trace.result.summary).toContain('1 move that costs 1');
    }
    const walledIn = parseMap('S#./##./..G')!;
    expect(bfsDistance(walledIn)[walledIn.goal]).toBe(Infinity);
    for (const kind of KINDS) {
      const run = runSearch(walledIn, kind);
      const trace = pathfindingTrace(walledIn, kind, run);
      expectTraceContract(trace, 'grid-pathfinding', run.steps);
      expect(run.order).toEqual([walledIn.start]);
      expect(trace.steps.at(-1)!.event.type).toBe('no-path');
      expect(trace.result.summary).toContain('there is no path');
    }
    // The goal beside the start, on mud: Dijkstra and A* still pay the cheapest cost an independent search finds.
    const mud = parseMap('........../....G...../....S...../..........')!;
    mud.terrain[mud.goal] = MUD;
    const cheapest = dijkstraCost(mud)[mud.goal];
    expect(cheapest).toBe(5);
    for (const kind of ['dijkstra', 'astar'] as SearchKind[]) expect(runSearch(mud, kind).cost).toBe(cheapest);
  });

  it('refuses a start or goal on a wall with a readable message and no steps', () => {
    const map = parseMap('S..G')!;
    const blocked = { ...map, terrain: map.terrain.map((t, i) => (i === map.start ? WALL : t)) as Terrain[] };
    const run = runSearch(blocked, 'bfs');
    expect(run.steps).toEqual([]);
    expect(run.error).toMatch(/open squares/);
  });
});

// ---------------------------------------------------------------- A* search

// The A* page's presets, copied from AStarPage.tsx (they are not exported).
const ASTAR_PRESETS = [
  '......../...#..../.S.#..G./...#..../...#..../........',
  '......../......../.S....../......../......G./........',
  '......../..####../.S...#G./..####../......../........',
  '#......#/#G#...##/......../..#..#.#/.#.#...S/...#....',
  '....#.../....#.../.S..#.G./....#.../....#.../....#...',
];

describe('a-star trace (A* search)', () => {
  it.each([
    ['default: wall in the way, Manhattan guess', ASTAR_PRESETS[0], 'manhattan' as Heuristic],
    ['a better route, zero guess', ASTAR_PRESETS[3], 'zero' as Heuristic],
    ['no way through', ASTAR_PRESETS[4], 'manhattan' as Heuristic],
  ])('keeps the contract: %s', (_, text, heuristic) => {
    const map = parseMap(text)!;
    const run = runAStar(map, heuristic);
    expectTraceContract(astarTrace(map, heuristic, run), 'a-star', run.steps);
  });

  it('finds the cheapest path, equal to an independent breadth-first distance, on every preset with both guesses', () => {
    for (const text of ASTAR_PRESETS)
      for (const heuristic of ['manhattan', 'zero'] as Heuristic[]) {
        const map = parseMap(text)!;
        const run = runAStar(map, heuristic);
        const trace = astarTrace(map, heuristic, run);
        const fewest = bfsDistance(map)[map.goal];
        if (fewest === Infinity) {
          expect(run.path).toEqual([]);
          expect(trace.steps.at(-1)!.event.type).toBe('no-path');
          expect(trace.result.summary).toContain('there is no path');
        } else {
          expect(checkPath(map, run.path).moves).toBe(fewest);
          expect(trace.result.summary).toContain(`${fewest} move`);
        }
        const last = trace.steps.at(-1)!;
        expect(last.change).toBe(run.steps.at(-1));
        expect(last.counters.closed).toBe(run.order.length);
        expect(trace.result.stats).toEqual(last.counters);
        counterKeysNeverDrop(trace.steps);
      }
  });

  it('agrees with the independent breadth-first distance on 200 seeded random grids up to 12 by 8', () => {
    const pick = seededPick(68);
    for (let t = 0; t < 200; t++) {
      const map = randomMap(pick, 2 + pick(11), 2 + pick(7), false);
      const fewest = bfsDistance(map)[map.goal];
      for (const heuristic of ['manhattan', 'zero'] as Heuristic[]) {
        const run = runAStar(map, heuristic);
        if (fewest === Infinity) expect(run.path).toEqual([]);
        else expect(checkPath(map, run.path).moves).toBe(fewest);
      }
    }
  });

  it('closes no more squares with the Manhattan guess than with the zero guess, or than plain BFS, on the presets', () => {
    for (const text of ASTAR_PRESETS) {
      const map = parseMap(text)!;
      const manhattan = runAStar(map, 'manhattan').order.length;
      const zero = runAStar(map, 'zero').order.length;
      const bfs = runSearch(map, 'bfs').order.length;
      expect(manhattan, text).toBeLessThanOrEqual(zero);
      expect(manhattan, text).toBeLessThanOrEqual(bfs);
    }
  });

  it('counts its totals from the step events: neighbours checked, squares added and better routes', () => {
    for (const text of ASTAR_PRESETS)
      for (const heuristic of ['manhattan', 'zero'] as Heuristic[]) {
        const map = parseMap(text)!;
        const run = runAStar(map, heuristic);
        const last = astarTrace(map, heuristic, run).steps.at(-1)!.counters;
        const final = run.steps.at(-1)!;
        // Squares given a g, other than the start, are exactly the squares added to the open list.
        expect(last.addedToOpen).toBe(final.g.filter((g) => g >= 0).length - 1);
        expect(last.neighboursChecked).toBe(run.steps.filter((s) => s.focus >= 0).length);
        expect(last.betterRoutes).toBe(run.steps.filter((s, i) => s.focus >= 0 && i > 0 && run.steps[i - 1].g[s.focus] >= 0 && s.g[s.focus] < run.steps[i - 1].g[s.focus]).length);
        expect(last.closed).toBe(new Set(run.order).size);
      }
  });

  it('handles the smallest grid and a walled-in start', () => {
    const tiny = parseMap('SG')!;
    const run = runAStar(tiny, 'manhattan');
    expectTraceContract(astarTrace(tiny, 'manhattan', run), 'a-star', run.steps);
    expect(run.path).toEqual([0, 1]);
    const walledIn = parseMap('S#./##./..G')!;
    for (const heuristic of ['manhattan', 'zero'] as Heuristic[]) {
      const shut = runAStar(walledIn, heuristic);
      const trace = astarTrace(walledIn, heuristic, shut);
      expectTraceContract(trace, 'a-star', shut.steps);
      expect(shut.path).toEqual([]);
      expect(trace.result.summary).toContain('there is no path');
    }
  });

  it('refuses a grid that is too big, or a wall on the start, with a readable message and no steps', () => {
    const big = runAStar(parseMap('S............G')!, 'manhattan');
    expect(big.steps).toEqual([]);
    expect(big.error).toMatch(/up to 12 by 8/);
    const map = parseMap('S..G')!;
    const walled = runAStar({ ...map, terrain: map.terrain.map((t, i) => (i === map.goal ? WALL : t)) as Terrain[] }, 'manhattan');
    expect(walled.steps).toEqual([]);
    expect(walled.error).toMatch(/open squares/);
  });
});

// ---------------------------------------------------------------- Flood fill

const ROOMS =
  'bbbbbbbbbbbbbbbb/b......b.......b/b......b.......b/b..............b/b......b.......b/bbbbbbbbbbbb.bbb/b......b.......b/b......b.......b/b......b.......b/bbbbbbbbbbbbbbbb';
const DIAGONALS = '....o...../.....o..../o.....o.../.o.....o../..o.....o./...o.....o/....o...../.....o....';
const RING = '............/...bbbbbb.../..b......b../.b........b./.b........b./..b......b../...bbbbbb.../............';

/** The same-colour region joined to `start`, by an independent breadth-first search. */
function regionOf(picture: Picture, start: number, eight: boolean): Set<number> {
  const colour = picture.pixels[start];
  const seen = new Set([start]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++)
    for (const v of around(queue[head], picture.cols, picture.rows, eight))
      if (!seen.has(v) && picture.pixels[v] === colour) {
        seen.add(v);
        queue.push(v);
      }
  return seen;
}

function flood(text: string, row: number, col: number, paint: number, order: Order, diagonal: boolean) {
  const picture = parsePicture(text)!;
  const start = row * picture.cols + col;
  const run = runFlood(picture, start, paint, order, diagonal);
  const trace = floodTrace({ cols: picture.cols, rows: picture.rows, start, paint, order, diagonal }, run);
  return { picture, start, run, trace };
}

describe('flood-fill trace (Flood fill)', () => {
  it.each([
    ['default: rooms, queue, 4 neighbours', ROOMS, 1, 1, 2, 'queue' as Order, false],
    ['diagonal lines, stack, 8 neighbours', DIAGONALS, 0, 9, 4, 'stack' as Order, true],
    ['already the new colour', ROOMS, 0, 0, 1, 'queue' as Order, false],
  ])('keeps the contract: %s', (_, text, row, col, paint, order, diagonal) => {
    const { run, trace } = flood(text, row, col, paint, order, diagonal);
    expectTraceContract(trace, 'flood-fill', run.steps);
  });

  it('paints exactly the same-colour region an independent search finds, with 4 or 8 neighbours, queue or stack', () => {
    for (const [text, row, col] of [
      [ROOMS, 1, 1],
      [ROOMS, 7, 2],
      [DIAGONALS, 0, 9],
      [RING, 3, 5],
      [RING, 0, 0],
    ] as const)
      for (const diagonal of [false, true])
        for (const order of ['queue', 'stack'] as Order[]) {
          const { picture, start, run, trace } = flood(text, row, col, 3, order, diagonal);
          const expected = regionOf(picture, start, diagonal);
          const painted = new Set(run.steps.flatMap((s) => s.painted));
          expect([...painted].sort((a, b) => a - b)).toEqual([...expected].sort((a, b) => a - b));
          expect(run.result.filter((p, i) => p !== picture.pixels[i]).length).toBe(expected.size);
          const last = trace.steps.at(-1)!;
          expect(last.change).toBe(run.steps.at(-1));
          expect(last.counters.painted).toBe(expected.size);
          // Every painted square is taken out of the to-do list exactly once.
          expect(last.counters.takenOut).toBe(expected.size);
          expect(trace.result.stats).toEqual(last.counters);
          expect(trace.result.summary).toContain(`${expected.size} square`);
          counterKeysNeverDrop(trace.steps);
        }
  });

  it('agrees with the independent region on 150 seeded random pictures', () => {
    const pick = seededPick(4);
    for (let t = 0; t < 150; t++) {
      const cols = 2 + pick(10);
      const rows = 2 + pick(8);
      const picture: Picture = { cols, rows, pixels: Array.from({ length: cols * rows }, () => pick(3)) };
      const start = pick(cols * rows);
      const diagonal = pick(2) === 1;
      const run = runFlood(picture, start, 4, pick(2) ? 'queue' : 'stack', diagonal);
      const painted = new Set(run.steps.flatMap((s) => s.painted));
      expect(painted).toEqual(regionOf(picture, start, diagonal));
    }
  });

  it('counts its totals from the step events, and handles one square and corner-only joins', () => {
    const { run, trace } = flood(ROOMS, 1, 1, 2, 'stack', true);
    const last = trace.steps.at(-1)!.counters;
    expect(last.painted).toBe(run.steps.reduce((t, s) => t + s.painted.length, 0));
    expect(last.takenOut).toBe(run.steps.filter((s) => s.current >= 0 && s.line !== 1).length);

    const one = flood('b', 0, 0, 2, 'queue', false);
    expectTraceContract(one.trace, 'flood-fill', one.run.steps);
    expect(one.trace.result.summary).toContain('painted 1 square');
    // Two squares that touch only at a corner: joined with 8 neighbours, apart with 4.
    for (const diagonal of [false, true]) {
      const corner = flood('b./.b', 0, 0, 2, 'queue', diagonal);
      expectTraceContract(corner.trace, 'flood-fill', corner.run.steps);
      expect(corner.trace.result.stats.painted).toBe(regionOf(corner.picture, 0, diagonal).size);
      expect(corner.trace.result.stats.painted).toBe(diagonal ? 2 : 1);
    }
  });

  it('refuses a start outside the picture with a readable message and no steps', () => {
    const run = runFlood(parsePicture(ROOMS)!, -1, 2, 'queue');
    expect(run.steps).toEqual([]);
    expect(run.error).toMatch(/Click a square/);
    expect(parsePicture('')).toBeUndefined();
    expect(parsePicture('..x/...')).toBeUndefined();
  });
});

// ---------------------------------------------------------------- Maze generation

/** Checks the finished maze is perfect, by an independent walk over the open squares. */
function checkPerfect(w: number, h: number, open: boolean[]) {
  const cols = 2 * w + 1;
  const rows = 2 * h + 1;
  const squares = open.map((o, i) => (o ? i : -1)).filter((i) => i >= 0);
  // Every cell square is open, and nothing on the outer border is.
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) expect(open[(2 * r + 1) * cols + 2 * c + 1]).toBe(true);
  for (let i = 0; i < cols * rows; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    if (r === 0 || c === 0 || r === rows - 1 || c === cols - 1) expect(open[i]).toBe(false);
  }
  // Passages: open squares between two cells. A spanning tree of w × h cells has exactly cells − 1.
  const passages = squares.filter((i) => (Math.floor(i / cols) % 2) + ((i % cols) % 2) === 1).length;
  expect(passages).toBe(w * h - 1);
  // Every open square reachable from the top-left cell.
  const seen = new Set([cols + 1]);
  const queue = [cols + 1];
  let edges = 0;
  for (let head = 0; head < queue.length; head++)
    for (const v of around(queue[head], cols, rows))
      if (open[v]) {
        edges++;
        if (!seen.has(v)) {
          seen.add(v);
          queue.push(v);
        }
      }
  expect(seen.size).toBe(squares.length);
  // Connected, and edges = nodes − 1 over the open squares: no cycles.
  expect(edges / 2).toBe(squares.length - 1);
}

describe('maze-generation trace (Maze generation)', () => {
  it.each([
    ['default: backtracker, 10 by 6, seed 7', 10, 6, 'backtracker' as MazeMethod, 7],
    ['Prim, 4 by 3, seed 3', 4, 3, 'prim' as MazeMethod, 3],
    ['backtracker, 16 by 9, seed 21', 16, 9, 'backtracker' as MazeMethod, 21],
  ])('keeps the contract: %s', (_, w, h, method, seed) => {
    const run = runMaze(w, h, method, seed);
    expectTraceContract(mazeTrace(run, method, seed), 'maze-generation', run.steps);
  });

  it('carves a perfect maze for the page presets and 60 seeds with both methods, and the trace says so', () => {
    const cases: [number, number, MazeMethod, number][] = [
      [10, 6, 'backtracker', 7],
      [10, 6, 'prim', 7],
      [4, 3, 'backtracker', 3],
      [16, 9, 'backtracker', 21],
    ];
    for (let seed = 0; seed < 30; seed++) for (const method of ['backtracker', 'prim'] as MazeMethod[]) cases.push([2 + (seed % 9), 2 + (seed % 5), method, seed * 97 - 500]);
    for (const [w, h, method, seed] of cases) {
      const run = runMaze(w, h, method, seed);
      checkPerfect(w, h, run.open);
      const trace = mazeTrace(run, method, seed);
      const last = trace.steps.at(-1)!;
      expect(last.change).toBe(run.steps.at(-1));
      expect(last.counters.carved).toBe(w * h);
      expect(last.counters.wallsKnocked).toBe(w * h - 1);
      expect(trace.result.stats).toEqual(last.counters);
      counterKeysNeverDrop(trace.steps);
      // The route the trace reports is the independent shortest route between the corners.
      const cols = 2 * w + 1;
      const map: GridMap = {
        cols,
        rows: 2 * h + 1,
        terrain: run.open.map((o) => (o ? OPEN : WALL)) as Terrain[],
        start: cols + 1,
        goal: (2 * h - 1) * cols + 2 * w - 1,
      };
      const moves = bfsDistance(map)[map.goal] / 2;
      expect(trace.result.summary).toContain(`is ${moves} move`);
      expect(last.a11y).toContain('The route, cell by cell: (0, 0)');
      expect(last.a11y).toContain(`(${h - 1}, ${w - 1}).`);
    }
  });

  it('carves the same maze and the same steps from the same seed', () => {
    for (const method of ['backtracker', 'prim'] as MazeMethod[]) {
      const a = mazeTrace(runMaze(10, 6, method, 7), method, 7);
      const b = mazeTrace(runMaze(10, 6, method, 7), method, 7);
      expect(b).toEqual(a);
      expect(runMaze(10, 6, method, 8).open).not.toEqual(runMaze(10, 6, method, 7).open);
    }
  });

  it('counts its totals from the steps: dead ends backed out of, and cells the solver reached', () => {
    for (const [w, h, method, seed] of [
      [10, 6, 'backtracker', 7],
      [10, 6, 'prim', 7],
      [2, 2, 'backtracker', 0],
      [2, 2, 'prim', -5],
      [20, 12, 'prim', 1000000000],
      [20, 12, 'backtracker', -1000000000],
    ] as [number, number, MazeMethod, number][]) {
      const run = runMaze(w, h, method, seed);
      checkPerfect(w, h, run.open);
      const trace = mazeTrace(run, method, seed);
      expectTraceContract(trace, 'maze-generation', run.steps);
      const last = trace.steps.at(-1)!.counters;
      expect(last.deadEnds).toBe(run.steps.filter((s) => s.phase === 'carve' && s.line === 9).length);
      // The solver spreads ring by ring and stops after the ring with the goal: it reaches every cell no
      // further from the start than the goal, by an independent walk over the cells.
      const cols = 2 * w + 1;
      const dist = new Array<number>(w * h).fill(-1);
      dist[0] = 0;
      const queue = [0];
      for (let head = 0; head < queue.length; head++) {
        const cell = queue[head];
        const r = Math.floor(cell / w);
        const c = cell % w;
        for (const [dr, dc] of [[-1, 0], [0, 1], [1, 0], [0, -1]]) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nc < 0 || nr >= h || nc >= w || dist[nr * w + nc] >= 0) continue;
          if (!run.open[(2 * r + 1 + dr) * cols + 2 * c + 1 + dc]) continue;
          dist[nr * w + nc] = dist[cell] + 1;
          queue.push(nr * w + nc);
        }
      }
      const goal = dist[w * h - 1];
      expect(last.cellsReached).toBe(dist.filter((d) => d >= 0 && d <= goal).length);
      expect(trace.result.summary).toContain(`is ${goal} move`);
    }
  });

  it('refuses sizes and seeds it cannot use with a readable message and no steps', () => {
    for (const run of [runMaze(1, 3, 'prim', 7), runMaze(10, 6, 'backtracker', 1.5), runMaze(21, 6, 'prim', 7)]) {
      expect(run.steps).toEqual([]);
      expect(run.error).toBeTruthy();
    }
  });
});

// ---------------------------------------------------------------- Pages

describe('grid pages show the steps as text', () => {
  it.each(topics.map((topic) => [topic.id, topic] as const))('%s has a named region and the text version', (_, topic) => {
    const html = renderToString(createElement(() => topic.render()));
    expect(html).toContain(`aria-label="${topic.name}, step by step"`);
    expect(html.replace(/<!-- -->/g, '')).toMatch(/All \d+ steps as text/);
  });
});
