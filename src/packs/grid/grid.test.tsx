// Tests for the grid pack. Each search is checked by hand on a tiny grid and
// against an independent cheapest-route calculation on many random grids.
// Every page is also drawn, at the start, part way and at the end.

import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { parseCode } from '../../dsa/code';
import { type GridMap, MUD, OPEN, type Terrain, WALL, costOf, neighbours, parseMap, seededPick } from './grid';
import { PATH_PRESETS, presetMap } from './pathPresets';
import { PATH, SEARCHES, type SearchKind, runSearch, searchPseudocode, stateAt } from './pathfinding';
import { searchSources } from './pathfindingCode';
import { astarPseudocode, openByF, runAStar } from './astar';
import { astarSources } from './astarCode';
import { floodPseudocode, parsePicture, pictureAt, runFlood } from './floodFill';
import { floodSources } from './floodFillCode';
import { CARVED, ROCK, ROUTE, UNCARVED, WAITING, backtrackerPseudocode, mazeRows, mazeStateAt, primPseudocode, runMaze } from './maze';
import { backtrackerSources, primSources } from './mazeCode';
import { topics } from './index';

// The pages are drawn without a browser, so nothing can press "next". This
// stand-in for the step player lets a test choose the step to draw.
const stage = vi.hoisted(() => ({ step: 0 as number | 'end' | 'half', total: 0 }));
vi.mock('../../hooks/usePlayer', () => ({
  usePlayer: (total: number) => {
    stage.total = total;
    const nothing = () => {};
    const step = stage.step === 'end' ? total : stage.step === 'half' ? Math.floor(total / 2) : Math.min(stage.step, total);
    return { step, total, playing: false, speed: 1, setSpeed: nothing, goTo: nothing, next: nothing, previous: nothing, toggle: nothing };
  },
  usePlayerKeys: () => {},
}));

const KINDS: SearchKind[] = ['bfs', 'dfs', 'dijkstra', 'greedy', 'astar'];

/** A random grid: about a quarter walls, some mud, start and goal on open squares. */
function randomMap(pick: (n: number) => number, cols: number, rows: number): GridMap {
  const terrain: Terrain[] = [];
  for (let i = 0; i < cols * rows; i++) {
    const roll = pick(100);
    terrain.push(roll < 25 ? WALL : roll < 40 ? MUD : OPEN);
  }
  const start = pick(cols * rows);
  let goal = pick(cols * rows);
  if (goal === start) goal = (start + 1) % (cols * rows);
  terrain[start] = OPEN;
  terrain[goal] = OPEN;
  return { cols, rows, terrain, start, goal };
}

/**
 * The cheapest cost from start to every square, worked out a different way
 * from the page: keep lowering costs along every edge until nothing changes
 * (Bellman-Ford). With `unit`, every move costs 1, which is what BFS counts.
 */
function cheapest(map: GridMap, unit: boolean): number[] {
  const n = map.cols * map.rows;
  const best = new Array<number>(n).fill(Infinity);
  best[map.start] = 0;
  for (let changed = true; changed; ) {
    changed = false;
    for (let u = 0; u < n; u++) {
      if (best[u] === Infinity || map.terrain[u] === WALL) continue;
      for (const v of neighbours(u, map.cols, map.rows)) {
        if (map.terrain[v] === WALL) continue;
        const c = best[u] + (unit ? 1 : costOf(map.terrain[v]));
        if (c < best[v]) {
          best[v] = c;
          changed = true;
        }
      }
    }
  }
  return best;
}

/** Checks that a path runs from start to goal through open neighbouring squares, and returns its cost. */
function pathCost(map: GridMap, path: number[]): number {
  expect(path[0]).toBe(map.start);
  expect(path[path.length - 1]).toBe(map.goal);
  let cost = 0;
  for (let i = 1; i < path.length; i++) {
    expect(neighbours(path[i - 1], map.cols, map.rows)).toContain(path[i]);
    expect(map.terrain[path[i]]).not.toBe(WALL);
    cost += costOf(map.terrain[path[i]]);
  }
  expect(new Set(path).size).toBe(path.length);
  return cost;
}

