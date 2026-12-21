// The A* page: a small grid where every square shows its g, h and f, the
// open list sorted by f beside it, and the code. A second card runs the same
// grid with the Manhattan guess and with no guess at all, side by side.

import { useMemo, useRef, useState } from 'react';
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
  PresetButton,
  Segmented,
  StepNote,
  Swatch,
  cx,
} from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { type AStarStep, type Heuristic, astarPseudocode, openByF, runAStar } from './astar';
import { astarSources } from './astarCode';
import { type GridMap, OPEN, WALL, cellName, parseMap, plural } from './grid';
import { GridBoard } from './GridBoard';
import { ControlGroup, Empty, PresetRow, StepCard } from './parts';
import { astarTrace } from './trace';

export const ASTAR_SUMMARY =
  'The shortest path, found by always looking next at the square with the lowest f = g + h: the cost so far plus a guess of the cost left. A good guess saves most of the work.';

const PRESETS: { label: string; map: string; hint: string }[] = [
  {
    label: 'Wall in the way',
    map: '......../...#..../.S.#..G./...#..../...#..../........',
    hint: 'A* heads for the goal, meets the wall and slides round its top.',
  },
  {
    label: 'Open field',
    map: '......../......../.S....../......../......G./........',
    hint: 'Nothing in the way: with the Manhattan guess A* walks straight there.',
  },
  {
    label: 'Dead end',
    map: '......../..####../.S...#G./..####../......../........',
    hint: 'The guess leads into a pocket. A* has to back out and go round.',
  },
  {
    label: 'A better route',
    map: '#......#/#G#...##/......../..#..#.#/.#.#...S/...#....',
    hint: 'Watch for a square already in the open list being given a cheaper way in.',
  },
  {
    label: 'No way through',
    map: '....#.../....#.../.S..#.G./....#.../....#.../....#...',
    hint: 'The open list runs dry: every square A* can reach gets closed.',
  },
];

// Written out in full so Tailwind can see the class names.
const FILL = {
  unseen: 'bg-surface text-ink',
  open: 'bg-plain-soft text-ink',
  closed: 'bg-key-soft text-ink',
  current: 'bg-compare text-on-signal',
  path: 'bg-cipher text-on-signal',
  wall: 'bg-muted',
};

const NO_STEPS: AStarStep[] = [];

