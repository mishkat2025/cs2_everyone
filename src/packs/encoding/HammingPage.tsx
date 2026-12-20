// The Hamming code page: four data bits and three parity bits drawn as three
// overlapping circles and as a row of seven positions, a flipped bit found by
// its syndrome and put right, and what the extra eighth bit adds.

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
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Cell, Examples, FlipToggle, SvgBox, type SvgLook } from './parts';
import { DATA_POSITIONS, PARITY_POSITIONS, ROLE, covers, encode, minimumDistance, runHamming, syndromeOf, type HammingStep, type HammingTrace } from './hamming';
import { hammingPseudocode, hammingSources } from './hammingCode';
import { hammingTrace } from './trace';

type Form = 'h74' | 'h84';

const PRESETS: { label: string; data: string; flips: number[]; form: Form }[] = [
  { label: '1011, nothing flipped', data: '1011', flips: [], form: 'h74' },
  { label: 'One data bit flipped: found and fixed', data: '1011', flips: [5], form: 'h74' },
  { label: 'A parity bit flipped', data: '0110', flips: [2], form: 'h74' },
  { label: 'Two bits flipped: fooled', data: '1011', flips: [3, 6], form: 'h74' },
  { label: 'Two bits flipped, (8,4): caught', data: '1011', flips: [3, 6], form: 'h84' },
  { label: 'Only p0 flipped, (8,4)', data: '1100', flips: [0], form: 'h84' },
];

const NO_STEPS: HammingStep[] = [];

/** Where to look, as a step goes by. */
export interface View {
  /** The bit shown at each position 0 to 7, or undefined when not worked out yet. */
  bits: (number | undefined)[];
  looks: SvgLook[];
  /** For each circle: how its outline looks. */
  circles: ('idle' | 'current' | 'pass' | 'fail')[];
}

export function viewOf(trace: HammingTrace, step: HammingStep | undefined): View {
  const kind = step?.kind;
  const sendPhase = !step || kind === 'place' || kind === 'parity' || kind === 'overall';
  const looks: SvgLook[] = new Array(8).fill('idle');
  const circles: View['circles'] = ['idle', 'idle', 'idle'];
  let bits: (number | undefined)[];

  if (sendPhase) {
    // Parity bits appear one at a time, in the order they are worked out.
    const parityDone = !step ? 0 : kind === 'place' ? 0 : kind === 'parity' ? step.circle + 1 : 3;
    bits = trace.sent.map((bit, i) => {
      if (DATA_POSITIONS.includes(i)) return step ? bit : undefined;
      if (i === 0) return kind === 'overall' ? bit : undefined;
      return PARITY_POSITIONS.indexOf(i as 1 | 2 | 4) < parityDone ? bit : undefined;
    });
    bits.forEach((bit, i) => {
      if (bit === undefined) looks[i] = 'hidden';
      else looks[i] = DATA_POSITIONS.includes(i) ? (kind === 'place' ? 'current' : 'plain') : 'key';
    });
    if (kind === 'parity') {
      const p = PARITY_POSITIONS[step!.circle];
      looks[p] = 'current';
      circles[step!.circle] = 'current';
    }
    if (kind === 'overall') looks[0] = 'current';
    for (let k = 0; k < 3; k++) if (k < parityDone && circles[k] === 'idle') circles[k] = 'pass';
    return { bits, looks, circles };
  }

  const fixedNow = kind === 'correct' || kind === 'verdict';
  bits = fixedNow ? [...trace.corrected] : [...trace.received];
  bits.forEach((_, i) => {
    looks[i] = DATA_POSITIONS.includes(i) ? 'plain' : 'key';
    if (trace.flips.includes(i)) looks[i] = 'changed';
  });
  // Circles the receiver has checked so far.
  const checked = kind === 'check' ? step!.circle + 1 : kind === 'transit' ? 0 : 3;
  for (let k = 0; k < checked; k++) circles[k] = trace.checks[k] ? 'fail' : 'pass';
  if (kind === 'check') {
    circles[step!.circle] = 'current';
    for (const i of covers(PARITY_POSITIONS[step!.circle])) if (looks[i] !== 'changed') looks[i] = 'current';
  }
  if (kind === 'syndrome' && trace.syndrome > 0) looks[trace.syndrome] = 'current';
  if (fixedNow) {
    // A flip that was put right is green; a flip left in, or one the decoder made, is red.
    for (let i = 0; i < 8; i++) {
      const wrong = trace.corrected[i] !== trace.sent[i];
      if (wrong) looks[i] = 'changed';
      else if (i === trace.fixed || trace.flips.includes(i) || (kind === 'verdict' && DATA_POSITIONS.includes(i))) looks[i] = 'done';
    }
  }
  return { bits, looks, circles };
}