describe('grid searches', () => {
  it('follows breadth-first search by hand on a 3 by 3 grid', () => {
    const map = parseMap('S.. / .#. / ..G')!;
    const trace = runSearch(map, 'bfs');
    // Worked out on paper: neighbours are looked at up, right, down, left.
    expect(trace.order).toEqual([0, 1, 3, 2, 6, 5, 7, 8]);
    expect(trace.path).toEqual([0, 1, 2, 5, 8]);
    expect(trace.cost).toBe(4);
    expect(trace.steps).toHaveLength(8);
    expect(trace.steps[7].line).toBe(5);
  });

  it('runs depth-first search newest first', () => {
    const map = parseMap('S.. / .#. / ..G')!;
    // From 0 the frontier is [1, 3]; the newest, 3, comes out, then 6, 7, 8.
    expect(runSearch(map, 'dfs').order).toEqual([0, 3, 6, 7, 8]);
  });

  it('lets Dijkstra and A* walk round mud that BFS wades through', () => {
    const map = parseMap('...... / S~~~~G / ......')!;
    expect(runSearch(map, 'bfs').cost).toBe(5 * 4 + 1);
    expect(runSearch(map, 'dijkstra').cost).toBe(7);
    expect(runSearch(map, 'astar').cost).toBe(7);
  });

  it('says so when walls cut the goal off', () => {
    const map = parseMap('S#. / .#. / .#G')!;
    for (const kind of KINDS) {
      const trace = runSearch(map, kind);
      expect(trace.path).toEqual([]);
      expect(trace.steps[trace.steps.length - 1].line).toBe(10);
      expect(trace.order.sort()).toEqual([0, 3, 6]);
    }
  });

  it('agrees with an independent cheapest-route calculation on 300 random grids', () => {
    const pick = seededPick(2026);
    for (let round = 0; round < 300; round++) {
      const map = randomMap(pick, 3 + pick(8), 3 + pick(6));
      const best = cheapest(map, false)[map.goal];
      const fewest = cheapest(map, true)[map.goal];
      for (const kind of KINDS) {
        const trace = runSearch(map, kind);
        if (best === Infinity) {
          expect(trace.path).toEqual([]);
          continue;
        }
        expect(pathCost(map, trace.path)).toBe(trace.cost);
        if (kind === 'dijkstra' || kind === 'astar') expect(trace.cost).toBe(best);
        if (kind === 'bfs') expect(trace.path.length - 1).toBe(fewest);
        expect(trace.cost).toBeGreaterThanOrEqual(best);
        // Each square is taken out of the frontier at most once.
        expect(new Set(trace.order).size).toBe(trace.order.length);
      }
    }
  });

  it('replays the steps into the picture', () => {
    const map = presetMap('gap', 15, 9);
    const trace = runSearch(map, 'astar');
    const start = stateAt(map, trace.steps, 0);
    expect(start.marks[map.start]).toBe(1);
    expect(start.current).toBe(-1);
    const end = stateAt(map, trace.steps, trace.steps.length);
    expect([...end.marks].filter((m) => m === PATH)).toHaveLength(trace.path.length);
  });

  it('draws every preset at both sizes with a sensible number of steps', () => {
    for (const preset of PATH_PRESETS) {
      for (const [cols, rows] of [
        [31, 17],
        [15, 9],
      ]) {
        const map = presetMap(preset.id, cols, rows);
        expect(map.terrain).toHaveLength(cols * rows);
        expect(map.terrain[map.start]).not.toBe(WALL);
        expect(map.terrain[map.goal]).not.toBe(WALL);
        for (const kind of KINDS) expect(runSearch(map, kind).path.length).toBeGreaterThan(0);
      }
    }
    // The page opens on A* and the wall with a gap: a run worth watching.
    const steps = runSearch(presetMap('gap', 31, 17), 'astar').steps.length;
    expect(steps).toBeGreaterThan(10);
    expect(steps).toBeLessThan(200);
  });

  it('has code whose markers point at real pseudocode lines', () => {
    for (const kind of KINDS) expect(searchPseudocode(kind)).toHaveLength(11);
    for (const source of Object.values(searchSources)) {
      const marked = parseCode(source).filter((line) => line.step !== undefined);
      expect(marked.length).toBeGreaterThan(8);
      for (const line of marked) expect(line.step).toBeLessThan(11);
    }
    expect(SEARCHES.map((s) => s.id)).toEqual(KINDS);
    expect(MUD).toBe(2);
  });
});

