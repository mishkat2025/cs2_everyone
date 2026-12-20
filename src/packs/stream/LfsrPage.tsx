// The linear feedback shift register page: the register with its taps and
// XOR drawn as a circuit, the states it visits, the message it encrypts, and
// a card on why a register that is only linear is easy to break.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  Panel,
  PresetButton,
  Segmented,
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { asText, glyph, hex2 } from './bytes';
import {
  BEST_TAPS,
  LFSR_MAX,
  LFSR_MESSAGE_MAX,
  LFSR_MIN,
  attackNote,
  lfsrAttack,
  runLfsr,
  stateValue,
  type LfsrStep,
  type LfsrTrace,
} from './lfsr';
import { lfsrPseudocode, lfsrSources } from './lfsrCode';
import { BitBox, ByteBlock, DataBox, Examples, Gap, Prose, Strip, StripRow } from './parts';
import { lfsrTrace } from './trace';

type Size = '3' | '4' | '5' | '6' | '7' | '8';
const SIZES: { id: Size; label: string }[] = [];
for (let n = LFSR_MIN; n <= LFSR_MAX; n++) SIZES.push({ id: String(n) as Size, label: `${n} boxes` });

/** A starting state that suits any size: a 1 at each end. */
const defaultSeed = (n: number) => `1${'0'.repeat(n - 2)}1`;

const PRESETS = [
  { label: '4 boxes, taps 3 and 4: every state', n: 4, taps: [3, 4], seed: '1001', message: 'HI' },
  { label: '4 boxes, taps 2 and 4: a short loop', n: 4, taps: [2, 4], seed: '1001', message: 'HI' },
  { label: 'Only the last box tapped: bits go round', n: 4, taps: [4], seed: '1001', message: 'HI' },
  { label: 'All zeros: stuck', n: 4, taps: [3, 4], seed: '0000', message: 'HI' },
  { label: '8 boxes, taps 4, 5, 6 and 8: period 255', n: 8, taps: [4, 5, 6, 8], seed: '10000001', message: 'Stream' },
];

/* ---------- The register drawn as a circuit ---------- */

const BOX = 56;
const PITCH = 66;
const LEFT = 150;
const TOP = 40;
const BUS = TOP + BOX + 46;
const XOR_X = 44;
const NEXT_TOP = BUS + 46;

/** A bit in a square. A 1 is solid and a 0 is pale, as everywhere on these pages. */
function SvgBit({
  x,
  y,
  size = BOX,
  height = size,
  bit,
  colour,
  ring,
}: {
  x: number;
  y: number;
  size?: number;
  height?: number;
  bit?: number;
  /** A CSS colour taken from the theme, for example var(--key). */
  colour: string;
  ring?: boolean;
}) {
  return (
    <g>
      {ring && <rect x={x - 5} y={y - 5} width={size + 10} height={height + 10} rx={5} fill="none" stroke="var(--compare)" strokeWidth={3} />}
      <rect
        x={x}
        y={y}
        width={size}
        height={height}
        rx={3}
        fill={bit === undefined ? 'none' : colour}
        fillOpacity={bit === 1 ? 1 : 0.2}
        stroke={bit === undefined ? 'var(--line-strong)' : colour}
        strokeWidth={1.5}
        strokeDasharray={bit === undefined ? '4 4' : undefined}
        style={{ transition: 'fill-opacity 0.2s' }}
      />
      {bit !== undefined && (
        <text
          x={x + size / 2}
          y={y + height / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily="var(--font-mono)"
          fontSize={height > 40 ? 24 : 17}
          fontWeight={700}
          fill={bit === 1 ? 'var(--on-signal)' : 'var(--ink)'}
        >
          {bit}
        </text>
      )}
    </g>
  );
}

function Caption({ x, y, anchor = 'middle', children }: { x: number; y: number; anchor?: 'start' | 'middle' | 'end'; children: string }) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontFamily="var(--font-sans)" fontSize={13} fill="var(--muted)">
      {children}
    </text>
  );
}

