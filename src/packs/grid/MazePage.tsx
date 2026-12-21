// The maze page: carve a perfect maze cell by cell with the recursive
// backtracker or randomised Prim, then solve it. Seeded random numbers make
// every run repeatable. A second card shows both methods on the same seed,
// so the different textures can be compared.

import { useMemo, useState } from 'react';
import {
  Button,
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  NumberField,
  PageHeader,
  PresetButton,
  Segmented,
  StepNote,
  Swatch,
  cx,
} from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { plural } from './grid';
import { GridBoard } from './GridBoard';
import {
  type MazeMethod,
  type MazeStep,
  type MazeTrace,
  backtrackerPseudocode,
  mazeStateAt,
  primPseudocode,
  runMaze,
} from './maze';
import { backtrackerSources, primSources } from './mazeCode';
import { ControlGroup, PresetRow, StepCard } from './parts';
import { mazeTrace } from './trace';

export const MAZE_SUMMARY =
  'Carve a maze with exactly one route between any two cells, using a random walk that backs up from dead ends, or a maze that grows outwards. Then solve it.';

const SIZES = [
  { id: 'small', label: '4 by 3', w: 4, h: 3 },
  { id: 'medium', label: '10 by 6', w: 10, h: 6 },
  { id: 'large', label: '16 by 9', w: 16, h: 9 },
] as const;
type Size = (typeof SIZES)[number]['id'];

const METHODS: { id: MazeMethod; label: string }[] = [
  { id: 'backtracker', label: 'Recursive backtracker' },
  { id: 'prim', label: 'Randomised Prim' },
];

const PRESETS: { label: string; method: MazeMethod; size: Size; seed: number; hint: string }[] = [
  { label: 'Backtracker: long corridors', method: 'backtracker', size: 'medium', seed: 7, hint: 'A depth-first walk makes long, winding passages and few dead ends.' },
  { label: 'Prim: short branches', method: 'prim', size: 'medium', seed: 7, hint: 'Growing from a frontier makes many short dead ends and an easy route.' },
  { label: 'Tiny, to step through', method: 'backtracker', size: 'small', seed: 3, hint: 'Twelve cells: small enough to follow every push and pop of the stack.' },
  { label: 'A big one', method: 'backtracker', size: 'large', seed: 21, hint: '144 cells. Turn the speed up.' },
];

// Written out in full so Tailwind can see the class names. Indexed by the marks in maze.ts.
const MARK_CLASS = ['bg-muted', 'bg-bar', 'bg-surface', 'bg-plain', 'bg-key-soft', 'bg-cipher'];

const NO_STEPS: MazeStep[] = [];

