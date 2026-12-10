// The table picture every dynamic programming topic shares: a grid of square
// cells with a header along the top and down the left. The cell being worked
// out is yellow, the cells it reads are blue, filled cells are neutral and the
// path walked back at the end is green. Small arrows in a cell show which
// neighbour it took its value from, and longer arrows link a cell to the
// cells it reads when they are further away.

import type { ReactNode } from 'react';
import type { Cell, Dir, Link } from './table';

/** A header label, with an optional second line under it (an index, a weight ...). */
export interface Head {
  text: string;
  sub?: string;
}

/** A header can be lit: yellow while its letter or item is being looked at, green when it is part of the answer. */
export type HeadMark = 'current' | 'done';

// Arrows within one row are drawn as arcs under it.
export type { Link };

/** Positions in the drawing, handed to a topic that draws something of its own above the table. */
export interface Geometry {
  /** The left edge of a column of cells. */
  colX: (col: number) => number;
  /** The size of one cell. */
  cell: number;
  /** The top of the room above the table, and how tall it is. */
  top: number;
  height: number;
  /** The left edge and width of the header column. */
  headX: number;
  headWidth: number;
}

// Sizes in the drawing's own units. The picture is scaled to fill its box.
const CELL = 64;
const PAD = 6;
/** The picture never shrinks below this scale, so the smallest text stays at least 12px. */
const MIN_SCALE = 0.8;
const MAX_SCALE = 1.4;

type CellKind = 'empty' | 'filled' | 'current' | 'read' | 'path';

const cellFill: Record<CellKind, string> = {
  empty: 'none',
  filled: 'var(--raised)',
  current: 'var(--compare)',
  read: 'var(--plain)',
  path: 'var(--done)',
};
const linkStroke = { read: 'var(--plain)', current: 'var(--compare)', path: 'var(--done)' };
const headFill: Record<HeadMark, string> = { current: 'var(--compare)', done: 'var(--done)' };

const has = (cells: Cell[] | undefined, row: number, col: number) => !!cells?.some(([r, c]) => r === row && c === col);

/** The little arrow in a cell's corner pointing at the neighbour it came from. */
function DirArrow({ dir, x, y, colour }: { dir: Dir; x: number; y: number; colour: string }) {
  const mid = CELL / 2;
  const shapes: Record<Dir, { line: [number, number, number, number]; head: string }> = {
    diag: { line: [x + 19, y + 19, x + 7, y + 7], head: `${x + 7},${y + 14} ${x + 7},${y + 7} ${x + 14},${y + 7}` },
    up: { line: [x + mid, y + 16, x + mid, y + 5], head: `${x + mid - 4.5},${y + 9.5} ${x + mid},${y + 5} ${x + mid + 4.5},${y + 9.5}` },
    left: { line: [x + 19, y + mid, x + 6, y + mid], head: `${x + 11},${y + mid - 5} ${x + 6},${y + mid} ${x + 11},${y + mid + 5}` },
  };
  const { line, head } = shapes[dir];
  return (
    <g stroke={colour} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none">
      <line x1={line[0]} y1={line[1]} x2={line[2]} y2={line[3]} />
      <polyline points={head} />
    </g>
  );
}

/** A triangle arrowhead with its tip at (x, y), pointing along (dx, dy). */
function arrowHead(x: number, y: number, dx: number, dy: number) {
  const length = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / length, dy / length];
  const back = 11;
  const side = 6;
  return `${x},${y} ${x - ux * back - uy * side},${y - uy * back + ux * side} ${x - ux * back + uy * side},${y - uy * back - ux * side}`;
}

