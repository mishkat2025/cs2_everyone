// The N-Queens page. A chessboard drawn in SVG: the square being tried is
// outlined in yellow, a rejected square shows the line along which a queen
// above attacks it, placed queens are green, and a queen taken off when the
// search backtracks is left as a dashed outline for one step.

import { useMemo, useState } from 'react';
import { Card, Counter, CounterRow, ErrorNote, Field, HowItWorks, PageHeader, Panel, Segmented, StepNote, Swatch, cx, inputClass } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { parseWhole } from './parse';
import { Board, PresetRow, StepCard, StrideChoice, strideSteps, type Stride } from './parts';
import { MAX_QUEENS, MIN_QUEENS, queensPseudocode, runQueens, type QueensMode, type QueensStep } from './queens';
import { queensSources } from './queensCode';
import { queensTrace } from './trace';

export const QUEENS_SUMMARY =
  'Place N queens on an N by N chessboard so that no two attack each other. Backtracking tries a square, and undoes it when a row runs out of safe squares.';

const MODES: { id: QueensMode; label: string }[] = [
  { id: 'first', label: 'First solution' },
  { id: 'all', label: 'Every solution' },
];

const PRESETS: { label: string; n: string; mode: QueensMode }[] = [
  { label: '4 queens, every solution: 2 found', n: '4', mode: 'all' },
  { label: '4 queens, first solution', n: '4', mode: 'first' },
  { label: '5 queens: no going back needed', n: '5', mode: 'first' },
  { label: '6 queens: 25 backtracks', n: '6', mode: 'first' },
  { label: '8 queens, first solution', n: '8', mode: 'first' },
  { label: '8 queens, all 92 solutions', n: '8', mode: 'all' },
];

const NO_STEPS: QueensStep[] = [];
const CELL = 64;
const LEFT = 34;
const TOP = 30;
/** Longer runs than this offer bigger jumps. */
const LONG_RUN = 300;

/** A crown inside the square whose top-left corner is (x, y). */
function Crown({ x, y, fill, stroke, dashed }: { x: number; y: number; fill: string; stroke: string; dashed?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M14 45 L10 21 L22 31 L32 14 L42 31 L54 21 L50 45 Z M14 49 H50 V55 H14 Z"
        fill={fill}
        stroke={stroke}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeDasharray={dashed ? '4 3' : undefined}
      />
    </g>
  );
}

/** The chessboard at one step. */
function QueensBoard({ n, step }: { n: number; step?: QueensStep }) {
  const queens = step?.queens ?? [];
  const width = LEFT + n * CELL + 6;
  const height = TOP + n * CELL + 6;
  const x = (col: number) => LEFT + col * CELL;
  const y = (row: number) => TOP + row * CELL;
  const centre = (row: number, col: number) => [x(col) + CELL / 2, y(row) + CELL / 2] as const;
  const searching = step && step.kind !== 'solution' && step.kind !== 'end';
  const label = step
    ? `${n} by ${n} board. Queens at ${queens.length === 0 ? 'no squares' : queens.map((col, row) => `row ${row} column ${col}`).join(', ')}.`
    : `An empty ${n} by ${n} board.`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mx-auto block w-full"
      // Never below 0.65 of its natural size, so the 18-unit labels stay about 12px; small boards fit a phone without scrolling.
      style={{ maxWidth: Math.max(460, n * 80), minWidth: Math.round(width * 0.65) }}
      role="img"
      aria-label={label}
    >
      {Array.from({ length: n }, (_, i) => (
        <g key={`labels-${i}`} fontFamily="var(--font-mono)" fontSize={18} fill="var(--muted)" textAnchor="middle" dominantBaseline="central">
          <text x={x(i) + CELL / 2} y={TOP / 2}>
            {i}
          </text>
          <text x={LEFT / 2} y={y(i) + CELL / 2} fontWeight={step && step.row === i && searching ? 700 : 400} fill={step && step.row === i && searching ? 'var(--ink)' : 'var(--muted)'}>
            {i}
          </text>
        </g>
      ))}
      {Array.from({ length: n * n }, (_, i) => {
        const row = Math.floor(i / n);
        const col = i % n;
        return <rect key={`sq-${i}`} x={x(col)} y={y(row)} width={CELL} height={CELL} fill={(row + col) % 2 === 0 ? 'var(--raised)' : 'var(--line)'} />;
      })}
      {/* The row being filled is tinted, so the visitor can follow the search downward. */}
      {searching && step.row < n && <rect x={x(0)} y={y(step.row)} width={n * CELL} height={CELL} fill="var(--compare)" opacity={0.12} />}
      <rect x={x(0)} y={y(0)} width={n * CELL} height={n * CELL} fill="none" stroke="var(--line-strong)" strokeWidth={2} />

      {queens.map((col, row) => {
        const attacking = step?.attack && step.attack.row === row;
        return (
          <g key={`q-${row}`}>
            {attacking && <rect x={x(col) + 3} y={y(row) + 3} width={CELL - 6} height={CELL - 6} fill="none" stroke="var(--danger)" strokeWidth={3} rx={3} />}
            <Crown x={x(col)} y={y(row)} fill="var(--done)" stroke="var(--on-signal)" />
          </g>
        );
      })}

      {step?.removed && <Crown x={x(step.removed.col)} y={y(step.removed.row)} fill="none" stroke="var(--swap)" dashed />}

      {step?.attack && step.tried && (
        <g>
          <line
            x1={centre(step.attack.row, step.attack.col)[0]}
            y1={centre(step.attack.row, step.attack.col)[1]}
            x2={centre(step.tried.row, step.tried.col)[0]}
            y2={centre(step.tried.row, step.tried.col)[1]}
            stroke="var(--danger)"
            strokeWidth={4}
            strokeLinecap="round"
          />
          {/* A cross on the rejected square, so the rejection is not shown by colour alone. */}
          <path
            d={`M${x(step.tried.col) + 20} ${y(step.tried.row) + 20} l24 24 m0 -24 l-24 24`}
            stroke="var(--danger)"
            strokeWidth={4}
            strokeLinecap="round"
          />
        </g>
      )}
      {step?.tried && <rect x={x(step.tried.col) + 2} y={y(step.tried.row) + 2} width={CELL - 4} height={CELL - 4} fill="none" stroke="var(--compare)" strokeWidth={4} rx={3} />}
    </svg>
  );
}

