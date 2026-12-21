// The two's complement page: a number wheel of every bit pattern, the working
// for writing a negative number (flip the bits, add one), and the adder with
// its row of carries filling in from the right until overflow is checked.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, Segmented, SimLayout, StepNote, Swatch, cx } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { attempt, signed } from './parse';
import { Board, Examples, IntField, boxTone, type BoxTone } from './parts';
import { twosTrace } from './trace';
import { bitText, encode, highest, lowest, runTwos, weight, type Bit, type TwosOp, type TwosStep, type TwosTrace, type Width } from './twos';
import { twosPseudocode, twosSources } from './twosCode';

export const TWOS_SUMMARY =
  'Stores negative numbers in bits by flipping the bits and adding one, so the same adder handles both signs. Overflow is what happens when an answer does not fit.';

const WIDTHS: { id: '4' | '8'; label: string }[] = [
  { id: '4', label: '4 bits' },
  { id: '8', label: '8 bits' },
];

const OPS: { id: TwosOp; label: string }[] = [
  { id: 'add', label: 'a + b' },
  { id: 'sub', label: 'a − b' },
];

const PRESETS: { label: string; a: string; b: string; op: TwosOp; width: Width }[] = [
  { label: '45 + (−37): the last carry is thrown away', a: '45', b: '-37', op: 'add', width: 8 },
  { label: '100 + 50: overflow', a: '100', b: '50', op: 'add', width: 8 },
  { label: '−100 + (−50): overflow below', a: '-100', b: '-50', op: 'add', width: 8 },
  { label: '20 − 7: subtract by adding', a: '20', b: '7', op: 'sub', width: 8 },
  { label: '0 − (−128): no room for 128', a: '0', b: '-128', op: 'sub', width: 8 },
  { label: '4 bits: 5 + 6 wraps round', a: '5', b: '6', op: 'add', width: 4 },
  { label: '4 bits: 3 − 5', a: '3', b: '5', op: 'sub', width: 4 },
];

const NO_STEPS: TwosStep[] = [];

