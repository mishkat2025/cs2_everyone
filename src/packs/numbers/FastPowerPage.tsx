// The fast exponentiation page: the exponent as a row of bit boxes read from
// the left, the result after every square and multiply, and a count of the
// multiplications against doing them one at a time.

import { useMemo, useState } from 'react';
import { GlideBand } from '../../components/GlideBand';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, SimLayout, StepNote, Swatch, cx } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { MAX_BASE, MAX_EXPONENT, MAX_MODULUS, runPower, type PowerStep, type PowerTrace } from './fastPower';
import { powerPseudocode, powerSources } from './fastPowerCode';
import { attempt, fmt } from './parse';
import { Board, Examples, IntField, NumBox } from './parts';
import { powerTrace } from './trace';

export const POWER_SUMMARY =
  'Works out base^exponent mod m with a handful of multiplications by squaring once per bit of the exponent. RSA and Diffie-Hellman could not work without it.';

const PRESETS = [
  { label: 'RSA decryption: 2790^413 mod 3233', base: '2790', exponent: '413', modulus: '3233' },
  { label: 'RSA encryption: 65^17 mod 3233', base: '65', exponent: '17', modulus: '3233' },
  { label: '4^13 mod 497', base: '4', exponent: '13', modulus: '497' },
  { label: '2^1024 mod 1000: one bit set', base: '2', exponent: '1024', modulus: '1000' },
  { label: 'A million: 5^1 000 000 mod 1 000 003', base: '5', exponent: '1000000', modulus: '1000003' },
  { label: 'Largest exponent: 40 bits', base: '3', exponent: String(MAX_EXPONENT), modulus: '1000000007' },
];

const NO_STEPS: PowerStep[] = [];

