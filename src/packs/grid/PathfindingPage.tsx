// The pathfinding page: a large grid the visitor draws walls and mud on, and
// five searches to play on it. The frontier, the visited squares and the
// final path are drawn in the signal colours, and a table at the end runs
// all five on the same grid so they can be compared.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  PageHeader,
  PresetButton,
  Segmented,
  SelectField,
  StepNote,
  Swatch,
  cx,
} from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { type GridMap, MUD, MUD_COST, OPEN, WALL, cellName, plural } from './grid';
import { GridBoard, MudMark, SquareLetter } from './GridBoard';
import { ControlGroup, PresetRow, StepCard } from './parts';
import { GRID_SIZES, PATH_PRESETS, type GridSize, type PresetId, presetMap } from './pathPresets';
import { FRONTIER, PATH, SEARCHES, type SearchKind, VISITED, runSearch, searchPseudocode, stateAt } from './pathfinding';
import { searchSources } from './pathfindingCode';
import { pathfindingTrace } from './trace';

export const PATHFINDING_SUMMARY =
  'Find a route across a grid around walls and through mud. Five searches differ only in which waiting square they look at next, and that one choice changes everything.';

type Tool = 'wall' | 'mud';
type Brush = 'start' | 'goal' | 'wall' | 'mud' | 'erase';

// Written out in full so Tailwind can see the class names.
const MARK_CLASS: Record<number, string> = {
  0: 'bg-surface',
  [FRONTIER]: 'bg-plain',
  [VISITED]: 'bg-key-soft',
  [PATH]: 'bg-cipher',
};

/** A short sentence for each search, under the dropdown. */
const ABOUT: Record<SearchKind, string> = {
  bfs: 'A queue: squares come out in the order they went in, so the search spreads in rings. Shortest path when every move costs the same.',
  dfs: 'A stack: the newest square comes out first, so it runs as far as it can before turning. Finds a path, rarely a short one.',
  dijkstra: 'Takes the square with the lowest cost so far, g. Always finds the cheapest path, mud included.',
  greedy: 'Takes the square that looks closest to the goal, h, ignoring how far it has come. Fast, but easily fooled.',
  astar: 'Takes the lowest f = g + h: cost so far plus a guess of the cost left. Cheapest path, usually with far fewer squares visited than Dijkstra.',
};