describe('A* search', () => {
  it('follows A* by hand on a three-square corridor', () => {
    const trace = runAStar(parseMap('S.G')!, 'manhattan');
    expect(trace.h).toEqual([2, 1, 0]);
    expect(trace.order).toEqual([0, 1, 2]);
    // Take S, add the middle, take it, add G, take G.
    expect(trace.steps.map((step) => step.line)).toEqual([3, 9, 3, 9, 5]);
    expect(trace.path).toEqual([0, 1, 2]);
  });

  it('matches the numbers worked out for the wall preset', () => {
    const map = parseMap('......../...#..../.S.#..G./...#..../...#..../........')!;
    const trace = runAStar(map, 'manhattan');
    // Start (2, 1) has h = 5. Its right neighbour (2, 2) gets g = 1, h = 4, f = 5 and comes out next.
    expect(trace.h[map.start]).toBe(5);
    expect(trace.order.slice(0, 2)).toEqual([17, 18]);
    expect(trace.path.length - 1).toBe(9);
    expect(trace.order).toHaveLength(14);
    // With no guess it closes far more squares for the same path.
    const plain = runAStar(map, 'zero');
    expect(plain.path.length - 1).toBe(9);
    expect(plain.order).toHaveLength(37);
  });

  it('finds the true shortest path, and never takes out a lower f later, on 300 random grids', () => {
    const pick = seededPick(7);
    for (let round = 0; round < 300; round++) {
      const map = randomMap(pick, 3 + pick(10), 3 + pick(6));
      map.terrain = map.terrain.map((t) => (t === MUD ? OPEN : t));
      const fewest = cheapest(map, true)[map.goal];
      for (const heuristic of ['manhattan', 'zero'] as const) {
        const trace = runAStar(map, heuristic);
        if (fewest === Infinity) {
          expect(trace.path).toEqual([]);
          continue;
        }
        expect(pathCost(map, trace.path)).toBe(fewest);
        // The f of each square taken out is never lower than the one before (the guess is consistent).
        let lastF = -1;
        for (const step of trace.steps.filter((s) => s.line === 3 || s.line === 5)) {
          const f = step.g[step.current] + trace.h[step.current];
          expect(f).toBeGreaterThanOrEqual(lastF);
          lastF = f;
        }
      }
    }
  });

  it('shows a better route being found in the preset made for it', () => {
    const trace = runAStar(parseMap('#......#/#G#...##/......../..#..#.#/.#.#...S/...#....')!, 'manhattan');
    expect(trace.steps.filter((step) => step.line === 8)).toHaveLength(1);
  });

  it('sorts the open list by f, then h, then the order squares were added', () => {
    const g = [3, 2, 2, 1];
    const h = [1, 2, 1, 4];
    expect(openByF([0, 1, 2, 3], g, h)).toEqual([2, 0, 1, 3]);
  });

  it('refuses grids that are too big', () => {
    const map = parseMap('S.............G')!;
    expect(runAStar(map, 'manhattan').error).toMatch(/12 by 8/);
  });

  it('has code whose markers point at real pseudocode lines', () => {
    for (const source of Object.values(astarSources)) {
      const marked = parseCode(source).filter((line) => line.step !== undefined);
      expect(new Set(marked.map((line) => line.step)).size).toBe(astarPseudocode.length);
    }
  });
});