/** The register, its taps, the XOR that makes the new bit and the bit that leaves. */
function RegisterPicture({ trace, step }: { trace: LfsrTrace; step?: LfsrStep }) {
  const { n, taps } = trace;
  const state = step ? step.state : trace.seed;
  const clocking = step?.kind === 'clock';
  const x = (box: number) => LEFT + box * PITCH;
  const right = x(n - 1) + BOX;
  const width = right + 170;
  const height = NEXT_TOP + 36 + 14;
  const wire = 'var(--line-strong)';
  const lastTap = taps[taps.length - 1];
  const feedY = TOP + BOX / 2;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      style={{ maxWidth: width * 1.35, minWidth: Math.min(width, 560) }}
      role="img"
      aria-label={`A register of ${n} boxes holding ${state.join('')}, with taps on boxes ${taps.join(', ')}`}
    >
      {/* The taps: a wire down from each tapped box to the line that runs into the XOR. */}
      {taps.map((tap) => (
        <g key={tap}>
          <line x1={x(tap - 1) + BOX / 2} y1={TOP + BOX} x2={x(tap - 1) + BOX / 2} y2={BUS} stroke={wire} strokeWidth={2} />
          <rect x={x(tap - 1) + BOX / 2 - 4} y={BUS - 4} width={8} height={8} fill={wire} />
          <Caption x={x(tap - 1) + BOX / 2 + 10} y={TOP + BOX + 22} anchor="start">
            tap
          </Caption>
        </g>
      ))}
      <line x1={XOR_X + 64} y1={BUS} x2={x(lastTap - 1) + BOX / 2} y2={BUS} stroke={wire} strokeWidth={2} />

      {/* The XOR, and the wire that carries the new bit up and into box 1. */}
      <rect x={XOR_X} y={BUS - 20} width={64} height={40} rx={3} fill="var(--raised)" stroke={wire} strokeWidth={1.5} />
      <text
        x={XOR_X + 32}
        y={BUS}
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="var(--font-mono)"
        fontSize={15}
        fontWeight={700}
        fill="var(--ink)"
      >
        XOR
      </text>
      <polyline points={`${XOR_X + 32},${BUS - 20} ${XOR_X + 32},${feedY} ${LEFT - 9},${feedY}`} fill="none" stroke={wire} strokeWidth={2} />
      <polygon points={`${LEFT - 1},${feedY} ${LEFT - 11},${feedY - 6} ${LEFT - 11},${feedY + 6}`} fill={wire} />
      <SvgBit x={XOR_X + 32 - 15} y={feedY + 8} size={30} bit={clocking ? step.feedback : undefined} colour="var(--violet)" />
      <Caption x={XOR_X + 32} y={feedY - 12}>
        new bit
      </Caption>

      {/* The boxes of the register. */}
      {state.map((bit, box) => (
        <g key={box}>
          <Caption x={x(box) + BOX / 2} y={TOP - 12}>
            {String(box + 1)}
          </Caption>
          <SvgBit x={x(box)} y={TOP} bit={bit} colour="var(--key)" ring={clocking && taps.includes(box + 1)} />
        </g>
      ))}

      {/* The bit that leaves the last box. */}
      <line x1={right} y1={feedY} x2={right + 40} y2={feedY} stroke={wire} strokeWidth={2} />
      <polygon points={`${right + 48},${feedY} ${right + 38},${feedY - 6} ${right + 38},${feedY + 6}`} fill={wire} />
      <SvgBit x={right + 54} y={feedY - 20} size={40} bit={clocking ? step.out : undefined} colour="var(--key)" />
      <Caption x={right + 74} y={feedY - 30}>
        leaves
      </Caption>
      <Caption x={right + 74} y={feedY + 38}>
        keystream bit
      </Caption>

      {/* The register after this clock: everything one box to the right, the new bit in box 1. */}
      {clocking && (
        <g>
          <Caption x={LEFT - 12} y={NEXT_TOP + 22} anchor="end">
            After this clock
          </Caption>
          {step.next.map((bit, box) => (
            <SvgBit key={box} x={x(box)} y={NEXT_TOP} height={36} bit={bit} colour={box === 0 ? 'var(--violet)' : 'var(--key)'} />
          ))}
        </g>
      )}
    </svg>
  );
}