export function HammingPage() {
  const [data, setData] = useState('1011');
  const [flips, setFlips] = useState<number[]>([5]);
  const [form, setForm] = useState<Form>('h74');
  const extended = form === 'h84';

  const result = useMemo(() => runHamming(data, flips, extended), [data, flips, extended]);
  const trace = result.ok ? result.trace : undefined;
  const steps = trace ? trace.steps : NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? hammingTrace(trace) : undefined), [trace]);

  const toggle = (index: number) => setFlips((old) => (old.includes(index) ? old.filter((i) => i !== index) : [...old, index]));
  const positions = extended ? [0, 1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6, 7];
  const view = trace ? viewOf(trace, current) : undefined;
  const syndromeBits = current ? current.syndromeBits : [-1, -1, -1];
  const syndromeKnown = current && ['syndrome', 'correct', 'verdict'].includes(current.kind);

  return (
    <>
      <PageHeader
        tags={['Security', 'Error detection']}
        title="Hamming code"
        aka="Hamming(7,4), SECDED for the (8,4) form"
        summary="Three parity bits, each guarding a different overlapping group, protect four data bits. When one bit flips, the groups that fail spell out its position in binary, so the receiver can put it right without asking again."
        stats={[
          { label: 'Data bits', value: '4' },
          { label: 'Parity bits', value: '3' },
          { label: 'Corrects', value: '1 flip' },
          { label: 'With (8,4)', value: 'Detects 2' },
          { label: 'Year', value: '1950' },
        ]}
      />

      <Card title="Data and noise">
        <div className="flex flex-wrap items-start gap-5">
          <TextField label="Four data bits" tone="plain" value={data} onChange={setData} className="w-56" maxLength={8} placeholder="1011" />
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Code</span>
            <Segmented
              label="Which form of the code"
              options={[
                { id: 'h74', label: '(7,4)' },
                { id: 'h84', label: '(8,4) with overall parity' },
              ]}
              current={form}
              onChange={setForm}
            />
          </div>
        </div>
        {!result.ok && <ErrorNote>{result.error}</ErrorNote>}
        {trace && (
          <div className="mt-5">
            <span className="mb-2 block text-sm font-medium text-ink">Noise on the line: press a position to flip its bit on the way</span>
            <div className="flex flex-wrap gap-1.5">
              {positions.map((i) => (
                <FlipToggle
                  key={i}
                  label={`Flip position ${i}, ${ROLE[i]}`}
                  pressed={trace.flips.includes(i)}
                  onToggle={() => toggle(i)}
                  caption={`${i} ${ROLE[i]}`}
                >
                  {trace.received[i]}
                </FlipToggle>
              ))}
            </div>
          </div>
        )}
        <Examples
          presets={PRESETS}
          onPick={(preset) => {
            setData(preset.data);
            setFlips(preset.flips);
            setForm(preset.form);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Data bit</Swatch>
            <Swatch className="bg-key">Parity bit</Swatch>
            <Swatch className="bg-compare">Being worked on</Swatch>
            <Swatch className="bg-swap">Flipped, or a circle that fails</Swatch>
            <Swatch className="bg-done">Put right, or a circle that passes</Swatch>
          </Legend>
        }
      >
        {trace && view ? (
          <div role="region" aria-label="Hamming code, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={hammingSources} pseudocode={hammingPseudocode} line={current ? current.line : -1} />}>
              <div className="grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                <div className="stage-grid min-w-0 rounded-xl border border-line p-3">
                  <Venn view={view} extended={extended} />
                </div>
                <div className="flex min-w-0 flex-col gap-4">
                  <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-3">
                    <PositionRow view={view} positions={positions} trace={trace} step={current} />
                  </div>
                  <Panel title="Syndrome" hint="read as p4 p2 p1">
                    <div className="flex flex-wrap items-center gap-2">
                      {[2, 1, 0].map((k) => (
                        <span key={k} className="inline-flex flex-col items-center gap-0.5">
                          <Cell tone={syndromeBits[k] < 0 ? 'empty' : syndromeBits[k] ? 'changed' : 'done'}>{syndromeBits[k] < 0 ? '' : syndromeBits[k]}</Cell>
                          <span className="font-mono text-xs text-muted">p{PARITY_POSITIONS[k]}</span>
                        </span>
                      ))}
                      <span className="px-1 font-mono text-lg text-ink-2">=</span>
                      <Cell tone={!syndromeKnown ? 'empty' : trace.syndrome === 0 ? 'done' : 'current'} size="lg">
                        {syndromeKnown ? trace.syndrome : ''}
                      </Cell>
                      <span className="text-sm text-ink-2">
                        {!syndromeKnown
                          ? 'Filled in as the receiver checks each circle.'
                          : trace.syndrome === 0
                            ? 'No position named.'
                            : `Names position ${trace.syndrome} (${ROLE[trace.syndrome]}).`}
                      </span>
                    </div>
                  </Panel>
                </div>
              </div>
              <StepNote>
                {current ? current.note : `Press play, or step forward, to build the code word for ${trace.data.join('')} and watch the receiver find the flipped bit.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Bits flipped" value={current && current.kind !== 'place' && current.kind !== 'parity' && current.kind !== 'overall' ? trace.flips.length : '-'} />
                <Counter label="Circles failing" value={syndromeKnown ? trace.checks.filter(Boolean).length : '-'} />
                <Counter label="Data sent" value={trace.data.join('')} />
                <Counter label="Data read" value={current?.kind === 'verdict' ? (trace.outcome === 'double' ? 'refused' : trace.decoded.join('')) : '-'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the data bits above to see the steps.</p>
        )}
      </Card>

      <SyndromeTable />

      <HowItWorks
        steps={[
          'Number the seven positions 1 to 7. The powers of two, 1, 2 and 4, hold parity bits. The other four hold the data.',
          'Parity bit p covers every position whose number, written in binary, includes p. So p1 covers 1, 3, 5, 7, p2 covers 2, 3, 6, 7 and p4 covers 4, 5, 6, 7. Each group is one circle.',
          'Each parity bit is set so that its circle holds an even number of 1s.',
          'The receiver checks the three circles. A flipped bit makes every circle it sits in odd.',
          'Writing a 1 for each failing circle, as p4 p2 p1, gives a binary number: the position of the flipped bit. Flip it back and the word is right again.',
          'Two flips give a syndrome too, and it points at a third, innocent bit. An eighth bit, the parity of the whole word, tells one flip (odd) from two (even), so (8,4) can refuse instead of making things worse.',
        ]}
      />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Pictures                                                            */
/* ------------------------------------------------------------------ */

const CIRCLES = [
  { cx: 180, cy: 150, label: 'p1 circle: 1, 3, 5, 7', lx: 20, ly: 26 },
  { cx: 280, cy: 150, label: 'p2 circle: 2, 3, 6, 7', lx: 440, ly: 26 },
  { cx: 230, cy: 236, label: 'p4 circle: 4, 5, 6, 7', lx: 230, ly: 392 },
];
const RADIUS = 105;

/** Where each position's bit sits inside the circles, and whether its caption goes above the box to stay inside the same region. */
const SPOT: Record<number, [number, number, boolean]> = {
  1: [122, 112, false],
  2: [338, 112, false],
  3: [230, 100, true],
  4: [230, 302, false],
  5: [165, 222, true],
  6: [295, 222, true],
  7: [230, 176, false],
};

const circleStroke = { idle: 'var(--line-strong)', current: 'var(--compare)', pass: 'var(--done)', fail: 'var(--swap)' };

/** The three overlapping parity circles with each bit in its region. */
export function Venn({ view, extended }: { view: View; extended: boolean }) {
  const state = (k: number) => ({ idle: 'not checked', current: 'being worked on', pass: 'even', fail: 'odd' })[view.circles[k]];
  return (
    <svg
      viewBox="0 0 460 404"
      className="block h-auto max-h-[440px] w-full"
      role="img"
      aria-label={`Three overlapping circles. ${CIRCLES.map((c, k) => `${c.label}, ${state(k)}`).join('. ')}.`}
    >
      {CIRCLES.map((c, k) => (
        <circle
          key={k}
          cx={c.cx}
          cy={c.cy}
          r={RADIUS}
          fill={circleStroke[view.circles[k]]}
          fillOpacity={view.circles[k] === 'idle' ? 0.03 : 0.1}
          stroke={circleStroke[view.circles[k]]}
          strokeWidth={view.circles[k] === 'idle' ? 1.5 : 3}
          style={{ transition: 'stroke 0.2s, fill 0.2s, fill-opacity 0.2s' }}
        />
      ))}
      {CIRCLES.map((c, k) => (
        <text
          key={`l${k}`}
          x={c.lx}
          y={c.ly}
          textAnchor={k === 0 ? 'start' : k === 1 ? 'end' : 'middle'}
          fontSize={13}
          fill="var(--ink-2)"
          fontFamily="var(--font-sans)"
        >
          {c.label}
          {view.circles[k] === 'pass' || view.circles[k] === 'fail' ? (view.circles[k] === 'pass' ? ', even' : ', odd') : ''}
        </text>
      ))}
      {[1, 2, 3, 4, 5, 6, 7].map((pos) => {
        const [x, y, above] = SPOT[pos];
        const bit = view.bits[pos];
        return (
          <g key={pos}>
            <SvgBox x={x - 19} y={y - 19} w={38} h={38} look={view.looks[pos]} text={bit === undefined ? '' : String(bit)} fontSize={20} />
            <text x={x} y={above ? y - 26 : y + 33} textAnchor="middle" fontSize={12} fill="var(--muted)" fontFamily="var(--font-mono)">
              {pos} {ROLE[pos]}
            </text>
          </g>
        );
      })}
      {extended && (
        <g>
          <SvgBox x={400} y={330} w={38} h={38} look={view.looks[0]} text={view.bits[0] === undefined ? '' : String(view.bits[0])} fontSize={20} />
          <text x={419} y={384} textAnchor="middle" fontSize={12} fill="var(--muted)" fontFamily="var(--font-mono)">
            0 p0
          </text>
          <text x={396} y={318} textAnchor="end" fontSize={12} fill="var(--muted)" fontFamily="var(--font-sans)">
            covers all eight
          </text>
        </g>
      )}
    </svg>
  );
}

/** The same bits in a row by position, with each position number in binary. */
export function PositionRow({ view, positions, trace, step }: { view: View; positions: number[]; trace: HammingTrace; step: HammingStep | undefined }) {
  const pitch = 64;
  const W = positions.length * pitch + 16;
  const arrived = step && !['place', 'parity', 'overall'].includes(step.kind);
  return (
    <svg viewBox={`0 0 ${W} 172`} className="w-full min-w-[460px]" role="img" aria-label={`The code word by position: ${positions.map((i) => `${i} ${ROLE[i]} ${view.bits[i] ?? 'blank'}`).join(', ')}.`}>
      {positions.map((pos, k) => {
        const x = 8 + k * pitch;
        const bit = view.bits[pos];
        const flipped = arrived && trace.flips.includes(pos);
        return (
          <g key={pos}>
            <text x={x + (pitch - 10) / 2} y={16} textAnchor="middle" fontSize={13} fill="var(--ink-2)" fontFamily="var(--font-mono)">
              {pos}
            </text>
            <text x={x + (pitch - 10) / 2} y={34} textAnchor="middle" fontSize={12} fill="var(--muted)" fontFamily="var(--font-mono)">
              {pos === 0 ? 'all' : pos.toString(2).padStart(3, '0')}
            </text>
            <SvgBox x={x} y={44} w={pitch - 10} h={50} look={view.looks[pos]} text={bit === undefined ? '' : String(bit)} fontSize={22} />
            <text x={x + (pitch - 10) / 2} y={114} textAnchor="middle" fontSize={13} fill="var(--ink-2)" fontFamily="var(--font-mono)">
              {ROLE[pos]}
            </text>
            {flipped && (
              <g>
                <rect x={x + 4} y={126} width={pitch - 18} height={20} rx={3} fill="var(--swap)" />
                <text x={x + (pitch - 10) / 2} y={136} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={600} fill="var(--on-signal)" fontFamily="var(--font-sans)">
                  flipped
                </text>
              </g>
            )}
            {(step?.kind === 'correct' || step?.kind === 'verdict') && trace.fixed === pos && (
              <text x={x + (pitch - 10) / 2} y={162} textAnchor="middle" fontSize={12} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                flipped back
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Every single flip and its syndrome, and what two flips do, worked out for the data word 1011. */
function SyndromeTable() {
  const word = useMemo(() => encode([1, 0, 1, 1]), []);
  const singles = [1, 2, 3, 4, 5, 6, 7].map((pos) => {
    const bad = word.map((bit, i) => (i === pos ? 1 - bit : bit));
    return { pos, syndrome: syndromeOf(bad) };
  });
  const d74 = minimumDistance(false);
  const d84 = minimumDistance(true);
  return (
    <Card title="Why one flip can be fixed and two cannot" subtitle="Every single flip of the code word for 1011, and its syndrome.">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-4">
          <div className="inline-flex flex-col gap-2">
            <div className="flex items-center gap-1.5">
              <span className="w-28 shrink-0 text-sm text-ink-2">Flip position</span>
              {singles.map(({ pos }) => (
                <Cell key={pos} tone="changed" className="w-11">
                  {pos}
                </Cell>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-28 shrink-0 text-sm text-ink-2">Syndrome</span>
              {singles.map(({ pos, syndrome }) => (
                <Cell key={pos} tone="current" className="w-11">
                  {syndrome.toString(2).padStart(3, '0')}
                </Cell>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-28 shrink-0 text-sm text-ink-2">Names</span>
              {singles.map(({ pos, syndrome }) => (
                <Cell key={pos} tone={syndrome === pos ? 'done' : 'changed'} className="w-11">
                  {syndrome}
                </Cell>
              ))}
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
            Each of the seven positions sits in a different set of circles, so each single flip gives its own syndrome, and that
            syndrome is the position. Any two code words differ in at least <span className="font-mono text-ink">{d74}</span> places. One flip
            leaves the word nearer to the right code word than to any other, so the decoder can fix it. Two flips can leave it nearer to a
            wrong one, and the decoder picks that one with confidence.
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            <Panel title="(7,4)" hint={`distance ${d74}`}>
              <p className="m-0 text-sm leading-relaxed text-ink-2">Fixes any one flip. Two flips are mistaken for one and made worse.</p>
            </Panel>
            <Panel title="(8,4)" hint={`distance ${d84}`}>
              <p className="m-0 text-sm leading-relaxed text-ink-2">
                Fixes any one flip and notices any two. Computer memory with error correction (ECC memory) uses the same idea on 64 data bits at a time.
              </p>
            </Panel>
          </div>
        </div>
      </div>
    </Card>
  );
}
