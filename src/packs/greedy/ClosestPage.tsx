// The closest pair page: points on a plane the visitor can click and drag,
// and either the brute force or divide and conquer played back over them.
// The current part of the problem is shaded, the dividing line dashed, the
// strip around it tinted, and the pair being measured lit.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Button, Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, Segmented, SimLayout, StepNote, Swatch, TextField, cx } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import {
  CLOSEST_BOARD,
  CLOSEST_MAX,
  brutePseudocode,
  checkClosest,
  closestName,
  dividePseudocode,
  root,
  runBrute,
  runDivide,
  type CPoint,
  type ClosestStep,
  type Method,
} from './closest';
import { bruteSources, divideSources } from './closestCode';
import { parsePoints, pointsText } from './parse';
import { Board, Box, PresetRow, SvgTag } from './parts';
import { closestTrace } from './trace';
import { Plane, scaler, VIEW, type DotTone } from './plane';

export const CLOSEST_SUMMARY =
  'Find the two points nearest each other. Measuring every pair takes n² time; splitting the plane in half and checking only a thin strip by the line is far quicker.';

export const PRESETS = [
  { label: 'A pair across the line', text: '10,20 22,70 34,40 46,58 54,52 66,88 78,30 90,64 40,90 60,12' },
  { label: 'Scattered points', text: '12,20 30,72 44,38 58,84 66,30 50,52 80,62 90,14 24,46 72,90 36,10 86,40' },
  { label: 'A column: a crowded strip', text: '50,5 52,18 48,33 51,47 49,60 50,74 53,88 20,50 80,50' },
  { label: 'A grid: many equal pairs', text: '10,10 40,10 70,10 10,40 40,40 70,40 10,70 40,70 70,70' },
];

const METHODS: { id: Method; label: string }[] = [
  { id: 'divide', label: 'Divide and conquer' },
  { id: 'brute', label: 'Brute force' },
];

const NO_STEPS: ClosestStep[] = [];
const PAD = 40;

/** How each point is drawn: outside the current part, waiting in it, being measured, or the best pair. */
function pointTones(count: number, step: ClosestStep | undefined): DotTone[] {
  const part = step?.calls[step.calls.length - 1];
  const tones: DotTone[] = Array.from({ length: count }, (_, i) => (part && !part.includes(i) ? 'faded' : 'wait'));
  if (!step) return tones;
  if (step.best && step.bestD2 !== undefined && step.bestD2 < Infinity) for (const i of step.best) tones[i] = 'done';
  if (step.pair) for (const i of step.pair) tones[i] = step.kind === 'stop' ? 'danger' : step.better ? 'done' : 'current';
  return tones;
}

/** The shaded part, the dividing line, the strip and the pairs, drawn under the dots. */
function ClosestLines({ points, step }: { points: CPoint[]; step: ClosestStep | undefined }) {
  const { sx, sy } = scaler(CLOSEST_BOARD);
  if (!step) return null;
  const part = step.calls[step.calls.length - 1];
  const showPart = part && part.length < points.length;
  const xs = part ? part.map((i) => points[i].x) : [];
  const segment = (pair: [number, number], stroke: string, width: number, dash?: string) => {
    const [a, b] = pair.map((i) => points[i]);
    return <line x1={sx(a.x)} y1={sy(a.y)} x2={sx(b.x)} y2={sy(b.y)} stroke={stroke} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" />;
  };
  const delta = step.delta2 !== undefined ? Math.sqrt(step.delta2) : undefined;
  return (
    <g>
      {showPart && (
        <rect
          x={sx(Math.min(...xs)) - 14}
          y={PAD}
          width={sx(Math.max(...xs)) - sx(Math.min(...xs)) + 28}
          height={VIEW - 2 * PAD}
          fill="var(--compare)"
          fillOpacity={0.08}
          stroke="var(--compare)"
          strokeOpacity={0.6}
          strokeWidth={1.5}
        />
      )}
      {delta !== undefined && step.lineX !== undefined && (
        <rect
          x={Math.max(PAD, sx(step.lineX - delta))}
          y={PAD}
          width={Math.min(VIEW - PAD, sx(step.lineX + delta)) - Math.max(PAD, sx(step.lineX - delta))}
          height={VIEW - 2 * PAD}
          fill="var(--violet)"
          fillOpacity={0.16}
          stroke="var(--violet)"
          strokeWidth={1.5}
          strokeDasharray="6 5"
        />
      )}
      {step.lineX !== undefined && (
        <line x1={sx(step.lineX)} y1={PAD} x2={sx(step.lineX)} y2={VIEW - PAD} stroke="var(--accent)" strokeWidth={2.5} strokeDasharray="8 5" />
      )}
      {step.best && step.bestD2 !== undefined && step.bestD2 < Infinity && segment(step.best, 'var(--done)', 5)}
      {step.pair && !step.better && segment(step.pair, step.kind === 'stop' ? 'var(--danger)' : 'var(--compare)', 3.5, step.kind === 'stop' ? '7 6' : undefined)}
    </g>
  );
}