/* ---------- The states ---------- */

/** Every state the register could hold, as a map: which ones this run has reached. */
function StateMap({ trace, clocks, current }: { trace: LfsrTrace; clocks: number; current?: number }) {
  // When each state is first reached: its value -> the clock count at that moment.
  const reachedAt = useMemo(() => {
    const map = new Map<number, number>();
    trace.states.slice(0, trace.period).forEach((state, t) => map.set(stateValue(state), t));
    return map;
  }, [trace]);
  const visited = Math.min(clocks + 1, trace.period);
  const total = 2 ** trace.n;

  return (
    <Panel
      title="Every state the register could hold"
      hint={stateValue(trace.seed) === 0 ? 'stuck on state 0' : `${visited} of the ${total - 1} non-zero states reached`}
    >
      <div className="scroll-thin flex max-h-56 flex-wrap gap-1 overflow-y-auto" role="group" aria-label="Map of states reached">
        {Array.from({ length: total }, (_, value) => {
          const at = reachedAt.get(value);
          const seen = at !== undefined && at <= clocks;
          return (
            <span
              key={value}
              title={value.toString(2).padStart(trace.n, '0')}
              className={cx(
                'flex h-7 w-9 items-center justify-center rounded-sm border font-mono text-xs font-semibold transition-colors duration-200',
                value === current
                  ? 'border-compare bg-compare text-on-signal'
                  : seen
                    ? 'border-key bg-key text-on-signal'
                    : value === 0
                      ? 'border-dashed border-line-strong text-muted'
                      : 'border-bar bg-bar text-ink',
              )}
            >
              {value}
            </span>
          );
        })}
      </div>
      <p className="m-0 mt-2 text-sm text-muted">
        Each square is one state, named by its bits read as a number: {trace.seed.join('')} is {stateValue(trace.seed)}. State 0 is all
        zeros, where a register gets stuck.
      </p>
    </Panel>
  );
}

/** The states in the order they were visited, each with the bit it gave out. */
function StateList({ trace, clocks, back }: { trace: LfsrTrace; clocks: number; back: boolean }) {
  return (
    <Panel title="States in the order they came" hint={back ? `back at the start after ${trace.period}` : 'clock number, then the bits'}>
      <div className="scroll-thin flex max-h-56 flex-wrap content-start gap-1 overflow-y-auto">
        {trace.states.slice(0, clocks + 1).map((state, t) => {
          const now = t === clocks;
          const again = t === trace.period;
          return (
            <span
              key={t}
              className={cx(
                'flex h-7 items-center gap-1.5 rounded-sm border px-1.5 font-mono text-sm transition-colors duration-200',
                again ? 'border-done bg-key-soft' : now ? 'border-compare bg-accent-soft' : 'border-line bg-surface',
              )}
            >
              <span className="text-xs text-muted">{t}</span>
              <span className="font-semibold text-ink">{state.join('')}</span>
              {again && <Tag>seed again</Tag>}
            </span>
          );
        })}
      </div>
    </Panel>
  );
}

/* ---------- The page ---------- */