export function FastPowerPage() {
  const [base, setBase] = useState('2790');
  const [exponent, setExponent] = useState('413');
  const [modulus, setModulus] = useState('3233');

  const { result: trace, error } = useMemo(() => attempt(() => runPower(base, exponent, modulus)), [base, exponent, modulus]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (trace ? powerTrace(trace) : undefined), [trace]);

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Numbers']}
        title="Fast exponentiation"
        aka="square and multiply, binary exponentiation, modular exponentiation"
        summary={POWER_SUMMARY}
        stats={[
          { label: 'Multiplications', value: 'at most 2 per bit' },
          { label: 'One at a time', value: 'e multiplications' },
          { label: 'A 2048-bit exponent', value: 'about 3 000' },
          { label: 'Running time', value: 'O(log e)' },
          { label: 'Best / average / worst', value: 'b + 1 / about 1.5b / 2b multiplications, b = bits of e ≥ 1' },
          { label: 'Extra memory', value: 'O(1): numbers below m' },
        ]}
      />

      <Card title="The power to work out" subtitle="Everything is taken mod m: only the remainder after dividing by m is kept.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <IntField label="Base" value={base} onChange={setBase} tone="plain" wide help={`From 0 to ${fmt(MAX_BASE)}.`} />
          <IntField label="Exponent" value={exponent} onChange={setExponent} tone="key" wide help={`From 0 to ${fmt(MAX_EXPONENT)} (40 bits).`} />
          <IntField label="Modulus m" value={modulus} onChange={setModulus} tone="plain" wide help={`From 2 to ${fmt(MAX_MODULUS)}.`} />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples
          presets={PRESETS}
          onPick={(preset) => {
            setBase(preset.base);
            setExponent(preset.exponent);
            setModulus(preset.modulus);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="border border-plain bg-plain-soft">Bit not read yet</Swatch>
            <Swatch className="bg-compare">Bit being read</Swatch>
            <Swatch className="bg-done">1 bit read: square and multiply</Swatch>
            <Swatch className="border border-line-strong bg-raised">0 bit read: square only</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Fast exponentiation, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={powerSources} pseudocode={powerPseudocode} line={current?.line ?? -1} />}>
              <Board>
                <div className="flex flex-col gap-6">
                  <BitRow trace={trace} step={current} />
                  <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
                    <NumBox
                      label="Exponent reached, in binary"
                      value={current ? (current.op === 'start' ? '0' : current.reached.toString(2)) : undefined}
                      tone="key"
                    />
                    <NumBox label="Exponent reached" value={current ? fmt(current.reached) : undefined} tone="key" />
                    <NumBox
                      label={`result = ${trace.base}^${current ? fmt(current.reached) : 'e'} mod ${fmt(trace.modulus)}`}
                      value={current ? fmt(current.result) : undefined}
                      tone={current?.op === 'done' ? 'done' : current && current.op !== 'start' ? 'current' : 'cipher'}
                      tag={current?.op === 'square' ? 'squared' : current?.op === 'multiply' ? 'multiplied' : current?.op === 'done' ? 'answer' : undefined}
                    />
                  </div>
                </div>
              </Board>
              <StepNote>
                {current
                  ? current.note
                  : `How do you work out ${trace.base}^${fmt(trace.exponent)} mod ${fmt(trace.modulus)} without multiplying ${fmt(trace.exponent)} times? Read the exponent's bits from the left: square for every bit, and multiply by the base for every 1. Press play, or step forward.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <div className="grid gap-4 xl:grid-cols-2">
                <Ladder trace={trace} step={current} />
                <Comparison trace={trace} step={current} />
              </div>
              <CounterRow>
                <Counter label="Bits read" value={`${current ? (current.op === 'done' ? trace.bits.length : current.bit + 1) : 0} of ${trace.bits.length}`} />
                <Counter label="Multiplications so far" value={current?.mults ?? 0} />
                <Counter label="One at a time" value={fmt(trace.naiveCount)} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the numbers above to see the steps.</p>
        )}
      </Card>

      <Card title="Where it is used">
        <div className="max-w-[72ch] space-y-3 text-base leading-relaxed text-ink-2">
          <p className="m-0">
            Public-key cryptography raises numbers hundreds of digits long to powers just as long. Multiplying one at a time would take more steps than there are atoms in the universe; square and multiply takes a few thousand.
          </p>
          <p className="m-0">
            <a href="#rsa" className="font-semibold text-accent-ink underline">
              RSA
            </a>{' '}
            encrypts with m^e mod n and decrypts with c^d mod n. The first two examples above are a real (if tiny) RSA key: n = 3233, e = 17, d = 413.{' '}
            <a href="#diffie-hellman" className="font-semibold text-accent-ink underline">
              Diffie-Hellman
            </a>{' '}
            has each side compute g^secret mod p, and the{' '}
            <a href="#miller-rabin" className="font-semibold text-accent-ink underline">
              Miller-Rabin test
            </a>{' '}
            that finds RSA's primes is a chain of these powers too.
          </p>
          <p className="m-0">
            Real code takes the remainder after every multiplication, as here, so the numbers never grow bigger than m × m. Careful libraries also do the same work for a 0 bit as for a 1 bit, so an attacker timing the computation cannot read the secret exponent bit by bit.
          </p>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'Write the exponent in binary. 413 is 110011101: 256 + 128 + 16 + 8 + 4 + 1.',
          'Start with result = 1 and read the bits from the left. Keep track of the exponent reached so far: at the start it is 0.',
          'For every bit, square the result. Squaring base^k gives base^(2k), so the exponent reached doubles, which shifts its binary one place left.',
          'If the bit is 1, also multiply by the base. That adds 1 to the exponent reached, writing the 1 into its last place.',
          'After the last bit the exponent reached equals the exponent. That took one square per bit and one multiply per 1 bit: at most 2 × 40 = 80 multiplications for any exponent on this page.',
          'Take the remainder mod m after every multiplication. The answer is the same, and the numbers stay small enough to handle.',
        ]}
      />
    </>
  );
}

/** The exponent's bits, top bit first, with the weight of each under it. */
function BitRow({ trace, step }: { trace: PowerTrace; step?: PowerStep }) {
  const length = trace.bits.length;
  const small = length > 20;
  return (
    <div className="min-w-0">
      <h3 className="m-0 mb-2 text-sm font-semibold text-ink-2">
        Exponent {fmt(trace.exponent)} in binary, read from the left
      </h3>
      <div className="scroll-thin overflow-x-auto pb-1">
        <div className="flex w-max items-start gap-1">
          {[...trace.bits].map((bit, i) => {
            const power = length - 1 - i;
            const read = step !== undefined && (step.op === 'done' || i < step.bit || (i === step.bit && step.op === 'multiply'));
            const now = step !== undefined && i === step.bit && step.op !== 'done';
            const look = now ? 'border-compare bg-compare text-on-signal' : read ? (bit === '1' ? 'border-done bg-done text-on-signal' : 'border-line-strong bg-raised text-ink') : 'border-plain bg-plain-soft text-ink';
            return (
              <div key={i} className={cx('flex flex-col items-center gap-1', power % 4 === 3 && i > 0 && 'ml-2')}>
                <span className={cx('flex items-center justify-center rounded-md border font-mono font-bold transition-colors duration-200', small ? 'h-9 w-7 text-base' : 'h-12 w-10 text-xl', look)}>{bit}</span>
                <span className="font-mono text-xs text-muted">2^{power}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Every square and multiply so far, newest at the bottom. */
function Ladder({ trace, step }: { trace: PowerTrace; step?: PowerStep }) {
  // Each square or multiply step adds one row; the start and the end add none.
  const count = step ? trace.steps.indexOf(step) - (step.op === 'done' ? 1 : 0) : 0;
  const rows = trace.ladder.slice(0, Math.max(0, count));
  const m = fmt(trace.modulus);
  return (
    <Panel title="Every multiplication" hint={`${rows.length} of ${trace.ladder.length}`}>
      {rows.length === 0 ? (
        <p className="m-0 text-sm text-muted">Nothing yet. Each square and multiply adds a line here.</p>
      ) : (
        <ol className="scroll-thin relative isolate m-0 max-h-72 list-none space-y-1 overflow-y-auto p-0">
          {/* Marks the multiplication just done: it glides down to each new row. */}
          <GlideBand as="li" watch={`${step?.op}:${rows.length}`} className="rounded-md border border-compare bg-compare/20" />
          {rows.map((row, index) => {
            const now = index === rows.length - 1 && step?.op !== 'done';
            return (
              <li key={index} data-now={now ? '' : undefined} className="flex flex-wrap items-center gap-x-2 rounded-md border border-transparent px-2 py-1 font-mono text-sm text-ink">
                <span className="w-20 shrink-0">
                  <Tag>{row.op}</Tag>
                </span>
                <span className="text-ink-2">
                  {row.op === 'square' ? `${fmt(row.before)}²` : `${fmt(row.before)} × ${fmt(trace.reduced)}`} mod {m} =
                </span>
                <span className="font-semibold">{fmt(row.result)}</span>
                <span className="text-muted">
                  ({String(trace.base)}^{fmt(row.reached)})
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

/** Two bars: multiplications for square and multiply against one at a time, drawn to the same scale. */
function Comparison({ trace, step }: { trace: PowerTrace; step?: PowerStep }) {
  const naive = Number(trace.naiveCount);
  const most = Math.max(naive, trace.fastCount, 1);
  const width = (count: number) => `${Math.max(0.5, (100 * count) / most)}%`;
  const ratio = trace.fastCount > 0 && naive > trace.fastCount ? `${fmt(BigInt(Math.round(naive / trace.fastCount)))} times fewer` : 'no saving for an exponent this small';
  return (
    <Panel title="Multiplications needed" hint={step?.op === 'done' ? ratio : undefined}>
      <div className="flex flex-col gap-3">
        <div>
          <div className="mb-1 flex justify-between gap-3 text-sm text-ink-2">
            <span>Square and multiply</span>
            <span className="font-mono text-ink">{trace.fastCount}</span>
          </div>
          <div className="h-5 rounded-sm bg-raised">
            <div className="h-5 rounded-sm bg-key" style={{ width: width(trace.fastCount) }} />
          </div>
        </div>
        <div>
          <div className="mb-1 flex justify-between gap-3 text-sm text-ink-2">
            <span>Multiply by the base one at a time</span>
            <span className="font-mono text-ink">{fmt(trace.naiveCount)}</span>
          </div>
          <div className="h-5 rounded-sm bg-raised">
            <div className="h-5 rounded-sm bg-danger" style={{ width: width(naive) }} />
          </div>
        </div>
        <p className="m-0 text-sm text-muted">Both start from 1. The very first square, 1 × 1, could be skipped to save one more.</p>
      </div>
    </Panel>
  );
}