/** Tags on the picture: the dividing line's x, the distance being measured, and d. */
function ClosestTags({ points, step }: { points: CPoint[]; step: ClosestStep | undefined }) {
  const { sx, sy } = scaler(CLOSEST_BOARD);
  if (!step) return null;
  const middle = (pair: [number, number]) => {
    const [a, b] = pair.map((i) => points[i]);
    return { x: (sx(a.x) + sx(b.x)) / 2, y: (sy(a.y) + sy(b.y)) / 2 };
  };
  const tags = [];
  if (step.lineX !== undefined) tags.push(<SvgTag key="line" x={sx(step.lineX)} y={PAD - 16} text={`x = ${step.lineX}`} />);
  if (step.pair && step.kind === 'compare' && step.pairD2 !== undefined && !step.better) {
    const m = middle(step.pair);
    tags.push(<SvgTag key="pair" x={m.x} y={m.y - 16} text={root(step.pairD2)} />);
  }
  if (step.pair && step.kind === 'stop') {
    const m = middle(step.pair);
    tags.push(<SvgTag key="gap" x={m.x} y={m.y - 16} text={`y gap ${points[step.pair[1]].y - points[step.pair[0]].y}`} />);
  }
  if (step.best && step.bestD2 !== undefined && step.bestD2 < Infinity) {
    const m = middle(step.best);
    tags.push(<SvgTag key="best" x={m.x} y={m.y + 18} text={`${step.better ? 'new best ' : 'd = '}${root(step.bestD2)}`} />);
  }
  return <g>{tags}</g>;
}

