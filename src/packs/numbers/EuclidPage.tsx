// The Euclid page: an a by b rectangle cut into the largest squares that
// fit, one division at a time, beside the table of remainders. The extended
// mode adds the s and t columns that give a × x + b × y = gcd.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Segmented, SimLayout, StepNote, Swatch, cx } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { MAX_EUCLID, article, runEuclid, type EuclidMode, type EuclidStep, type EuclidTrace, type Square } from './euclid';
import { euclidPseudocode, euclidSources } from './euclidCode';
import { attempt, fmt, signed } from './parse';
import { Board, Examples, IntField } from './parts';
import { euclidTrace } from './trace';

export const EUCLID_SUMMARY =
  'Finds the greatest common divisor of two numbers by repeated remainders, pictured as cutting a rectangle into squares. The extended version also finds the x and y that RSA needs.';

const MODES: { id: EuclidMode; label: string }[] = [
  { id: 'gcd', label: 'gcd only' },
  { id: 'extended', label: 'gcd, x and y' },
];

const PRESETS: { label: string; a: string; b: string; mode: EuclidMode }[] = [
  { label: '1071 and 462: three divisions', a: '1071', b: '462', mode: 'gcd' },
  { label: '1071 and 462, extended', a: '1071', b: '462', mode: 'extended' },
  { label: '89 and 55: Fibonacci, the slowest case', a: '89', b: '55', mode: 'gcd' },
  { label: '100 and 7: many squares at once', a: '100', b: '7', mode: 'gcd' },
  { label: '36 and 60: smaller first, so they swap', a: '36', b: '60', mode: 'gcd' },
  { label: '17 and 60: an inverse for RSA', a: '17', b: '60', mode: 'extended' },
];

const NO_STEPS: EuclidStep[] = [];

