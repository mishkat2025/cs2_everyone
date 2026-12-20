// The cyclic redundancy check page: XOR long division with the generator
// sliding along the bits, the remainder sent as the check value, and the
// receiver's division of what arrives.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Button,
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  Panel,
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { GENERATORS, MAX_MESSAGE_BITS, bitsOfBytes, coverage, crcOf, generatorOf, runCrc, type CrcStep, type CrcTrace, type Generator } from './crc';
import { crcPseudocode, crcSources } from './crcCode';
import { Examples, FlipToggle, SvgBox, type SvgLook } from './parts';
import { crcTrace } from './trace';

const TEXTBOOK = '11010011101100';

const PRESETS: { label: string; message: string; generator: Generator['id']; flips: number[] }[] = [
  { label: 'Textbook example, nothing flipped', message: TEXTBOOK, generator: 'crc3', flips: [] },
  { label: 'One bit flipped: caught', message: TEXTBOOK, generator: 'crc3', flips: [6] },
  { label: 'A burst of 3: caught', message: TEXTBOOK, generator: 'crc3', flips: [8, 9, 10] },
  { label: 'Flips shaped like the generator: missed', message: TEXTBOOK, generator: 'crc3', flips: [0, 2, 3] },
  { label: 'CRC-8, a burst of 8: caught', message: '1100101011110000', generator: 'crc8', flips: [4, 5, 7, 8, 10, 11] },
  { label: 'CRC-4, two flips 15 apart: missed', message: '1011001110001111', generator: 'crc4', flips: [1, 16] },
];

const NO_STEPS: CrcStep[] = [];

/** CRC-8 of the text "123456789". The catalogue of CRCs lists F4 for this generator (CRC-8/SMBUS). */
const CHECK_VALUE = (() => {
  const bits = crcOf(bitsOfBytes(new TextEncoder().encode('123456789')), generatorOf('crc8').bits);
  return parseInt(bits.join(''), 2).toString(16).toUpperCase().padStart(2, '0');
})();

