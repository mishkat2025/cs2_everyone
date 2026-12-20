// The elliptic curves page: every point of a curve over a small prime field
// on one board, point addition and double-and-add played step by step, and a
// Diffie-Hellman exchange on the same curve.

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
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import {
  MAX_K,
  MAX_P,
  MIN_P,
  checkCurve,
  curveExchange,
  curvePoints,
  onCurve,
  orderOfPoint,
  runAdd,
  runMultiply,
  showPoint,
  type Curve,
  type CurveStep,
  type Mark,
  type Point,
} from './curve';
import { curveCode, curvePseudocode } from './curveCode';
import { CurvePlot } from './CurvePlot';
import { Examples, IntField, Lane, NumBox } from './shared';
import { curveTrace, exchangeTrace } from './trace';
import { attempt, readInt } from './util';

type Mode = 'add' | 'multiply';

/** Points are kept in state as text: "5,1", or "O" for the point at infinity. */
const toText = (point: Point) => (point ? `${point.x},${point.y}` : 'O');
function fromText(text: string): Point | undefined {
  if (text === 'O') return null;
  const match = /^(\d+),(\d+)$/.exec(text);
  return match ? { x: Number(match[1]), y: Number(match[2]) } : undefined;
}

const PRESETS: { label: string; p: string; a: string; b: string; mode: Mode; P: string; Q: string; k: string }[] = [
  { label: 'Add two points: p = 17', p: '17', a: '2', b: '2', mode: 'add', P: '5,1', Q: '6,3', k: '13' },
  { label: 'Double a point: p = 23', p: '23', a: '1', b: '1', mode: 'add', P: '3,10', Q: '3,10', k: '13' },
  { label: 'Mirror images give O', p: '17', a: '2', b: '2', mode: 'add', P: '5,1', Q: '5,16', k: '13' },
  { label: 'Multiply: 13 × P', p: '17', a: '2', b: '2', mode: 'multiply', P: '5,1', Q: '6,3', k: '13' },
  { label: 'Bigger field: 77 × P, p = 97', p: '97', a: '2', b: '3', mode: 'multiply', P: '0,10', Q: '3,6', k: '77' },
  { label: 'Singular curve (rejected)', p: '17', a: '-3', b: '2', mode: 'add', P: '5,1', Q: '6,3', k: '13' },
];

const NO_STEPS: CurveStep[] = [];
const NO_MARKS: Mark[] = [];