export function EuclidPage() {
  const [a, setA] = useState('1071');
  const [b, setB] = useState('462');
  const [mode, setMode] = useState<EuclidMode>('gcd');

  const { result: trace, error } = useMemo(() => attempt(() => runEuclid(a, b, mode)), [a, b, mode]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (trace ? euclidTrace(trace) : undefined), [trace]);

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Numbers']}
        title="Euclid's algorithm"
        summary={EUCLID_SUMMARY}
        stats={[
          { label: 'Divisions', value: 'O(log min(a, b))' },
          { label: 'Best / average / worst', value: '1 / O(log min(a, b)) / O(log min(a, b)) divisions' },
          { label: 'Extra memory', value: 'O(1): a few numbers' },
          { label: 'Slowest inputs', value: 'Fibonacci neighbours' },
          { label: 'Written down', value: 'about 300 BC' },
          { label: 'Used in', value: 'RSA key generation' },
        ]}
      />

      <Card title="Two numbers" subtitle="The rectangle is a wide and b tall. Every square cut from it has whole-number sides.">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <IntField label="a" value={a} onChange={setA} tone="plain" help={`From 1 to ${fmt(MAX_EUCLID)}.`} />
          <IntField label="b" value={b} onChange={setB} tone="plain" help={`From 1 to ${fmt(MAX_EUCLID)}.`} />
          <div className="pb-7">
            <span className="mb-1.5 block text-sm font-medium text-ink">What to work out</span>
            <Segmented label="What to work out" options={MODES} current={mode} onChange={setMode} />
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples
          presets={PRESETS}
          onPick={(preset) => {
            setA(preset.a);
            setB(preset.b);
            setMode(preset.mode);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="border border-plain bg-plain-soft">Rectangle still to cut</Swatch>
            <Swatch className="bg-compare">Square cut in this step</Swatch>
            <Swatch className="border border-line-strong bg-raised">Cut earlier</Swatch>
            <Swatch className="bg-done">gcd by gcd squares</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Euclid's algorithm, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={euclidSources[trace.mode]} pseudocode={euclidPseudocode[trace.mode]} line={current?.line ?? -1} />}>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] 2xl:grid-cols-1 min-[1800px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <Board>
                  <Rectangle trace={trace} step={current} />
                </Board>
                {trace.mode === 'gcd' ? <RemainderTable trace={trace} step={current} /> : <ExtendedTable trace={trace} step={current} />}
              </div>
              <StepNote>
                {current
                  ? current.note
                  : `What is the largest square that tiles ${article(trace.a)} ${trace.a} by ${trace.b} rectangle exactly? Its side is gcd(${trace.a}, ${trace.b}). Cut off the biggest squares that fit, then do the same to what is left. Press play, or step forward.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Divisions" value={current ? current.rows - (trace.mode === 'gcd' ? 0 : 2) : 0} />
                <Counter label="Squares cut" value={fmt(current?.squaresShown ?? 0)} />
                <Counter label="gcd" value={current?.done ? trace.gcd : '?'} />
                {trace.mode === 'extended' && (
                  <>
                    <Counter label="x" value={current?.done ? signed(trace.x) : '?'} />
                    <Counter label="y" value={current?.done ? signed(trace.y) : '?'} />
                  </>
                )}
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the numbers above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'A number that divides both a and b also divides a − b, and so a − q × b for any q. So gcd(a, b) = gcd(b, a mod b): the remainder keeps every common divisor.',
          'In the picture, a mod b is what is left after cutting as many b by b squares as fit. A square that tiles the leftover piece also tiles the squares, so it tiles the whole rectangle.',
          'Repeat with the smaller rectangle. The numbers shrink fast: every two divisions at least halve the larger one, so even huge numbers need few steps.',
          'When the remainder is 0 the squares fit exactly, and the last divisor is the gcd. Neighbouring Fibonacci numbers are the slowest case, because every quotient is 1.',
          'The extended version keeps two extra columns, s and t, with r = a × s + b × t on every row. Each new row is the row two above minus q times the row above.',
          'On the row where r is the gcd, s and t are the x and y. When the gcd is 1, x is the inverse of a modulo b: this is how RSA works out its private key (see the RSA page, #rsa).',
        ]}
      />
    </>
  );
}

const soft = (token: string) => `color-mix(in srgb, var(${token}) 20%, var(--surface))`;

/** More squares than this from one division are drawn as one strip: they would be too thin to tell apart. */
const STRIP_FROM = 200;

/** Something drawn in the rectangle: one square, or a strip of many squares of the same division. */
interface Piece {
  x: number;
  y: number;
  w: number;
  h: number;
  side: number;
  division: number;
  /** The index of its first square, and how many squares it covers. */
  first: number;
  count: number;
}

/** The first `shown` squares, with very long runs from one division merged into strips (100 by 1 draws 100 squares, 99 999 by 1 one strip). */
export function pieces(squares: Square[], shown: number): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; i < shown; ) {
    const division = squares[i].division;
    let j = i;
    while (j < shown && squares[j].division === division) j++;
    if (j - i > STRIP_FROM) {
      const [first, last] = [squares[i], squares[j - 1]];
      out.push({ x: first.x, y: first.y, w: last.x + last.side - first.x, h: last.y + last.side - first.y, side: first.side, division, first: i, count: j - i });
    } else {
      for (let k = i; k < j; k++) {
        const square = squares[k];
        out.push({ x: square.x, y: square.y, w: square.side, h: square.side, side: square.side, division, first: k, count: 1 });
      }
    }
    i = j;
  }
  return out;
}

/** The rectangle with the squares cut so far. Drawn in the rectangle's own units, so any a and b fit. */
function Rectangle({ trace, step }: { trace: EuclidTrace; step?: EuclidStep }) {
  const { a, b, squares } = trace;
  const big = Math.max(a, b);
  const pad = big * 0.09;
  const font = big * 0.036;
  const shown = step?.squaresShown ?? 0;
  const lastDivision = trace.divisions.length - 1;
  const rest = step?.rest ?? { x: 0, y: 0, w: a, h: b };
  return (
    <svg
      viewBox={`${-pad} ${-pad} ${a + 2 * pad} ${b + 2 * pad}`}
      className="mx-auto block max-h-[30rem] w-full"
      role="img"
      aria-label={`${article(a) === 'an' ? 'An' : 'A'} ${a} by ${b} rectangle with ${shown} squares cut from it.`}
    >
      {rest.w > 0 && rest.h > 0 && !step?.done && (
        <rect x={rest.x} y={rest.y} width={rest.w} height={rest.h} fill={soft('--plain')} stroke="var(--plain)" strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
      )}
      {pieces(squares, shown).map((piece) => {
        const fresh = step !== undefined && piece.first >= step.freshFrom && !step.done;
        const final = step?.done && piece.division === lastDivision;
        const fill = final ? 'var(--done)' : fresh ? 'var(--compare)' : 'var(--raised)';
        const labelled = piece.count === 1 && piece.side >= big * 0.07;
        return (
          <g key={piece.first}>
            <rect
              x={piece.x}
              y={piece.y}
              width={piece.w}
              height={piece.h}
              fill={fill}
              stroke="var(--line-strong)"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
              style={{ transition: 'fill 0.2s' }}
            />
            {labelled && (
              <text
                x={piece.x + piece.side / 2}
                y={piece.y + piece.side / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontWeight={700}
                fontSize={Math.min(piece.side * 0.3, font * 1.3)}
                fill={final || fresh ? 'var(--on-signal)' : 'var(--ink-2)'}
              >
                {piece.side}
              </text>
            )}
          </g>
        );
      })}
      <rect x={0} y={0} width={a} height={b} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      <text x={a / 2} y={-pad * 0.4} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={font} fill="var(--ink)">
        a = {a}
      </text>
      <text
        x={-pad * 0.4}
        y={b / 2}
        textAnchor="middle"
        fontFamily="var(--font-mono)"
        fontSize={font}
        fill="var(--ink)"
        transform={`rotate(-90 ${-pad * 0.4} ${b / 2})`}
      >
        b = {b}
      </text>
    </svg>
  );
}

const th = 'px-3 py-2 text-left text-sm font-semibold text-ink-2';
const td = 'px-3 py-2 font-mono text-base tabular-nums text-ink transition-colors duration-200';

/** a = q × b + r, one row per division. */
function RemainderTable({ trace, step }: { trace: EuclidTrace; step?: EuclidStep }) {
  const rows = trace.divisions.slice(0, step?.rows ?? 0);
  return (
    <div className="scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line bg-sunken">
      <table className="w-full border-collapse">
        <thead className="border-b border-line">
          <tr>
            <th className={th}>a</th>
            <th className={th}>b</th>
            <th className={th}>q</th>
            <th className={th}>r</th>
            <th className={th}>a = q × b + r</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const now = step !== undefined && step.line === 3 && step.division === index;
            const last = step?.done && index === rows.length - 1;
            return (
              <tr key={index} className={cx('border-b border-line transition-colors duration-(--duration-fast) last:border-b-0', now && 'bg-compare/20')}>
                <td className={td}>{row.a}</td>
                <td className={cx(td, last && 'font-bold')}>
                  {row.b}
                  {last && (
                    <span className="ml-2">
                      <Tag>gcd</Tag>
                    </span>
                  )}
                </td>
                <td className={td}>{row.q}</td>
                <td className={td}>{row.r}</td>
                <td className={cx(td, 'text-ink-2')}>
                  {row.a} = {row.q} × {row.b} + {row.r}
                </td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="px-3 py-3 text-sm text-muted">
                One row for each division. None yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/** The extended table: q, r, s, t on every row, and the check r = a × s + b × t. */
function ExtendedTable({ trace, step }: { trace: EuclidTrace; step?: EuclidStep }) {
  const count = step?.rows ?? 2;
  const rows = trace.ext.slice(0, count);
  const answerRow = step?.done ? rows.length - 2 : -1;
  return (
    <div className="scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line bg-sunken">
      <table className="w-full border-collapse">
        <thead className="border-b border-line">
          <tr>
            <th className={th}>q</th>
            <th className={th}>r</th>
            <th className={th}>s</th>
            <th className={th}>t</th>
            <th className={th}>
              {trace.a} × s + {trace.b} × t
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const last = index === rows.length - 1;
            const filled = last && step ? step.filled : 3;
            const working = last && step !== undefined && !step.done && step.line >= 4 && step.line <= 6;
            const cell = (column: number, value: number) => (
              <td className={cx(td, working && column === filled && 'bg-compare text-on-signal', index === answerRow && 'bg-done text-on-signal')}>
                {column <= filled ? signed(value) : ''}
              </td>
            );
            return (
              <tr key={index} className="border-b border-line last:border-b-0">
                <td className={cx(td, 'text-ink-2')}>{row.q ?? ''}</td>
                {cell(1, row.r)}
                {cell(2, row.s)}
                {cell(3, row.t)}
                <td className={cx(td, 'text-ink-2')}>{filled === 3 ? `= ${signed(trace.a * row.s + trace.b * row.t)}` : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {step?.done && (
        <p className="m-0 border-t border-line px-3 py-2 font-mono text-base text-ink">
          {trace.a} × {signed(trace.x)} + {trace.b} × {signed(trace.y)} = {trace.gcd}
        </p>
      )}
    </div>
  );
}
