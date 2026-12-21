// The convex hull page: points on a plane that the visitor can click to add
// and drag to move, and the Graham scan played back over them. The stack is
// drawn as the growing outline, with the turn being tested lit up.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Button, Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, SimLayout, StepNote, Swatch, TextField } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { BOARD, MAX_POINTS, checkPoints, hullPseudocode, pointName, runHull, type HullStep, type Pt } from './hull';
import { hullSources } from './hullCode';
import { parsePoints, pointsText } from './parse';
import { Board, Box, PresetRow, SvgTag, list, type BoxTone } from './parts';
import { hullTrace } from './trace';
import { Plane, scaler, type DotTone } from './plane';

export const HULL_SUMMARY =
  'The convex hull is the outline a rubber band makes around a set of points. The Graham scan finds it by sorting the points by angle and keeping only left turns.';

export const PRESETS = [
  { label: 'Scattered points', text: '50,6 84,18 66,42 94,60 58,68 76,90 38,94 28,58 8,74 18,34 46,30 6,12 62,24 34,78' },
  { label: 'A star: many pops', text: '50,4 58,36 92,40 64,58 78,94 50,72 22,94 36,58 8,40 42,36' },
  { label: 'Points on the edges', text: '10,10 50,10 90,10 90,50 90,90 50,90 10,90 10,50 40,40 60,60 30,70' },
  { label: 'A circle: nothing popped', text: '50,6 81,19 94,50 81,81 50,94 19,81 6,50 19,19' },
  { label: 'All on one line', text: '10,10 30,30 50,50 70,70 90,90 20,20' },
];

const NO_STEPS: HullStep[] = [];

/** What each point is at this step: waiting, on the stack, just tested, just popped, or popped earlier. */
function pointStates(count: number, step: HullStep | undefined): DotTone[] {
  const tones: DotTone[] = Array.from({ length: count }, () => 'wait');
  if (!step) return tones;
  if (step.kind === 'pivot' || step.kind === 'sort') {
    if (step.pivot !== undefined) tones[step.pivot] = 'current';
    return tones;
  }
  // Points the scan has passed but that are no longer on the stack were popped.
  const newest = step.turn ? step.turn[2] : step.stack[step.stack.length - 1];
  const reached = step.kind === 'done' ? step.order.length : Math.max(0, step.order.indexOf(newest));
  for (let k = 0; k < step.order.length; k++) {
    if (k < reached) tones[step.order[k]] = 'faded';
  }
  for (const i of step.stack) tones[i] = 'done';
  if (step.turn) tones[step.turn[2]] = 'current';
  if (step.popped !== undefined) tones[step.popped] = 'danger';
  return tones;
}

const boxTone: Record<DotTone, BoxTone> = { idle: 'idle', wait: 'wait', current: 'current', done: 'done', danger: 'danger', faded: 'empty' };

/** The lines a step draws under the dots: rays when sorting, the stack as an outline, the turn under test. */
function HullLines({ points, step }: { points: Pt[]; step: HullStep | undefined }) {
  const { sx, sy } = scaler(BOARD);
  if (!step || step.pivot === undefined) return null;
  const o = points[step.pivot];
  if (step.kind === 'sort') {
    return (
      <g>
        {step.order.map((i) => (
          <line key={i} x1={sx(o.x)} y1={sy(o.y)} x2={sx(points[i].x)} y2={sy(points[i].y)} stroke="var(--compare)" strokeWidth={1.5} strokeDasharray="5 5" />
        ))}
      </g>
    );
  }
  const path = step.stack.map((i) => `${sx(points[i].x)},${sy(points[i].y)}`).join(' ');
  return (
    <g>
      {step.kind === 'done' && step.stack.length >= 3 ? (
        <polygon points={path} fill="var(--done)" fillOpacity={0.14} stroke="var(--done)" strokeWidth={3.5} strokeLinejoin="round" />
      ) : (
        <polyline points={path} fill="none" stroke="var(--done)" strokeWidth={3.5} strokeLinejoin="round" strokeLinecap="round" />
      )}
      {step.turn && (
        <polyline
          points={step.turn.map((i) => `${sx(points[i].x)},${sy(points[i].y)}`).join(' ')}
          fill="none"
          stroke={step.kind === 'pop' ? 'var(--danger)' : 'var(--compare)'}
          strokeWidth={5}
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray={step.kind === 'pop' ? '10 6' : undefined}
        />
      )}
    </g>
  );
}

