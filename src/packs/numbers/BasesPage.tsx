// The binary and hexadecimal page: the bits as boxes with their place values,
// grouped four to a hex digit, filled in by repeated division (from decimal)
// or added back up (from binary or hex).

import { useMemo, useState } from 'react';
import { GlideBand } from '../../components/GlideBand';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, ErrorNote, HowItWorks, Legend, PageHeader, Panel, Segmented, SimLayout, StepNote, Swatch, TextField, cx } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { MAX_VALUE, readValue, runBases, toBase, type BaseFrom, type BaseStep, type BaseTrace } from './bases';
import { basesPseudocode, basesSources } from './basesCode';
import { attempt, fmt } from './parse';
import { Board, Examples, NumBox, boxTone, type BoxTone } from './parts';
import { basesTrace } from './trace';

export const BASES_SUMMARY =
  'Writes a number in base 2 and base 16 by dividing and keeping the remainders, and reads it back by adding place values. Computers store everything as bits.';

const FROMS: { id: BaseFrom; label: string }[] = [
  { id: 'dec', label: 'Decimal' },
  { id: 'bin', label: 'Binary' },
  { id: 'hex', label: 'Hexadecimal' },
];

const NAMES: Record<BaseFrom, string> = { dec: 'decimal', bin: 'binary', hex: 'hexadecimal' };
const HELP: Record<BaseFrom, string> = {
  dec: `From 0 to ${fmt(MAX_VALUE)}.`,
  bin: 'Up to 16 digits, each 0 or 1.',
  hex: 'Up to 4 digits from 0 to 9 and A to F.',
};

const PRESETS: { label: string; text: string; from: BaseFrom }[] = [
  { label: '2024 to binary', text: '2024', from: 'dec' },
  { label: '255: eight 1s', text: '255', from: 'dec' },
  { label: '4096: a single 1 bit', text: '4096', from: 'dec' },
  { label: 'Binary 10101100 to decimal', text: '10101100', from: 'bin' },
  { label: 'Hex BEEF to decimal', text: 'BEEF', from: 'hex' },
  { label: 'Hex 7E8', text: '7E8', from: 'hex' },
];

const NO_STEPS: BaseStep[] = [];