export function EllipticCurvePage() {
  const [p, setP] = useState('17');
  const [a, setA] = useState('2');
  const [b, setB] = useState('2');
  const [mode, setMode] = useState<Mode>('add');
  const [pText, setPText] = useState('5,1');
  const [qText, setQText] = useState('6,3');
  const [k, setK] = useState('13');
  // Clicking the plot sets P first, then Q, then P again.
  const [nextPick, setNextPick] = useState<'P' | 'Q'>('P');

  const { result: curve, error: curveError } = useMemo(() => attempt(() => checkCurve(readInt(a), readInt(b), readInt(p))), [a, b, p]);
  const points = useMemo(() => (curve ? curvePoints(curve) : []), [curve]);

  // A point left over from another curve is swapped for one that is on this curve.
  const P = useMemo(() => pickPoint(curve, points, pText, 0), [curve, points, pText]);
  const Q = useMemo(() => pickPoint(curve, points, qText, 1), [curve, points, qText]);

  const { result: trace, error: runError } = useMemo(() => {
    if (!curve) return {};
    return attempt(() => (mode === 'add' ? runAdd(curve.a, curve.b, curve.p, P, Q) : runMultiply(curve.a, curve.b, curve.p, readInt(k), P)));
  }, [curve, mode, P, Q, k]);

  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const finished = steps.length > 0 && player.step === steps.length;
  // The same steps as text, for the list under the explanation.
  const log = useMemo(() => (trace ? curveTrace(trace) : undefined), [trace]);

  const options = useMemo(
    () => [...points.map((point) => ({ id: toText(point), label: showPoint(point) })), { id: 'O', label: 'O (infinity)' }],
    [points],
  );
  const startMarks: Mark[] =
    mode === 'add'
      ? toText(P) === toText(Q)
        ? [{ point: P, label: 'P = Q', tone: 'plain' }]
        : [
            { point: P, label: 'P', tone: 'plain' },
            { point: Q, label: 'Q', tone: 'plain' },
          ]
      : [{ point: P, label: 'P', tone: 'plain' }];

  const pick = (point: Point) => {
    if (mode === 'multiply' || nextPick === 'P') setPText(toText(point));
    else setQText(toText(point));
    if (mode === 'add') setNextPick(nextPick === 'P' ? 'Q' : 'P');
  };

  const error = curveError ?? runError;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Public-key cryptography']}
        title="Elliptic curves"
        aka="ECC, elliptic curve cryptography"
        summary="The points of a curve y² = x³ + ax + b can be added to each other, and the sum is always another point of the curve. Adding a point to itself many times is quick. Working out how many times it was added is not, and that one-way street protects most of today's web traffic."
        stats={[
          { label: 'Proposed', value: '1985' },
          { label: 'Rests on', value: 'Curve discrete log' },
          { label: 'Typical key', value: '256 bits' },
          { label: 'Cost of k × P', value: '≤ 2 log₂ k additions' },
        ]}
        simplified="The prime is at most 97, so every multiple of a point can be listed by hand: these curves are not secure. Real curves such as P-256 and Curve25519 use a prime of about 256 bits, and the key exchange below leaves out hashing the shared point into a key."
      />

      <Card title="Curve and points" subtitle="All arithmetic is modulo the prime p: only remainders after dividing by p are kept.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <IntField label="Prime p" value={p} onChange={setP} help={`A prime from ${MIN_P} to ${MAX_P}.`} />
          <IntField label="a" value={a} onChange={setA} />
          <IntField label="b" value={b} onChange={setB} />
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">What to do</span>
            <Segmented
              label="What to do"
              current={mode}
              onChange={setMode}
              options={[
                { id: 'add', label: 'Add two points' },
                { id: 'multiply', label: 'Multiply a point' },
              ]}
            />
          </div>
          {curve && (
            <>
              <SelectField label="Point P" value={toText(P)} onChange={setPText} options={options} />
              {mode === 'add' ? (
                <SelectField label="Point Q" value={toText(Q)} onChange={setQText} options={options} />
              ) : (
                <IntField label="Multiplier k" value={k} onChange={setK} help={`From 1 to ${MAX_K}.`} />
              )}
            </>
          )}
        </div>
        {curve && (
          <p className="m-0 mt-4 max-w-[72ch] text-base leading-relaxed text-ink-2">
            The curve is{' '}
            <span className="font-mono text-ink">
              y² = x³ + {curve.a}x + {curve.b} (mod {curve.p})
            </span>
            . It has {points.length} points, plus the point at infinity O. You can also click a point on the plot
            {mode === 'add' ? ` to choose it: the next click sets ${nextPick}.` : ' to make it P.'}
          </p>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setP(preset.p);
                setA(preset.a);
                setB(preset.b);
                setMode(preset.mode);
                setPText(preset.P);
                setQText(preset.Q);
                setK(preset.k);
                setNextPick('P');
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
            <Swatch className="bg-muted">Point of the curve</Swatch>
            <Swatch className="bg-plain">Input point</Swatch>
            <Swatch className="bg-compare">R before this step</Swatch>
            <Swatch className="bg-cyan">On the line</Swatch>
            <Swatch className="bg-violet">Third point and its mirror</Swatch>
            <Swatch className="bg-done">Result</Swatch>
          </Legend>
        }
      >
        {curve && trace ? (
          <div role="region" aria-label="Elliptic curve arithmetic, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={curveCode} pseudocode={curvePseudocode} line={current?.line ?? -1} />}>
              {/* The panels sit beside the plot only while the code is below it; at 2xl the code takes that room. */}
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,17rem)] 2xl:grid-cols-1">
                <div className="stage-grid min-w-0 rounded-xl border border-line p-3 sm:p-4">
                  <div className="scroll-thin max-w-[44rem] overflow-x-auto">
                    <div className="min-w-[28rem]">
                      <CurvePlot
                        curve={curve}
                        points={points}
                        marks={current?.marks ?? startMarks}
                        chord={current?.chord}
                        reflect={current?.reflect}
                        onPick={pick}
                        label={`The ${points.length} points of the curve y squared = x cubed + ${curve.a}x + ${curve.b} modulo ${curve.p}. ${
                          current ? current.note : ''
                        }`}
                      />
                    </div>
                  </div>
                </div>
                <div className="flex min-w-0 flex-col gap-3">
                  {mode === 'multiply' && (
                    <Panel title={`k = ${readInt(k)} in binary`} hint="Highest bit first">
                      <div className="flex flex-wrap gap-1.5">
                        {[...trace.bits].map((bit, index) => (
                          <span
                            key={index}
                            className={cx(
                              'flex h-9 w-8 items-center justify-center rounded-md border font-mono text-base font-semibold transition-colors duration-200',
                              current?.bit === index
                                ? 'border-compare bg-compare text-on-signal'
                                : (current?.bit ?? (finished ? trace.bits.length : -1)) > index
                                  ? 'border-done bg-done text-on-signal'
                                  : 'border-line-strong bg-raised text-ink',
                            )}
                          >
                            {bit}
                          </span>
                        ))}
                      </div>
                    </Panel>
                  )}
                  <Panel title="Working" hint={`mod ${curve.p}`}>
                    {current && current.working.length > 0 ? (
                      <div className="flex flex-wrap gap-x-3 gap-y-3">
                        {current.working.map((item) => (
                          <NumBox key={item.label} label={item.label} value={item.value} current={item.fresh} />
                        ))}
                      </div>
                    ) : (
                      <p className="m-0 text-sm text-muted">The slope and the new coordinates appear here as they are worked out.</p>
                    )}
                  </Panel>
                  <Panel title="Dashed line across the middle">
                    <p className="m-0 text-sm leading-relaxed text-ink-2">
                      The mirror. If (x, y) is on the curve, so is (x, {curve.p} − y), the same distance on the other side.
                    </p>
                  </Panel>
                </div>
              </div>
              <StepNote>
                {current
                  ? current.note
                  : mode === 'add'
                    ? `Every square is a point (x, y) that satisfies the equation. Press play to add P = ${showPoint(P)} and Q = ${showPoint(Q)} with a line and a mirror.`
                    : `Press play to work out ${readInt(k)} × P for P = ${showPoint(P)} by doubling and adding, one bit of ${readInt(k)} at a time.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Points on the curve" value={points.length} />
                <Counter label="Group size with O" value={points.length + 1} />
                <Counter label={mode === 'add' ? 'P + Q' : `${readInt(k)} × P`} value={finished ? showPoint(trace.result) : '?'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the numbers above to see the curve.</p>
        )}
      </Card>

      {curve && <ExchangeCard curve={curve} points={points} />}

      <HowItWorks
        steps={[
          'Pick a prime p and two numbers a and b. The curve is every pair (x, y) of numbers below p with y² = x³ + ax + b modulo p, plus one extra point O, the point at infinity.',
          'To add two points, draw the line through them. It meets the curve at exactly one more point. Mirror that point (swap y for p − y) and you have the sum.',
          'To double a point, use the tangent at that point as the line. Slopes are fractions, and modulo p a fraction means multiplying by an inverse.',
          'If the line is vertical there is no third point, and the sum is O. O behaves like zero: adding it to any point leaves that point unchanged.',
          'Multiplying a point by k means adding it to itself k times. Double-and-add reads k in binary and needs about two additions for each bit, so even a 256-bit k is quick.',
          'Going back is the hard part. Given P and kP, nobody knows a fast way to find k on a well-chosen curve. That is the elliptic curve discrete logarithm problem.',
          'Real curves such as P-256 and Curve25519 use a prime of about 256 bits. A 256-bit curve key is about as strong as a 3072-bit RSA key.',
        ]}
      />
    </>
  );
}

/** The point named by `text` if it is on the curve. Otherwise a sensible stand-in: the first or a later point. */
function pickPoint(curve: Curve | undefined, points: { x: number; y: number }[], text: string, fallback: number): Point {
  const point = fromText(text);
  if (!curve || points.length === 0) return null;
  if (point !== undefined && onCurve(curve, point)) return point;
  const usable = points.filter((candidate) => candidate.y !== 0);
  const list = usable.length > 0 ? usable : points;
  return list[Math.min(fallback * 2, list.length - 1)];
}

/** The five sentences of the key exchange card. Exported for its trace test. */
export const EXCHANGE_NOTES = (order: number, G: Point, a: number, b: number, A: Point, B: Point, S: Point) => [
  `Alice and Bob agree in public on the curve and on a base point G = ${showPoint(G)}. Adding G to itself ${order} times gives O, so G has ${order} different multiples.`,
  `Alice picks a secret number a = ${a} and works out A = ${a} × G = ${showPoint(A)} by double-and-add. She sends the point A to Bob. Eve sees it.`,
  `Bob picks a secret number b = ${b} and works out B = ${b} × G = ${showPoint(B)}. He sends B to Alice. Eve sees that too.`,
  `Alice multiplies Bob's point by her secret: ${a} × ${showPoint(B)} = ${showPoint(S)}.`,
  `Bob multiplies Alice's point by his secret: ${b} × ${showPoint(A)} = ${showPoint(S)}. Both reach the same point, because a × (b × G) and b × (a × G) are both ${a * b} × G. Eve has G, A and B, but to join in she must find a from A, or b from B.`,
];

/** Elliptic-curve Diffie-Hellman on the curve chosen above. */
function ExchangeCard({ curve, points }: { curve: Curve; points: { x: number; y: number }[] }) {
  const [gText, setGText] = useState('5,1');
  const [a, setA] = useState('3');
  const [b, setB] = useState('7');

  // The stand-in base point is the one with the most multiples.
  const best = useMemo(() => {
    let found: Point = null;
    let most = 0;
    for (const point of points) {
      const order = orderOfPoint(curve, point);
      if (order > most) [found, most] = [point, order];
    }
    return found;
  }, [curve, points]);
  const chosen = fromText(gText);
  const G = chosen && onCurve(curve, chosen) ? chosen : best;

  const { result: exchange, error } = useMemo(() => attempt(() => curveExchange(curve, G, readInt(a), readInt(b))), [curve, G, a, b]);
  const player = usePlayer(exchange ? 5 : 0, exchange);
  const { step } = player;

  const options = useMemo(() => points.map((point) => ({ id: toText(point), label: showPoint(point) })), [points]);
  const notes = useMemo(
    () => (exchange ? EXCHANGE_NOTES(exchange.order, exchange.G, exchange.a, exchange.b, exchange.A, exchange.B, exchange.sharedAlice) : []),
    [exchange],
  );
  // The five steps as text, for the list under the explanation.
  const log = useMemo(() => (exchange ? exchangeTrace(exchange, notes) : undefined), [exchange, notes]);
  const marks: Mark[] = exchange
    ? [
        { point: exchange.G, label: 'G', tone: 'plain' as const },
        ...(step >= 2 ? [{ point: exchange.A, label: 'A', tone: 'violet' as const }] : []),
        ...(step >= 3 ? [{ point: exchange.B, label: 'B', tone: 'cyan' as const }] : []),
        ...(step >= 4 ? [{ point: exchange.sharedAlice, label: step >= 5 ? 'shared' : 'aB', tone: 'key' as const }] : []),
      ]
    : NO_MARKS;

  return (
    <Card
      title="Key exchange on the curve"
      subtitle="Elliptic-curve Diffie-Hellman: two people agree on a secret point while Eve listens."
      action={
        <Legend>
          <Swatch className="bg-plain">Base point G</Swatch>
          <Swatch className="bg-violet">Alice's public point</Swatch>
          <Swatch className="bg-cyan">Bob's public point</Swatch>
          <Swatch className="bg-key">Shared secret</Swatch>
        </Legend>
      }
    >
      <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
        <SelectField label="Base point G" value={toText(G)} onChange={setGText} options={options} />
        <IntField label="Alice's secret a" value={a} onChange={setA} tone="key" />
        <IntField label="Bob's secret b" value={b} onChange={setB} tone="key" />
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {exchange && (
        <div role="region" aria-label="Key exchange on the curve, step by step" className="mt-5 flex flex-col gap-4">
          <PlayerControls player={player} />
          <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="stage-grid min-w-0 rounded-xl border border-line p-3 sm:p-4">
              <div className="scroll-thin max-w-[40rem] overflow-x-auto">
                <div className="min-w-[28rem]">
                  <CurvePlot
                    curve={curve}
                    points={points}
                    marks={marks}
                    label={`The curve with the base point G${step >= 2 ? ', Alice’s point A' : ''}${step >= 3 ? ', Bob’s point B' : ''}${
                      step >= 4 ? ' and the shared point' : ''
                    } marked.`}
                  />
                </div>
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <div className="grid gap-3 md:grid-cols-3">
                <Lane title="Alice" hint="Keeps a to herself.">
                  <NumBox label="a" value={exchange.a} tone="key" tag="secret" />
                  <NumBox label="a × B" value={step >= 4 ? showPoint(exchange.sharedAlice) : undefined} tone="key" current={step === 4} />
                </Lane>
                <Lane title="In the open" hint="Eve sees all of this.">
                  <NumBox label="G" value={showPoint(exchange.G)} tone="plain" current={step === 1} />
                  <NumBox label="A = a × G" value={step >= 2 ? showPoint(exchange.A) : undefined} tone="violet" current={step === 2} />
                  <NumBox label="B = b × G" value={step >= 3 ? showPoint(exchange.B) : undefined} tone="cyan" current={step === 3} />
                </Lane>
                <Lane title="Bob" hint="Keeps b to himself.">
                  <NumBox label="b" value={exchange.b} tone="key" tag="secret" />
                  <NumBox label="b × A" value={step >= 5 ? showPoint(exchange.sharedBob) : undefined} tone="key" current={step === 5} />
                </Lane>
              </div>
              <StepNote>
                {step === 0
                  ? 'Alice and Bob have never met and share no secret. Press play to watch them build one out of points on this curve.'
                  : notes[step - 1]}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
                On this toy curve Eve can simply try all {exchange.order} multiples of G until one matches A. A real curve has about 2²⁵⁶
                points, and the best known attack still needs about 2¹²⁸ additions. In practice the x coordinate of the shared point is
                put through a hash function to make the key for a cipher such as AES.
              </p>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