/** Words drawn on the picture: the pivot, the sorted order, and what kind of turn is being tested. */
function HullTags({ points, step }: { points: Pt[]; step: HullStep | undefined }) {
  const { sx, sy } = scaler(BOARD);
  if (!step || step.pivot === undefined) return null;
  const o = points[step.pivot];
  const tags = [<SvgTag key="pivot" x={sx(o.x)} y={Math.min(sy(o.y) + 26, 590)} text="pivot" />];
  if (step.kind === 'sort') {
    step.order.forEach((i, k) => tags.push(<SvgTag key={`n${i}`} x={sx(points[i].x)} y={sy(points[i].y) + 24} text={String(k + 1)} />));
  }
  if (step.turn && step.cross !== undefined) {
    const b = points[step.turn[1]];
    const word = step.cross > 0 ? 'left turn' : step.cross < 0 ? 'right turn' : 'straight';
    tags.push(<SvgTag key="turn" x={sx(b.x)} y={Math.max(sy(b.y) - 34, 12)} text={word} />);
  }
  return <g>{tags}</g>;
}

export function HullPage() {
  const [text, setText] = useState(PRESETS[0].text);
  const parsed = useMemo(() => parsePoints(text, { size: BOARD, most: MAX_POINTS, least: 0 }), [text]);
  const points = parsed.value;
  const problem = parsed.error ?? (points ? checkPoints(points) : undefined);
  const trace = useMemo(() => (points && !checkPoints(points) ? runHull(points) : undefined), [points]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? hullTrace(trace) : undefined), [trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const tones = points ? pointStates(points.length, current) : [];
  const popped = steps.slice(0, player.step).filter((s) => s.kind === 'pop').length;
  const order = current?.order ?? [];

  const setPoints = (next: Pt[]) => setText(pointsText(next));
  const plane = points && (
    <Plane
      points={points}
      size={BOARD}
      maxPoints={MAX_POINTS}
      onChange={setPoints}
      tone={(i) => tones[i] ?? 'wait'}
      names={pointName}
      label={
        current?.stack.length
          ? `${points.length} points. The stack holds ${list(current.stack.map(pointName))}.`
          : `${points.length} points on a board from 0 to ${BOARD}. Click to add a point, drag a point to move it.`
      }
      under={trace && <HullLines points={points} step={current} />}
      over={trace && <HullTags points={points} step={current} />}
    />
  );

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Geometry']}
        title="Convex hull"
        aka="Graham scan"
        summary={HULL_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(n log n)' },
          { label: 'After sorting', value: 'O(n)' },
          { label: 'Test', value: 'cross product' },
          { label: 'Published', value: '1972' },
          { label: 'Best = average = worst (n points)', value: 'O(n log n)' },
          { label: 'Extra space', value: 'O(n)' },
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
            help={`Click an empty spot on the board below to add a point, or drag a point to move it. You can also type points as x,y with spaces between them. Whole numbers from 0 to ${BOARD}, up to ${MAX_POINTS} points.`}
          />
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
            <Swatch className="bg-plain">Not reached yet</Swatch>
            <Swatch className="bg-compare">Being tested</Swatch>
            <Swatch className="bg-done">On the stack: the hull so far</Swatch>
            <Swatch className="bg-danger">Popped: inside</Swatch>
            <Swatch className="bg-bar">Popped earlier</Swatch>
          </Legend>
        }
      >
        <div role="region" aria-label="Convex hull, step by step" className="flex flex-col gap-5">
          {trace && <PlayerControls player={player} />}
          <SimLayout code={<CodePanel sources={hullSources} pseudocode={hullPseudocode} line={current ? current.line : -1} />}>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_17rem]">
              <Board caption="The yellow path is the turn being tested: the two points on top of the stack and the next point. The green outline is the stack.">
                {plane ?? <p className="m-0 text-base text-ink-2">Fix the points above to see the board.</p>}
              </Board>
              <div className="flex flex-col gap-4">
                <Panel title="Stack" hint="bottom to top">
                  <div className="flex flex-wrap items-end gap-2">
                    {current && current.stack.length > 0 ? (
                      current.stack.map((i, k) => (
                        <Box key={i} tone={current.popped === undefined && current.turn?.[2] === i ? 'current' : 'done'} sub={k === current.stack.length - 1 ? 'top' : undefined}>
                          {pointName(i)}
                        </Box>
                      ))
                    ) : (
                      <span className="text-sm text-muted">Empty</span>
                    )}
                    {current?.popped !== undefined && (
                      <Box tone="danger" sub="popped" label={`${pointName(current.popped)} popped`}>
                        {pointName(current.popped)}
                      </Box>
                    )}
                  </div>
                </Panel>
                <Panel title="Angle order" hint={order.length ? 'from the pivot' : 'not sorted yet'}>
                  <div className="flex flex-wrap gap-2">
                    {order.map((i, k) => (
                      <Box key={i} tone={boxTone[tones[i] ?? 'wait']} sub={String(k + 1)}>
                        {pointName(i)}
                      </Box>
                    ))}
                    {order.length === 0 && <span className="text-sm text-muted">The order appears once the points are sorted.</span>}
                  </div>
                </Panel>
              </div>
            </div>
            <StepNote error={!trace}>
              {!trace
                ? 'Place at least three points, all in different places, to run the scan.'
                : current
                  ? current.note
                  : 'Press play to find the lowest point, sort the rest by angle around it, and walk round keeping only left turns.'}
            </StepNote>
            {log && <StepLog trace={log} player={player} />}
            <CounterRow>
              <Counter label="Points" value={points?.length ?? 0} />
              <Counter label="On the stack" value={current?.stack.length ?? 0} />
              <Counter label="Popped" value={popped} />
              <Counter label="Last cross product" value={current?.cross ?? '?'} />
            </CounterRow>
          </SimLayout>
        </div>
      </Card>

      <Card title="The left turn test" subtitle="One subtraction and two multiplications decide which way a path bends, with no angles and no square roots.">
        <div className="grid max-w-[72ch] gap-3 text-base leading-relaxed text-ink-2">
          <p className="m-0">
            Walk from point <span className="font-mono text-ink">o</span> to <span className="font-mono text-ink">a</span>, then on to <span className="font-mono text-ink">b</span>. The cross
            product
          </p>
          <p className="m-0 rounded-lg border border-line bg-sunken px-4 py-3 font-mono text-sm text-ink">
            cross = (a.x − o.x) × (b.y − o.y) − (a.y − o.y) × (b.x − o.x)
          </p>
          <p className="m-0">
            is positive when the path bends to the left (counter-clockwise), negative when it bends to the right, and zero when the three points lie on one straight line. Going round the
            hull counter-clockwise, every corner is a left turn. A right turn means the middle point has a dent in front of it, so it sits inside and can be dropped.
          </p>
          <p className="m-0">The same number, used to compare two points as seen from the pivot, sorts the points by angle without ever working out an angle.</p>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'The convex hull is the smallest convex shape that holds every point: stretch a rubber band round the points and let it snap tight.',
          'Find the lowest point (the leftmost, if several are equally low). Nothing is below it, so it must be a corner. Call it the pivot.',
          'Sort the other points by the angle of the line from the pivot to each, sweeping from the right round to the left.',
          'Walk the points in that order, keeping the corners found so far on a stack. Before pushing a point, look at the turn made by the top two points and the new one.',
          'While that turn is not a left turn, pop the top point: it lies inside the hull. Then push the new point.',
          'When the walk ends, the stack holds the corners in counter-clockwise order. Sorting takes O(n log n); every point is pushed once and popped at most once, so the walk is O(n).',
        ]}
      />
    </>
  );
}
