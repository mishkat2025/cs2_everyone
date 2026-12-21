// The square roots by bisection page: two number lines (the whole search
// range with the shrinking window marked, and that window blown up with low,
// mid and high), the square of the middle against n, and every try so far.

import { useMemo, useState, type ReactNode } from 'react';
import { GlideBand } from '../../components/GlideBand';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, SimLayout, StepNote, Swatch, cx } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { MAX_N, MAX_PLACES, runBisection, showDyadic, toNumber, type BisectStep, type BisectTrace, type Dyadic } from './bisection';
import { bisectionPseudocode, bisectionSources } from './bisectionCode';
import { attempt, fmt } from './parse';
import { Board, Examples, IntField, NumBox } from './parts';
import { bisectionTrace } from './trace';

export const BISECTION_SUMMARY =
  'Finds a square root by trapping it between low and high and halving the gap each time. The same idea as binary search, and the simplest way to solve an equation by computer.';

const PRESETS = [
  { label: '√1000 to 3 places', n: '1000', places: '3' },
  { label: '√2 to 6 places', n: '2', places: '6' },
  { label: '√2024: just under 45', n: '2024', places: '4' },
  { label: '√144: a perfect square', n: '144', places: '3' },
  { label: 'Whole part only: √99', n: '99', places: '0' },
  { label: 'A billion: 30 halvings', n: '1000000000', places: '2' },
];

const NO_STEPS: BisectStep[] = [];

