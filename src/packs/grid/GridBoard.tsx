// The one grid picture of this pack: crisp squares on the stage board, as
// wide as the card allows. Each square is a plain div, so a 500-square grid
// stays cheap to redraw on every step. With `onPaint` the visitor can click
// or drag across squares with a mouse, a pen or a finger (pointer events).

import { useRef, type PointerEvent, type ReactNode } from 'react';
import { cx } from '../../components/ui';

export function GridBoard({
  cols,
  rows,
  label,
  cellClass,
  cellContent,
  onPaint,
  onPaintEnd,
  maxCell = 46,
  minWidth,
  caption,
}: {
  cols: number;
  rows: number;
  /** What the picture shows, for screen readers. */
  label: string;
  /** The fill of one square, as class names written out in full. */
  cellClass: (cell: number) => string;
  /** Anything drawn inside a square: a letter, numbers, a marker. */
  cellContent?: (cell: number) => ReactNode;
  /**
   * Called with the square under the pointer when it goes down (first = true),
   * and for every square it crosses while held down.
   */
  onPaint?: (cell: number, first: boolean) => void;
  onPaintEnd?: () => void;
  /** The largest a square may grow, in pixels, so small grids do not become huge. */
  maxCell?: number;
  /** Below this width (pixels) the board scrolls sideways instead of shrinking. */
  minWidth?: number;
  caption?: ReactNode;
}) {
  const board = useRef<HTMLDivElement>(null);
  const drawing = useRef(false);
  const last = useRef(-1);

  /** The square under the pointer, or -1 outside the grid. */
  const cellAt = (event: PointerEvent<HTMLDivElement>): number => {
    const box = board.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return -1;
    const col = Math.floor(((event.clientX - box.left) / box.width) * cols);
    const row = Math.floor(((event.clientY - box.top) / box.height) * rows);
    if (col < 0 || col >= cols || row < 0 || row >= rows) return -1;
    return row * cols + col;
  };

  /** Every square on the straight line from `from` to `to`, so a quick drag leaves no gaps. */
  const squaresBetween = (from: number, to: number): number[] => {
    const r0 = Math.floor(from / cols);
    const c0 = from % cols;
    const r1 = Math.floor(to / cols);
    const c1 = to % cols;
    const count = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));
    const out: number[] = [];
    for (let t = 1; t <= count; t++) {
      out.push(Math.round(r0 + ((r1 - r0) * t) / count) * cols + Math.round(c0 + ((c1 - c0) * t) / count));
    }
    return out;
  };

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (!onPaint || event.button !== 0) return;
    const cell = cellAt(event);
    if (cell < 0) return;
    event.preventDefault();
    try {
      board.current?.setPointerCapture(event.pointerId);
    } catch {
      // Some browsers refuse capture for synthetic pointers; drawing still works inside the grid.
    }
    drawing.current = true;
    last.current = cell;
    onPaint(cell, true);
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!onPaint || !drawing.current) return;
    const cell = cellAt(event);
    if (cell < 0 || cell === last.current) return;
    for (const square of squaresBetween(last.current, cell)) onPaint(square, false);
    last.current = cell;
  };

  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = -1;
    onPaintEnd?.();
  };

  const squares: number[] = [];
  for (let i = 0; i < cols * rows; i++) squares.push(i);

  return (
    <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-3 sm:p-4">
      <div className="mx-auto" style={{ maxWidth: cols * maxCell, minWidth }}>
        <div
          ref={board}
          role="img"
          aria-label={label}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onLostPointerCapture={up}
          className={cx('grid gap-px border border-line bg-line select-none', onPaint && 'cursor-crosshair touch-none')}
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {squares.map((cell) => (
            <div key={cell} className={cx('relative aspect-square overflow-hidden transition-colors duration-200', cellClass(cell))}>
              {cellContent?.(cell)}
            </div>
          ))}
        </div>
      </div>
      {caption && <p className="m-0 mt-3 max-w-[72ch] text-sm text-muted">{caption}</p>}
    </div>
  );
}

/** A letter in the middle of a square, for the start and the goal. */
export function SquareLetter({ children }: { children: ReactNode }) {
  return (
    <span className="absolute inset-0 flex items-center justify-center font-mono text-xs font-bold text-on-accent sm:text-sm">{children}</span>
  );
}

/** The mark for mud: a smaller square inside, kept whatever the search does to the square. */
export function MudMark() {
  return <span aria-hidden="true" className="absolute inset-[30%] rounded-sm bg-violet" />;
}
