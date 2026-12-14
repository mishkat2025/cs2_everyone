// The view for the two keyless transposition ciphers (rail fence and
// columnar). Both work the same way: write the letters into a grid in one
// order, then read them out in a different order.

import { useEffect, useRef } from 'react';
import { getMotionPreference } from '../../motion';
import type { GridTrace, Mode } from '../../ciphers/types';
import { Stage } from '../../structures/parts';
import { Panel, StepNote, cx, inputTone, outputName, outputTone, softTone } from '../ui';

/** A grid this narrow (in columns) leaves room beside it, so the notes move up next to it on a wide screen. */
const NARROW_COLUMNS = 8;

export function GridView({ trace, step, mode }: { trace: GridTrace; step: number; mode: Mode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const current = step > 0 ? trace.steps[step - 1] : undefined;
  const inTone = inputTone(mode);
  const outTone = outputTone(mode);

  // Replay the steps so far to find out what each cell holds right now.
  const written = new Map<string, string>();
  const read = new Map<string, string>();
  for (const s of trace.steps.slice(0, step)) {
    (s.phase === 'write' ? written : read).set(`${s.r},${s.c}`, s.ch);
  }

  // Keep the current cell in view when the grid is wider than the screen.
  useEffect(() => {
    const box = scroller.current;
    const cell = box?.querySelector<HTMLElement>('[data-current]');
    if (!box || !cell) return;
    const offset = cell.getBoundingClientRect().left - box.getBoundingClientRect().left;
    box.scrollTo({ left: box.scrollLeft + offset - box.clientWidth / 2 + cell.clientWidth / 2, behavior: getMotionPreference() === 'full' ? 'smooth' : 'auto' });
  }, [step]);

  const phase = current?.phase ?? 'write';
  const { columnLabels, rowLabels } = trace;
  // The labels take the first row and column, so the letters move over by one.
  const rowOffset = columnLabels ? 1 : 0;
  const colOffset = rowLabels ? 1 : 0;
  const narrow = trace.cols <= NARROW_COLUMNS;
  const soFar = current?.out ?? '';

  /** Where a step's cell is, in words: "rail 2, column 5". */
  const place = (r: number, c: number) =>
    `${(rowLabels?.[r] ?? `Row ${r + 1}`).toLowerCase()}, column ${columnLabels?.[c] ?? c + 1}`;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ol className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
        <PhaseCard number={1} active={phase === 'write'} caption={trace.writeCaption} />
        <PhaseCard number={2} active={phase === 'read'} caption={trace.readCaption} />
      </ol>

      <div
        className={cx(
          'grid gap-4',
          narrow && 'xl:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] xl:items-start 2xl:grid-cols-[minmax(0,40rem)_minmax(0,1fr)]',
        )}
      >
        <Stage>
          <div ref={scroller} className="scroll-thin overflow-x-auto p-2">
            {/*
              Every column is at least 2.5rem wide and grows to 4.5rem (5.5rem in a
              narrow grid) when there is room. A long message scrolls sideways.
            */}
            <div
              role="img"
              aria-label={gridLabel(trace, written, read)}
              className="grid w-full min-w-min justify-center gap-1.5 font-mono"
              style={{
                gridTemplateColumns: `${rowLabels ? 'auto ' : ''}repeat(${trace.cols}, minmax(2.5rem, ${narrow ? 5.5 : 4.5}rem))`,
              }}
            >
              {/* Column numbers above the table, and row or rail names on its left. The current ones light up. */}
              {columnLabels?.map((label, c) => (
                <div
                  key={`col-${c}`}
                  style={{ gridRow: 1, gridColumn: c + 1 + colOffset }}
                  className={cx(
                    'flex h-7 items-center justify-center rounded-md text-sm font-semibold tabular-nums transition-colors',
                    current?.c === c ? 'bg-compare text-on-signal' : 'text-muted',
                  )}
                >
                  {label}
                </div>
              ))}
              {rowLabels?.map((label, r) => (
                <div
                  key={`row-${r}`}
                  style={{ gridRow: r + 1 + rowOffset, gridColumn: 1 }}
                  className={cx(
                    // Sticky, so the rail names stay in view while a long message scrolls sideways.
                    'sticky left-0 z-20 flex items-center justify-end rounded-md px-2.5 font-sans text-sm font-semibold whitespace-nowrap transition-colors',
                    current?.r === r ? 'bg-compare text-on-signal' : 'bg-sunken text-muted',
                  )}
                >
                  {label}
                </div>
              ))}

              {trace.slots.map(({ r, c }) => {
                const id = `${r},${c}`;
                const isCurrent = current?.r === r && current.c === c;
                const readLetter = read.get(id);
                const writtenLetter = written.get(id);
                return (
                  <div
                    key={id}
                    data-current={isCurrent ? '' : undefined}
                    style={{ gridRow: r + 1 + rowOffset, gridColumn: c + 1 + colOffset }}
                    className={cx(
                      'flex aspect-square items-center justify-center rounded-md border text-xl transition-all duration-200 sm:text-2xl',
                      readLetter !== undefined
                        ? cx(softTone[outTone], 'font-bold text-ink')
                        : writtenLetter !== undefined
                          ? cx(softTone[inTone], 'font-bold text-ink')
                          : 'border-dashed border-line-strong bg-raised text-muted',
                      isCurrent && 'z-10 scale-110 ring-2 ring-compare',
                    )}
                  >
                    {readLetter ?? writtenLetter ?? ''}
                  </div>
                );
              })}
            </div>
          </div>
        </Stage>

        {/* Beside a narrow grid the notes are stacked. Under a wide one they sit side by side. */}
        <div className={cx('grid min-w-0 gap-4', !narrow && 'xl:grid-cols-2 xl:items-start')}>
          <StepNote>
            {current
              ? current.phase === 'write'
                ? `Step ${step} of ${trace.steps.length}. Write ${current.ch} at ${place(current.r, current.c)}.`
                : `Step ${step} of ${trace.steps.length}. Read ${current.ch} from ${place(current.r, current.c)}.`
              : 'Press play, or step forward, to write the letters in and then read them out.'}
          </StepNote>

          <Panel title={`${outputName(mode)} read so far`} hint={soFar ? `${soFar.length} of ${trace.output.length}` : undefined}>
            {soFar ? (
              <p className="m-0 font-mono text-xl leading-snug font-semibold break-all text-ink">{soFar}</p>
            ) : (
              <p className="m-0 text-sm text-muted">Nothing has been read out yet. The letters are written in first.</p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

/** What the grid holds right now, for screen readers. */
function gridLabel(trace: GridTrace, written: Map<string, string>, read: Map<string, string>): string {
  const rows = Array.from({ length: trace.rows }, (_, r) =>
    trace.slots
      .filter((slot) => slot.r === r)
      .map((slot) => read.get(`${slot.r},${slot.c}`) ?? written.get(`${slot.r},${slot.c}`) ?? 'empty')
      .join(' '),
  );
  return `A grid of ${trace.rows} rows and ${trace.cols} columns. ${rows.map((row, r) => `${trace.rowLabels?.[r] ?? `Row ${r + 1}`}: ${row}`).join('. ')}`;
}

function PhaseCard({ number, active, caption }: { number: number; active: boolean; caption: string }) {
  return (
    <li
      aria-current={active ? 'step' : undefined}
      className={cx(
        'flex items-start gap-3 rounded-lg border px-4 py-3 text-base leading-relaxed transition-colors',
        active ? 'border-accent bg-accent-soft text-ink' : 'border-line text-muted',
      )}
    >
      <span
        className={cx(
          'flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-sm font-semibold',
          active ? 'bg-accent text-on-accent' : 'border border-line-strong',
        )}
      >
        {number}
      </span>
      <span>{caption}</span>
    </li>
  );
}