describe('flood fill', () => {
  it('follows a queue and a stack by hand on a 3 by 3 picture', () => {
    // Blank squares make a C shape; the middle and right column are blue.
    const picture = parsePicture('..b/.bb/...')!;
    const queue = runFlood(picture, 0, 2, 'queue');
    // From 0: right 1, down 3. Then 1 adds nothing; 3 adds 6; 6 adds 7; 7 adds 8.
    expect(queue.paintOrder).toEqual([1, 2, 0, 3, 0, 0, 4, 5, 6]);
    expect(queue.steps.map((step) => step.todo)).toEqual([[0], [1, 3], [3], [6], [7], [8], []]);
    const stack = runFlood(picture, 0, 2, 'stack');
    // The same squares get painted; the stack takes 1 out last instead of next.
    expect(stack.result).toEqual(queue.result);
    expect(stack.steps.map((step) => step.current)).toEqual([-1, 0, 3, 6, 7, 8, 1]);
  });

  it('paints exactly the joined area, the same with a queue or a stack, on 200 random pictures', () => {
    const pick = seededPick(11);
    for (let round = 0; round < 200; round++) {
      const cols = 2 + pick(12);
      const rows = 2 + pick(8);
      const picture = { cols, rows, pixels: Array.from({ length: cols * rows }, () => pick(3)) };
      const start = pick(cols * rows);
      const paint = 3 + pick(2);
      for (const diagonal of [false, true]) {
        // An independent answer: grow the area by repeated sweeps until nothing changes.
        const inArea = picture.pixels.map((_, i) => i === start);
        for (let changed = true; changed; ) {
          changed = false;
          for (let i = 0; i < cols * rows; i++) {
            if (inArea[i] || picture.pixels[i] !== picture.pixels[start]) continue;
            if (neighbours(i, cols, rows, diagonal).some((j) => inArea[j])) {
              inArea[i] = true;
              changed = true;
            }
          }
        }
        const expected = picture.pixels.map((p, i) => (inArea[i] ? paint : p));
        const queue = runFlood(picture, start, paint, 'queue', diagonal);
        const stack = runFlood(picture, start, paint, 'stack', diagonal);
        expect(queue.result).toEqual(expected);
        expect(stack.result).toEqual(expected);
        expect(pictureAt(picture, queue.steps, queue.steps.length, paint)).toEqual(expected);
        // One step to paint the start, then one for each square taken out.
        expect(queue.steps).toHaveLength(1 + inArea.filter(Boolean).length);
      }
    }
  });

  it('stops at once when the square is already the new colour', () => {
    const trace = runFlood(parsePicture('bb/bb')!, 0, 1, 'queue');
    expect(trace.steps).toHaveLength(1);
    expect(trace.steps[0].line).toBe(1);
  });

  it('lets 8 neighbours slip through a diagonal line that holds 4', () => {
    const picture = parsePicture('.o./o../...')!;
    expect(runFlood(picture, 0, 3, 'queue').steps.at(-1)!.count).toBe(1);
    expect(runFlood(picture, 0, 3, 'queue', true).steps.at(-1)!.count).toBe(7);
  });

  it('rejects broken pictures and a start outside the picture', () => {
    expect(parsePicture('..b/..')).toBeUndefined();
    expect(parsePicture('..x')).toBeUndefined();
    expect(runFlood(parsePicture('...')!, 5, 1, 'queue').error).toBeDefined();
  });

  it('has code whose markers point at real pseudocode lines', () => {
    for (const source of Object.values(floodSources)) {
      const marked = parseCode(source).filter((line) => line.step !== undefined);
      expect(new Set(marked.map((line) => line.step)).size).toBe(floodPseudocode.length);
    }
  });
});

