// The previews for the grid topics: a search spreading over a grid, A* heading for its goal, paint flooding a
// shape, and a maze being carved and then solved. Each is a small grid of squares, coloured by the topic's own
// steps. There is no text in these pictures: at this size a square is about seven pixels wide.

import { runAStar } from '../../packs/grid/astar';
import { parsePicture, pictureAt, runFlood } from '../../packs/grid/floodFill';
import { WALL, parseMap, type GridMap } from '../../packs/grid/grid';
import { CARVED, ROCK, ROUTE, SEEN, UNCARVED, WAITING, mazeStateAt, runMaze } from '../../packs/grid/maze';
import { presetMap } from '../../packs/grid/pathPresets';
import { FRONTIER, PATH, VISITED, runSearch, stateAt } from '../../packs/grid/pathfinding';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, HEIGHT, PAD, WIDTH, type Tone } from '../parts';

export const ids = ['grid-pathfinding', 'a-star', 'flood-fill', 'maze-generation'];

// ---------- The fixed inputs ----------

// Pathfinding: the page's own first preset, "Wall with a gap", drawn 9 squares by 5, searched breadth-first.
// A queue makes the search spread in rings, which is the shape a learner should recognise, and the gap at the
// top forces the path to bend.
export const SEARCH_MAP: GridMap = presetMap('gap', 9, 5);
export const SEARCH_KIND = 'bfs';

// A*: the page's first example, "Wall in the way", with the Manhattan guess the page starts with. The search
// heads for the goal, meets the wall and slides round its top, leaving most of the grid untouched.
export const ASTAR_MAP = '......../...#..../.S.#..G./...#..../...#..../........';
export const ASTAR_GUESS = 'manhattan';

// Flood fill: a blue box with a blank inside, and orange paint poured in the middle. With a queue the paint
// spreads in rings until the blue stops it, and the blank squares outside the box stay blank.
export const FLOOD_PICTURE = '.bbbbbbb./.b.....b./.b.....b./.b.....b./.bbbbbbb.';
export const FLOOD_START = 2 * 9 + 4;
export const FLOOD_PAINT = 2;
export const FLOOD_ORDER = 'queue';

// Maze: the page's "Tiny, to step through" example: 4 cells by 3, the backtracker, seed 3. Twelve cells make
// a picture of 9 squares by 7, small enough to see every passage.
export const MAZE = { w: 4, h: 3, method: 'backtracker', seed: 3 } as const;

// ---------- The frames ----------

interface SearchFrame {
  kind: 'search';
  cols: number;
  rows: number;
  walls: boolean[];
  /** UNSEEN, FRONTIER, VISITED or PATH for every square, as the page's own stateAt gives them. */
  marks: number[];
  current: number;
  start: number;
  goal: number;
}

interface AStarFrame {
  kind: 'astar';
  cols: number;
  rows: number;
  walls: boolean[];
  open: number[];
  closed: number[];
  current: number;
  path: number[];
  start: number;
  goal: number;
}

interface FloodFrame {
  kind: 'flood';
  cols: number;
  rows: number;
  /** One paint number per square: 0 blank, 1 blue, 2 orange. */
  pixels: number[];
  /** The square taken out of the to-do list, or -1. */
  current: number;
  /** The squares painted in this step. */
  painted: number[];
}

interface MazeFrame {
  kind: 'maze';
  cols: number;
  rows: number;
  /** ROCK, UNCARVED, CARVED, WAITING, SEEN or ROUTE for every square, as the page's own mazeStateAt gives them. */
  marks: number[];
  current: number;
}

export type GridFrame = SearchFrame | AStarFrame | FloodFrame | MazeFrame;

/** The numbers 0 to n: every moment of a run of n steps, from before the first step to after the last. */
const moments = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);

function searchFrames(): SearchFrame[] {
  const map = SEARCH_MAP;
  const { steps } = runSearch(map, SEARCH_KIND);
  const walls = map.terrain.map((terrain) => terrain === WALL);
  return sample(moments(steps.length)).map((at) => {
    const state = stateAt(map, steps, at);
    return { kind: 'search', cols: map.cols, rows: map.rows, walls, marks: [...state.marks], current: state.current, start: map.start, goal: map.goal };
  });
}

function astarFrames(): AStarFrame[] {
  const map = parseMap(ASTAR_MAP)!;
  const { steps } = runAStar(map, ASTAR_GUESS);
  const walls = map.terrain.map((terrain) => terrain === WALL);
  const base = { kind: 'astar' as const, cols: map.cols, rows: map.rows, walls, start: map.start, goal: map.goal };
  // Before the first step only the start is waiting in the open list.
  const before: AStarFrame = { ...base, open: [map.start], closed: [], current: -1, path: [] };
  return sample([before, ...steps.map((step): AStarFrame => ({ ...base, open: step.open, closed: step.closed, current: step.current, path: step.path ?? [] }))]);
}

function floodFrames(): FloodFrame[] {
  const picture = parsePicture(FLOOD_PICTURE)!;
  const { steps } = runFlood(picture, FLOOD_START, FLOOD_PAINT, FLOOD_ORDER);
  return sample(moments(steps.length)).map((at) => {
    // The last frame is the finished picture, so nothing in it is marked as still being worked on.
    const step = at > 0 && at < steps.length ? steps[at - 1] : undefined;
    return {
      kind: 'flood',
      cols: picture.cols,
      rows: picture.rows,
      pixels: pictureAt(picture, steps, at, FLOOD_PAINT),
      current: step?.current ?? -1,
      painted: step?.painted ?? [],
    };
  });
}

