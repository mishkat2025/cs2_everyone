// The grid shared by every page in this pack: a rectangle of squares, each
// open, a wall or mud. Squares are numbered row by row from the top left, so
// square i sits at row floor(i / cols) and column i % cols.

/** What a square is made of. Mud can be crossed but costs more. */
export const OPEN = 0;
export const WALL = 1;
export const MUD = 2;
export type Terrain = typeof OPEN | typeof WALL | typeof MUD;

/** Stepping onto an open square costs 1, onto mud this much. */
export const MUD_COST = 5;

export interface GridMap {
  cols: number;
  rows: number;
  /** One entry per square, row by row. */
  terrain: Terrain[];
  start: number;
  goal: number;
}

export const rowOf = (cell: number, cols: number) => Math.floor(cell / cols);
export const colOf = (cell: number, cols: number) => cell % cols;
export const cellAt = (row: number, col: number, cols: number) => row * cols + col;

/** A square's name as the notes write it: (row, column), counting from 0. */
export const cellName = (cell: number, cols: number) => `(${rowOf(cell, cols)}, ${colOf(cell, cols)})`;

/** The cost of stepping onto a square. */
export const costOf = (terrain: Terrain) => (terrain === MUD ? MUD_COST : 1);

/**
 * The squares next to `cell`, in the order every algorithm here looks at them:
 * up, right, down, left. With `diagonal`, the four corners follow.
 */
export function neighbours(cell: number, cols: number, rows: number, diagonal = false): number[] {
  const r = rowOf(cell, cols);
  const c = colOf(cell, cols);
  const moves = diagonal ? MOVES_8 : MOVES_4;
  const out: number[] = [];
  for (const [dr, dc] of moves) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(nr * cols + nc);
  }
  return out;
}

const MOVES_4 = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
] as const;
const MOVES_8 = [...MOVES_4, [-1, 1], [1, 1], [1, -1], [-1, -1]] as const;

/** Manhattan distance: how many up, down, left and right moves apart two squares are. */
export function manhattan(a: number, b: number, cols: number): number {
  return Math.abs(rowOf(a, cols) - rowOf(b, cols)) + Math.abs(colOf(a, cols) - colOf(b, cols));
}

/** An empty map with start and goal in place. */
export function emptyMap(cols: number, rows: number, start: number, goal: number): GridMap {
  return { cols, rows, terrain: new Array<Terrain>(cols * rows).fill(OPEN), start, goal };
}

/**
 * Reads a map drawn as text: '#' wall, '~' mud, 'S' start, 'G' goal, anything
 * else open. Rows are separated by '/' or new lines. Used by presets and tests.
 */
export function parseMap(text: string): GridMap | undefined {
  const lines = text
    .split(/[/\n]/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return undefined;
  const cols = lines[0].length;
  if (lines.some((line) => line.length !== cols)) return undefined;
  const rows = lines.length;
  const terrain: Terrain[] = [];
  let start = -1;
  let goal = -1;
  lines.forEach((line, r) =>
    [...line].forEach((ch, c) => {
      terrain.push(ch === '#' ? WALL : ch === '~' ? MUD : OPEN);
      if (ch === 'S') start = r * cols + c;
      if (ch === 'G') goal = r * cols + c;
    }),
  );
  if (start < 0 || goal < 0 || start === goal) return undefined;
  return { cols, rows, terrain, start, goal };
}

/** The map as text again, one string per row, in the form parseMap reads. */
export function mapRows(map: GridMap): string[] {
  const out: string[] = [];
  for (let r = 0; r < map.rows; r++) {
    let line = '';
    for (let c = 0; c < map.cols; c++) {
      const i = r * map.cols + c;
      line += i === map.start ? 'S' : i === map.goal ? 'G' : map.terrain[i] === WALL ? '#' : map.terrain[i] === MUD ? '~' : '.';
    }
    out.push(line);
  }
  return out;
}

/**
 * A small seeded random number generator (mulberry32). The same seed always
 * gives the same numbers, so a maze can be made again exactly.
 * Returns a function that gives a whole number from 0 to n - 1.
 */
export function seededPick(seed: number): (n: number) => number {
  let state = seed | 0;
  return (n: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const unit = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return Math.floor(unit * n);
  };
}

/** Joins words with commas and a final "and": "a, b and c". */
export function listWords(words: string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** "1 square", "3 squares". */
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
