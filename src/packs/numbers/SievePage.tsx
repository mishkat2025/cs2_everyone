// The sieve of Eratosthenes page: the numbers up to n in a grid of tens.
// Primes turn green as they are found and their multiples are crossed off in
// pink-red, starting from the square of each prime.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, Segmented, SimLayout, StepNote, Swatch, cx } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { attempt, fmt } from './parse';
import { Board, Examples, IntField } from './parts';
import { sieveTrace } from './trace';
import { MAX_LIMIT, MIN_LIMIT, runSieve, type SieveCell, type SieveStep } from './sieve';
import { sievePseudocode, sieveSources } from './sieveCode';

export const SIEVE_SUMMARY =
  'Finds every prime up to n by crossing off the multiples of each prime in turn. Whatever is never crossed off is prime, and no division is needed.';

type Pace = 'single' | 'grouped';

const PACES: { id: Pace; label: string }[] = [
  { id: 'single', label: 'One number' },
  { id: 'grouped', label: 'All multiples' },
];

const PRESETS: { label: string; n: string; pace: Pace }[] = [
  { label: 'Up to 100, one number at a time', n: '100', pace: 'single' },
  { label: 'Up to 30: a short run', n: '30', pace: 'single' },
  { label: 'Up to 48: 4 and 6 are skipped', n: '48', pace: 'single' },
  { label: 'Up to 120, a prime at a time', n: '120', pace: 'grouped' },
  { label: `Up to ${MAX_LIMIT}: the largest grid`, n: String(MAX_LIMIT), pace: 'grouped' },
];

const NO_STEPS: SieveStep[] = [];

// Written out in full so Tailwind can see the class names.
const cellClass: Record<SieveCell | 'fresh' | 'again', string> = {
  none: 'border-dashed border-line-strong text-muted',
  open: 'border-line-strong bg-raised text-ink',
  prime: 'border-done bg-done text-on-signal',
  crossed: 'border-danger bg-danger-soft text-muted line-through',
  fresh: 'border-swap bg-swap text-on-signal line-through',
  again: 'border-compare bg-danger-soft text-ink line-through',
};