export function PathfindingPage() {
  const [size, setSize] = useState<GridSize>('large');
  const [preset, setPreset] = useState<PresetId>('gap');
  const dims = GRID_SIZES.find((s) => s.id === size)!;
  const [map, setMap] = useState<GridMap>(() => presetMap('gap', dims.cols, dims.rows));
  const [kind, setKind] = useState<SearchKind>('astar');
  const [tool, setTool] = useState<Tool>('wall');
  const brush = useRef<Brush>('wall');

  // On a narrow screen start with the smaller grid, so each square is big enough to touch.
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px)').matches) {
      setSize('small');
      setMap(presetMap('gap', 15, 9));
    }
  }, []);

  const choosePreset = (id: PresetId, nextSize: GridSize = size) => {
    const d = GRID_SIZES.find((s) => s.id === nextSize)!;
    setPreset(id);
    setSize(nextSize);
    setMap(presetMap(id, d.cols, d.rows));
  };

  const trace = useMemo(() => runSearch(map, kind), [map, kind]);
  const steps = trace.steps;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const state = useMemo(() => stateAt(map, steps, player.step), [map, steps, player.step]);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const done = steps.length > 0 && player.step === steps.length;
  const log = useMemo(() => (trace.error ? undefined : pathfindingTrace(map, kind, trace)), [map, kind, trace]);

  /** Drawing on the grid: what happens depends on the square the drag starts on. */
  const paint = (cell: number, first: boolean) => {
    if (first) {
      const terrain = map.terrain[cell];
      brush.current =
        cell === map.start ? 'start' : cell === map.goal ? 'goal' : terrain === (tool === 'wall' ? WALL : MUD) ? 'erase' : tool;
    }
    const b = brush.current;
    setMap((prev) => {
      if (b === 'start' || b === 'goal') {
        if (prev.terrain[cell] === WALL || cell === prev.start || cell === prev.goal) return prev;
        return { ...prev, [b]: cell };
      }
      if (cell === prev.start || cell === prev.goal) return prev;
      const next = b === 'wall' ? WALL : b === 'mud' ? MUD : OPEN;
      if (prev.terrain[cell] === next) return prev;
      const terrain = prev.terrain.slice();
      terrain[cell] = next;
      return { ...prev, terrain };
    });
  };

  const walls = map.terrain.filter((t) => t === WALL).length;
  const muds = map.terrain.filter((t) => t === MUD).length;
  const about = SEARCHES.find((s) => s.id === kind)!;

  const cellClass = (cell: number) => {
    if (cell === map.start || cell === map.goal) return 'bg-accent';
    if (map.terrain[cell] === WALL) return 'bg-muted';
    if (cell === state.current && !done) return 'bg-compare';
    return cx(MARK_CLASS[state.marks[cell]], state.changed.has(cell) && 'outline-2 -outline-offset-2 outline-swap');
  };
  const cellContent = (cell: number) =>
    cell === map.start ? (
      <SquareLetter>S</SquareLetter>
    ) : cell === map.goal ? (
      <SquareLetter>G</SquareLetter>
    ) : map.terrain[cell] === MUD ? (
      <MudMark />
    ) : null;

  const label = `A grid of ${map.cols} by ${map.rows} squares with ${plural(walls, 'wall')} and ${plural(muds, 'mud square')}. Start at ${cellName(
    map.start,
    map.cols,
  )}, goal at ${cellName(map.goal, map.cols)}. ${
    current ? `${current.visited} squares visited, ${current.frontier} in the frontier.` : 'The search has not started.'
  }${done && trace.path.length > 0 ? ` Path of ${trace.path.length - 1} moves found.` : ''}`;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Grids and mazes']}
        title="Pathfinding on a grid"
        summary={PATHFINDING_SUMMARY}
        stats={[
          { label: 'BFS and DFS', value: 'O(n)' },
          { label: 'Dijkstra and A*', value: 'O(n log n)' },
          { label: 'Best case, goal beside the start (not DFS)', value: 'O(1)' },
          { label: 'Extra space, n squares', value: 'O(n)' },
          { label: 'Moves', value: 'Up, right, down, left' },
          { label: 'Mud costs', value: String(MUD_COST) },
        ]}
      />

      <Card title="Grid and search">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <div className="max-w-md min-w-0 basis-80">
            <SelectField label="Search" value={kind} onChange={setKind} options={SEARCHES.map((s) => ({ id: s.id, label: s.label }))} />
            <p className="m-0 mt-1.5 max-w-[72ch] text-sm text-muted">{ABOUT[kind]}</p>
          </div>
          <ControlGroup label="Draw">
            <Segmented
                label="What dragging on the grid draws"
                current={tool}
                onChange={setTool}
                options={[
                  { id: 'wall', label: 'Walls' },
                  { id: 'mud', label: 'Mud' },
                ]}
              />
          </ControlGroup>
          <ControlGroup label="Grid size">
            <Segmented
                label="Grid size"
                current={size}
                onChange={(next) => choosePreset(preset, next)}
                options={GRID_SIZES.map((s) => ({ id: s.id, label: s.label }))}
              />
          </ControlGroup>
          <div className="self-end">
            <Button onClick={() => choosePreset('empty')}>Clear the grid</Button>
          </div>
        </div>
        <div className="mt-5">
          <PresetRow label="Try a grid">
            {PATH_PRESETS.map((p) => (
              <PresetButton key={p.id} onClick={() => choosePreset(p.id)}>
                {p.label}
              </PresetButton>
            ))}
          </PresetRow>
          <p className="m-0 mt-2 max-w-[72ch] text-sm text-muted">{PATH_PRESETS.find((p) => p.id === preset)?.hint}</p>
        </div>
        <p className="m-0 mt-4 max-w-[72ch] text-sm text-ink-2">
          Click or drag on the grid below to draw {tool === 'wall' ? 'walls' : 'mud'}; start on one to rub it out. Drag the S or the G to move
          the start or the goal. Squares are named (row, column), counting from 0 at the top left.
        </p>
        {trace.error && <ErrorNote>{trace.error}</ErrorNote>}
      </Card>

      <StepCard
        player={player}
        ready={!trace.error}
        region="Pathfinding on a grid, step by step"
        legend={
          <>
            <Swatch className="bg-accent">S start, G goal</Swatch>
            <Swatch className="bg-compare">Taken out now</Swatch>
            <Swatch className="bg-plain">Frontier, waiting</Swatch>
            <Swatch className="border border-line-strong bg-surface">Not seen yet</Swatch>
            <Swatch className="bg-key-soft">Visited</Swatch>
            <Swatch className="bg-cipher">Path</Swatch>
            <Swatch className="bg-muted">Wall</Swatch>
            <Swatch className="bg-violet">Mud, costs {MUD_COST}</Swatch>
            <Swatch className="border-2 border-swap">Just added, or given a cheaper way in</Swatch>
          </>
        }
        code={<CodePanel sources={searchSources} pseudocode={searchPseudocode(kind)} line={current ? current.line : -1} />}
      >
        <GridBoard cols={map.cols} rows={map.rows} label={label} cellClass={cellClass} cellContent={cellContent} onPaint={paint} />
        <StepNote>
          {current
            ? current.note
            : `${about.label} starts with only the start square S in the frontier. Press play, or step forward, to watch it spread towards G. Draw on the grid first if you like.`}
        </StepNote>
        {log && <StepLog trace={log} player={player} />}
        <CounterRow>
          <Counter label="Squares visited" value={current?.visited ?? 0} />
          <Counter label="In the frontier" value={current?.frontier ?? 1} />
          <Counter label="Path moves" value={done && trace.path.length > 0 ? trace.path.length - 1 : '-'} />
          <Counter label="Path cost" value={done && trace.path.length > 0 ? trace.cost : '-'} />
        </CounterRow>
      </StepCard>

      <CompareCard map={map} kind={kind} onPick={setKind} />

      <HowItWorks
        steps={[
          'Every search keeps a frontier: squares it has seen but not yet looked at. It starts with only the start square in it.',
          'Each step takes one square out of the frontier, marks it visited, and adds its open neighbours that are new. It also remembers the square it came from.',
          'The searches differ only in which square comes out. A queue gives breadth-first search, a stack gives depth-first search.',
          'Dijkstra takes the square with the lowest cost so far, g. Greedy takes the one with the smallest guess of the distance left, h: here the Manhattan distance, the number of moves if there were no walls.',
          'A* adds the two, f = g + h. Because h never overestimates, the first time the goal comes out its path is the cheapest, yet usually far fewer squares are visited than with Dijkstra.',
          'When the goal comes out, following the remembered squares back from it gives the path. If the frontier runs empty first, there is no path.',
        ]}
      />
    </>
  );
}

