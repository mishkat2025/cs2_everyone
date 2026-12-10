// Shapes shared by the dynamic programming topics. Every one of them fills a
// table, so every trace records the same few things per step: the table so
// far, the cell being worked out, the cells it read, and the path walked back.

/** A cell of a table: its row and column, both counted from 0. */
export type Cell = readonly [row: number, col: number];

/** Which neighbour a cell took its value from. */
export type Dir = 'diag' | 'up' | 'left';

/** An arrow from one cell to another, for cells that are read from further away than a neighbour. */
export interface Link {
  from: Cell;
  to: Cell;
  /** Blue for a cell being read, yellow for the current one, green along the walk back. */
  tone?: 'read' | 'current' | 'path';
}

/** A table being filled in. `null` is a cell that has not been worked out yet. */
export type Grid = (number | null)[][];

/** What every step of every table topic carries. */
export interface TableStep {
  /** One or two plain sentences: what happened in this step and why. */
  note: string;
  /** The line of pseudocode this step belongs to. */
  line: number;
  /** The table as it stands after this step. */
  table: Grid;
  /** The cell being worked out (yellow). */
  current: Cell[];
  /** The cells it reads (blue). */
  reads: Cell[];
  /** The cells walked back so far (green). */
  path: Cell[];
}

/** A table of `rows` by `cols` cells that are all still empty. */
export const emptyGrid = (rows: number, cols: number): Grid => Array.from({ length: rows }, () => Array<number | null>(cols).fill(null));

/** A copy of a table, so a step keeps the table as it was at that moment. */
export const copyGrid = (grid: Grid): Grid => grid.map((row) => [...row]);

/** Shows a number for a note or a cell: infinity as the ∞ sign. */
export const show = (value: number | null | undefined) => (value === null || value === undefined ? '' : value === Infinity ? '∞' : String(value));