export function TwosPage() {
  const [aText, setA] = useState('45');
  const [bText, setB] = useState('-37');
  const [op, setOp] = useState<TwosOp>('add');
  const [width, setWidth] = useState<Width>(8);

  const { result: trace, error } = useMemo(() => attempt(() => runTwos(aText, bText, op, width)), [aText, bText, op, width]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (trace ? twosTrace(trace) : undefined), [trace]);
  const range = `From ${signed(lowest(width))} to ${highest(width)}.`;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Numbers']}
        title="Two's complement"
        aka="signed binary, negative numbers in bits"
        summary={TWOS_SUMMARY}
        stats={[
          { label: '8-bit range', value: '−128 to 127' },
          { label: 'To negate', value: 'flip the bits, add 1' },
          { label: 'Top bit worth', value: '−2^(n−1)' },
          { label: 'Used by', value: 'nearly every CPU' },
          { label: 'Adding, every case', value: 'one step per bit: O(n) for n bits' },
          { label: 'Extra memory', value: 'one carry bit' },
        ]}
      />

      <Card title="The sum to work out" subtitle="Both numbers must fit in the chosen number of bits.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Number size</span>
            <Segmented label="Number of bits" options={WIDTHS} current={String(width) as '4' | '8'} onChange={(id) => setWidth(Number(id) as Width)} />
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Operation</span>
            <Segmented label="Add or subtract" options={OPS} current={op} onChange={setOp} />
          </div>
          <IntField label="a" value={aText} onChange={setA} tone="plain" help={range} />
          <IntField label="b" value={bText} onChange={setB} tone="plain" help={range} />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples
          presets={PRESETS}
          onPick={(preset) => {
            setA(preset.a);
            setB(preset.b);
            setOp(preset.op);
            setWidth(preset.width);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="border border-plain bg-plain-soft">Input bits</Swatch>
            <Swatch className="bg-compare">Bit being added</Swatch>
            <Swatch className="border border-cipher bg-cipher-soft">Answer bits</Swatch>
            <Swatch className="bg-done">Correct answer</Swatch>
            <Swatch className="bg-danger">Overflow</Swatch>
            <Swatch className="border border-violet bg-violet-soft">Top bit 1: negative</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Two's complement, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={twosSources} pseudocode={twosPseudocode} line={current?.line ?? -1} />}>
              <Board>
                {/* The wheel sits beside the adder when there is room for both and drops below it when there is not. */}
                <div className="flex flex-wrap items-start gap-x-8 gap-y-6">
                  <div className="flex min-w-0 flex-col gap-5">
                    <Adder trace={trace} step={current} />
                    <Working trace={trace} step={current} />
                  </div>
                  <div className="min-w-0 max-w-[26rem] flex-1 basis-72">
                    <Wheel trace={trace} step={current} />
                  </div>
                </div>
              </Board>
              <StepNote error={current?.done && trace.overflow}>
                {current
                  ? current.note
                  : `How does a computer work out ${signed(trace.a)} ${op === 'add' ? '+' : '−'} ${trace.b < 0 ? `(${signed(trace.b)})` : trace.b} with only ${width} bits and no minus sign? First each number is written in bits, then an ordinary adder adds them. Press play, or step forward.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label={`Fits in ${width} bits`} value={`${signed(lowest(width))} to ${highest(width)}`} />
                <Counter label="True answer" value={signed(trace.exact)} />
                <Counter label="Stored answer" value={current?.done ? signed(trace.result) : '?'} />
                <Counter label="Overflow" value={current?.overflow == null ? '?' : current.overflow ? 'yes' : 'no'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the numbers above to see the steps.</p>
        )}
      </Card>

      <Card title="Why flipping and adding one works">
        <div className="max-w-[72ch] space-y-3 text-base leading-relaxed text-ink-2">
          <p className="m-0">
            Add any pattern to its flipped copy and every column is 1 + 0 with no carry: the answer is all 1s. In 8 bits, 11111111 has the top bit worth −128 and the rest worth 127, so it stands for −1. So x + flip(x) = −1, which means flip(x) + 1 = −x.
          </p>
          <p className="m-0">
            Counting round the wheel tells the same story. Going up from 01111111 (127) by one gives 10000000, which has to be the most negative number, −128, because the pattern after it, 10000001, is −127, and so on up to 11111111, which is −1. One more step and the carry falls off the top, back to 00000000.
          </p>
          <p className="m-0">
            Because negative numbers are just the patterns at the far end of the wheel, a CPU needs one adder for both signs, and subtracting is adding with b flipped and the first carry set to 1. The only thing to watch is overflow, which most CPUs report in a flag bit after every addition.
          </p>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'A fixed number of bits can hold only so many patterns: 16 for 4 bits, 256 for 8. Two\'s complement gives half of them to negative numbers.',
          'A number that is not negative is stored as plain binary with a 0 on top. 45 in 8 bits is 00101101.',
          'To store −n, write n in binary, flip every bit and add one. −37 becomes 00100101, then 11011010, then 11011011.',
          'Read a pattern back by adding its place values, with the top bit counting negative: 11011011 is −128 + 64 + 16 + 8 + 2 + 1 = −37.',
          'Add two patterns bit by bit from the right, carrying as on paper. A carry out of the top bit is simply dropped.',
          'If both numbers have the same top bit but the answer has the other one, the true answer does not fit: that is overflow, and the stored answer has wrapped round the wheel.',
        ]}
      />
    </>
  );
}

const rowLabel = 'w-28 shrink-0 text-sm text-ink-2';

/** One carry: above its column, or (out) to the left of the top bit, struck through once it is thrown away. */
function CarryBox({ carry, fresh, out, done }: { carry?: Bit | null; fresh: boolean; out?: boolean; done: boolean }) {
  const known = carry !== null && carry !== undefined;
  return (
    <span
      title={out ? 'carry out of the top bit' : undefined}
      className={cx(
        'flex h-7 items-center justify-center rounded-sm border font-mono text-sm font-semibold transition-colors duration-200',
        out ? 'w-7' : 'w-11',
        !known ? 'border-transparent text-muted' : fresh ? boxTone.current : out && done && carry === 1 ? 'border-dashed border-line-strong text-muted line-through' : boxTone.idle,
      )}
    >
      {known ? carry : ''}
    </span>
  );
}

/** One row of bit boxes, top bit on the left. */
function BitBoxes({ bits, tone, focus, width, small }: { bits: (Bit | null)[] | null; tone: (k: number) => BoxTone; focus: number; width: Width; small?: boolean }) {
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: width }, (_, i) => width - 1 - i).map((k) => {
        const bit = bits ? bits[k] : null;
        const known = bit !== null && bit !== undefined;
        return (
          <span
            key={k}
            className={cx(
              'flex items-center justify-center rounded-md border font-mono font-bold transition-colors duration-200',
              small ? 'h-8 w-9 text-base' : 'h-11 w-11 text-lg',
              !known ? boxTone.waiting : k === focus ? boxTone.current : boxTone[tone(k)],
            )}
          >
            {known ? bit : ''}
          </span>
        );
      })}
    </div>
  );
}

/** The two rows being added, the carries above them and the answer below, with each column's place value. */
export function Adder({ trace, step }: { trace: TwosTrace; step?: TwosStep }) {
  const { width } = trace;
  const top = width - 1;
  const focus = step?.focus ?? -1;
  const sign = (bits: Bit[] | null) => (k: number): BoxTone => (k === top && bits?.[k] === 1 ? 'violet' : 'plain');
  const sumTone = (): BoxTone => (step?.done ? (trace.overflow ? 'danger' : 'done') : 'cipher');
  const flipped = trace.op === 'sub';
  return (
    <div className="min-w-0" role="img" aria-label={`The adder: a is ${step?.a ? bitText(step.a) : 'not written yet'}, the row added is ${step?.addend ? bitText(step.addend) : 'not written yet'}, the answer so far is ${step ? bitText(step.sum) : 'empty'}.`}>
      <h3 className="m-0 mb-3 text-sm font-semibold text-ink-2">The adder, {width} bits</h3>
      <div className="flex w-max flex-col gap-2">
        <div className="flex items-center gap-3">
          <span className={rowLabel}>carries</span>
          <CarryBox carry={step?.carries[width]} fresh={focus === top} out done={step?.done ?? false} />
          <div className="flex gap-1.5">
            {Array.from({ length: width }, (_, i) => width - 1 - i).map((k) => (
              // The carry into bit k sits above column k.
              <CarryBox key={k} carry={step?.carries[k]} fresh={focus >= 0 && k === focus + 1} done={false} />
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className={rowLabel}>a = {signed(trace.a)}</span>
          <span className="w-7" />
          <BitBoxes bits={step?.a ?? null} tone={sign(step?.a ?? null)} focus={focus} width={width} />
        </div>
        <div className="flex items-center gap-3">
          <span className={rowLabel}>
            {flipped ? 'b flipped' : `b = ${signed(trace.b)}`}
          </span>
          <span className="w-7 text-center font-mono text-lg text-ink">+</span>
          <BitBoxes bits={step?.addend ?? null} tone={sign(step?.addend ?? null)} focus={focus} width={width} />
        </div>
        <div className="ml-[calc(7rem+0.75rem)] h-px bg-line-strong" />
        <div className="flex items-center gap-3">
          <span className={rowLabel}>answer{step?.done ? ` = ${signed(trace.result)}` : ''}</span>
          <span className="w-7" />
          <BitBoxes bits={step?.sum ?? null} tone={sumTone} focus={focus} width={width} />
        </div>
        <div className="flex items-center gap-3">
          <span className={rowLabel}>place value</span>
          <span className="w-7" />
          <div className="flex gap-1.5">
            {Array.from({ length: width }, (_, i) => width - 1 - i).map((k) => (
              <span key={k} className={cx('w-11 text-center font-mono text-xs', k === top ? 'font-semibold text-ink' : 'text-muted')}>
                {signed(weight(k, width))}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The rows of working for the number being written in bits: its size, flipped, plus one. */
export function Working({ trace, step }: { trace: TwosTrace; step?: TwosStep }) {
  const work = step?.work;
  return (
    <Panel title={work ? `Writing ${work.name} = ${signed(work.value)} in bits` : 'Writing a number in bits'}>
      {!work ? (
        <p className="m-0 text-sm text-muted">{step ? 'Both numbers are written. The adder does the rest.' : 'Each number is written in bits before the adding starts.'}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
          {work.rows.map((row, index) => {
            const last = index === work.rows.length - 1;
            return (
              <li key={row.label} className="flex flex-wrap items-center gap-3">
                <span className="w-28 shrink-0 text-sm text-ink-2">{row.label}</span>
                <BitBoxes bits={row.bits} tone={() => (last ? 'current' : 'idle')} focus={-1} width={trace.width} small />
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

const C = 200;
const OUTER = 150;
const INNER = 116;

/** A point at radius r for a position on the wheel; position 0 is at the top and they go clockwise. */
function at(position: number, count: number, r: number): [number, number] {
  const angle = (position / count) * 2 * Math.PI;
  return [C + r * Math.sin(angle), C - r * Math.cos(angle)];
}

/** The ring segment for one bit pattern. */
function segment(position: number, count: number): string {
  const [x1, y1] = at(position - 0.5, count, OUTER);
  const [x2, y2] = at(position + 0.5, count, OUTER);
  const [x3, y3] = at(position + 0.5, count, INNER);
  const [x4, y4] = at(position - 0.5, count, INNER);
  return `M ${x1} ${y1} A ${OUTER} ${OUTER} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${INNER} ${INNER} 0 0 0 ${x4} ${y4} Z`;
}

/** Every pattern of the chosen width round a circle, with a, b and the answer marked. */
export function Wheel({ trace, step }: { trace: TwosTrace; step?: TwosStep }) {
  const { width } = trace;
  const count = 2 ** width;
  const half = count / 2;
  const pa = encode(trace.a, width);
  const pb = encode(trace.b, width);
  const pr = encode(trace.result, width);
  const showA = step?.showA ?? false;
  const showB = step?.showB ?? false;
  const showResult = step?.showResult ?? false;
  const resultColour = trace.overflow ? 'var(--danger)' : 'var(--done)';
  const labelled = width === 4 ? Array.from({ length: count }, (_, p) => p) : [0, 32, 64, 96, 127, 128, 160, 192, 224];

  // The trip round the wheel from a to the answer: forward by b, or back by b when subtracting.
  const delta = trace.exact - trace.a;
  const travel = (() => {
    if (!showResult || delta === 0) return null;
    const r = INNER - 22;
    const [x1, y1] = at(pa, count, r);
    const [x2, y2] = at(pa + delta, count, r);
    const large = Math.abs(delta) > half ? 1 : 0;
    return `M ${x1} ${y1} A ${r} ${r} 0 ${large} ${delta > 0 ? 1 : 0} ${x2} ${y2}`;
  })();

  const marks: { p: number; label: string; colour: string; show: boolean }[] = [
    { p: pa, label: 'a', colour: 'var(--plain)', show: showA },
    { p: pb, label: 'b', colour: 'var(--plain)', show: showB },
    { p: pr, label: '=', colour: resultColour, show: showResult },
  ];
  const fillFor = (p: number) => {
    if (showResult && p === pr) return resultColour;
    if ((showA && p === pa) || (showB && p === pb)) return 'var(--plain)';
    return p >= half ? 'color-mix(in srgb, var(--violet) 22%, var(--surface))' : 'var(--raised)';
  };
  const [ex1, ey1] = at(half - 0.5, count, INNER - 6);
  const [ex2, ey2] = at(half - 0.5, count, OUTER + 8);

  return (
    <div className="min-w-0">
      <h3 className="m-0 mb-2 text-sm font-semibold text-ink-2">Every {width}-bit pattern on a wheel</h3>
      <svg viewBox="0 0 400 400" className="block w-full" role="img" aria-label={`A wheel of all ${count} patterns of ${width} bits. The right half is 0 to ${half - 1}, the left half ${signed(-half)} to −1.`}>
        {Array.from({ length: count }, (_, p) => (
          <path key={p} d={segment(p, count)} fill={fillFor(p)} stroke="var(--line-strong)" strokeWidth={width === 4 ? 1 : 0.4} style={{ transition: 'fill 0.2s' }} />
        ))}
        {width === 4 &&
          labelled.map((p) => {
            const [x, y] = at(p, count, (OUTER + INNER) / 2);
            const filled = (showResult && p === pr) || (showA && p === pa) || (showB && p === pb);
            return (
              <text key={`b${p}`} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fill={filled ? 'var(--on-signal)' : 'var(--ink-2)'}>
                {p.toString(2).padStart(4, '0')}
              </text>
            );
          })}
        {labelled.map((p) => {
          const [x, y] = at(p, count, INNER - 16);
          // In 8 bits, 127 and −128 sit side by side at the bottom: push them apart, one each side of the overflow edge.
          const edge = width === 8 && (p === half - 1 || p === half);
          const anchor = !edge ? 'middle' : p === half - 1 ? 'start' : 'end';
          const dx = !edge ? 0 : p === half - 1 ? 3 : -3;
          return (
            <text key={`v${p}`} x={x + dx} y={y} textAnchor={anchor} dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={14} fill="var(--ink)">
              {signed(p >= half ? p - count : p)}
            </text>
          );
        })}
        <line x1={ex1} y1={ey1} x2={ex2} y2={ey2} stroke="var(--ink)" strokeWidth={2.5} />
        <text x={C} y={394} textAnchor="middle" fontFamily="var(--font-sans)" fontSize={14} fill="var(--ink-2)">
          overflow edge: {highest(width)} | {signed(lowest(width))}
        </text>
        {travel && <path d={travel} fill="none" stroke={resultColour} strokeWidth={3} strokeDasharray="6 4" />}
        {marks.map((mark) =>
          mark.show ? (
            <g key={mark.label}>
              <line x1={at(mark.p, count, INNER - 2)[0]} y1={at(mark.p, count, INNER - 2)[1]} x2={at(mark.p, count, OUTER + 10)[0]} y2={at(mark.p, count, OUTER + 10)[1]} stroke={mark.colour} strokeWidth={3} />
              <text x={at(mark.p, count, OUTER + 22)[0]} y={at(mark.p, count, OUTER + 22)[1]} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontWeight={700} fontSize={16} fill="var(--ink)">
                {mark.label}
              </text>
            </g>
          ) : null,
        )}
        <text x={C} y={C - 16} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={15} fill="var(--ink)">
          a = {showA ? signed(trace.a) : '?'}, b = {showB ? signed(trace.b) : '?'}
        </text>
        <text x={C} y={C + 12} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={15} fill="var(--ink)">
          {trace.op === 'add' ? 'a + b' : 'a − b'} = {showResult ? signed(trace.result) : '?'}
        </text>
        {showResult && trace.overflow && (
          <text x={C} y={C + 36} textAnchor="middle" fontFamily="var(--font-sans)" fontSize={14} fill="var(--ink-2)">
            wrapped: true answer {signed(trace.exact)}
          </text>
        )}
      </svg>
    </div>
  );
}