/** Runs all five searches on the current grid and lines up the results. */
function CompareCard({ map, kind, onPick }: { map: GridMap; kind: SearchKind; onPick: (kind: SearchKind) => void }) {
  const results = useMemo(() => SEARCHES.map((s) => ({ ...s, trace: runSearch(map, s.id) })), [map]);
  if (results.some((r) => r.trace.error)) return null;
  const most = Math.max(1, ...results.map((r) => r.trace.order.length));
  const cheapest = Math.min(...results.filter((r) => r.trace.path.length > 0).map((r) => r.trace.cost));

  return (
    <Card title="All five on this grid" subtitle="The same grid, the same start and goal. Pick a row to play that search above.">
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="py-2 pr-4 font-medium">Search</th>
              <th className="py-2 pr-4 font-medium">Squares visited</th>
              <th className="py-2 pr-4 text-right font-medium">Path moves</th>
              <th className="py-2 pr-4 text-right font-medium">Path cost</th>
              <th className="py-2 font-medium">Cheapest?</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => {
              const found = r.trace.path.length > 0;
              return (
                <tr key={r.id} className={cx('border-b border-line', r.id === kind && 'bg-accent-soft')}>
                  <td className="py-2 pr-4">
                    <button
                      type="button"
                      onClick={() => onPick(r.id)}
                      aria-pressed={r.id === kind}
                      className="text-left font-semibold text-accent-ink hover:underline"
                    >
                      {r.label}
                    </button>
                  </td>
                  <td className="w-[40%] py-2 pr-4">
                    <div className="flex items-center gap-3">
                      <div className="h-3 flex-1 rounded-sm bg-sunken">
                        <div className="h-3 rounded-sm bg-key" style={{ width: `${(r.trace.order.length / most) * 100}%` }} />
                      </div>
                      <span className="w-10 text-right font-mono text-ink tabular-nums">{r.trace.order.length}</span>
                    </div>
                  </td>
                  <td className="py-2 pr-4 text-right font-mono text-ink tabular-nums">{found ? r.trace.path.length - 1 : '-'}</td>
                  <td className="py-2 pr-4 text-right font-mono text-ink tabular-nums">{found ? r.trace.cost : '-'}</td>
                  <td className="py-2 text-ink-2">{!found ? 'No path' : r.trace.cost === cheapest ? 'Yes' : `No, ${r.trace.cost - cheapest} more`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