export function SievePage() {
  const [limit, setLimit] = useState('100');
  const [pace, setPace] = useState<Pace>('single');

  const { result: trace, error } = useMemo(() => attempt(() => runSieve(limit, pace === 'grouped')), [limit, pace]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (trace ? sieveTrace(trace, pace === 'grouped') : undefined), [trace, pace]);

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Numbers']}
        title="Sieve of Eratosthenes"
        summary={SIEVE_SUMMARY}
        stats={[
          { label: 'Running time', value: 'O(n log log n)' },
          { label: 'Memory', value: 'n true/false flags' },
          { label: 'Best, average, worst (n = the limit)', value: 'O(n log log n) every time' },
          { label: 'Primes up to 100', value: '25' },
          { label: 'Described', value: 'about 240 BC' },
        ]}
      />

      <Card title="Numbers to sieve" subtitle="The grid holds every number from 1 to n, ten to a row.">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <IntField label="Limit n" value={limit} onChange={setLimit} tone="plain" help={`From ${MIN_LIMIT} to ${MAX_LIMIT}.`} />
          <div className="pb-7">
            <span className="mb-1.5 block text-sm font-medium text-ink">Crossed off in one step</span>
            <Segmented label="Crossed off in one step" options={PACES} current={pace} onChange={setPace} />
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples
          presets={PRESETS}
          onPick={(preset) => {
            setLimit(preset.n);
            setPace(preset.pace);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="border border-line-strong bg-raised">Not crossed off yet</Swatch>
            <Swatch className="bg-done">Prime</Swatch>
            <Swatch className="bg-swap">Crossed off in this step</Swatch>
            <Swatch className="border border-danger bg-danger-soft">Crossed off earlier</Swatch>
            <Swatch className="border-2 border-compare bg-danger-soft">Already crossed off</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Sieve of Eratosthenes, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={sieveSources} pseudocode={sievePseudocode} line={current?.line ?? -1} />}>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_17rem] 2xl:grid-cols-1 min-[1800px]:grid-cols-[minmax(0,1fr)_17rem]">
                <Board>
                  <SieveGrid n={trace.n} step={current} />
                </Board>
                <PrimeList n={trace.n} step={current} />
              </div>
              <StepNote>
                {current
                  ? current.note
                  : `Which numbers up to ${trace.n} are prime? The sieve never divides: it walks up the grid, and each time it meets a number nothing has crossed off, that number is prime and its multiples get crossed off. Press play, or step forward.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="p, the number being tried" value={current && current.p > 0 ? current.p : '–'} />
                <Counter label="Primes found" value={current?.primesFound ?? 0} />
                <Counter label="Crossed off" value={current?.crossedCount ?? 0} />
                <Counter label="Crossing-off moves" value={fmt(current?.moves ?? 0)} />
                <Counter label={`Stop once p passes √${trace.n}`} value={Math.sqrt(trace.n).toFixed(2)} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the limit above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'Write down every number from 2 to n. At the start none is crossed off, so each one might be prime.',
          'Take the smallest number that is not crossed off. Nothing smaller divides it, so it is prime.',
          'Cross off its multiples. Start at its square: smaller multiples such as 3 × 5 already fell to a smaller prime, here 3.',
          'Move on to the next number that is not crossed off and repeat. A number that was crossed off is skipped, because its multiples are gone too.',
          'Stop once p × p is bigger than n. A composite number up to n always has a factor no bigger than √n, so it has been crossed off by now.',
          'Every number still standing is prime. The work adds up to about n × log log n moves, which grows barely faster than n itself.',
        ]}
      />
    </>
  );
}

/** The numbers from 1 to n, ten to a row. */
function SieveGrid({ n, step }: { n: number; step?: SieveStep }) {
  const numbers = Array.from({ length: n }, (_, i) => i + 1);
  const fresh = new Set(step?.crossedNow ?? []);
  const p = step?.p ?? 0;
  return (
    <div className="grid min-w-[19rem] grid-cols-10 gap-1 sm:gap-1.5" role="img" aria-label={`The numbers from 1 to ${n}. ${step ? `${step.primesFound} primes found and ${step.crossedCount} numbers crossed off so far.` : 'Nothing crossed off yet.'}`}>
      {numbers.map((k) => {
        const state: SieveCell = step ? step.cells[k] : k < 2 ? 'none' : 'open';
        const look = fresh.has(k) ? 'fresh' : step?.repeat && step.hit === k ? 'again' : state;
        const square = p > 0 && step && step.line >= 4 && k === p * p && p * p <= n;
        return (
          <div
            key={k}
            className={cx(
              'relative flex h-10 items-center justify-center rounded-md border font-mono text-sm font-semibold tabular-nums transition-colors duration-200 sm:h-12 sm:text-base',
              look === 'again' && 'border-2',
              cellClass[look],
            )}
          >
            {k}
            {(k === p || square) && (
              <span className="absolute -top-2 -right-1 no-underline">
                <Tag>{k === p ? 'p' : 'p²'}</Tag>
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** The primes found so far, as a column of green boxes. */
function PrimeList({ n, step }: { n: number; step?: SieveStep }) {
  const primes: number[] = [];
  if (step) for (let k = 2; k <= n; k++) if (step.cells[k] === 'prime') primes.push(k);
  return (
    <Panel title="Primes so far" hint={String(primes.length)}>
      {primes.length === 0 ? (
        <p className="m-0 text-sm text-muted">None yet. The first one will be 2.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {primes.map((k) => (
            <span key={k} className="flex h-8 min-w-9 items-center justify-center rounded-md border border-done bg-key-soft px-1.5 font-mono text-sm font-semibold text-ink tabular-nums">
              {k}
            </span>
          ))}
        </div>
      )}
    </Panel>
  );
}