export function MazePage() {
  const [method, setMethod] = useState<MazeMethod>('backtracker');
  const [size, setSize] = useState<Size>('medium');
  const [seedText, setSeedText] = useState('7');
  const [hint, setHint] = useState(PRESETS[0].hint);
  const { w, h } = SIZES.find((s) => s.id === size)!;

  const seed = Number(seedText);
  const seedError =
    seedText.trim() === '' || !Number.isInteger(seed) || Math.abs(seed) > 1e9
      ? 'Type a whole number for the seed, between -1000000000 and 1000000000, for example 7. The same seed always carves the same maze.'
      : undefined;
  const trace = useMemo(() => (seedError ? undefined : runMaze(w, h, method, seed)), [w, h, method, seed, seedError]);
  const steps = trace && !trace.error ? trace.steps : NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace && !trace.error ? mazeTrace(trace, method, seed) : undefined), [trace, method, seed]);
  const marks = useMemo(() => (trace ? mazeStateAt(trace, player.step) : undefined), [trace, player.step]);
  const error = seedError ?? trace?.error;
  const waitingName = method === 'backtracker' ? 'On the stack' : 'In the frontier';

  const choose = (p: (typeof PRESETS)[number]) => {
    setMethod(p.method);
    setSize(p.size);
    setSeedText(String(p.seed));
    setHint(p.hint);
  };

  const cellClass = (square: number) =>
    cx(
      square === current?.current ? 'bg-compare' : marks ? MARK_CLASS[marks[square]] : 'bg-muted',
      square === current?.knocked && 'outline-2 -outline-offset-2 outline-swap',
    );

  const solving = current?.phase === 'solve';
  const label = trace
    ? `A maze of ${w} by ${h} cells drawn as ${trace.cols} by ${trace.rows} squares. ${
        current ? `${current.carved} of ${w * h} cells carved${solving ? ', now being solved' : ''}.` : 'No walls knocked down yet.'
      }`
    : 'No maze yet.';

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Grids and mazes']}
        title="Maze generation"
        summary={MAZE_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(cells)' },
          { label: 'Best, average, worst', value: 'All O(cells)' },
          { label: 'Extra space', value: 'O(cells)' },
          { label: 'Walls knocked down', value: 'cells - 1' },
          { label: 'Routes between two cells', value: 'Exactly 1' },
          { label: 'Random', value: 'Seeded' },
        ]}
      />

      <Card title="Maze">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
          <ControlGroup label="Method">
            <Segmented label="Method" current={method} onChange={setMethod} options={METHODS} />
          </ControlGroup>
          <ControlGroup label="Size in cells">
            <Segmented label="Size in cells" current={size} onChange={setSize} options={SIZES.map((s) => ({ id: s.id, label: s.label }))} />
          </ControlGroup>
          <NumberField label="Seed" value={seedText} onChange={setSeedText} tone="key" />
          <Button onClick={() => setSeedText(String(Math.floor(Math.random() * 10000)))}>New random seed</Button>
        </div>
        <div className="mt-5">
          <PresetRow label="Try one">
            {PRESETS.map((p) => (
              <PresetButton key={p.label} onClick={() => choose(p)}>
                {p.label}
              </PresetButton>
            ))}
          </PresetRow>
          <p className="m-0 mt-2 max-w-[72ch] text-sm text-muted">{hint}</p>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <StepCard
        player={player}
        ready={Boolean(trace && !trace.error)}
        notReady="Fix the seed above to carve a maze."
        region="Maze generation, step by step"
        legend={
          <>
            <Swatch className="bg-compare">Working on</Swatch>
            <Swatch className="bg-plain">{waitingName}</Swatch>
            <Swatch className="bg-bar">Not reached yet</Swatch>
            <Swatch className="border border-line-strong bg-surface">Carved passage</Swatch>
            <Swatch className="bg-muted">Wall</Swatch>
            <Swatch className="border-2 border-swap">Wall just knocked down</Swatch>
            <Swatch className="bg-key-soft">Reached by the solver</Swatch>
            <Swatch className="bg-cipher">Route</Swatch>
          </>
        }
        code={
          <CodePanel
            sources={method === 'backtracker' ? backtrackerSources : primSources}
            pseudocode={method === 'backtracker' ? backtrackerPseudocode : primPseudocode}
            line={current ? current.line : -1}
          />
        }
      >
        {trace && (
          <>
            <GridBoard
              cols={trace.cols}
              rows={trace.rows}
              label={label}
              cellClass={cellClass}
              maxCell={44}
              caption="Cells sit on the odd rows and columns; the squares between them are walls until the carving knocks them down. The solver goes from the top-left cell to the bottom-right cell."
            />
            <StepNote>
              {current
                ? current.note
                : `Every one of the ${w * h} cells starts walled in on all four sides. Press play, or step forward, to watch the ${
                    method === 'backtracker' ? 'backtracker walk and back up' : 'maze grow from its frontier'
                  }, then the solver find the way through.`}
            </StepNote>
            {log && <StepLog trace={log} player={player} />}
            <CounterRow>
              <Counter label="Cells in the maze" value={`${current?.carved ?? 0} of ${w * h}`} />
              <Counter label={waitingName} value={solving ? 0 : current?.waiting ?? 0} />
              {method === 'backtracker' ? (
                <Counter label="Dead ends backed out of" value={current?.deadEnds ?? 0} />
              ) : (
                <Counter label="Walls knocked down" value={Math.max(0, (current?.carved ?? 1) - 1)} />
              )}
              <Counter label="Now" value={!current ? 'Waiting' : solving ? 'Solving' : 'Carving'} />
            </CounterRow>
          </>
        )}
      </StepCard>

      {trace && !trace.error && <TextureCard w={w} h={h} seed={seed} />}

      <HowItWorks
        steps={[
          'A maze of w by h cells is drawn on a grid of 2w + 1 by 2h + 1 squares. Cells sit on the odd rows and columns, and every square between two cells starts as a wall.',
          'The recursive backtracker walks from cell to cell. At each step it picks a random neighbour it has not visited, knocks down the wall to it and pushes it on a stack. At a dead end it pops cells off the stack until one has an unvisited neighbour again.',
          'Randomised Prim keeps a frontier of cells next to the maze. Each step takes a random frontier cell, joins it to a random neighbour already in the maze, and adds its own new neighbours to the frontier.',
          'Both knock down exactly cells - 1 walls and join every cell, so there are no loops: between any two cells there is exactly one route. Such a maze is called perfect.',
          'The texture differs. The backtracker makes long winding corridors with few dead ends; Prim makes many short dead ends, and its route is usually much shorter.',
          'A seed starts the random number generator, so the same seed always carves the same maze. Solving is breadth-first search, spreading one cell further along the passages each step.',
        ]}
      />
    </>
  );
}