function mazeFrames(): MazeFrame[] {
  const trace = runMaze(MAZE.w, MAZE.h, MAZE.method, MAZE.seed);
  return sample(moments(trace.steps.length)).map((at) => ({
    kind: 'maze',
    cols: trace.cols,
    rows: trace.rows,
    marks: [...mazeStateAt(trace, at)],
    current: at > 0 ? trace.steps[at - 1].current : -1,
  }));
}

function frames(id: string): GridFrame[] | undefined {
  switch (id) {
    case 'grid-pathfinding':
      return searchFrames();
    case 'a-star':
      return astarFrames();
    case 'flood-fill':
      return floodFrames();
    case 'maze-generation':
      return mazeFrames();
    default:
      return undefined;
  }
}

// ---------- The drawing ----------

interface Look {
  tone: Tone;
  opacity?: number;
}

/** A grid of squares, as large as fits, in the middle of the picture. A square keeps its key, so its colour fades. */
function Squares({ cols, rows, look }: { cols: number; rows: number; look: (square: number) => Look }) {
  const pitch = Math.min((WIDTH - 2 * PAD) / cols, (HEIGHT - 2 * PAD) / rows);
  const left = (WIDTH - cols * pitch) / 2;
  const top = (HEIGHT - rows * pitch) / 2;
  const gap = 0.8;
  return (
    <Canvas>
      {Array.from({ length: cols * rows }, (_, square) => {
        const { tone, opacity } = look(square);
        return (
          <Box
            key={square}
            x={left + (square % cols) * pitch + gap / 2}
            y={top + Math.floor(square / cols) * pitch + gap / 2}
            w={pitch - gap}
            h={pitch - gap}
            tone={tone}
            opacity={opacity}
          />
        );
      })}
    </Canvas>
  );
}

/** Pathfinding: grey walls, the yellow frontier spreading, blue squares already visited, and the green path. */
function Search({ frame }: { frame: SearchFrame }) {
  const look = (square: number): Look => {
    if (frame.walls[square]) return { tone: 'idle' };
    if (frame.marks[square] === PATH) return { tone: 'done' };
    if (square === frame.start || square === frame.goal) return { tone: 'accent' };
    if (square === frame.current) return { tone: 'move' };
    if (frame.marks[square] === FRONTIER) return { tone: 'look' };
    if (frame.marks[square] === VISITED) return { tone: 'plain' };
    return { tone: 'faint' };
  };
  return <Squares cols={frame.cols} rows={frame.rows} look={look} />;
}

/** A*: the open list in yellow, closed squares in blue, the square just taken in pink, and the green path. */
function AStar({ frame }: { frame: AStarFrame }) {
  const open = new Set(frame.open);
  const closed = new Set(frame.closed);
  const path = new Set(frame.path);
  const look = (square: number): Look => {
    if (frame.walls[square]) return { tone: 'idle' };
    if (path.has(square)) return { tone: 'done' };
    if (square === frame.start || square === frame.goal) return { tone: 'accent' };
    if (square === frame.current) return { tone: 'move' };
    if (open.has(square)) return { tone: 'look' };
    if (closed.has(square)) return { tone: 'plain' };
    return { tone: 'faint' };
  };
  return <Squares cols={frame.cols} rows={frame.rows} look={look} />;
}

/** Flood fill: a blue shape on a blank canvas, and orange paint spreading inside it. */
function Flood({ frame }: { frame: FloodFrame }) {
  const look = (square: number): Look => {
    if (square === frame.current) return { tone: 'look' };
    if (frame.painted.includes(square)) return { tone: 'move' };
    if (frame.pixels[square] === FLOOD_PAINT) return { tone: 'cipher' };
    return { tone: frame.pixels[square] === 0 ? 'faint' : 'plain' };
  };
  return <Squares cols={frame.cols} rows={frame.rows} look={look} />;
}

/** Maze: grey rock, passages opening in it with the stack in yellow, then the solver in blue and the green route. */
function Maze({ frame }: { frame: MazeFrame }) {
  const look = (square: number): Look => {
    const mark = frame.marks[square];
    if (mark === ROUTE) return { tone: 'done' };
    if (square === frame.current) return { tone: 'move' };
    if (mark === WAITING) return { tone: 'look' };
    if (mark === SEEN) return { tone: 'plain' };
    if (mark === CARVED) return { tone: 'faint' };
    // A cell the carving has not reached is still rock, a little lighter so the cells can be told from the walls.
    if (mark === UNCARVED) return { tone: 'idle', opacity: 0.55 };
    return { tone: mark === ROCK ? 'idle' : 'faint' };
  };
  return <Squares cols={frame.cols} rows={frame.rows} look={look} />;
}

function Picture({ frame: given }: { frame: unknown }) {
  const frame = given as GridFrame;
  switch (frame.kind) {
    case 'search':
      return <Search frame={frame} />;
    case 'astar':
      return <AStar frame={frame} />;
    case 'flood':
      return <Flood frame={frame} />;
    case 'maze':
      return <Maze frame={frame} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
