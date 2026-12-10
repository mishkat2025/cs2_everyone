// Flood fill, the paint-bucket tool: from one square, repaint every square of
// the same colour that can be reached by moving to neighbours of that colour.
// Squares wait in a to-do list. Taken from the front, it is a queue and the
// paint spreads in rings; taken from the back, it is a stack and the paint
// runs off in one direction first. Each square is painted as it is added, so
// it is never added twice.

import { cellName, listWords, neighbours, plural } from './grid';

/** The paints a picture can use. Index 0 is the bare canvas. */
export const PAINTS = [
  { id: 0, name: 'blank', char: '.' },
  { id: 1, name: 'blue', char: 'b' },
  { id: 2, name: 'orange', char: 'o' },
  { id: 3, name: 'violet', char: 'v' },
  { id: 4, name: 'cyan', char: 'c' },
] as const;

export interface Picture {
  cols: number;
  rows: number;
  /** One paint index per square, row by row. */
  pixels: number[];
}

export type Order = 'queue' | 'stack';

export const floodPseudocode = [
  'flood_fill(image, start, new):',
  '  old ← image[start]; if old = new: stop',
  '  image[start] ← new, put start in the to-do list',
  '  while the to-do list is not empty:',
  '    u ← take one out (queue: the oldest, stack: the newest)',
  '    for each neighbour v of u:',
  '      if image[v] = old:',
  '        image[v] ← new, put v in the to-do list',
];

export interface FloodStep {
  line: number;
  note: string;
  /** The square taken out of the to-do list, or -1. */
  current: number;
  /** Squares painted in this step. */
  painted: number[];
  /** The to-do list after this step, next one out first. */
  todo: number[];
  /** Squares painted so far. */
  count: number;
}

export interface FloodTrace {
  steps: FloodStep[];
  /** The picture when the fill is finished. */
  result: number[];
  /** For every square, the order in which it was painted (1, 2, 3 ...), or 0. */
  paintOrder: number[];
  error?: string;
}

/** Reads a picture drawn as rows of the paint letters ('.', 'b', 'o', 'v', 'c'), separated by '/'. */
export function parsePicture(text: string): Picture | undefined {
  const lines = text.split('/').map((line) => line.trim());
  const cols = lines[0]?.length ?? 0;
  if (cols === 0 || lines.some((line) => line.length !== cols)) return undefined;
  const pixels: number[] = [];
  for (const line of lines) {
    for (const ch of line) {
      const paint = PAINTS.find((p) => p.char === ch);
      if (!paint) return undefined;
      pixels.push(paint.id);
    }
  }
  return { cols, rows: lines.length, pixels };
}

export function runFlood(picture: Picture, start: number, paint: number, order: Order, diagonal = false): FloodTrace {
  const { cols, rows, pixels } = picture;
  const image = pixels.slice();
  const paintOrder = new Array<number>(cols * rows).fill(0);
  if (start < 0 || start >= cols * rows) {
    return { steps: [], result: image, paintOrder, error: 'Click a square of the picture to choose where the paint goes.' };
  }
  const name = (cell: number) => cellName(cell, cols);
  const old = image[start];
  const colour = (id: number) => PAINTS[id].name;
  if (old === paint) {
    return {
      steps: [
        {
          line: 1,
          note: `${name(start)} is already ${colour(paint)}, so there is nothing to do. Without this check the fill would never know which squares it had painted.`,
          current: start,
          painted: [],
          todo: [],
          count: 0,
        },
      ],
      result: image,
      paintOrder,
    };
  }

  const steps: FloodStep[] = [];
  const todo = [start];
  image[start] = paint;
  let count = 1;
  paintOrder[start] = 1;
  const list = order === 'queue' ? 'queue' : 'stack';
  // The to-do list as the page shows it: the square that comes out next first.
  const shown = () => (order === 'queue' ? todo.slice() : todo.slice().reverse());
  steps.push({
    line: 2,
    note: `${name(start)} is ${colour(old)}. Paint it ${colour(paint)} and put it in the ${list}. From now on, only ${colour(old)} squares next to painted ones will be painted.`,
    current: -1,
    painted: [start],
    todo: shown(),
    count,
  });

  while (todo.length > 0) {
    const u = order === 'queue' ? todo.shift()! : todo.pop()!;
    const painted: number[] = [];
    for (const v of neighbours(u, cols, rows, diagonal)) {
      if (image[v] !== old) continue;
      image[v] = paint;
      paintOrder[v] = ++count;
      todo.push(v);
      painted.push(v);
    }
    steps.push({
      line: painted.length > 0 ? 7 : 4,
      note: `Took ${name(u)} from the ${order === 'queue' ? 'front of the queue' : 'top of the stack'}. ${
        painted.length > 0
          ? `${plural(painted.length, 'neighbour was', 'neighbours were')} still ${colour(old)}: painted ${listWords(painted.map(name))} and added ${
              painted.length === 1 ? 'it' : 'them'
            }.`
          : `No neighbour is ${colour(old)} any more, so nothing is added.`
      }${todo.length === 0 ? ` The ${list} is empty: the fill is done, ${plural(count, 'square')} painted.` : ''}`,
      current: u,
      painted,
      todo: shown(),
      count,
    });
  }
  return { steps, result: image, paintOrder };
}

/** The picture after the first `step` steps. */
export function pictureAt(picture: Picture, steps: FloodStep[], step: number, paint: number): number[] {
  const image = picture.pixels.slice();
  for (let i = 0; i < step && i < steps.length; i++) for (const cell of steps[i].painted) image[cell] = paint;
  return image;
}