/** Counts a finished maze's dead ends (one way out) and junctions (three or more). */
function texture(trace: MazeTrace) {
  let deadEnds = 0;
  let junctions = 0;
  for (let r = 0; r < trace.h; r++) {
    for (let c = 0; c < trace.w; c++) {
      const square = (2 * r + 1) * trace.cols + 2 * c + 1;
      const exits = [square - trace.cols, square + 1, square + trace.cols, square - 1].filter((s) => trace.open[s]).length;
      if (exits === 1) deadEnds++;
      if (exits >= 3) junctions++;
    }
  }
  return { deadEnds, junctions, route: (trace.route.length - 1) / 2 };
}

/** Both methods with the same seed and size, finished and solved, side by side. */
function TextureCard({ w, h, seed }: { w: number; h: number; seed: number }) {
  const runs = useMemo(
    () =>
      METHODS.map((m) => {
        const trace = runMaze(w, h, m.id, seed, false);
        return { ...m, trace, route: new Set(trace.route), stats: texture(trace) };
      }),
    [w, h, seed],
  );
  return (
    <Card
      title="Two textures"
      subtitle={`Both methods with seed ${seed}, finished, with the route drawn in. Same cells, very different mazes.`}
      action={
        <Legend>
          <Swatch className="border border-line-strong bg-surface">Passage</Swatch>
          <Swatch className="bg-muted">Wall</Swatch>
          <Swatch className="bg-cipher">Route</Swatch>
        </Legend>
      }
    >
      <div className="grid gap-5 lg:grid-cols-2">
        {runs.map(({ id, label, trace, route, stats }) => (
          <div key={id} className="min-w-0">
            <p className="m-0 mb-2 text-sm text-ink-2">
              <span className="font-semibold text-ink">{label}</span>: {plural(stats.deadEnds, 'dead end')}, {plural(stats.junctions, 'junction')},
              route of {plural(stats.route, 'move')}.
            </p>
            <GridBoard
              cols={trace.cols}
              rows={trace.rows}
              maxCell={22}
              label={`${label}: ${stats.deadEnds} dead ends, route of ${stats.route} moves.`}
              cellClass={(square) => (route.has(square) ? 'bg-cipher' : trace.open[square] ? 'bg-surface' : 'bg-muted')}
            />
          </div>
        ))}
      </div>
    </Card>
  );
}