export function CrcPage() {
  const [message, setMessage] = useState(TEXTBOOK);
  const [generatorId, setGeneratorId] = useState<Generator['id']>('crc3');
  const [flips, setFlips] = useState<number[]>([6]);

  const result = useMemo(() => runCrc(message, generatorId, flips), [message, generatorId, flips]);
  const trace = result.ok ? result.trace : undefined;
  const steps = trace ? trace.steps : NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? crcTrace(trace) : undefined), [trace]);

  const toggle = (index: number) => setFlips((old) => (old.includes(index) ? old.filter((i) => i !== index) : [...old, index]));
  const generator = generatorOf(generatorId);
  const sending = !current || current.side === 'send';
  const ended = current?.kind === 'verdict';
  // The check value is known once the step that finds the remainder has been shown.
  const remainderAt = steps.findIndex((s) => s.kind === 'remainder');

  return (
    <>
      <PageHeader
        tags={['Security', 'Error detection']}
        title="Cyclic redundancy check"
        aka="CRC"
        summary="The sender divides the message bits by a fixed pattern, the generator, and sends the remainder along. The receiver divides again: anything left over means the bits were damaged. Ethernet, Wi-Fi, ZIP and PNG all do this."
        stats={[
          { label: 'Division', value: 'XOR, no carries' },
          { label: 'Check value', value: 'r bits' },
          { label: 'Catches', value: 'Bursts up to r' },
          { label: 'Ethernet', value: 'CRC-32' },
          { label: 'Since', value: '1961' },
        ]}
        simplified="The generators here have 4, 5 and 9 bits and the message at most 16, so the whole division fits on screen. Ethernet, ZIP and PNG use CRC-32, whose generator has 33 bits. CRC-32 also starts from a preset value, reverses the bit order and inverts the result, which this page leaves out."
      />

      <Card title="Message and noise">
        <div className="flex flex-wrap items-start gap-5">
          <TextField
            label="Message bits"
            tone="plain"
            value={message}
            onChange={setMessage}
            className="flex-1 basis-72"
            maxLength={24}
            placeholder={TEXTBOOK}
            help={`Up to ${MAX_MESSAGE_BITS} bits of 0 and 1.`}
          />
          <SelectField
            label="Generator"
            value={generatorId}
            onChange={setGeneratorId}
            options={GENERATORS.map((g) => ({ id: g.id, label: `${g.name}: ${g.bits.join('')}, ${g.poly}` }))}
            help={`${generator.bits.length} bits, so a ${generator.bits.length - 1}-bit check value.`}
          />
        </div>
        {!result.ok && <ErrorNote>{result.error}</ErrorNote>}
        {trace && (
          <div className="mt-5">
            <div className="mb-2 flex flex-wrap items-center gap-3">
              <span className="text-sm font-medium text-ink">Noise on the line: press a bit of what is sent to flip it</span>
              <Button onClick={() => setFlips([])} disabled={trace.flips.length === 0}>
                Clear the flips
              </Button>
            </div>
            <div className="scroll-thin overflow-x-auto pb-1">
              <div className="flex gap-1">
                {trace.codeword.map((bit, i) => (
                  <span key={i} className={i === trace.message.length ? 'ml-3' : undefined}>
                    <FlipToggle
                      label={`Flip bit ${i + 1}${i >= trace.message.length ? ', part of the check value' : ''}`}
                      pressed={trace.flips.includes(i)}
                      onToggle={() => toggle(i)}
                      caption={String(i + 1)}
                    >
                      {trace.flips.includes(i) ? 1 - bit : bit}
                    </FlipToggle>
                  </span>
                ))}
              </div>
            </div>
            <p className="m-0 mt-1 text-sm text-muted">
              The first {trace.message.length} are the message, the last {trace.r} the check value.
            </p>
          </div>
        )}
        <Examples
          presets={PRESETS}
          onPick={(preset) => {
            setMessage(preset.message);
            setGeneratorId(preset.generator);
            setFlips(preset.flips);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Message bit</Swatch>
            <Swatch className="bg-key">Generator</Swatch>
            <Swatch className="bg-compare">Under the generator</Swatch>
            <Swatch className="bg-swap">Just changed, or damaged</Swatch>
            <Swatch className="bg-violet">Room for the check value</Swatch>
            <Swatch className="bg-cipher">Check value</Swatch>
            <Swatch className="bg-done">Remainder zero</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Cyclic redundancy check, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={crcSources} pseudocode={crcPseudocode} line={current ? current.line : -1} />}>
              <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-3">
                <Division trace={trace} step={current} />
              </div>
              <StepNote>
                {current
                  ? current.note
                  : `Press play, or step forward, to divide ${trace.message.join('')} by the generator ${generator.bits.join('')} and watch the receiver check what arrives.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Dividing" value={sending ? 'Sender' : 'Receiver'} />
                <Counter label="XORs so far" value={current ? current.xors : 0} />
                <Counter label="Check value" value={player.step > remainderAt ? trace.check.join('') : '-'} />
                <Counter label="Remainder at receiver" value={ended ? trace.syndrome.join('') : '-'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the message above to see the steps.</p>
        )}
      </Card>

      {trace && <CoverageCard trace={trace} />}

      <HowItWorks
        steps={[
          'Sender and receiver agree on a generator, a short pattern of bits such as 1011. A generator of r + 1 bits gives a check value of r bits.',
          'The sender writes r zeros after the message and divides by the generator. Wherever the leading bit is 1, it XORs the generator in, which clears that bit.',
          'XOR stands in for subtraction, with no borrowing, so the division is fast in hardware: a few gates and a shift register.',
          'What is left in the last r places is the remainder. The sender puts it where the zeros were. The whole codeword now divides exactly.',
          'The receiver divides what arrives. A remainder of all zeros means the bits look right. Anything else means they were damaged on the way.',
          'Every burst of flips up to r bits long is caught. Only flip patterns that the generator itself divides slip through, and a good generator makes those rare.',
        ]}
      />
    </>
  );
}

interface BoardRow {
  label: string;
  cells: { bit: number; look: SvgLook }[];
}

/** Boxes drawn as an empty dashed outline carry no bit. */
const shown = (look: SvgLook) => look !== 'none';

/** What the three rows of the division show at one step. */
function boardRows(trace: CrcTrace, step: CrcStep | undefined): { rows: (BoardRow | null)[]; at: number; generator: SvgLook } {
  const n = trace.message.length;
  const g = trace.generator.bits;
  const plainOrCheck = (i: number, check: SvgLook): SvgLook => (i < n ? 'plain' : check);
  const row = (label: string, bits: number[], look: (i: number) => SvgLook): BoardRow => ({
    label,
    cells: bits.map((bit, i) => ({ bit, look: look(i) })),
  });

  if (!step) {
    return { rows: [row('Message', trace.padded, (i) => (i < n ? 'plain' : 'none')), null, null], at: -1, generator: 'none' };
  }

  switch (step.kind) {
    case 'start':
      return { rows: [row('Message and zeros', trace.padded, (i) => plainOrCheck(i, 'violet')), null, null], at: -1, generator: 'none' };
    case 'xor':
    case 'skip': {
      const at = step.at;
      const inWindow = (i: number) => i >= at && i <= at + trace.r;
      const before = row('Working bits', step.before, (i) =>
        i < at ? 'hidden' : inWindow(i) ? 'current' : i < n || step.side === 'receive' ? 'plain' : 'violet',
      );
      const after = row(step.kind === 'xor' ? 'After XOR' : 'Unchanged', step.after, (i) => {
        if (i < at) return 'hidden';
        if (inWindow(i) && step.kind === 'xor' && g[i - at] === 1) return 'changed';
        if (i === at) return 'hidden';
        return 'idle';
      });
      return { rows: [before, row('Generator', g, () => (step.kind === 'xor' ? 'key' : 'none')), after], at, generator: step.kind === 'xor' ? 'key' : 'none' };
    }
    case 'remainder':
      return {
        rows: [row('After the last XOR', step.after, (i) => (i < n ? 'hidden' : 'cipher')), null, null],
        at: -1,
        generator: 'none',
      };
    case 'append':
      return { rows: [row('Sent', trace.codeword, (i) => plainOrCheck(i, 'cipher')), null, null], at: -1, generator: 'none' };
    case 'transit':
      return {
        rows: [
          row('Sent', trace.codeword, (i) => plainOrCheck(i, 'cipher')),
          null,
          row('Received', trace.received, (i) => (trace.flips.includes(i) ? 'changed' : plainOrCheck(i, 'cipher'))),
        ],
        at: -1,
        generator: 'none',
      };
    case 'verdict':
    default:
      return {
        rows: [
          row('Received', trace.received, (i) => (trace.flips.includes(i) ? 'changed' : plainOrCheck(i, 'cipher'))),
          null,
          row('Remainder', step.after, (i) => (i < n ? 'hidden' : trace.detected ? 'changed' : 'done')),
        ],
        at: -1,
        generator: 'none',
      };
  }
}

const PITCH = 38;
const LEFT = 150;
const ROW_Y = [44, 104, 164];

/** The long division: the working bits, the generator under them, and the result of the XOR. */
export function Division({ trace, step }: { trace: CrcTrace; step: CrcStep | undefined }) {
  const n = trace.message.length;
  const width = n + trace.r;
  const W = LEFT + width * PITCH + 52;
  const { rows, at } = boardRows(trace, step);
  const side = !step || step.side === 'send' ? 'The sender divides' : 'The receiver divides';
  const split = LEFT + n * PITCH - 3;

  return (
    <svg
      viewBox={`0 0 ${W} 222`}
      className="w-full"
      style={{ minWidth: `${Math.max(520, width * 30 + 140)}px` }}
      role="img"
      aria-label={`${side}. ${rows
        .filter((r): r is BoardRow => r !== null)
        .map((r) => `${r.label}: ${r.cells.map((c) => c.bit).join('')}`)
        .join('. ')}.`}
    >
      <text x={8} y={16} fontSize={13} fontWeight={600} fill="var(--ink)" fontFamily="var(--font-sans)">
        {side}
      </text>
      <text x={LEFT + 2} y={16} fontSize={12} fill="var(--muted)" fontFamily="var(--font-sans)">
        message
      </text>
      <text x={split + 6} y={16} fontSize={12} fill="var(--muted)" fontFamily="var(--font-sans)">
        check
      </text>
      <line x1={split} x2={split} y1={4} y2={202} stroke="var(--line-strong)" strokeDasharray="4 4" />
      {Array.from({ length: width }, (_, i) => (
        <text key={i} x={LEFT + i * PITCH + (PITCH - 6) / 2} y={34} textAnchor="middle" fontSize={12} fill="var(--muted)" fontFamily="var(--font-mono)">
          {i + 1}
        </text>
      ))}
      {rows.map((row, k) =>
        row ? (
          <g key={k}>
            <text x={8} y={ROW_Y[k] + 16} dominantBaseline="central" fontSize={13} fill="var(--ink-2)" fontFamily="var(--font-sans)">
              {row.label}
            </text>
            {row.cells.map((cell, i) => {
              // The generator row is only as wide as the generator, placed under the window.
              const column = k === 1 && at >= 0 ? at + i : i;
              return (
                <SvgBox
                  key={i}
                  x={LEFT + column * PITCH}
                  y={ROW_Y[k]}
                  w={PITCH - 6}
                  h={32}
                  look={cell.look}
                  text={k === 1 && cell.look === 'none' ? '0' : shown(cell.look) ? String(cell.bit) : undefined}
                  fontSize={16}
                />
              );
            })}
          </g>
        ) : null,
      )}
      {step?.kind === 'xor' && (
        <text x={LEFT + (at + trace.r + 1) * PITCH + 2} y={ROW_Y[1] + 16} dominantBaseline="central" fontSize={13} fill="var(--ink-2)" fontFamily="var(--font-mono)">
          XOR
        </text>
      )}
      {step?.kind === 'transit' && trace.flips.length > 0 && (
        <text x={LEFT} y={ROW_Y[1] + 16} dominantBaseline="central" fontSize={13} fill="var(--ink-2)" fontFamily="var(--font-sans)">
          {trace.flips.length === 1 ? '1 bit flipped' : `${trace.flips.length} bits flipped`} on the way
        </text>
      )}
      {at > 0 && (
        <text x={8} y={216} fontSize={12} fill="var(--muted)" fontFamily="var(--font-sans)">
          Faded bits on the left are already 0 and stay 0.
        </text>
      )}
    </svg>
  );
}

/** Which flip patterns this generator is sure to catch, counted by trying them all. */
function CoverageCard({ trace }: { trace: CrcTrace }) {
  const length = trace.codeword.length;
  const g = trace.generator;
  const counts = useMemo(() => coverage(length, g.bits), [length, g]);
  const evenOnes = g.bits.filter((bit) => bit === 1).length % 2 === 0;
  const items: { label: string; value: [number, number] }[] = [
    { label: 'One flipped bit', value: counts.singles },
    { label: `A burst up to ${trace.r} bits long`, value: counts.shortBursts },
    { label: `A burst exactly ${trace.r + 1} bits long`, value: counts.nextBursts },
    { label: 'Two flipped bits anywhere', value: counts.doubles },
  ];
  return (
    <Card title="What it catches, and what it cannot" subtitle={`Every flip pattern of each kind, tried on a ${length}-bit codeword with ${g.name}.`}>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          {items.map((item) => {
            const [caught, total] = item.value;
            const all = caught === total;
            return (
              <div key={item.label} className="min-w-0 rounded-lg border border-line bg-sunken px-4 py-3">
                <div className="text-sm text-ink-2">{item.label}</div>
                <div className="mt-1 font-mono text-xl font-semibold text-ink">
                  {caught} of {total}
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-sm bg-raised" aria-hidden="true">
                  <div className={all ? 'h-full bg-done' : 'h-full bg-swap'} style={{ width: `${total === 0 ? 0 : (100 * caught) / total}%` }} />
                </div>
                <div className="mt-1 text-sm text-muted">{total === 0 ? 'none fit' : all ? 'all caught' : `${total - caught} slip through`}</div>
              </div>
            );
          })}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
            Whether a flip pattern is noticed does not depend on the message: dividing the damaged bits gives the same remainder as
            dividing the flips alone. So a pattern slips through exactly when the generator divides it.{' '}
            {evenOnes
              ? `${g.name} has an even number of 1s, which means it also catches every odd number of flips.`
              : `${g.name} has an odd number of 1s, so it does not promise to catch every odd number of flips.`}
          </p>
          <Panel title="Not a lock" hint="Accidents, not attackers">
            <p className="m-0 text-sm leading-relaxed text-ink-2">
              The generator is public, so anyone who changes a message on purpose can work out the new check value and attach it. To
              stop deliberate tampering, use a message authentication code such as HMAC, which needs a secret key.
            </p>
          </Panel>
          <Panel title="A published check value" hint="CRC-8/SMBUS">
            <p className="m-0 text-sm leading-relaxed text-ink-2">
              The 72 bits of the text 123456789 divided by {generatorOf('crc8').bits.join('')} leave{' '}
              <span className="font-mono text-ink">{CHECK_VALUE}</span> in hex, the value the catalogue of CRCs lists for this generator.
            </p>
          </Panel>
        </div>
      </div>
    </Card>
  );
}