export function LfsrPage() {
  const [size, setSize] = useState<Size>('4');
  const [taps, setTaps] = useState<number[]>(BEST_TAPS[4]);
  const [seed, setSeed] = useState('1001');
  const [message, setMessage] = useState('HI');
  const n = Number(size);

  const result = useMemo(() => runLfsr(n, taps, seed, message), [n, taps, seed, message]);
  const trace = result.trace;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps in the shared trace shape, for the text version of the steps.
  const log = useMemo(() => (trace ? lfsrTrace(trace) : undefined), [trace]);
  const clocks = current?.clocks ?? 0;
  const periodKnown = current !== undefined && current.kind !== 'clock';
  const encrypting = current?.kind === 'byte' || current?.kind === 'done';

  const resize = (next: Size) => {
    const boxes = Number(next);
    setSize(next);
    setTaps(BEST_TAPS[boxes]);
    setSeed(defaultSeed(boxes));
  };
  const toggleTap = (box: number) => setTaps((old) => (old.includes(box) ? old.filter((tap) => tap !== box) : [...old, box].sort((a, b) => a - b)));

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Stream ciphers']}
        title="Linear feedback shift register"
        aka="LFSR"
        summary="A row of bits that shifts one place on every clock. The bit that falls off the end is the keystream, and the bit that comes in is the XOR of a few chosen boxes. It is tiny, fast, and on its own far too predictable."
        stats={[
          { label: 'Work per bit', value: '1 shift, a few XORs' },
          { label: 'Longest period', value: '2^n − 1' },
          { label: 'Used in', value: 'GSM, Bluetooth, GPS' },
          { label: 'Broken by', value: '2n known bits' },
        ]}
        simplified="The register here has 3 to 8 boxes, so its keystream repeats within 255 bits and anyone can try every starting state: it is not secure. A bare register is weak at any size, which is why real ciphers combine several long registers with non-linear parts."
      />

      <Card title="Register, taps and message">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <SelectField label="Size of the register" value={size} onChange={resize} options={SIZES} />
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-1.5 p-0 text-sm font-medium text-ink">Taps: the boxes that are XORed</legend>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: n }, (_, i) => i + 1).map((box) => (
                <label
                  key={box}
                  className="flex h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-sunken px-2.5 font-mono text-sm text-ink"
                >
                  <input
                    type="checkbox"
                    checked={box === n || taps.includes(box)}
                    disabled={box === n}
                    onChange={() => toggleTap(box)}
                    className="h-4 w-4 accent-(--accent)"
                  />
                  {box}
                </label>
              ))}
            </div>
            <span className="mt-1.5 block text-sm text-muted">Box {n}, the last one, is always a tap.</span>
          </fieldset>
          <TextField
            label="Starting bits (the key)"
            tone="key"
            value={seed}
            onChange={setSeed}
            className="min-w-0 basis-44"
            maxLength={LFSR_MAX + 4}
            help={`${n} bits, box 1 first.`}
          />
          <TextField
            label="Message"
            tone="plain"
            value={message}
            onChange={setMessage}
            className="min-w-0 flex-1 basis-48"
            help={`Up to ${LFSR_MESSAGE_MAX} keyboard characters.`}
          />
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setSize(String(preset.n) as Size);
                setTaps(preset.taps);
                setSeed(preset.seed);
                setMessage(preset.message);
              }}
            >
              {preset.label}
            </PresetButton>
          ))}
        </Examples>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-key">Register and keystream</Swatch>
            <Swatch className="bg-compare">Taps being read, current state</Swatch>
            <Swatch className="bg-violet">New bit</Swatch>
            <Swatch className="bg-plain">Message</Swatch>
            <Swatch className="bg-cipher">Ciphertext</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Linear feedback shift register, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout code={<CodePanel sources={lfsrSources} pseudocode={lfsrPseudocode} line={current ? current.line : -1} />}>
              <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4">
                <RegisterPicture trace={trace} step={current} />
              </div>

              <StepNote>
                {current
                  ? current.note
                  : `Press play, or step forward, to clock the register. It starts at ${trace.seed.join('')}. A solid square is a 1 and a pale square is a 0.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Clocks" value={clocks} />
                <Counter label="Period" value={periodKnown ? trace.period : '?'} />
                <Counter label="Longest possible" value={trace.maxPeriod} />
                <Counter label="Bytes encrypted" value={current?.bytesDone ?? 0} />
              </CounterRow>

              <Panel title="Keystream so far" hint={`${clocks} of ${trace.period} bits before it repeats`}>
                <div className="scroll-thin flex max-h-40 min-h-8 flex-wrap gap-1 overflow-y-auto">
                  {trace.stream.slice(0, clocks).map((bit, t) => (
                    <BitBox key={t} role="key" bit={bit} lit={current?.kind === 'clock' && t === clocks - 1} />
                  ))}
                  {clocks === 0 && <span className="self-center text-sm text-muted">No bits yet.</span>}
                </div>
              </Panel>

              <div className="grid gap-4 md:grid-cols-2">
                <StateList trace={trace} clocks={clocks} back={periodKnown} />
                <StateMap trace={trace} clocks={clocks} current={stateValue(current ? current.next : trace.seed)} />
              </div>

              <Panel title="Encrypting the message" hint="message XOR keystream">
                {periodKnown ? (
                  <div className="scroll-thin flex flex-wrap gap-3 overflow-x-auto">
                    {trace.message.map((byte, i) => (
                      <ByteBlock
                        key={i}
                        index={i}
                        message={byte}
                        pad={trace.streamBytes[i]}
                        cipher={trace.cipher[i]}
                        shown={encrypting && i < current.bytesDone ? 8 : 0}
                        lit={-1}
                        current={current.kind === 'byte' && current.bytesDone === i + 1}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="m-0 text-sm text-muted">
                    The message "{asText(trace.message)}" needs {trace.message.length * 8} keystream bits. It is encrypted once the register
                    has shown its whole cycle.
                  </p>
                )}
              </Panel>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the register or the message above to see the steps.</p>
        )}
      </Card>

      <Weakness n={n} taps={taps} seed={seed} message={message} />

      <HowItWorks
        steps={[
          'The register is a row of boxes, each holding one bit. The starting bits are the secret key.',
          'On every clock, the bit in the last box leaves. It is the next bit of the keystream.',
          'At the same moment the tapped boxes are XORed together to make one new bit.',
          'Every bit moves one box to the right, and the new bit takes the empty place in box 1.',
          'Sooner or later the register holds its starting bits again, and from then on the keystream repeats. With well chosen taps that takes 2^n − 1 clocks: every state except all zeros.',
          'To encrypt, XOR the message with the keystream, exactly as with a one-time pad. The receiver runs the same register from the same starting bits and XORs again.',
          'XOR is the only operation, so every keystream bit is a simple sum of key bits. That makes the register easy to solve, and real ciphers add non-linear parts for that reason.',
        ]}
      />
    </>
  );
}

/** The known-plaintext attack on a bare register, and the same attack against a non-linear output. */
function Weakness({ n, taps, seed, message }: { n: number; taps: number[]; seed: string; message: string }) {
  const [output, setOutput] = useState<'linear' | 'mixed'>('linear');
  const result = useMemo(() => lfsrAttack(n, taps, seed, message, output === 'mixed'), [n, taps, seed, message, output]);
  const attack = result.attack;

  return (
    <Card
      title="Why a linear register alone is weak"
      subtitle="The attacker knows the taps, sees the ciphertext and knows how the message starts."
      action={
        <Legend>
          <Swatch className="bg-cipher">What the attacker sees</Swatch>
          <Swatch className="bg-plain">Known or secret message</Swatch>
          <Swatch className="bg-key">Keystream and state</Swatch>
          <Swatch className="bg-danger">Secret recovered</Swatch>
        </Legend>
      }
    >
      <div className="flex flex-col gap-5">
        <div>
          <span className="mb-1.5 block text-sm font-medium text-ink">Where each keystream bit comes from</span>
          <Segmented
            label="Where each keystream bit comes from"
            current={output}
            onChange={setOutput}
            options={[
              { id: 'linear', label: 'Straight from the last box' },
              { id: 'mixed', label: 'A non-linear mix of three boxes' },
            ]}
          />
        </div>

        {!attack ? (
          <p className="m-0 text-base text-ink-2">Fix the register or the message above to see the attack.</p>
        ) : (
          <>
            <div className="grid gap-4 xl:grid-cols-2">
              <Strip label="The first eight keystream bits, and the starting state read off them">
                <StripRow name="Clock">
                  {attack.knownBits.map((_, t) => (
                    <span key={t} className="w-7 shrink-0 text-center font-mono text-xs text-muted">
                      {t + 1}
                    </span>
                  ))}
                </StripRow>
                <StripRow name="Keystream bits" role="key">
                  {attack.knownBits.map((bit, t) => (
                    <BitBox key={t} role="key" bit={bit} lit={t < n} />
                  ))}
                </StripRow>
                <StripRow name="Read backwards" role="key">
                  {attack.guessedSeed.map((bit, box) => (
                    <BitBox key={box} role="key" bit={bit} />
                  ))}
                  <span className="pl-2">
                    <Tag>{attack.seedFound ? 'the key' : 'not the key'}</Tag>
                  </span>
                </StripRow>
                <StripRow name="Real starting bits" role="key">
                  {attack.realSeed.map((bit, box) => (
                    <BitBox key={box} role="key" bit={bit} />
                  ))}
                </StripRow>
              </Strip>

              <Strip label="The ciphertext, the keystream the attacker builds and the message it gives">
                <StripRow name="Ciphertext" role="cipher">
                  {attack.cipher.map((byte, i) => (
                    <DataBox key={i} role="cipher">
                      {hex2(byte)}
                    </DataBox>
                  ))}
                </StripRow>
                <StripRow name="Known start" role="plain">
                  {attack.message.map((byte, i) => (i === 0 ? <DataBox key={i} role="plain">{glyph(byte)}</DataBox> : <Gap key={i} />))}
                </StripRow>
                <StripRow name="Attacker's keystream" role="key">
                  {attack.guessedStream.map((byte, i) => (
                    <DataBox key={i} role="key">
                      {hex2(byte)}
                    </DataBox>
                  ))}
                </StripRow>
                <StripRow name="Attacker reads">
                  {attack.recovered.map((byte, i) => (
                    <span
                      key={i}
                      className={cx(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border font-mono text-sm font-semibold transition-colors duration-200',
                        byte === attack.message[i] && (i > 0 || attack.success)
                          ? 'border-danger bg-danger text-on-signal'
                          : 'border-line-strong bg-raised text-ink-2',
                      )}
                    >
                      {glyph(byte)}
                    </span>
                  ))}
                </StripRow>
                <StripRow name="Real message" role="plain">
                  {attack.message.map((byte, i) => (
                    <DataBox key={i} role="plain">
                      {glyph(byte)}
                    </DataBox>
                  ))}
                </StripRow>
              </Strip>
            </div>

            <StepNote error={attack.success}>{attackNote(attack)}</StepNote>

            <Prose>
              {output === 'linear'
                ? 'One known character was enough. Even with secret taps the register is not safe: every keystream bit is an XOR of earlier ones, so 2n bits in a row give a set of simple equations for the taps, which the Berlekamp-Massey algorithm solves at once. Now choose the non-linear mix and watch the same attack fail.'
                : 'Here each output bit is (box 1 AND box 2) XOR the last box. AND is not linear, so the keystream no longer hands over the state bit by bit. Real ciphers go much further: they filter or combine several long registers, or clock them irregularly. Size matters too. A register of 8 boxes has only 255 states, which anyone can try one by one, so real designs keep 80 bits of state or more.'}
            </Prose>
          </>
        )}
      </div>
    </Card>
  );
}