export function BisectionPage() {
  const [nText, setN] = useState('1000');
  const [placesText, setPlaces] = useState('3');

  const { result: trace, error } = useMemo(() => attempt(() => runBisection(nText, placesText)), [nText, placesText]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (trace ? bisectionTrace(trace) : undefined), [trace]);
  const tries = current?.probes ?? 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Numbers']}
        title="Square roots by bisection"
        aka="bisection method, binary search on the answer, integer square root"
        summary={BISECTION_SUMMARY}
        stats={[
          { label: 'Each try', value: 'halves the range' },
          { label: 'Whole part of √n', value: 'about log₂ n tries' },
          { label: 'Each decimal place', value: 'about 3.3 more' },
          { label: 'Running time', value: 'O(log n)' },
          { label: 'Best, average, worst', value: 'O(log n + places) tries' },
          { label: 'Works because', value: 'mid² ≤ n is true up to √n, then false' },
          { label: 'Extra memory', value: 'O(1): low, high, mid' },
        ]}
      />

      <Card title="The square root to find" subtitle="Only multiplying and comparing are allowed: no square root button.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <IntField label="Number n" value={nText} onChange={setN} tone="plain" wide help={`A whole number from 0 to ${fmt(MAX_N)}.`} />
          <IntField label="Decimal places" value={placesText} onChange={setPlaces} tone="plain" help={`From 0 (whole part only) to ${MAX_PLACES}.`} />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples
          presets={PRESETS}
          onPick={(preset) => {
            setN(preset.n);
            setPlaces(preset.places);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-done">low: low² ≤ n</Swatch>
            <Swatch className="bg-danger">high: high² &gt; n</Swatch>
            <Swatch className="bg-compare">mid: being tried</Swatch>
            <Swatch className="border border-danger bg-danger-soft">Half thrown away</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Square roots by bisection, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={bisectionSources} pseudocode={bisectionPseudocode} line={current?.line ?? -1} />}>
              <Board>
                <div className="flex min-w-[36rem] flex-col gap-8">
                  <WholeLine trace={trace} step={current} />
                  <ZoomLine trace={trace} step={current} />
                  <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
                    <NumBox label="mid" value={current?.probe ? showDyadic(current.probe.mid) : undefined} tone="current" />
                    <NumBox label="mid × mid" value={current?.probe ? showDyadic(current.probe.midSquared, 6) : undefined} tone={current?.probe ? (current.probe.fits ? 'key' : 'danger') : 'idle'} tag={current?.probe ? (current.probe.fits ? 'not more than n' : 'more than n') : undefined} />
                    <NumBox label="n" value={fmt(trace.n)} tone="plain" />
                    <NumBox label={trace.places > 0 ? `√n to ${trace.places} places` : 'whole part of √n'} value={current?.done ? trace.answer : undefined} tone="done" tag={current?.done ? 'answer' : undefined} />
                  </div>
                </div>
              </Board>
              <StepNote>
                {current
                  ? current.note
                  : `What is the square root of ${fmt(trace.n)}? Guess the middle of the range it must lie in, square the guess, and throw away the half that cannot hold the answer. Press play, or step forward.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <History trace={trace} step={current} />
              <CounterRow>
                <Counter label="Tries so far" value={`${tries} of ${trace.probes.length}`} />
                <Counter label="Range width" value={current ? showDyadic(width(current.low, current.high), 6) : fmt(trace.n + 1)} />
                <Counter label="Answer" value={current?.done ? trace.answer : '?'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the numbers above to see the steps.</p>
        )}
      </Card>

      <Card title="From searching to solving equations">
        <div className="max-w-[72ch] space-y-3 text-base leading-relaxed text-ink-2">
          <p className="m-0">
            This is{' '}
            <a href="#binary-search" className="font-semibold text-accent-ink underline">
              binary search
            </a>{' '}
            without a list. Binary search looks for a value in a sorted list by trying the middle item; here the &quot;list&quot; is every possible answer, kept in order because a bigger guess always has a bigger square.
          </p>
          <p className="m-0">
            The same trick solves any equation f(x) = 0 where f changes sign between two points and has no jumps: try the middle, keep the half where the sign still changes. It is slow but it cannot go wrong, so it is often used to get close before a faster method takes over.
          </p>
          <p className="m-0">
            Newton&apos;s method is that faster method for square roots: it replaces a guess g with the average of g and n ÷ g, and the number of correct digits roughly doubles each time. Bisection adds one correct bit per try, about one decimal digit every 3.3 tries.
          </p>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'The root of n is somewhere from 0 up to n + 1, because (n + 1)² is bigger than n. Call the ends low and high: low² ≤ n is always true, and high² > n is always true.',
          'Try the whole number in the middle, mid. If mid² ≤ n the root is at least mid, so low moves up to mid. Otherwise the root is below mid, so high moves down to mid.',
          'Either way the range is cut in half, and the root is still inside it. After about log₂ n tries low and high are next to each other: low is the whole part of the root.',
          'For decimals, keep going with fractions between low and low + 1. The middle of 31 and 32 is 31.5, then 31.75 or 31.25, and so on.',
          'Stop when low and high agree in the decimal places you want. The root lies between them, so those digits are right.',
          'Each try halves the range, so every 10 tries make it about 1 000 times smaller: roughly three more decimal places.',
        ]}
      />
    </>
  );
}

const width = (low: Dyadic, high: Dyadic): Dyadic => {
  const k = Math.max(low.k, high.k);
  return { num: high.num * (1n << BigInt(k - high.k)) - low.num * (1n << BigInt(k - low.k)), k };
};

/** Where x sits between from and to, as a percentage, kept on the line. */
const percent = (x: number, from: number, to: number) => Math.min(100, Math.max(0, ((x - from) / (to - from)) * 100));

// Written out in full so Tailwind can see the class names.
const markClass = {
  low: { line: 'bg-done', chip: 'bg-done text-on-signal' },
  mid: { line: 'bg-compare', chip: 'bg-compare text-on-signal' },
  high: { line: 'bg-danger', chip: 'bg-danger text-on-signal' },
  root: { line: 'bg-ink', chip: 'border border-line-strong bg-raised text-ink' },
};

/** A pointer on a number line: a short upright stroke and a label above or below it. */
function Mark({ at, kind, label, above }: { at: number; kind: keyof typeof markClass; label: string; above?: boolean }) {
  // Labels near the ends are pinned to that end, so they never hang off the line.
  const align = at < 8 ? 'left-0' : at > 92 ? 'right-0' : 'left-1/2 -translate-x-1/2';
  return (
    <div className="absolute top-0 h-full transition-[left] duration-200" style={{ left: `${at}%` }}>
      <div className={cx('absolute top-1/2 left-0 h-9 w-0.5 -translate-x-1/2 -translate-y-1/2', markClass[kind].line)} />
      <span className={cx('absolute rounded-sm px-1.5 font-mono text-sm leading-6 font-semibold whitespace-nowrap', above ? 'top-0' : 'bottom-0', align, markClass[kind].chip)}>
        {label}
      </span>
    </div>
  );
}

/** The bar of a number line with its two end values. */
function Bar({ from, to, children }: { from: string; to: string; children: ReactNode }) {
  return (
    <div>
      <div className="relative mx-2 h-28">
        <div className="absolute top-1/2 right-0 left-0 h-1.5 -translate-y-1/2 rounded-sm bg-bar" />
        {children}
      </div>
      <div className="mt-1 flex justify-between font-mono text-xs text-muted">
        <span>{from}</span>
        <span>{to}</span>
      </div>
    </div>
  );
}

/** The whole range the phase started with, and where the window low to high is inside it. */
export function WholeLine({ trace, step }: { trace: BisectTrace; step?: BisectStep }) {
  const decimal = step?.phase === 'decimal';
  const from = decimal ? trace.root : 0;
  const to = decimal ? trace.root + 1 : trace.n + 1;
  const low = step ? toNumber(step.low) : 0;
  const high = step ? toNumber(step.high) : trace.n + 1;
  const left = percent(low, from, to);
  const right = percent(high, from, to);
  return (
    <div role="img" aria-label={`The search range from ${fmt(from)} to ${fmt(to)}, with the part still possible from ${showDyadic(step?.low ?? { num: 0n, k: 0 })} to ${showDyadic(step?.high ?? { num: BigInt(trace.n + 1), k: 0 })} marked.`}>
      <h3 className="m-0 mb-1 text-sm font-semibold text-ink-2">
        {decimal ? `Between ${fmt(trace.root)} and ${fmt(trace.root + 1)}: the decimals` : `Every possible answer, 0 to ${fmt(trace.n + 1)}`}
      </h3>
      <Bar from={fmt(from)} to={fmt(to)}>
        <div
          className="absolute top-1/2 h-5 -translate-y-1/2 rounded-sm border border-compare bg-compare/30 transition-[left,width] duration-200"
          style={{ left: `${left}%`, width: `max(3px, ${right - left}%)` }}
        />
        <Mark at={left} kind="low" label={`low ${showDyadic(step?.low ?? { num: 0n, k: 0 }, 6)}`} above />
        <Mark at={right} kind="high" label={`high ${showDyadic(step?.high ?? { num: BigInt(trace.n + 1), k: 0 }, 6)}`} />
      </Bar>
    </div>
  );
}

/** The window from low to high stretched across the full width, with the middle being tried and the half thrown away. */
export function ZoomLine({ trace, step }: { trace: BisectTrace; step?: BisectStep }) {
  const low = step?.low ?? { num: 0n, k: 0 };
  const high = step?.high ?? { num: BigInt(trace.n + 1), k: 0 };
  const lo = toNumber(low);
  const hi = toNumber(high);
  const probe = step?.probe ?? null;
  const root = Math.sqrt(trace.n);
  const rootAt = ((root - lo) / (hi - lo)) * 100;
  // How much bigger than the line above: that line is 0 to n + 1 at first, then the root to the root + 1.
  const zoom = (step?.phase === 'decimal' ? 1 : trace.n + 1) / (hi - lo);
  return (
    <div role="img" aria-label={`Close up of the range from ${showDyadic(low)} to ${showDyadic(high)}${probe ? `, trying the middle, ${showDyadic(probe.mid)}` : ''}.`}>
      <h3 className="m-0 mb-1 text-sm font-semibold text-ink-2">
        Close up of the range from low to high{step && zoom > 1.5 ? `, ${zoom >= 1e6 ? 'over a million' : fmt(Math.round(zoom))} times bigger` : ''}
      </h3>
      <Bar from={showDyadic(low, 8)} to={showDyadic(high, 8)}>
        {probe && (
          <div className={cx('absolute top-1/2 flex h-12 w-1/2 -translate-y-1/2 items-center justify-center rounded-sm border border-danger bg-danger-soft', probe.fits ? 'left-0' : 'left-1/2')}>
            <span className="text-sm text-ink-2">thrown away</span>
          </div>
        )}
        {step?.done && rootAt >= 0 && rootAt <= 100 && <Mark at={rootAt} kind="root" label={`√n ≈ ${root.toFixed(Math.min(8, trace.places + 2))}`} above={false} />}
        <Mark at={0} kind="low" label="low" above />
        {probe && <Mark at={50} kind="mid" label={`mid ${showDyadic(probe.mid, 6)}`} above />}
        <Mark at={100} kind="high" label="high" above />
      </Bar>
    </div>
  );
}

/** Every middle tried so far, newest at the bottom. */
export function History({ trace, step }: { trace: BisectTrace; step?: BisectStep }) {
  const rows = trace.probes.slice(0, step?.probes ?? 0);
  const places = Math.min(8, trace.places + 3);
  return (
    <Panel title="Every try" hint={rows.length ? `${rows.length} so far` : undefined}>
      {rows.length === 0 ? (
        <p className="m-0 text-sm text-muted">Nothing yet. Each try of the middle adds a line here.</p>
      ) : (
        <div className="scroll-thin relative isolate max-h-72 overflow-auto">
          {/* Marks the try being made in this step: it glides down from one row to the next. */}
          <GlideBand watch={`${step?.probe ? trace.probes.indexOf(step.probe) : -1}:${rows.length}`} className="bg-compare/20" />
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Try</th>
                <th className={th}>low</th>
                <th className={th}>mid</th>
                <th className={th}>mid × mid</th>
                <th className={th}>high</th>
                <th className={th}>Keep</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const now = step?.probe === row;
                return (
                  <tr key={index} data-now={now ? '' : undefined} className="border-b border-line">
                    <td className={td}>{index + 1}</td>
                    <td className={td}>{showDyadic(row.low, places)}</td>
                    <td className={cx(td, 'font-semibold')}>{showDyadic(row.mid, places)}</td>
                    <td className={td}>
                      {showDyadic(row.midSquared, places)} {row.fits ? '≤' : '>'} {fmt(trace.n)}
                    </td>
                    <td className={td}>{showDyadic(row.high, places)}</td>
                    <td className={cx(td, 'font-sans text-sm text-ink-2')}>{row.fits ? 'upper half' : 'lower half'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

const th = 'px-3 py-1.5 text-left text-sm font-semibold whitespace-nowrap text-ink-2';
const td = 'px-3 py-1.5 font-mono text-sm whitespace-nowrap text-ink tabular-nums';