export function AStarPage() {
  const [map, setMap] = useState<GridMap>(() => parseMap(PRESETS[0].map)!);
  const [hint, setHint] = useState(PRESETS[0].hint);
  const [heuristic, setHeuristic] = useState<Heuristic>('manhattan');
  const brush = useRef<'start' | 'goal' | 'wall' | 'open'>('wall');

  const trace = useMemo(() => runAStar(map, heuristic), [map, heuristic]);
  const steps = trace.error ? NO_STEPS : trace.steps;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace.error ? undefined : astarTrace(map, heuristic, trace)), [map, heuristic, trace]);
  const { cols, rows } = map;
  const h = trace.h;

  // Before the first step: only the start, in the open list with g = 0.
  const g = current?.g ?? map.terrain.map((_, i) => (i === map.start ? 0 : -1));
  const parent = current?.parent ?? [];
  const open = current?.open ?? [map.start];
  const closed = new Set(current?.closed ?? []);
  const onPath = new Set(current?.path ?? []);
  const sortedOpen = openByF(open, g, h);

  const paint = (cell: number, first: boolean) => {
    if (first) brush.current = cell === map.start ? 'start' : cell === map.goal ? 'goal' : map.terrain[cell] === WALL ? 'open' : 'wall';
    const b = brush.current;
    setMap((prev) => {
      if (b === 'start' || b === 'goal') {
        if (prev.terrain[cell] === WALL || cell === prev.start || cell === prev.goal) return prev;
        return { ...prev, [b]: cell };
      }
      if (cell === prev.start || cell === prev.goal) return prev;
      const next = b === 'wall' ? WALL : OPEN;
      if (prev.terrain[cell] === next) return prev;
      const terrain = prev.terrain.slice();
      terrain[cell] = next;
      return { ...prev, terrain };
    });
  };

  const state = (cell: number): keyof typeof FILL => {
    if (map.terrain[cell] === WALL) return 'wall';
    if (onPath.has(cell)) return 'path';
    if (cell === current?.current && !current.path) return 'current';
    if (closed.has(cell)) return 'closed';
    if (g[cell] >= 0) return 'open';
    return 'unseen';
  };

  const cellClass = (cell: number) =>
    cx(FILL[state(cell)], cell === current?.focus && 'outline-4 -outline-offset-4 outline-compare');

  const cellContent = (cell: number) => {
    if (map.terrain[cell] === WALL) return null;
    const seen = g[cell] >= 0;
    const s = state(cell);
    const quiet = s === 'current' || s === 'path' ? 'text-on-signal' : 'text-muted';
    const step = parent[cell] !== undefined && parent[cell] >= 0 ? parent[cell] - cell : 0;
    const arrow = step === -cols ? '↑' : step === cols ? '↓' : step === -1 ? '←' : step === 1 ? '→' : '';
    const end = cell === map.start ? 'S' : cell === map.goal ? 'G' : '';
    const f = seen ? `f ${g[cell] + h[cell]}` : '';
    return (
      // A container, so a square too narrow for g and h (on a phone) gets a
      // compact layout: S or G and the arrow on top, only f below.
      <div className="@container absolute inset-0 font-mono text-xs">
        <div className="flex h-full flex-col justify-between p-0.5 leading-none @min-[4.5rem]:hidden">
          <div className="flex items-start justify-between">
            <span>{end && <span className="rounded-sm bg-accent px-0.5 font-semibold text-on-accent">{end}</span>}</span>
            <span aria-hidden="true" className={quiet}>
              {arrow}
            </span>
          </div>
          <div className="text-center font-bold">{f}</div>
        </div>
        <div className="hidden h-full flex-col justify-between p-1 leading-tight @min-[4.5rem]:flex @min-[6rem]:p-1.5 @min-[6rem]:text-sm">
          <div className="flex items-start justify-between gap-1">
            <span className={seen ? undefined : quiet}>{seen ? `g ${g[cell]}` : ''}</span>
            <span className={quiet}>h {h[cell]}</span>
          </div>
          <div className="text-center text-base font-bold @min-[6rem]:text-xl">{f}</div>
          <div className="flex items-end justify-between gap-1">
            <span>{end && <Tag>{end}</Tag>}</span>
            <span aria-hidden="true" className={quiet}>
              {arrow}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const label = `A grid of ${cols} by ${rows} squares. Start at ${cellName(map.start, cols)}, goal at ${cellName(map.goal, cols)}. ${
    current ? `${closed.size} closed, ${open.length} in the open list.` : 'Only the start is in the open list.'
  }`;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Grids and mazes']}
        title="A* search"
        aka="A star"
        summary={ASTAR_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(E log V)' },
          { label: 'V squares, E moves', value: 'E ≤ 4V' },
          { label: 'Best case, d path moves', value: 'O(d log d)' },
          { label: 'Extra space', value: 'O(V)' },
          { label: 'Finds', value: 'Cheapest path' },
          { label: 'Needs', value: 'h never too high' },
          { label: 'Published', value: '1968' },
        ]}
      />

      <Card title="Grid and guess">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <ControlGroup label="The guess h">
            <Segmented
              label="The guess h"
              current={heuristic}
              onChange={setHeuristic}
              options={[
                { id: 'manhattan', label: 'Manhattan distance' },
                { id: 'zero', label: 'Zero, as Dijkstra' },
              ]}
            />
          </ControlGroup>
          <div className="min-w-0 flex-1 basis-80">
            <PresetRow label="Try a grid">
              {PRESETS.map((p) => (
                <PresetButton
                  key={p.label}
                  onClick={() => {
                    setMap(parseMap(p.map)!);
                    setHint(p.hint);
                  }}
                >
                  {p.label}
                </PresetButton>
              ))}
            </PresetRow>
          </div>
          <div className="self-end">
            <Button
              onClick={() => {
                setMap((prev) => ({ ...prev, terrain: prev.terrain.map(() => OPEN) }));
                setHint('An empty grid: draw your own walls.');
              }}
            >
              Clear the walls
            </Button>
          </div>
        </div>
        <p className="m-0 mt-3 max-w-[72ch] text-sm text-muted">{hint}</p>
        <p className="m-0 mt-3 max-w-[72ch] text-sm text-ink-2">
          {heuristic === 'manhattan'
            ? 'h is the Manhattan distance: the number of moves to the goal if there were no walls. It never guesses too high, so A* still finds the cheapest path.'
            : "h is 0 everywhere, so f = g and A* looks next at whatever is cheapest to reach: that is exactly Dijkstra's algorithm."}{' '}
          Click a square to add or remove a wall; drag the S or the G to move them.
        </p>
        {trace.error && <ErrorNote>{trace.error}</ErrorNote>}
      </Card>

      <StepCard
        player={player}
        ready={!trace.error}
        region="A* search, step by step"
        legend={
          <>
            <Swatch className="bg-compare">Taken out now</Swatch>
            <Swatch className="border-2 border-compare">Neighbour being checked</Swatch>
            <Swatch className="bg-plain-soft">Open list</Swatch>
            <Swatch className="border border-line-strong bg-surface">Not seen yet</Swatch>
            <Swatch className="bg-key-soft">Closed, route final</Swatch>
            <Swatch className="bg-cipher">Path</Swatch>
            <Swatch className="bg-muted">Wall</Swatch>
          </>
        }
        code={<CodePanel sources={astarSources} pseudocode={astarPseudocode} line={current ? current.line : -1} />}
      >
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_15rem]">
          <GridBoard
            cols={cols}
            rows={rows}
            label={label}
            cellClass={cellClass}
            cellContent={cellContent}
            onPaint={paint}
            maxCell={112}
            caption="Each square: g, the cost of the best route found to it, top left; h, the guess of the cost left, top right; f = g + h in the middle; the arrow points back to its parent. On a narrow screen only f is shown."
          />
          <Panel title="Open list" hint="lowest f first">
            {sortedOpen.length === 0 ? (
              <Empty>Empty</Empty>
            ) : (
              <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
                {sortedOpen.map((cell, i) => (
                  <li
                    key={cell}
                    className={cx(
                      'flex items-center justify-between gap-2 rounded-md border px-2 py-1 font-mono text-sm text-ink tabular-nums',
                      cell === current?.focus ? 'border-compare bg-plain-soft' : 'border-line bg-plain-soft',
                    )}
                  >
                    <span>{cellName(cell, cols)}</span>
                    <span className="text-ink-2">
                      f {g[cell] + h[cell]} = {g[cell]} + {h[cell]}
                    </span>
                    <span className="w-9 text-right">{i === 0 ? <Tag>next</Tag> : null}</span>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
        <StepNote>
          {current
            ? current.note
            : `The start ${cellName(map.start, cols)} is the only square in the open list, with g = 0 and f = 0 + ${h[map.start]} = ${h[map.start]}. Press play, or step forward, to watch A* work towards G.`}
        </StepNote>
        {log && <StepLog trace={log} player={player} />}
        <CounterRow>
          <Counter label="Squares closed" value={closed.size} />
          <Counter label="In the open list" value={open.length} />
          <Counter label="Path moves" value={current?.path ? current.path.length - 1 : '-'} />
        </CounterRow>
      </StepCard>

      <GuessCard map={map} />

      <HowItWorks
        steps={[
          'Each square seen so far has g, the cost of the cheapest route to it found so far, and h, a guess of the cost from it to the goal. Their sum f = g + h estimates the cost of the whole route through that square.',
          'The open list holds the squares waiting to be looked at. A* always takes the one with the lowest f; on a tie, the one with the lower h, as it looks closer to the goal.',
          'The square taken out is closed: no cheaper route to it can turn up later. Then each open neighbour gets g = g of the square + 1. A new neighbour joins the open list; one already there is updated only if this route is cheaper.',
          'When the goal is taken out, following the parents back from it gives the path.',
          'The guess must never be more than the true cost left. The Manhattan distance is safe on a grid where you move up, down, left and right, because walls can only make the route longer.',
          "With h = 0, f is just g and A* becomes Dijkstra's algorithm: still correct, but it spreads out evenly in every direction instead of leaning towards the goal.",
        ]}
      />
    </>
  );
}

/** The same grid with both guesses, finished, side by side. */
function GuessCard({ map }: { map: GridMap }) {
  const runs = useMemo(
    () =>
      (['manhattan', 'zero'] as const).map((heuristic) => {
        const trace = runAStar(map, heuristic);
        return { heuristic, trace, closed: new Set(trace.order), path: new Set(trace.path) };
      }),
    [map],
  );
  if (runs.some((run) => run.trace.error)) return null;
  return (
    <Card
      title="What the guess saves"
      subtitle="The same grid run to the end with each guess. Coloured squares were closed; the path is the same length."
      action={
        <Legend>
          <Swatch className="bg-key-soft">Closed</Swatch>
          <Swatch className="bg-cipher">Path</Swatch>
          <Swatch className="bg-muted">Wall</Swatch>
        </Legend>
      }
    >
      <div className="grid gap-5 md:grid-cols-2">
        {runs.map(({ heuristic, trace, closed, path }) => (
          <div key={heuristic} className="min-w-0">
            <p className="m-0 mb-2 text-sm text-ink-2">
              <span className="font-semibold text-ink">{heuristic === 'manhattan' ? 'Manhattan guess' : 'Zero guess, as Dijkstra'}</span>:{' '}
              closed {plural(trace.order.length, 'square')}
              {trace.path.length > 0 ? `, path of ${plural(trace.path.length - 1, 'move')}` : ', no path'}.
            </p>
            <GridBoard
              cols={map.cols}
              rows={map.rows}
              maxCell={56}
              label={`${heuristic === 'manhattan' ? 'Manhattan' : 'Zero'} guess: ${trace.order.length} squares closed.`}
              cellClass={(cell) =>
                map.terrain[cell] === WALL ? FILL.wall : path.has(cell) ? FILL.path : closed.has(cell) ? FILL.closed : FILL.unseen
              }
              cellContent={(cell) =>
                cell === map.start || cell === map.goal ? (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <Tag>{cell === map.start ? 'S' : 'G'}</Tag>
                  </span>
                ) : null
              }
            />
          </div>
        ))}
      </div>
    </Card>
  );
}
