// The Sudoku solver page. The 9 by 9 grid is drawn in SVG: the cell being
// filled shows the digit being tried in yellow, a rejected digit shows the
// cell that already holds it and the row, column or box they share, and an
// undo leaves the cleared cell dashed for one step.

import { useMemo, useState } from 'react';
import { Card, Counter, CounterRow, ErrorNote, Field, HowItWorks, PageHeader, Panel, StepNote, Swatch, cx, inputClass } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Board, PresetRow, StepCard, StrideChoice, strideSteps, type Stride } from './parts';
import { cellName, parsePuzzle, runSudoku, sudokuPseudocode, type SudokuStep } from './sudoku';
import { sudokuSources } from './sudokuCode';
import { sudokuTrace } from './trace';

export const SUDOKU_SUMMARY =
  'Fill a 9 by 9 grid so every row, column and box holds 1 to 9. Backtracking tries each digit in turn and rubs out its last choice when it gets stuck.';

/** Lays a puzzle out as nine rows of nine, the way it is shown in the text box. */
const asRows = (puzzle: string) => Array.from({ length: 9 }, (_, r) => puzzle.slice(r * 9, r * 9 + 9)).join('\n');

const PRESETS: { label: string; puzzle: string; stride: Stride }[] = [
  { label: 'Nearly finished: 30 empty cells', puzzle: '534..8....7..9.3481.8342567.59.6142...68..7917.392.8..9.15.7.842.74..6.5.45.86179', stride: '1' },
  { label: '40 empty cells: 543 tries', puzzle: '534....1267...5.4....34..67...7.14....6.537...1.9...5.961537284287......3..2.6179', stride: '10' },
  { label: 'No solution: one given changed', puzzle: '534..8....7..9.3481.8342567.59.6142...68..7917.392.8..9.15.3.842.74..6.5.45.86179', stride: '1' },
  { label: 'A classic puzzle: 51 empty cells', puzzle: '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79', stride: '100' },
  { label: 'Built to defeat this method', puzzle: '..............3.85..1.2.......5.7.....4...1...9.......5......73..2.1........4...9', stride: '100' },
];

const NO_STEPS: SudokuStep[] = [];
const CELL = 50;
const LEFT = 26;
const TOP = 24;
const SIZE = 9 * CELL;
/** Longer runs than this offer bigger jumps. */
const LONG_RUN = 400;

const rowOf = (cell: number) => Math.floor(cell / 9);
const colOf = (cell: number) => cell % 9;

