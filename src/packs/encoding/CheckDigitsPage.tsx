// The parity and check digit page: first a parity bit on one byte sent down a
// noisy line, then the Luhn check on a card number, digit by digit.

import { useMemo, useState, type ReactNode } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  Field,
  HowItWorks,
  Legend,
  PageHeader,
  Panel,
  Segmented,
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
  inputClass,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import {
  luhnErrorMap,
  luhnValid,
  parseByte,
  parseDigits,
  runLuhn,
  runParity,
  type LuhnStep,
  type LuhnTrace,
  type ParityKind,
  type ParityStep,
  type ParityTrace,
} from './checks';
import { luhnPseudocode, luhnSources, parityPseudocode, paritySources } from './checksCode';
import { Cell, Examples, FlipToggle, SvgBox, type CellTone, type SvgLook } from './parts';
import { luhnTrace, parityTrace } from './trace';

type Check = 'parity' | 'luhn';

const TAGS = ['Security', 'Error detection'];

/** `start` picks which check is shown first. */
export function CheckDigitsPage({ start = 'parity' }: { start?: Check }) {
  const [check, setCheck] = useState<Check>(start);
  const switcher = (
    <div>
      <span className="mb-1.5 block text-sm font-medium text-ink">Check</span>
      <Segmented
        label="Which check"
        options={[
          { id: 'parity', label: 'Parity bit' },
          { id: 'luhn', label: 'Luhn check digit' },
        ]}
        current={check}
        onChange={setCheck}
      />
    </div>
  );

  return (
    <>
      <PageHeader
        tags={TAGS}
        title="Parity and check digits"
        summary="One extra bit or digit, worked out from the others, lets the receiver notice many mistakes without knowing what was meant. Parity guards bytes. The Luhn digit guards card numbers against typing slips."
        stats={[
          { label: 'Parity adds', value: '1 bit' },
          { label: 'Parity catches', value: 'Odd flips' },
          { label: 'Luhn catches', value: 'Any 1 digit' },
          { label: 'Luhn misses', value: '09 swaps' },
          { label: 'Luhn since', value: '1954' },
        ]}
      />
      {check === 'parity' ? <ParityPart switcher={switcher} /> : <LuhnPart switcher={switcher} />}
      <HowItWorks
        steps={[
          'The sender works out one extra symbol from the data and sends it along. Nothing about it is secret: it protects against accidents, not attackers.',
          'Parity counts the 1s in a byte and adds one more bit so that the total is even (or odd, if both sides agree on odd).',
          'One flipped bit changes the count by one, so the receiver sees the wrong kind of total. Two flips cancel out, and parity cannot tell which bit was hit.',
          'The Luhn check works on decimal digits. From the right, every second digit is doubled, 9 is taken off anything over 9, and all the digits are added.',
          'A valid number has a sum ending in 0. The last digit, the check digit, is chosen to make that happen.',
          'Any single wrong digit and almost any swap of two neighbours changes the sum, so a shop can refuse a mistyped card number before asking a bank. A pass says nothing about whether the card is real.',
        ]}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Parity                                                              */
/* ------------------------------------------------------------------ */

const PARITY_PRESETS: { label: string; text: string; kind: ParityKind; flips: number[] }[] = [
  { label: 'K, nothing flipped', text: 'K', kind: 'even', flips: [] },
  { label: 'One bit flipped: caught', text: 'K', kind: 'even', flips: [2] },
  { label: 'Two bits flipped: missed', text: 'K', kind: 'even', flips: [1, 6] },
  { label: 'Three bits flipped: caught', text: 'K', kind: 'even', flips: [0, 3, 5] },
  { label: 'The parity bit itself flipped', text: 'K', kind: 'even', flips: [8] },
  { label: 'Odd parity on 00000000', text: '00000000', kind: 'odd', flips: [] },
];

const NO_PARITY: ParityStep[] = [];

function ParityPart({ switcher }: { switcher: ReactNode }) {
  const [text, setText] = useState('K');
  const [kind, setKind] = useState<ParityKind>('even');
  const [flips, setFlips] = useState<number[]>([2]);

  const result = useMemo(() => runParity(text, kind, flips), [text, kind, flips]);
  const trace = result.ok ? result.trace : undefined;
  const steps = trace ? trace.steps : NO_PARITY;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? parityTrace(trace) : undefined), [trace]);

  const toggle = (index: number) => setFlips((old) => (old.includes(index) ? old.filter((i) => i !== index) : [...old, index]));
  const parsed = parseByte(text);

  const phase = current ? current.kind : undefined;
  const arrived = phase === 'transit' || phase === 'check' || phase === 'verdict';
  const senderOnes = !current ? 0 : arrived ? trace!.data.reduce((a, b) => a + b, 0) + trace!.parity : current.ones;
  const counted = phase === 'check' || phase === 'verdict';
  const receiverOnes = counted ? current!.ones : 0;

  return (
    <>
      <Card title="Byte and noise">
        <div className="flex flex-wrap items-end gap-5">
          {switcher}
          <TextField
            label="Byte to send"
            tone="plain"
            value={text}
            onChange={setText}
            className="w-64"
            maxLength={12}
            placeholder="K"
            help="One character, or eight bits."
          />
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Parity</span>
            <Segmented
              label="Even or odd parity"
              options={[
                { id: 'even', label: 'Even' },
                { id: 'odd', label: 'Odd' },
              ]}
              current={kind}
              onChange={setKind}
            />
          </div>
        </div>
        {!result.ok && <ErrorNote>{result.error}</ErrorNote>}
        {trace && !('error' in parsed) && (
          <div className="mt-5">
            <span className="mb-2 block text-sm font-medium text-ink">Noise on the line: press a bit to flip it on the way</span>
            <div className="flex flex-wrap gap-1.5">
              {trace.sent.map((bit, i) => (
                <FlipToggle
                  key={i}
                  label={i === 8 ? 'Flip the parity bit' : `Flip bit ${i + 1}`}
                  pressed={flips.includes(i)}
                  onToggle={() => toggle(i)}
                  caption={i === 8 ? 'parity' : String(i + 1)}
                >
                  {flips.includes(i) ? 1 - bit : bit}
                </FlipToggle>
              ))}
            </div>
          </div>
        )}
        <Examples
          presets={PARITY_PRESETS}
          onPick={(preset) => {
            setText(preset.text);
            setKind(preset.kind);
            setFlips(preset.flips);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Data bit</Swatch>
            <Swatch className="bg-key">Parity bit</Swatch>
            <Swatch className="bg-compare">Being counted</Swatch>
            <Swatch className="bg-swap">Flipped on the way</Swatch>
            <Swatch className="bg-done">Accepted</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Parity bit, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={paritySources} pseudocode={parityPseudocode} line={current ? current.line : -1} />}>
              <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-3">
                <ParityWire trace={trace} step={current} />
              </div>
              <StepNote>
                {current
                  ? current.note
                  : `Press play, or step forward, to count the 1s in ${trace.label}, add the parity bit and send all nine bits down the line.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="1s at the sender" value={senderOnes} />
                <Counter label="1s at the receiver" value={counted ? receiverOnes : '-'} />
                <Counter label="Bits flipped" value={arrived ? trace.flips.length : '-'} />
                <Counter label="Verdict" value={phase === 'verdict' ? (trace.detected ? 'Refused' : 'Accepted') : '-'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the byte above to see the steps.</p>
        )}
      </Card>

      <Card title="Which mistakes parity catches" subtitle="The answer depends only on how many bits flip, not which ones.">
        <div className="flex flex-wrap gap-2" role="img" aria-label="One, three, five, seven and nine flipped bits are caught. Two, four, six and eight are missed.">
          {Array.from({ length: 9 }, (_, i) => i + 1).map((count) => (
            <div key={count} className="flex w-24 flex-col items-center gap-1 rounded-lg border border-line bg-sunken px-2 py-2">
              <span className="font-mono text-base font-semibold text-ink">{count}</span>
              <span className="text-xs text-muted">{count === 1 ? 'flip' : 'flips'}</span>
              <Cell size="sm" tone={count % 2 === 1 ? 'done' : 'changed'} className="w-full">
                {count % 2 === 1 ? 'caught' : 'missed'}
              </Cell>
            </div>
          ))}
        </div>
        <p className="m-0 mt-4 max-w-[72ch] text-base leading-relaxed text-ink-2">
          Each flip turns the count of 1s from even to odd or back again. An odd number of flips leaves it the wrong kind and is
          caught. An even number puts it back where it started and slips through. Noise often hits several bits next to each other,
          which is why networks use stronger checks such as the cyclic redundancy check.
        </p>
      </Card>
    </>
  );
}

const COL = 64;
const LEFT = 104;

/** Nine bits leave the sender, cross the line and reach the receiver. */
export function ParityWire({ trace, step }: { trace: ParityTrace; step: ParityStep | undefined }) {
  const kind = step?.kind;
  const arrived = kind === 'transit' || kind === 'check' || kind === 'verdict';
  const width = LEFT + 9 * COL + 164;

  const senderLook = (i: number): SvgLook => {
    if (i === 8) {
      if (!kind || kind === 'count') return 'hidden';
      return kind === 'append' ? 'current' : 'key';
    }
    if (kind === 'count' && step!.index === i) return 'current';
    return 'plain';
  };
  const receiverLook = (i: number): SvgLook => {
    if (!arrived) return 'hidden';
    if (kind === 'check' && step!.index === i) return 'current';
    if (trace.flips.includes(i)) return 'changed';
    if (kind === 'verdict' && !trace.detected) return 'done';
    return i === 8 ? 'key' : 'plain';
  };

  const verdictLook: SvgLook = kind !== 'verdict' ? 'hidden' : trace.detected ? 'changed' : trace.damaged ? 'changed' : 'done';
  const verdictText = kind !== 'verdict' ? '' : trace.detected ? 'refused' : trace.damaged ? 'accepted, wrongly' : 'accepted';

  return (
    <svg
      viewBox={`0 0 ${width} 236`}
      className="w-full min-w-[640px]"
      role="img"
      aria-label={`Nine bits, ${trace.sent.join('')}, sent and ${arrived ? `received as ${trace.received.join('')}` : 'not yet received'}.`}
    >
      <text x={8} y={58} dominantBaseline="central" fontSize={14} fill="var(--ink-2)" fontFamily="var(--font-sans)">
        Sender
      </text>
      <text x={8} y={178} dominantBaseline="central" fontSize={14} fill="var(--ink-2)" fontFamily="var(--font-sans)">
        Receiver
      </text>
      {trace.sent.map((bit, i) => {
        const x = LEFT + i * COL;
        const middle = x + (COL - 10) / 2;
        const flipped = arrived && trace.flips.includes(i);
        return (
          <g key={i}>
            <text x={middle} y={20} textAnchor="middle" fontSize={12} fill="var(--muted)" fontFamily="var(--font-mono)">
              {i === 8 ? 'parity' : `bit ${i + 1}`}
            </text>
            <SvgBox x={x} y={36} w={COL - 10} h={44} look={senderLook(i)} text={senderLook(i) === 'hidden' ? '?' : String(bit)} fontSize={20} />
            <line
              x1={middle}
              x2={middle}
              y1={84}
              y2={152}
              stroke={flipped ? 'var(--swap)' : arrived ? 'var(--line-strong)' : 'var(--line)'}
              strokeWidth={flipped ? 2.5 : 1.5}
              strokeDasharray={arrived ? undefined : '4 4'}
            />
            {flipped && (
              <g>
                <path d={`M ${middle - 9} ${109} L ${middle + 9} ${127} M ${middle + 9} ${109} L ${middle - 9} ${127}`} stroke="var(--swap)" strokeWidth={3} />
                <text x={middle + 13} y={118} dominantBaseline="central" fontSize={12} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                  flip
                </text>
              </g>
            )}
            <SvgBox
              x={x}
              y={156}
              w={COL - 10}
              h={44}
              look={receiverLook(i)}
              text={arrived ? String(trace.received[i]) : undefined}
              fontSize={20}
            />
          </g>
        );
      })}
      <SvgBox x={LEFT + 9 * COL + 4} y={156} w={152} h={44} look={verdictLook} text={verdictText} fontSize={13} />
      <text x={LEFT} y={224} fontSize={13} fill="var(--muted)" fontFamily="var(--font-sans)">
        {trace.kind === 'even' ? 'Even' : 'Odd'} parity: all nine bits together must hold an {trace.kind} number of 1s.
      </text>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Luhn                                                                */
/* ------------------------------------------------------------------ */

type Mistake = 'none' | 'change' | 'swap';

const TEST_NUMBER = '4539 1488 0343 6467';

const LUHN_PRESETS: { label: string; number: string; mistake: Mistake; position: number; digit: number }[] = [
  { label: 'Test number, typed correctly', number: TEST_NUMBER, mistake: 'none', position: 0, digit: 0 },
  { label: 'One digit wrong: caught', number: TEST_NUMBER, mistake: 'change', position: 5, digit: 7 },
  { label: 'Two neighbours swapped: caught', number: TEST_NUMBER, mistake: 'swap', position: 2, digit: 0 },
  { label: 'Swap 0 and 9: slips through', number: '1234 5609 0123 4566', mistake: 'swap', position: 6, digit: 0 },
  { label: 'A number that fails', number: '4539 1488 0343 6468', mistake: 'none', position: 0, digit: 0 },
];

const NO_LUHN: LuhnStep[] = [];

function LuhnPart({ switcher }: { switcher: ReactNode }) {
  const [number, setNumber] = useState(TEST_NUMBER);
  const [mistake, setMistake] = useState<Mistake>('change');
  const [position, setPosition] = useState(5);
  const [digit, setDigit] = useState(7);

  const sent = useMemo(() => parseDigits(number), [number]);
  const digits = Array.isArray(sent) ? sent : [];
  const n = digits.length;
  // The chosen position may be past the end after the number got shorter.
  const pos = Math.min(position, Math.max(0, n - (mistake === 'swap' ? 2 : 1)));

  const arrived = useMemo(() => {
    if (!Array.isArray(sent)) return undefined;
    const copy = [...sent];
    if (mistake === 'change') copy[pos] = digit;
    if (mistake === 'swap' && pos + 1 < copy.length) [copy[pos], copy[pos + 1]] = [copy[pos + 1], copy[pos]];
    return copy;
  }, [sent, mistake, pos, digit]);

  const result = useMemo(() => runLuhn(number, arrived), [number, arrived]);
  const trace = result.ok ? result.trace : undefined;
  const steps = trace ? trace.steps : NO_LUHN;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? luhnTrace(trace) : undefined), [trace]);

  const doneFrom = !current ? n : current.kind === 'verdict' ? 0 : current.index;
  const sumNow = trace && doneFrom < n ? trace.columns[doneFrom].sum : 0;

  return (
    <>
      <Card title="Number and mistake">
        <div className="flex flex-wrap items-start gap-5">
          {switcher}
          <TextField
            label="Card number"
            tone="plain"
            value={number}
            onChange={setNumber}
            className="flex-1 basis-64"
            maxLength={24}
            placeholder={TEST_NUMBER}
            help="4539 1488 0343 6467 is a published test number, not a real card. 8 to 16 digits."
          />
          <SelectField
            label="Mistake on the way"
            value={mistake}
            onChange={setMistake}
            options={[
              { id: 'none', label: 'No mistake' },
              { id: 'change', label: 'One digit wrong' },
              { id: 'swap', label: 'Two neighbours swapped' },
            ]}
          />
          {mistake === 'change' && n > 0 && (
            <>
              <Field label="Which digit">
                <select value={pos} onChange={(event) => setPosition(Number(event.target.value))} className={cx(inputClass, 'font-sans')}>
                  {digits.map((d, i) => (
                    <option key={i} value={i}>
                      Digit {i + 1} ({d})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Typed as">
                <select value={digit} onChange={(event) => setDigit(Number(event.target.value))} className={inputClass}>
                  {Array.from({ length: 10 }, (_, d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}
          {mistake === 'swap' && n > 1 && (
            <Field label="Which neighbours">
              <select value={pos} onChange={(event) => setPosition(Number(event.target.value))} className={cx(inputClass, 'font-sans')}>
                {digits.slice(0, -1).map((d, i) => (
                  <option key={i} value={i}>
                    Digits {i + 1} and {i + 2} ({d} {digits[i + 1]})
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {!result.ok && <ErrorNote>{result.error}</ErrorNote>}
        {trace && mistake !== 'none' && trace.changed.length === 0 && (
          <p className="m-0 mt-3 text-sm text-muted">That mistake changes nothing: the digit is the same as before. Pick another.</p>
        )}
        <Examples
          presets={LUHN_PRESETS}
          onPick={(preset) => {
            setNumber(preset.number);
            setMistake(preset.mistake);
            setPosition(preset.position);
            setDigit(preset.digit);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Digit</Swatch>
            <Swatch className="bg-violet">Doubled</Swatch>
            <Swatch className="bg-cipher">Amount added</Swatch>
            <Swatch className="bg-compare">Being worked on</Swatch>
            <Swatch className="bg-swap">Mistyped digit, or a fail</Swatch>
            <Swatch className="bg-done">Passes</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Luhn check digit, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={luhnSources} pseudocode={luhnPseudocode} line={current ? current.line : -1} />}>
              <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-3">
                <LuhnTable trace={trace} doneFrom={doneFrom} step={current} />
              </div>
              <StepNote>
                {current
                  ? current.note
                  : trace.changed.length > 0
                    ? 'A mistake crept in on the way. Press play, or step forward, to run the check on what arrived, starting from the rightmost digit.'
                    : 'Press play, or step forward, to run the check on this number, starting from the rightmost digit.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Sum so far" value={sumNow} />
                <Counter label="Digits done" value={`${n - doneFrom} of ${n}`} />
                <Counter label="Digits mistyped" value={trace.changed.length} />
                <Counter label="Verdict" value={current?.kind === 'verdict' ? (trace.valid ? 'Passes' : 'Fails') : '-'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the number above to see the steps.</p>
        )}
      </Card>

      {trace && <ErrorMapCard sent={trace.sent} />}
    </>
  );
}

/** The Luhn working for every digit, as columns of boxes. Columns from `doneFrom` to the right are finished. */
export function LuhnTable({ trace, doneFrom, step }: { trace: LuhnTrace; doneFrom: number; step: LuhnStep | undefined }) {
  const n = trace.received.length;
  const pitch = 54;
  const left = 112;
  const width = left + n * pitch + 128;
  // Rows are 48 apart (boxes 34 high), which leaves room for the small notes between them.
  const rows = { sent: 30, digit: 72, times: 134, product: 182, add: 230, sum: 278 };
  const showSent = trace.changed.length > 0;
  const verdict = step?.kind === 'verdict';

  const label = (y: number, text: string) => (
    <text x={8} y={y + 17} dominantBaseline="central" fontSize={13} fill="var(--ink-2)" fontFamily="var(--font-sans)">
      {text}
    </text>
  );

  return (
    <svg
      viewBox={`0 0 ${width} 324`}
      className="w-full"
      style={{ minWidth: `${Math.max(560, n * 46 + 200)}px` }}
      role="img"
      aria-label={`The Luhn check on ${trace.received.join('')}. ${verdict ? `The sum is ${trace.sum}, so the number ${trace.valid ? 'passes' : 'fails'}.` : ''}`}
    >
      {showSent && label(rows.sent, 'Sent')}
      {label(rows.digit, 'Arrived')}
      {label(rows.times, 'Times')}
      {label(rows.product, 'Product')}
      {label(rows.add, 'Add')}
      {label(rows.sum, 'Sum')}
      {trace.columns.map((column, i) => {
        const x = left + i * pitch;
        const isNow = step?.kind === 'digit' && step.index === i;
        const done = i >= doneFrom;
        const changed = trace.changed.includes(i);
        const digitLook: SvgLook = isNow ? 'current' : changed ? 'changed' : 'plain';
        return (
          <g key={i}>
            {showSent && <SvgBox x={x} y={rows.sent} w={pitch - 8} h={34} look={changed ? 'idle' : 'none'} text={changed ? String(trace.sent[i]) : undefined} />}
            <SvgBox x={x} y={rows.digit} w={pitch - 8} h={40} look={digitLook} text={String(column.digit)} fontSize={20} />
            <SvgBox x={x} y={rows.times} w={pitch - 8} h={34} look={column.doubled ? 'violet' : 'idle'} text={column.doubled ? '×2' : '×1'} />
            <SvgBox x={x} y={rows.product} w={pitch - 8} h={34} look={done ? 'idle' : 'hidden'} text={done ? String(column.product) : undefined} />
            <SvgBox x={x} y={rows.add} w={pitch - 8} h={34} look={done ? (isNow ? 'current' : 'cipher') : 'hidden'} text={done ? String(column.add) : undefined} />
            {done && column.product > 9 && (
              <text x={x + pitch - 8} y={rows.add - 3} textAnchor="end" fontSize={12} fill="var(--muted)" fontFamily="var(--font-mono)">
                -9
              </text>
            )}
            <SvgBox
              x={x}
              y={rows.sum}
              w={pitch - 8}
              h={34}
              look={!done ? 'hidden' : isNow ? 'current' : i === 0 && verdict ? (trace.valid ? 'done' : 'changed') : 'idle'}
              text={done ? String(column.sum) : undefined}
            />
          </g>
        );
      })}
      {/* The verdict: does the total end in 0? */}
      <SvgBox
        x={left + n * pitch + 8}
        y={rows.sum}
        w={110}
        h={34}
        look={verdict ? (trace.valid ? 'done' : 'changed') : 'hidden'}
        text={verdict ? `${trace.sum} ${trace.valid ? 'passes' : 'fails'}` : undefined}
        fontSize={13}
      />
      <text x={left} y={rows.times - 9} fontSize={12} fill="var(--muted)" fontFamily="var(--font-sans)">
        every second digit from the right is doubled
      </text>
    </svg>
  );
}

const SWAP_TONE: Record<'same' | 'caught' | 'missed', CellTone> = { same: 'idle', caught: 'done', missed: 'changed' };

/** Every single-digit mistake and every swap of neighbours, tried at once on the sent number. */
function ErrorMapCard({ sent }: { sent: number[] }) {
  const passes = luhnValid(sent);
  const map = useMemo(() => luhnErrorMap(sent), [sent]);
  const missed = map.swaps.filter((fate) => fate === 'missed').length;
  const caught = map.swaps.filter((fate) => fate === 'caught').length;
  return (
    <Card title="Every mistake, tried at once" subtitle="Each single wrong digit and each swap of two neighbours on the number above.">
      {passes ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-4">
            <div className="inline-flex flex-col gap-3">
              <div className="flex items-center gap-1">
                <span className="w-28 shrink-0 text-sm text-ink-2">Digit</span>
                {sent.map((d, i) => (
                  <Cell key={i} tone="plain" className="w-11">
                    {d}
                  </Cell>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <span className="w-28 shrink-0 text-sm text-ink-2">Wrong values caught</span>
                {map.singles.map((count, i) => (
                  <Cell key={i} size="sm" tone={count === 9 ? 'done' : 'changed'} className="w-11">
                    {count}/9
                  </Cell>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <span className="w-28 shrink-0 text-sm text-ink-2">Swap with next</span>
                {map.swaps.map((fate, i) => (
                  <Cell key={i} size="sm" tone={SWAP_TONE[fate]} className="w-11 translate-x-6" title={`Swap digits ${i + 1} and ${i + 2}: ${fate}`}>
                    {fate === 'same' ? '=' : fate === 'caught' ? 'ok' : 'miss'}
                  </Cell>
                ))}
              </div>
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <Panel title="Single digits">
              <p className="m-0 text-sm leading-relaxed text-ink-2">
                All 9 wrong values of every digit are caught. Doubling and taking off 9 sends 0 to 9 onto ten different amounts, so a
                different digit always gives a different sum.
              </p>
            </Panel>
            <Panel title="Swapped neighbours" hint={`${caught} caught, ${missed} missed`}>
              <p className="m-0 text-sm leading-relaxed text-ink-2">
                "ok" means the swap is caught, "miss" means it slips through, and = means the two digits are equal so a swap changes nothing.
                Only 09 and 90 are missed: both add up to 9 whichever of them is doubled.
              </p>
            </Panel>
          </div>
        </div>
      ) : (
        <p className="m-0 max-w-[72ch] text-base text-ink-2">
          The number above fails the check already, so there is nothing to protect. Pick a number that passes, such as the test number
          4539 1488 0343 6467, to see which mistakes the check would catch.
        </p>
      )}
    </Card>
  );
}