describe('maze generation', () => {
  /** Squares reachable from the top-left cell through open squares. */
  function reachable(rows: string[]): number {
    const seen = new Set(['1,1']);
    const todo = [[1, 1]];
    while (todo.length > 0) {
      const [r, c] = todo.pop()!;
      for (const [dr, dc] of [
        [-1, 0],
        [0, 1],
        [1, 0],
        [0, -1],
      ]) {
        const key = `${r + dr},${c + dc}`;
        if (rows[r + dr][c + dc] === '.' && !seen.has(key)) {
          seen.add(key);
          todo.push([r + dr, c + dc]);
        }
      }
    }
    return seen.size;
  }

  it('carves perfect mazes with both methods: every cell joined, no loops', () => {
    for (const method of ['backtracker', 'prim'] as const) {
      for (let seed = 0; seed < 40; seed++) {
        const w = 2 + (seed % 9);
        const h = 2 + (seed % 5);
        const trace = runMaze(w, h, method, seed);
        const rows = mazeRows(trace);
        const open = rows.join('').split('').filter((ch) => ch === '.').length;
        // A tree on w * h cells has w * h - 1 passages: any more would make a loop.
        expect(open).toBe(2 * w * h - 1);
        expect(reachable(rows)).toBe(open);
        // The outer border is never carved.
        expect(rows[0]).toBe('#'.repeat(2 * w + 1));
        expect(rows[rows.length - 1]).toBe('#'.repeat(2 * w + 1));
        // The route joins the corners through open squares.
        expect(trace.route[0]).toBe(trace.cols + 1);
        expect(trace.route[trace.route.length - 1]).toBe((trace.rows - 2) * trace.cols + trace.cols - 2);
        for (const square of trace.route) expect(trace.open[square]).toBe(true);
      }
    }
  });

  it('carves the same maze from the same seed, and a different one from another', () => {
    expect(mazeRows(runMaze(10, 6, 'backtracker', 7))).toEqual(mazeRows(runMaze(10, 6, 'backtracker', 7)));
    expect(mazeRows(runMaze(10, 6, 'backtracker', 7))).not.toEqual(mazeRows(runMaze(10, 6, 'backtracker', 8)));
    expect(mazeRows(runMaze(10, 6, 'prim', 7))).not.toEqual(mazeRows(runMaze(10, 6, 'backtracker', 7)));
  });

  it('matches the 6 by 4 backtracker maze from seed 7 that the four programs carve', () => {
    // Also carved by the Python, Java, C++ and C programs with the same random numbers.
    expect(mazeRows(runMaze(6, 4, 'backtracker', 7))).toEqual([
      '#############',
      '#.....#.#...#',
      '#####.#.#.#.#',
      '#.....#...#.#',
      '#.#####.###.#',
      '#.....#...#.#',
      '#####.#####.#',
      '#...........#',
      '#############',
    ]);
  });

  it('pushes and pops the stack in step, and leaves nothing waiting at the end', () => {
    const trace = runMaze(10, 6, 'backtracker', 7);
    const carving = trace.steps.filter((step) => step.phase === 'carve');
    // One step to start, one per cell carved after that, one per run of pops.
    expect(carving.filter((step) => step.line === 6)).toHaveLength(10 * 6 - 1);
    expect(carving[carving.length - 1].waiting).toBe(0);
    const start = mazeStateAt(trace, 0);
    expect([...start].filter((m) => m === UNCARVED)).toHaveLength(60);
    const end = mazeStateAt(trace, trace.steps.length);
    expect([...end].filter((m) => m === WAITING || m === UNCARVED)).toHaveLength(0);
    expect([...end].filter((m) => m === ROUTE)).toHaveLength(trace.route.length);
    expect([...end].filter((m) => m === ROCK)).toHaveLength(trace.cols * trace.rows - (2 * 60 - 1));
    expect(CARVED).toBe(2);
    // The page opens on this maze: a run worth watching.
    expect(trace.steps.length).toBeGreaterThan(30);
    expect(trace.steps.length).toBeLessThan(150);
  });

  it('counts the real dead ends of the finished maze in the note before solving', () => {
    for (const method of ['backtracker', 'prim'] as const) {
      for (let seed = 0; seed < 20; seed++) {
        const trace = runMaze(3 + (seed % 6), 2 + (seed % 4), method, seed);
        const rows = mazeRows(trace);
        let deadEnds = 0;
        for (let r = 1; r < trace.rows; r += 2) {
          for (let c = 1; c < trace.cols; c += 2) {
            const exits = [rows[r - 1][c], rows[r + 1][c], rows[r][c - 1], rows[r][c + 1]].filter((ch) => ch === '.').length;
            if (exits === 1) deadEnds++;
          }
        }
        const finished = trace.steps.find((step) => step.phase === 'solve')!;
        expect(finished.note).toContain(deadEnds === 1 ? '1 dead end.' : `${deadEnds} dead ends.`);
      }
    }
    // Worked by hand: in this 4 by 3 maze the start cell (0, 0) is a dead end too.
    expect(runMaze(4, 3, 'backtracker', 3).steps.find((step) => step.phase === 'solve')!.note).toContain('3 dead ends');
  });

  it('grows Prim one cell per step', () => {
    const trace = runMaze(10, 6, 'prim', 7);
    expect(trace.steps.filter((step) => step.phase === 'carve')).toHaveLength(60);
  });

  it('refuses sizes and seeds it cannot use', () => {
    expect(runMaze(1, 5, 'prim', 1).error).toBeDefined();
    expect(runMaze(21, 5, 'prim', 1).error).toBeDefined();
    expect(runMaze(5, 5, 'prim', 1.5).error).toBeDefined();
  });

  it('has code whose markers point at real pseudocode lines', () => {
    for (const [sources, pseudocode] of [
      [backtrackerSources, backtrackerPseudocode],
      [primSources, primPseudocode],
    ] as const) {
      for (const source of Object.values(sources)) {
        const marked = parseCode(source).filter((line) => line.step !== undefined);
        expect(new Set(marked.map((line) => line.step)).size).toBe(pseudocode.length);
      }
    }
  });
});

describe('pages', () => {
  it('lists every topic with the ids and group it was given', () => {
    expect(topics.map((t) => t.id)).toEqual(['grid-pathfinding', 'a-star', 'flood-fill', 'maze-generation']);
    for (const topic of topics) {
      expect(topic.group).toBe('Grids and mazes');
      expect(topic.summary.length).toBeLessThan(190);
    }
  });

  it('opens the flood fill on the first preset, poured into the top-left room', () => {
    stage.step = 0;
    const html = renderToString(<>{topics.find((t) => t.id === 'flood-fill')!.render()}</>);
    expect(html).toContain('The paint goes in at (1, 1), a blank square');
  });

  for (const topic of topics) {
    it(`draws ${topic.id} at the start, part way and at the end`, () => {
      for (const step of [0, 'half', 'end'] as const) {
        stage.step = step;
        const html = renderToString(<>{topic.render()}</>);
        expect(html.length).toBeGreaterThan(200);
        expect(stage.total).toBeGreaterThan(0);
      }
    });
  }
});