/** A small board for the list of solutions. */
function MiniBoard({ cols, index, latest }: { cols: number[]; index: number; latest: boolean }) {
  const n = cols.length;
  const size = 9;
  return (
    <li className={cx('flex flex-col items-center gap-1 rounded-md border p-1.5', latest ? 'border-done' : 'border-line')}>
      <svg viewBox={`0 0 ${n * size} ${n * size}`} width={n * size} height={n * size} role="img" aria-label={`Solution ${index + 1}: columns ${cols.join(', ')}`}>
        {cols.map((col, row) =>
          Array.from({ length: n }, (_, c) => (
            <rect
              key={`${row}-${c}`}
              x={c * size}
              y={row * size}
              width={size}
              height={size}
              fill={c === col ? 'var(--done)' : (row + c) % 2 === 0 ? 'var(--raised)' : 'var(--line)'}
            />
          )),
        )}
      </svg>
      <span className="font-mono text-xs text-ink-2">{cols.join('')}</span>
    </li>
  );
}

export function QueensPage() {
  const [nText, setNText] = useState('4');
  const [mode, setMode] = useState<QueensMode>('all');
  const [stride, setStride] = useState<Stride>('1');

  const parsed = useMemo(() => parseWhole(nText, 'the board size', MIN_QUEENS, MAX_QUEENS), [nText]);
  const trace = useMemo(() => (parsed.value === undefined ? undefined : runQueens(parsed.value, mode)), [parsed.value, mode]);
  const all = trace?.steps ?? NO_STEPS;
  const long = all.length > LONG_RUN;
  const steps = useMemo(() => (long ? strideSteps(all, stride) : all), [all, long, stride]);
  const player = usePlayer(steps.length, steps);
  const log = useMemo(() => (trace ? queensTrace(trace, steps) : undefined), [trace, steps]);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const n = trace?.n ?? 0;
  const found = trace ? trace.solutions.slice(0, current?.solutions ?? 0) : [];

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Recursion and backtracking']}
        title="N-Queens"
        summary={QUEENS_SUMMARY}
        stats={[
          { label: 'Solutions for 8 queens', value: '92' },
          { label: 'Squares tried for all 92', value: '15,720' },
          { label: 'Without backtracking', value: '8⁸ ≈ 16.7 million' },
          { label: 'Worst case, n by n board', value: 'O(n!) placements' },
          { label: 'Extra space', value: 'O(n): one queen per row' },
          { label: 'Posed by', value: 'Bezzel, 1848' },
        ]}
      />

      <Card title="Board size and goal">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <Field label="Queens (and board size)" help={`A whole number from ${MIN_QUEENS} to ${MAX_QUEENS}.`} className="max-w-72">
            <input type="number" min={MIN_QUEENS} max={MAX_QUEENS} value={nText} onChange={(event) => setNText(event.target.value)} className={cx(inputClass, 'w-28')} />
          </Field>
          <div className="min-w-0">
            <span className="mb-1.5 block text-sm font-medium text-ink">Stop after</span>
            <Segmented label="Stop after" options={MODES} current={mode} onChange={setMode} />
          </div>
          <PresetRow
            presets={PRESETS}
            onPick={(preset) => {
              setNText(preset.n);
              setMode(preset.mode);
              setStride(preset.n === '8' ? (preset.mode === 'all' ? '100' : '10') : '1');
            }}
          />
        </div>
        {parsed.error && <ErrorNote>{parsed.error} Boards of 2 and 3 have no solution, and boards above 8 would not fit.</ErrorNote>}
      </Card>

      <StepCard
        ready={!!trace}
        player={player}
        region="N-Queens, step by step"
        extra={long ? <StrideChoice stride={stride} onChange={setStride} total={all.length} /> : undefined}
        legend={
          <>
            <Swatch className="border-2 border-compare">Square being tried</Swatch>
            <Swatch className="bg-danger">Attack that rules it out</Swatch>
            <Swatch className="bg-done">Queen placed</Swatch>
            <Swatch className="border-2 border-dashed border-swap">Queen just taken off</Swatch>
          </>
        }
        code={<CodePanel sources={queensSources} pseudocode={queensPseudocode} line={current ? current.line : -1} />}
      >
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]">
          <Board caption="A queen attacks every square in its row, its column and both diagonals. There is one queen per row, so only the queens above the row being filled can attack it.">
            <QueensBoard n={n} step={current} />
          </Board>
          <Panel title="Queen in each row" hint="one call per row">
            <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
              {Array.from({ length: n }, (_, row) => {
                const col = current?.queens[row];
                const removed = current?.removed?.row === row;
                const working = current && current.row === row && current.kind !== 'solution' && current.kind !== 'end';
                return (
                  <li
                    key={row}
                    className={cx(
                      'flex h-9 items-center justify-between gap-3 rounded-md border px-3 font-mono text-sm transition-colors duration-200',
                      working ? 'border-compare bg-surface text-ink' : removed ? 'border-dashed border-swap text-ink-2' : col !== undefined ? 'border-done bg-key-soft text-ink' : 'border-line text-muted',
                    )}
                  >
                    <span>row {row}</span>
                    <span>{col !== undefined ? `column ${col}` : removed ? 'taken off' : working ? 'trying' : 'empty'}</span>
                  </li>
                );
              })}
            </ol>
          </Panel>
        </div>

        <StepNote>
          {current
            ? current.note
            : `Press play to place ${n} queens, one row at a time, starting at row 0, column 0. ${mode === 'all' ? 'The search keeps going after each solution until every square has been tried.' : 'The search stops at the first solution.'}`}
        </StepNote>
        {log && <StepLog trace={log} player={player} />}

        <CounterRow>
          <Counter label="Squares tried" value={current?.tries ?? 0} />
          <Counter label="Queens placed" value={current?.placements ?? 0} />
          <Counter label="Backtracks" value={current?.backtracks ?? 0} />
          <Counter label="Solutions" value={current?.solutions ?? 0} />
        </CounterRow>

        <Panel title="Solutions found" hint="the column of the queen in each row">
          {found.length === 0 ? (
            <p className="m-0 text-sm text-muted">None yet.</p>
          ) : (
            <ol className="scroll-thin m-0 flex max-h-72 list-none flex-wrap gap-2 overflow-y-auto p-0">
              {found.map((cols, i) => (
                <MiniBoard key={cols.join('')} cols={cols} index={i} latest={i === found.length - 1 && current?.kind === 'solution'} />
              ))}
            </ol>
          )}
        </Panel>
      </StepCard>

      <HowItWorks
        steps={[
          'A queen attacks along its row, its column and both diagonals. Two queens can never share a row, so each row gets exactly one queen.',
          'Start in row 0. Try its columns from left to right, and place a queen on the first square no queen above attacks.',
          'Then do the same for the next row. This is a recursive call: solve(row + 1) works on the rest of the board.',
          'If a row has no safe square left, that call gives up and returns. Back in the row above, the queen is taken off and moved to its next column. This undo is called backtracking.',
          'When every row has a queen, that is a solution. To find all of them, record it and keep backtracking until row 0 runs out of columns.',
          'Rejecting a square as soon as it is attacked cuts off every board that would have built on it. For 8 queens that means checking 15,720 squares instead of 16.7 million full boards.',
        ]}
      />
    </>
  );
}