export function BasesPage() {
  const [text, setText] = useState('2024');
  const [from, setFrom] = useState<BaseFrom>('dec');

  const { result: trace, error } = useMemo(() => attempt(() => runBases(text, from)), [text, from]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (trace ? basesTrace(trace) : undefined), [trace]);

  // Switching the starting base keeps the same number, rewritten in the new base.
  const changeFrom = (next: BaseFrom) => {
    const { result: value } = attempt(() => readValue(text, from));
    if (value !== undefined) setText(next === 'dec' ? String(value) : toBase(value, next === 'bin' ? 2 : 16));
    setFrom(next);
  };

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Numbers']}
        title="Binary and hexadecimal"
        aka="number bases, base 2, base 16, radix conversion"
        summary={BASES_SUMMARY}
        stats={[
          { label: 'Digits of n in base b', value: '⌊log_b n⌋ + 1' },
          { label: 'One hex digit', value: '4 bits' },
          { label: 'One byte', value: '8 bits, 2 hex digits' },
          { label: 'Largest 16-bit value', value: 'FFFF = 65 535' },
          { label: 'Best, average, worst', value: 'one step per digit: O(log n)' },
          { label: 'Extra memory', value: 'O(log n): the digits' },
        ]}
      />

      <Card title="Number to convert" subtitle="Pick the base it is written in, then type it.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Written in</span>
            <Segmented label="The base the number is written in" options={FROMS} current={from} onChange={changeFrom} />
          </div>
          <TextField label={`Number in ${NAMES[from]}`} value={text} onChange={setText} tone="plain" help={HELP[from]} className="w-64" maxLength={24} />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples
          presets={PRESETS}
          onPick={(preset) => {
            setText(preset.text);
            setFrom(preset.from);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="border border-plain bg-plain-soft">Given</Swatch>
            <Swatch className="bg-compare">Being worked out</Swatch>
            <Swatch className="border border-cipher bg-cipher-soft">Worked out</Swatch>
            <Swatch className="bg-done">Answer</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Binary and hexadecimal, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={basesSources} pseudocode={basesPseudocode} line={current?.line ?? -1} />}>
              <Board>
                <div className="flex flex-col gap-6">
                  <BitBoard trace={trace} step={current} />
                </div>
              </Board>
              <StepNote>
                {current
                  ? current.note
                  : from === 'dec'
                    ? `How is ${fmt(trace.value)} written with only 0s and 1s? Divide by 2 again and again: each remainder is one bit, starting from the right. Press play, or step forward.`
                    : `What number is ${from === 'bin' ? trace.binary : trace.hex} in ${NAMES[from]}? Every digit has a place value; add up what each digit is worth. Press play, or step forward.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <div className="grid gap-4 lg:grid-cols-[auto_minmax(0,1fr)]">
                <div className="flex flex-wrap items-start gap-4 lg:flex-col">
                  <NumBox label="Decimal" value={current?.decimal != null ? fmt(current.decimal) : from === 'dec' ? fmt(trace.value) : undefined} tone={current?.done ? 'done' : from === 'dec' ? 'plain' : 'cipher'} />
                  <NumBox label="Binary" value={current?.done || from === 'bin' ? trace.binary : undefined} tone={current?.done ? 'done' : 'plain'} />
                  <NumBox label="Hexadecimal" value={current?.done || from === 'hex' ? trace.hex : undefined} tone={current?.done ? 'done' : 'plain'} />
                </div>
                {trace.from === 'dec' ? <DivisionLadder trace={trace} step={current} /> : <PlaceSum trace={trace} step={current} />}
              </div>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the number above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'In decimal each place is worth ten times the one to its right: 1, 10, 100. In binary each place is worth twice as much: 1, 2, 4, 8, 16. In hexadecimal, sixteen times: 1, 16, 256, 4096.',
          'To write n in base 2, divide by 2. The remainder (0 or 1) is the rightmost bit, and the quotient holds all the other bits. Repeat with the quotient until it is 0.',
          'The first remainder is the lowest bit, so the bits come out right to left. Reading the ladder of remainders from the bottom up gives them in the usual order.',
          'To read a number back, multiply each digit by its place value and add. 1011 in binary is 8 + 0 + 2 + 1 = 11.',
          'Hexadecimal needs sixteen digits, so after 9 come A to F, standing for 10 to 15. Since 16 = 2 × 2 × 2 × 2, one hex digit is exactly four bits: split the bits into groups of four from the right and read each group.',
          'That is why memory addresses, colours and hashes are written in hex: two hex digits are one byte, and they are far shorter to read than the bits.',
        ]}
      />
    </>
  );
}

/** The bits in groups of four, each group with its hex digit above it. */
function BitBoard({ trace, step }: { trace: BaseTrace; step?: BaseStep }) {
  const groups = trace.width / 4;
  const given: BoxTone = 'plain';
  const made: BoxTone = 'cipher';
  const bitTone = trace.from === 'bin' ? given : made;
  const hexTone = trace.from === 'hex' ? given : made;
  // Before the first step only the given digits are shown.
  const startBits = trace.from === 'bin' ? [...trace.binary].reverse().map(Number) : [];
  const startHex = trace.from === 'hex' ? [...trace.hex].reverse() : [];
  return (
    <div role="img" aria-label={`The bits of ${fmt(trace.value)} with their place values, in groups of four.`} className="w-max">
      <div className="flex items-start gap-4">
        {Array.from({ length: groups }, (_, i) => groups - 1 - i).map((g) => {
          const hex = step ? step.hex[g] : startHex[g];
          const focusGroup = step?.focusGroup === g;
          return (
            <div key={g} className={cx('rounded-lg border p-2 transition-colors duration-200', focusGroup ? 'border-compare' : 'border-line')}>
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <span className="font-mono text-xs text-muted">hex place {g}</span>
                <span className="font-mono text-xs text-muted">× {fmt(16 ** g)}</span>
              </div>
              <div
                className={cx(
                  'mb-3 flex h-11 items-center justify-center rounded-md border font-mono text-xl font-bold transition-colors duration-200',
                  hex == null ? boxTone.waiting : focusGroup ? boxTone.current : step?.done ? boxTone.done : boxTone[hexTone],
                )}
              >
                {hex ?? ''}
              </div>
              <div className="flex gap-1">
                {[3, 2, 1, 0].map((offset) => {
                  const k = g * 4 + offset;
                  const bit = step ? step.bits[k] : startBits[k];
                  const pad = k >= trace.binary.length && trace.value > 0;
                  const known = bit !== null && bit !== undefined;
                  const look = !known ? boxTone.waiting : step?.focusBit === k ? boxTone.current : pad ? boxTone.waiting : boxTone[bitTone];
                  return (
                    <div key={k} className="flex w-10 flex-col items-center gap-1">
                      <span className={cx('flex h-11 w-10 items-center justify-center rounded-md border font-mono text-lg font-bold transition-colors duration-200', look)}>{known ? bit : ''}</span>
                      <span className="font-mono text-xs text-muted">{fmt(2 ** k)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <p className="m-0 mt-3 text-sm text-muted">The small number under each bit is its place value. Inside a group of four the places are worth 8, 4, 2 and 1.</p>
    </div>
  );
}

/** From decimal: n ÷ 2 = q remainder r, one row per division. */
function DivisionLadder({ trace, step }: { trace: BaseTrace; step?: BaseStep }) {
  const rows = trace.divisionRows.slice(0, step?.divisions ?? 0);
  const readUp = step !== undefined && (step.line === 5 || step.line === -1) && rows.length > 0;
  return (
    <Panel title="Divide by 2, keep the remainder" hint={readUp ? 'Read the remainders from the bottom up' : undefined}>
      {rows.length === 0 ? (
        <p className="m-0 text-sm text-muted">{trace.value === 0 ? '0 needs no division.' : 'Each division adds a row.'}</p>
      ) : (
        <ol className="scroll-thin relative isolate m-0 flex list-none flex-col gap-1 overflow-x-auto p-0">
          {/* Marks the division just done: it glides down to each new row. */}
          <GlideBand as="li" watch={`${step?.line}:${rows.length}`} className="rounded-md border border-compare bg-compare/20" />
          {rows.map((row, index) => {
            const now = step?.line === 3 && index === rows.length - 1;
            return (
              <li key={index} data-now={now ? '' : undefined} className="flex w-max min-w-full items-center gap-3 rounded-md border border-transparent px-2 py-1 font-mono text-base text-ink tabular-nums">
                <span className="w-52 shrink-0 whitespace-nowrap text-ink-2">
                  {fmt(row.n)} ÷ 2 = {fmt(row.q)}
                </span>
                <span className="text-sm text-muted">remainder</span>
                <span className={cx('flex h-8 w-8 items-center justify-center rounded-md border font-bold', readUp ? boxTone.cipher : boxTone.idle)}>{row.r}</span>
                <span className="text-sm text-muted">bit {index}</span>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

/** From binary or hex: each digit times its place value, added to a running total. */
function PlaceSum({ trace, step }: { trace: BaseTrace; step?: BaseStep }) {
  const rows = trace.placeRows.slice(0, step?.places ?? 0);
  const name = trace.from === 'bin' ? 'bit' : 'hex digit';
  return (
    <Panel title="Add up the place values" hint={rows.length ? `total ${fmt(rows.at(-1)!.total)}` : undefined}>
      {rows.length === 0 ? (
        <p className="m-0 text-sm text-muted">Each digit adds a row, starting from the right.</p>
      ) : (
        <ol className="scroll-thin relative isolate m-0 flex max-h-80 list-none flex-col gap-1 overflow-y-auto p-0">
          {/* Marks the digit just added to the total: it glides down to each new row. */}
          <GlideBand as="li" watch={`${step?.line}:${rows.length}`} className="rounded-md border border-compare bg-compare/20" />
          {rows.map((row, index) => {
            const now = step?.line === 9 && index === rows.length - 1;
            return (
              <li key={index} data-now={now ? '' : undefined} className="flex flex-wrap items-center gap-x-3 rounded-md border border-transparent px-2 py-1 font-mono text-base text-ink tabular-nums">
                <span className="w-32 text-sm text-muted">
                  {name} {row.place}
                </span>
                <span className="text-ink-2">
                  {trace.from === 'hex' ? `${trace.hex[trace.hex.length - 1 - row.place]} = ${row.digit}` : row.digit} × {fmt(row.weight)} = {fmt(row.digit * row.weight)}
                </span>
                <span className="ml-auto font-semibold">{fmt(row.total)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