export function DpTable({
  label,
  rowHeads,
  colHeads,
  values,
  current,
  reads,
  path,
  rowMarks,
  colMarks,
  dirs,
  notes,
  links,
  headWidth = 1,
  above,
  arcRoom = 0,
}: {
  /** Read by screen readers: what the table shows at this step. */
  label: string;
  rowHeads: Head[];
  colHeads: Head[];
  /** What each cell shows. `null` is a cell that has not been worked out yet. */
  values: (string | null)[][];
  current?: Cell[];
  reads?: Cell[];
  path?: Cell[];
  rowMarks?: (HeadMark | undefined)[];
  colMarks?: (HeadMark | undefined)[];
  /** For each cell, the neighbours it took its value from. Only drawn once the cell is filled. */
  dirs?: (Dir[] | undefined)[][];
  /** A few characters in the bottom corner of a cell, for example "take". */
  notes?: (string | undefined)[][];
  links?: Link[];
  /** How many cells wide the header column is. */
  headWidth?: number;
  /** Room above the column headers for a topic's own drawing, for example bars. */
  above?: { height: number; draw: (geometry: Geometry) => ReactNode };
  /** Room under the table for the arcs of links that stay within one row. */
  arcRoom?: number;
}) {
  const rows = rowHeads.length;
  const cols = colHeads.length;
  const headW = headWidth * CELL;
  const aboveH = above?.height ?? 0;
  const headH = colHeads.some((head) => head.sub) ? 68 : 48;
  const headTop = PAD + aboveH;
  const gridTop = headTop + headH;
  const width = PAD * 2 + headW + cols * CELL;
  const height = gridTop + rows * CELL + arcRoom + PAD;

  const colX = (col: number) => PAD + headW + col * CELL;
  const rowY = (row: number) => gridTop + row * CELL;
  const centre = ([row, col]: Cell): [number, number] => [colX(col) + CELL / 2, rowY(row) + CELL / 2];

  const kind = (row: number, col: number): CellKind => {
    if (has(current, row, col)) return 'current';
    if (has(reads, row, col)) return 'read';
    if (has(path, row, col)) return 'path';
    return values[row]?.[col] === null || values[row]?.[col] === undefined ? 'empty' : 'filled';
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mx-auto block w-full"
      style={{ maxWidth: width * MAX_SCALE, minWidth: width * MIN_SCALE }}
      role="img"
      aria-label={label}
    >
      {above?.draw({ colX, cell: CELL, top: PAD, height: aboveH, headX: PAD, headWidth: headW })}

      {/* Column headers. */}
      {colHeads.map((head, col) => {
        const mark = colMarks?.[col];
        const cx = colX(col) + CELL / 2;
        return (
          <g key={`col-${col}`}>
            {mark && <rect x={colX(col) + 4} y={headTop + 4} width={CELL - 8} height={headH - 8} rx={4} fill={headFill[mark]} style={{ transition: 'fill 0.2s' }} />}
            <text
              x={cx}
              y={headTop + (head.sub ? 24 : headH / 2)}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="var(--font-mono)"
              fontSize={head.text.length > 3 ? 16 : 22}
              fontWeight={700}
              fill={mark ? 'var(--on-signal)' : 'var(--ink-2)'}
            >
              {head.text}
            </text>
            {head.sub && (
              <text x={cx} y={headTop + 49} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={15} fill={mark ? 'var(--on-signal)' : 'var(--muted)'}>
                {head.sub}
              </text>
            )}
          </g>
        );
      })}

      {/* Row headers. */}
      {rowHeads.map((head, row) => {
        const mark = rowMarks?.[row];
        const cy = rowY(row) + CELL / 2;
        const cx = PAD + headW / 2;
        return (
          <g key={`row-${row}`}>
            {mark && <rect x={PAD + 4} y={rowY(row) + 4} width={headW - 8} height={CELL - 8} rx={4} fill={headFill[mark]} style={{ transition: 'fill 0.2s' }} />}
            <text
              x={cx}
              y={head.sub ? cy - 9 : cy}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="var(--font-mono)"
              fontSize={head.text.length * 13 > headW - 10 ? 16 : 22}
              fontWeight={700}
              fill={mark ? 'var(--on-signal)' : 'var(--ink-2)'}
            >
              {head.text}
            </text>
            {head.sub && (
              <text x={cx} y={cy + 15} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={15} fill={mark ? 'var(--on-signal)' : 'var(--muted)'}>
                {head.sub}
              </text>
            )}
          </g>
        );
      })}

      {/* The cells. */}
      {values.map((rowValues, row) =>
        rowValues.map((value, col) => {
          const k = kind(row, col);
          const x = colX(col);
          const y = rowY(row);
          const onSignal = k === 'current' || k === 'read' || k === 'path';
          const ink = onSignal ? 'var(--on-signal)' : 'var(--ink)';
          const note = value !== null ? notes?.[row]?.[col] : undefined;
          const cellDirs = value !== null ? dirs?.[row]?.[col] : undefined;
          const text = value ?? '';
          return (
            <g key={`${row}-${col}`}>
              <rect
                x={x + 2}
                y={y + 2}
                width={CELL - 4}
                height={CELL - 4}
                rx={4}
                fill={cellFill[k]}
                stroke={k === 'empty' ? 'var(--line-strong)' : k === 'filled' ? 'var(--line-strong)' : cellFill[k]}
                strokeWidth={1.5}
                strokeDasharray={k === 'empty' ? '4 4' : undefined}
                style={{ transition: 'fill 0.2s, stroke 0.2s' }}
              />
              {cellDirs?.map((dir) => <DirArrow key={dir} dir={dir} x={x} y={y} colour={onSignal ? 'var(--on-signal)' : 'var(--muted)'} />)}
              <text
                // Nudged right when an arrow sits on the left edge; arrows at the top and notes at the bottom leave the middle free.
                x={x + CELL / 2 + (cellDirs?.some((dir) => dir !== 'up') ? 5 : 0)}
                y={y + CELL / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontSize={text.length > 3 ? 16 : text.length > 2 ? 19 : 24}
                fontWeight={700}
                fill={ink}
              >
                {text}
              </text>
              {note && (
                <text x={x + CELL - 7} y={y + CELL - 9} textAnchor="end" fontFamily="var(--font-mono)" fontSize={15} fill={onSignal ? 'var(--on-signal)' : 'var(--muted)'}>
                  {note}
                </text>
              )}
            </g>
          );
        }),
      )}

      {/* Arrows from the cells that were read to the cell being worked out. */}
      {links?.map((link, i) => {
        const stroke = linkStroke[link.tone ?? 'read'];
        const [x1, y1] = centre(link.from);
        const [x2, y2] = centre(link.to);
        if (link.from[0] === link.to[0]) {
          // Same row: an arc that dips under the row.
          const bottom = rowY(link.from[0]) + CELL - 1;
          const depth = Math.min(Math.max(arcRoom - 10, 12), 16 + 9 * Math.abs(link.to[1] - link.from[1]));
          const controlY = bottom + depth * 2;
          const midX = (x1 + x2) / 2;
          return (
            <g key={`link-${i}`} style={{ transition: 'stroke 0.2s' }}>
              <path d={`M ${x1} ${bottom} Q ${midX} ${controlY} ${x2} ${bottom}`} fill="none" stroke={stroke} strokeWidth={3} strokeLinecap="round" />
              <polygon points={arrowHead(x2, bottom, x2 - midX, bottom - controlY)} fill={stroke} />
            </g>
          );
        }
        const [dx, dy] = [x2 - x1, y2 - y1];
        const length = Math.hypot(dx, dy) || 1;
        const [ux, uy] = [dx / length, dy / length];
        // Start and stop at the edges of the two squares, not their centres.
        const edge = CELL / 2 / Math.max(Math.abs(ux), Math.abs(uy)) + 2;
        const [sx, sy] = [x1 + ux * edge, y1 + uy * edge];
        const [ex, ey] = [x2 - ux * edge, y2 - uy * edge];
        return (
          <g key={`link-${i}`}>
            <line x1={sx} y1={sy} x2={ex} y2={ey} stroke={stroke} strokeWidth={3} strokeLinecap="round" />
            <polygon points={arrowHead(ex, ey, ux, uy)} fill={stroke} />
          </g>
        );
      })}
    </svg>
  );
}