/** The grid at one step. */
function SudokuGrid({ puzzle, step }: { puzzle: Uint8Array; step?: SudokuStep }) {
  const grid = step?.grid ?? puzzle;
  const x = (cell: number) => LEFT + colOf(cell) * CELL;
  const y = (cell: number) => TOP + rowOf(cell) * CELL;
  const solved = step?.kind === 'solved';
  const trying = step && (step.kind === 'place' || step.kind === 'reject') ? step.cell : -1;

  // The row, column or box shared with the cell that rules the digit out.
  let unit: { x: number; y: number; w: number; h: number } | undefined;
  if (step?.conflict) {
    const r = rowOf(step.cell);
    const c = colOf(step.cell);
    if (step.conflict.unit === 'row') unit = { x: LEFT, y: TOP + r * CELL, w: SIZE, h: CELL };
    else if (step.conflict.unit === 'column') unit = { x: LEFT + c * CELL, y: TOP, w: CELL, h: SIZE };
    else unit = { x: LEFT + (c - (c % 3)) * CELL, y: TOP + (r - (r % 3)) * CELL, w: 3 * CELL, h: 3 * CELL };
  }

  const filled = Array.from(grid).filter((v, i) => v !== 0 && puzzle[i] === 0).length;
  const label = `Sudoku grid with ${Array.from(puzzle).filter(Boolean).length} given digits and ${filled} digits written by the solver.${
    trying >= 0 ? ` Trying ${step!.digit} at ${cellName(trying)}.` : ''
  }`;

  return (
    <svg viewBox={`0 0 ${LEFT + SIZE + 4} ${TOP + SIZE + 4}`} className="mx-auto block w-full" style={{ maxWidth: 640, minWidth: 280 }} role="img" aria-label={label}>
      <rect x={LEFT} y={TOP} width={SIZE} height={SIZE} fill="var(--surface)" />
      {Array.from({ length: 9 }, (_, i) => (
        <g key={`axis-${i}`} fontFamily="var(--font-mono)" fontSize={20} fill="var(--muted)" textAnchor="middle" dominantBaseline="central">
          <text x={LEFT + i * CELL + CELL / 2} y={TOP / 2}>
            {i + 1}
          </text>
          <text x={LEFT / 2} y={TOP + i * CELL + CELL / 2}>
            {i + 1}
          </text>
        </g>
      ))}

      {Array.from({ length: 81 }, (_, cell) => {
        const value = grid[cell];
        const given = puzzle[cell] !== 0;
        const isTrying = cell === trying;
        const isConflict = step?.conflict?.cell === cell;
        let fill = 'none';
        let fillOpacity = 1;
        if (isTrying) fill = 'var(--compare)';
        else if (isConflict) [fill, fillOpacity] = ['var(--danger)', 0.3];
        else if (given) [fill, fillOpacity] = ['var(--plain)', 0.22];
        else if (value !== 0) fill = solved ? 'var(--done)' : 'var(--raised)';
        const shown = isTrying ? step!.digit : value;
        const onFill = isTrying || (solved && !given && value !== 0);
        return (
          <g key={`cell-${cell}`}>
            <rect x={x(cell)} y={y(cell)} width={CELL} height={CELL} fill={fill} fillOpacity={fillOpacity} style={{ transition: 'fill 0.2s' }} />
            {shown !== 0 && (
              <text
                x={x(cell) + CELL / 2}
                y={y(cell) + CELL / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontSize={24}
                fontWeight={given || isTrying ? 700 : 500}
                fill={onFill ? 'var(--on-signal)' : given ? 'var(--ink)' : 'var(--ink-2)'}
              >
                {shown}
              </text>
            )}
          </g>
        );
      })}

      {/* Thin lines between cells, thick lines between boxes. */}
      {Array.from({ length: 10 }, (_, i) => (
        <g key={`line-${i}`} stroke={i % 3 === 0 ? 'var(--muted)' : 'var(--line-strong)'} strokeWidth={i % 3 === 0 ? 2.5 : 1}>
          <line x1={LEFT + i * CELL} y1={TOP} x2={LEFT + i * CELL} y2={TOP + SIZE} />
          <line x1={LEFT} y1={TOP + i * CELL} x2={LEFT + SIZE} y2={TOP + i * CELL} />
        </g>
      ))}

      {unit && <rect x={unit.x + 2} y={unit.y + 2} width={unit.w - 4} height={unit.h - 4} fill="none" stroke="var(--danger)" strokeWidth={2.5} strokeDasharray="7 5" rx={3} />}
      {step?.conflict && <rect x={x(step.conflict.cell) + 3} y={y(step.conflict.cell) + 3} width={CELL - 6} height={CELL - 6} fill="none" stroke="var(--danger)" strokeWidth={3} rx={3} />}
      {step?.kind === 'reject' && (
        // A stroke through the rejected digit, so the rejection is not shown by colour alone.
        <line x1={x(step.cell) + 12} y1={y(step.cell) + CELL - 12} x2={x(step.cell) + CELL - 12} y2={y(step.cell) + 12} stroke="var(--danger)" strokeWidth={3.5} strokeLinecap="round" />
      )}
      {step?.stuck !== undefined && (
        <rect x={x(step.stuck) + 3} y={y(step.stuck) + 3} width={CELL - 6} height={CELL - 6} fill="none" stroke="var(--compare)" strokeWidth={3} rx={3} />
      )}
      {step?.cleared !== undefined && (
        <rect x={x(step.cleared) + 4} y={y(step.cleared) + 4} width={CELL - 8} height={CELL - 8} fill="none" stroke="var(--swap)" strokeWidth={2.5} strokeDasharray="5 4" rx={3} />
      )}
    </svg>
  );
}

type DigitState = 'later' | 'tried' | 'reject' | 'place';

// Written out in full so Tailwind can see the class names.
const digitClass: Record<DigitState, string> = {
  later: 'border-line-strong bg-raised text-ink-2',
  tried: 'border-line text-muted line-through',
  reject: 'border-danger bg-danger-soft text-ink line-through',
  place: 'border-done bg-done text-on-signal',
};

/** The nine digits for the cell the step is about: which are used up, and which is being tried. */
function DigitStrip({ step }: { step?: SudokuStep }) {
  const cell = step?.kind === 'undo' ? step.cleared! : step?.cell ?? -1;
  if (!step || cell < 0) return <p className="m-0 text-sm text-muted">Shows the digits tried at the cell being filled.</p>;
  const state = (d: number): DigitState => {
    if (d < step.digit || (step.kind === 'undo' && d === step.digit)) return 'tried';
    if (d === step.digit) return step.kind === 'reject' ? 'reject' : 'place';
    return 'later';
  };
  return (
    <div>
      <p className="m-0 mb-2 text-sm text-ink-2">{cellName(cell).replace(/^r/, 'R')}</p>
      <ol className="m-0 grid list-none grid-cols-9 gap-1 p-0" aria-label="Digits for this cell">
        {Array.from({ length: 9 }, (_, i) => i + 1).map((d) => (
          <li key={d} className={cx('flex h-9 items-center justify-center rounded-md border font-mono text-base font-semibold transition-colors duration-200', digitClass[state(d)])}>
            {d}
          </li>
        ))}
      </ol>
      <p className="m-0 mt-2 text-sm text-muted">Struck through: tried and ruled out, or rubbed out later.</p>
    </div>
  );
}

export function SudokuPage() {
  const [text, setText] = useState(asRows(PRESETS[0].puzzle));
  const [stride, setStride] = useState<Stride>('1');

  const parsed = useMemo(() => parsePuzzle(text), [text]);
  const trace = useMemo(() => (parsed.value ? runSudoku(parsed.value) : undefined), [parsed.value]);
  const all = trace?.steps ?? NO_STEPS;
  const long = all.length > LONG_RUN;
  const steps = useMemo(() => (long ? strideSteps(all, stride) : all), [all, long, stride]);
  const player = usePlayer(steps.length, steps);
  const log = useMemo(() => (trace ? sudokuTrace(trace, steps) : undefined), [trace, steps]);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const emptyCount = trace ? Array.from(trace.puzzle).filter((v) => v === 0).length : 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Recursion and backtracking']}
        title="Sudoku solver"
        summary={SUDOKU_SUMMARY}
        stats={[
          { label: 'Digits per cell', value: 'up to 9' },
          { label: 'Best case, no undos', value: 'at most 9e tries' },
          { label: 'Worst case, e empty cells', value: '9ᵉ tries' },
          { label: 'Call stack', value: 'one call per empty cell' },
          { label: 'Fewest givens for one answer', value: '17' },
        ]}
      />

      <Card title="The puzzle">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
          <Field label="Puzzle" help="81 characters, row by row: a digit for a given cell and a dot for an empty one." className="w-full max-w-sm">
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={9}
              spellCheck={false}
              autoComplete="off"
              className={cx(inputClass, 'h-auto w-full py-2 leading-6')}
            />
          </Field>
          <div className="min-w-0 flex-1 basis-72">
            <PresetRow
              presets={PRESETS}
              onPick={(preset) => {
                setText(asRows(preset.puzzle));
                setStride(preset.stride);
              }}
            />
            <p className="m-0 mt-4 max-w-[72ch] text-base text-ink-2">
              The solver does nothing clever: it fills the empty cells in reading order and tries 1, 2, 3 and so on in each. That is why some puzzles take tens of
              thousands of tries. The first preset finishes in a few hundred, so it is good for watching every step.
            </p>
          </div>
        </div>
        {parsed.error && <ErrorNote>{parsed.error}</ErrorNote>}
      </Card>

      <StepCard
        ready={!!trace}
        player={player}
        region="Sudoku solver, step by step"
        extra={long ? <StrideChoice stride={stride} onChange={setStride} total={all.length} /> : undefined}
        legend={
          <>
            <Swatch className="bg-plain-soft border border-plain">Given</Swatch>
            <Swatch className="bg-compare">Digit being tried</Swatch>
            <Swatch className="bg-danger">Cell that rules it out</Swatch>
            <Swatch className="border-2 border-compare">Cell that ran out of digits</Swatch>
            <Swatch className="border-2 border-dashed border-swap">Just rubbed out</Swatch>
            <Swatch className="bg-done">Solved</Swatch>
          </>
        }
        code={<CodePanel sources={sudokuSources} pseudocode={sudokuPseudocode} line={current ? current.line : -1} />}
      >
        {trace && (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
            <Board caption="Every row, column and 3 by 3 box must hold the digits 1 to 9 once each. The solver's own digits are grey until the puzzle is solved.">
              <SudokuGrid puzzle={trace.puzzle} step={current} />
            </Board>
            <div className="flex min-w-0 flex-col gap-4">
              <Panel title="Digits for this cell">
                <DigitStrip step={current} />
              </Panel>
              <Panel title="Empty cells left" hint={`of ${emptyCount}`}>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-2xl font-semibold text-ink tabular-nums">{current?.empty ?? emptyCount}</span>
                  <span className="h-3 flex-1 overflow-hidden rounded-sm bg-raised">
                    <span
                      className={cx('block h-full transition-[width] duration-200', current?.kind === 'solved' ? 'bg-done' : 'bg-compare')}
                      style={{ width: `${emptyCount === 0 ? 0 : (100 * (emptyCount - (current?.empty ?? emptyCount))) / emptyCount}%` }}
                    />
                  </span>
                </div>
                <p className="m-0 mt-2 text-sm text-muted">Each filled cell is one call waiting on the call stack.</p>
              </Panel>
            </div>
          </div>
        )}

        <StepNote error={current?.kind === 'impossible' || current?.kind === 'gave-up'}>
          {current
            ? current.note
            : `Press play to fill the ${emptyCount} empty cells. The first is at ${trace ? cellName(trace.puzzle.indexOf(0)) : 'the top left'}, and the solver starts by trying 1 there.`}
        </StepNote>
        {log && <StepLog trace={log} player={player} />}

        <CounterRow>
          <Counter label="Digits tried" value={(current?.tries ?? 0).toLocaleString('en-GB')} />
          <Counter label="Digits written" value={(current?.placements ?? 0).toLocaleString('en-GB')} />
          <Counter label="Rubbed out" value={(current?.undos ?? 0).toLocaleString('en-GB')} />
        </CounterRow>
      </StepCard>

      <HowItWorks
        steps={[
          'Find the first empty cell, reading left to right and top to bottom.',
          'Try the digits 1 to 9 in turn. A digit that is already in the same row, column or 3 by 3 box is ruled out at once.',
          'Write in the first digit that fits, then call the same function again for the next empty cell.',
          'If a cell has no digit left to try, an earlier choice must be wrong. That call returns, and the cell before it is rubbed out and tries its next digit. This is backtracking.',
          'When no empty cell is left, the puzzle is solved. If the very first empty cell runs out of digits, there is no solution at all.',
          'Trying digits in order is simple but can be slow. Smarter solvers fill the cell with the fewest digits left first, which usually needs far fewer tries.',
        ]}
      />
    </>
  );
}