/** `initialMethod` lets a test open the page on the brute force. */
export function ClosestPage({ initialMethod = 'divide' }: { initialMethod?: Method }) {
  const [text, setText] = useState(PRESETS[0].text);
  const [method, setMethod] = useState<Method>(initialMethod);
  const parsed = useMemo(() => parsePoints(text, { size: CLOSEST_BOARD, most: CLOSEST_MAX, least: 0 }), [text]);
  const points = parsed.value;
  const problem = parsed.error ?? (points ? checkClosest(points) : undefined);
  const valid = points && !checkClosest(points) ? points : undefined;
  const divide = useMemo(() => (valid ? runDivide(valid) : undefined), [valid]);
  const brute = useMemo(() => (valid ? runBrute(valid) : undefined), [valid]);
  const trace = method === 'brute' ? brute : divide;
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? closestTrace(trace, method) : undefined), [trace, method]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const tones = points ? pointTones(points.length, current) : [];
  const setPoints = (next: CPoint[]) => setText(pointsText(next));
  const strip = current?.strip;
  const allPairs = points ? (points.length * (points.length - 1)) / 2 : 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Geometry']}
        title="Closest pair of points"
        summary={CLOSEST_SUMMARY}
        stats={[
          { label: 'Brute force', value: 'O(n²)' },
          { label: 'Divide and conquer', value: 'O(n log² n)' },
          { label: 'With a merge by y', value: 'O(n log n)' },
          { label: 'Published', value: '1975' },
          { label: 'Divide and conquer, best case (thin strips)', value: 'O(n log n)' },
          { label: 'Extra space', value: 'O(1) brute, O(n) divide' },
        ]}
      />

      <Card title="Points">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Points as x,y"
            value={text}
            onChange={setText}
            tone="plain"
            className="flex-1 basis-96"
            help={`Click an empty spot on the board below to add a point, or drag a point to move it. You can also type points as x,y with spaces between them. Whole numbers from 0 to ${CLOSEST_BOARD}, up to ${CLOSEST_MAX} points.`}
          />
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">Method</span>
            <Segmented label="Method" options={METHODS} current={method} onChange={setMethod} />
          </div>
          <div className="flex flex-wrap gap-2 self-center">
            <Button onClick={() => points && setPoints(points.slice(0, -1))} disabled={!points || points.length === 0}>
              Remove the last point
            </Button>
            <Button onClick={() => setText('')} disabled={text.trim() === ''}>
              Clear the board
            </Button>
          </div>
          <PresetRow presets={PRESETS} onPick={(preset) => setText(preset.text)} />
        </div>
        {problem && <ErrorNote>{problem}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Point in this part</Swatch>
            <Swatch className="bg-compare">Being measured</Swatch>
            <Swatch className="bg-done">Closest pair so far</Swatch>
            {method === 'divide' && <Swatch className="bg-violet-soft border border-dashed border-violet">Strip around the line</Swatch>}
            {method === 'divide' && <Swatch className="bg-danger">Too far apart in y: stop</Swatch>}
            {method === 'divide' && <Swatch className="bg-bar">Outside this part</Swatch>}
          </Legend>
        }
      >
        <div role="region" aria-label="Closest pair of points, step by step" className="flex flex-col gap-5">
          {trace && <PlayerControls player={player} />}
          <SimLayout
            code={
              method === 'brute' ? (
                <CodePanel sources={bruteSources} pseudocode={brutePseudocode} line={current ? current.line : -1} />
              ) : (
                <CodePanel sources={divideSources} pseudocode={dividePseudocode} line={current ? current.line : -1} />
              )
            }
          >
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_17rem]">
              <Board
                caption={
                  method === 'divide'
                    ? 'The shaded band is the part being solved, and the dashed line splits it in half. The tinted strip is every spot within d of the line: only there can a pair that crosses the line be closer than d.'
                    : 'Each step measures one pair. The green line is the closest pair found so far.'
                }
              >
                {points ? (
                  <Plane
                    points={points}
                    size={CLOSEST_BOARD}
                    maxPoints={CLOSEST_MAX}
                    onChange={setPoints}
                    tone={(i) => tones[i] ?? 'wait'}
                    names={closestName}
                    label={
                      current?.best && current.bestD2 !== undefined && current.bestD2 < Infinity
                        ? `${points.length} points. The closest pair so far is ${closestName(current.best[0])} and ${closestName(current.best[1])}, ${root(current.bestD2)} apart.`
                        : `${points.length} points on a board from 0 to ${CLOSEST_BOARD}. Click to add a point, drag a point to move it.`
                    }
                    under={trace && <ClosestLines points={points} step={current} />}
                    over={trace && <ClosestTags points={points} step={current} />}
                  />
                ) : (
                  <p className="m-0 text-base text-ink-2">Fix the points above to see the board.</p>
                )}
              </Board>
              <div className="flex flex-col gap-4">
                {method === 'divide' ? (
                  <>
                    <Panel title="Calls in progress" hint="outermost first">
                      {current && current.calls.length > 0 ? (
                        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
                          {current.calls.map((call, depth) => (
                            <li key={depth} className="flex flex-wrap gap-1" style={{ paddingLeft: `${depth * 0.75}rem` }}>
                              {call.map((i) => (
                                <span
                                  key={i}
                                  className={cx(
                                    'rounded-sm border px-1.5 font-mono text-sm transition-colors duration-200',
                                    depth === current.calls.length - 1 ? 'border-compare bg-compare text-on-signal' : 'border-line-strong text-ink-2',
                                  )}
                                >
                                  {closestName(i)}
                                </span>
                              ))}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <span className="text-sm text-muted">{current ? 'Every call has returned.' : 'No call has started yet.'}</span>
                      )}
                    </Panel>
                    <Panel title="Strip" hint={strip ? 'sorted by y' : 'none yet'}>
                      <div className="flex flex-wrap gap-2">
                        {strip && strip.length > 0 ? (
                          strip.map((i) => (
                            <Box key={i} tone={current?.pair?.includes(i) ? (current.kind === 'stop' ? 'danger' : 'current') : 'idle'} sub={`y ${points?.[i].y}`}>
                              {closestName(i)}
                            </Box>
                          ))
                        ) : (
                          <span className="text-sm text-muted">{strip ? 'The strip is empty.' : 'A strip is checked after both halves return.'}</span>
                        )}
                      </div>
                    </Panel>
                  </>
                ) : (
                  <Panel title="Pairs" hint={`${allPairs} in all`}>
                    <p className="m-0 text-sm text-ink-2">
                      With {points?.length ?? 0} points there are {points?.length ?? 0} × {Math.max(0, (points?.length ?? 1) - 1)} / 2 = {allPairs} pairs, and the brute force measures every one.
                      Twice as many points means four times as many pairs.
                    </p>
                  </Panel>
                )}
              </div>
            </div>
            <StepNote error={!trace}>
              {!trace
                ? 'Place at least two points, all in different places, to find the closest pair.'
                : current
                  ? current.note
                  : method === 'divide'
                    ? 'Press play to sort the points by x, split them in half again and again, and check the strip around each dividing line.'
                    : 'Press play to measure the distance between every pair of points, keeping the smallest.'}
            </StepNote>
            {log && <StepLog trace={log} player={player} />}
            <CounterRow>
              <Counter label="Points" value={points?.length ?? 0} />
              <Counter label="Distances measured" value={current?.checks ?? 0} />
              <Counter label="Closest so far" value={current?.bestD2 !== undefined && current.bestD2 < Infinity ? root(current.bestD2) : '?'} />
              {method === 'divide' && <Counter label="Strip points" value={strip?.length ?? 0} />}
            </CounterRow>
          </SimLayout>
        </div>
      </Card>

      {divide && brute && (
        <Card title="Brute force against divide and conquer" subtitle="Both find the same distance. The difference is how many distances they measure to be sure.">
          <div className="grid gap-4 md:grid-cols-2">
            {[
              { title: 'Brute force', trace: brute, hint: 'every pair' },
              { title: 'Divide and conquer', trace: divide, hint: 'halves and strips' },
            ].map((row) => (
              <Panel key={row.title} title={row.title} hint={row.hint}>
                <CounterRow>
                  <Counter label="Distances measured" value={row.trace.checks} />
                  <Counter label="Closest pair" value={`${closestName(row.trace.pair[0])}${closestName(row.trace.pair[1])}`} />
                  <Counter label="Distance" value={root(row.trace.d2)} />
                </CounterRow>
                <div className="mt-3 h-3 rounded-sm border border-line bg-surface" aria-hidden="true">
                  <div className="h-full rounded-sm bg-bar transition-[width] duration-200" style={{ width: `${(100 * row.trace.checks) / Math.max(1, brute.checks)}%` }} />
                </div>
              </Panel>
            ))}
          </div>
          <p className="m-0 mt-4 max-w-[72ch] text-base text-ink-2">
            With a handful of points the saving is small, and the strip can even measure a pair twice. It grows fast: for 1,000 points the brute force measures 499,500 pairs, while
            divide and conquer measures only about 1,100 when the points are scattered at random. In the strip each point needs comparing with at most seven others above it, because more points than that could not fit in a d by
            2d box without two of them being closer than d.
          </p>
        </Card>
      )}

      <HowItWorks
        steps={[
          'The brute force measures the distance between every pair of points and keeps the smallest. With n points that is n(n − 1)/2 distances.',
          'Divide and conquer first sorts the points by x, then splits them at the middle point with a vertical line.',
          'It solves each half the same way, until a part has three points or fewer, which it measures directly. Call the smaller of the two answers d.',
          'The closest pair might cross the line. Both of its points would then lie within d of the line, so only that strip needs checking.',
          'Sort the strip by y. Each point only needs measuring against the points just above it, and the search stops as soon as the y gap reaches d.',
          'Splitting gives log n levels, and each level does O(n log n) work sorting its strips, so this version takes O(n log² n). Merging the halves by y instead of sorting makes it O(n log n).',
        ]}
      />
    </>
  );
}
