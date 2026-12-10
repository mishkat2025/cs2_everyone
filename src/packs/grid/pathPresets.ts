// Ready-made grids for the pathfinding page. Each is drawn for whatever size
// the page is using, so the same preset works on a phone and a wide screen.

import { type GridMap, MUD, WALL, cellAt, emptyMap } from './grid';
import { runMaze } from './maze';

export type PresetId = 'empty' | 'gap' | 'trap' | 'maze' | 'mud';

export const GRID_SIZES = [
  { id: 'large', label: '31 by 17', cols: 31, rows: 17 },
  { id: 'small', label: '15 by 9', cols: 15, rows: 9 },
] as const;
export type GridSize = (typeof GRID_SIZES)[number]['id'];

export const PATH_PRESETS: { id: PresetId; label: string; hint: string }[] = [
  {
    id: 'gap',
    label: 'Wall with a gap',
    hint: 'Greedy runs straight at the wall, then slides along it to the gap. A* looks at more squares, but makes sure no cheaper path is missed.',
  },
  { id: 'empty', label: 'Empty', hint: 'Watch the shape each search spreads in.' },
  {
    id: 'trap',
    label: 'U-shaped trap',
    hint: 'The start sits in a cup of walls that opens away from the goal. Greedy and A* fill the cup before they find the way out.',
  },
  { id: 'maze', label: 'A maze', hint: 'One route only, so every search finds the same path.' },
  { id: 'mud', label: 'Weighted mud', hint: 'Mud costs 5 a square. BFS wades through; Dijkstra and A* go round.' },
];

/** The map a preset draws at the given size. */
export function presetMap(id: PresetId, cols: number, rows: number): GridMap {
  const mid = Math.floor(rows / 2);
  const left = Math.floor(cols / 4);
  const right = cols - 1 - left;
  const map = emptyMap(cols, rows, cellAt(mid, left, cols), cellAt(mid, right, cols));
  const set = (r: number, c: number, terrain: typeof WALL | typeof MUD) => {
    if (r >= 0 && r < rows && c >= 0 && c < cols) map.terrain[cellAt(r, c, cols)] = terrain;
  };

  switch (id) {
    case 'empty':
      return map;
    case 'gap': {
      const wallCol = Math.floor(cols / 2);
      for (let r = 0; r < rows; r++) if (r !== 1) set(r, wallCol, WALL);
      return map;
    }
    case 'trap': {
      // A cup of walls around the goal side of the start, open at the back.
      const reach = Math.max(2, Math.floor(rows / 2) - 2);
      const front = left + reach;
      for (let r = mid - reach; r <= mid + reach; r++) set(r, front, WALL);
      for (let c = left - reach + 1; c <= front; c++) {
        set(mid - reach, c, WALL);
        set(mid + reach, c, WALL);
      }
      return map;
    }
    case 'maze': {
      const maze = runMaze((cols - 1) / 2, (rows - 1) / 2, 'backtracker', 7, false);
      maze.open.forEach((open, i) => {
        if (!open) map.terrain[i] = WALL;
      });
      map.start = cellAt(1, 1, cols);
      map.goal = cellAt(rows - 2, cols - 2, cols);
      return map;
    }
    case 'mud': {
      map.start = cellAt(mid, 2, cols);
      map.goal = cellAt(mid, cols - 3, cols);
      const centre = Math.floor(cols / 2);
      const half = Math.max(1, Math.floor(cols / 10));
      for (let r = 1; r < rows - 1; r++) for (let c = centre - half; c <= centre + half; c++) set(r, c, MUD);
      return map;
    }
  }
}
