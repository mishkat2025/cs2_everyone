// The page for Floyd-Warshall: the table of distances between every pair,
// with the stop k's row and column shaded and the three cells of each
// comparison lit, next to the graph with the two halves of the route drawn.

import { Fragment, useMemo, useState } from 'react';
import { Counter, CounterRow, HowItWorks, PageHeader, Panel, SelectField, StepNote, Swatch, cx } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { floydPseudocode, floydRules as RULES, routeOf, runFloydWarshall, type FloydStep } from './floydWarshall';
import { floydSources } from './floydWarshallCode';
import { edgeBetween, num, type EdgeMark, type GraphView, type NodeFill, type Preset } from './graph';
import { GraphPicture } from './GraphPicture';
import { GraphInputCard, StepCard, nodesText, useGraphInput } from './parts';
import { floydTrace } from './trace';

export const FLOYD_SUMMARY =
  'Shortest distances between every pair of nodes at once. Each node in turn is allowed as a stop, and the table of distances is improved through it.';

export const PRESETS: Preset[] = [
  {
    label: 'Textbook example',
    edges: 'A>B:3, A>C:8, A>E:-4, B>D:1, B>E:7, C>B:4, D>A:2, D>C:-5, E>D:6',
    positions: { A: [80, 200], B: [380, 60], C: [690, 200], D: [540, 365], E: [220, 365] },
  },
  {
    label: 'Small town',
    edges: 'A-B:3, A-C:6, B-C:2, B-D:5, C-D:1, C-E:7, D-E:2',
    positions: { A: [80, 210], B: [270, 75], C: [330, 310], D: [530, 140], E: [690, 310] },
  },
  {
    label: 'One-way ring',
    edges: 'A>B:1, B>C:2, C>D:3, D>A:4',
    positions: { A: [200, 75], B: [560, 75], C: [560, 330], D: [200, 330] },
  },
  {
    label: 'Negative cycle',
    edges: 'A>B:1, B>C:-3, C>A:1, C>D:2, D>E:1',
    positions: { A: [100, 110], B: [350, 60], C: [300, 310], D: [520, 330], E: [690, 190] },
  },
];

const NO_STEPS: FloydStep[] = [];

type CellLook = 'plain' | 'band' | 'part' | 'target' | 'improved' | 'changed' | 'final' | 'negative';

// Written out in full so Tailwind can see the class names.
const cellClass: Record<CellLook, string> = {
  plain: 'border-line bg-raised text-ink',
  band: 'border-line bg-violet-soft text-ink',
  part: 'border-cyan bg-cyan text-on-signal',
  target: 'border-compare bg-compare text-on-signal',
  improved: 'border-swap bg-swap text-on-signal',
  changed: 'border-swap bg-raised text-ink',
  final: 'border-done bg-raised text-ink',
  negative: 'border-danger bg-danger-soft text-ink',
};

type HeadLook = 'plain' | 'k' | 'pair';

const headClass: Record<HeadLook, string> = {
  plain: 'border-transparent text-ink-2',
  k: 'border-violet bg-violet text-on-signal',
  pair: 'border-compare bg-compare text-on-signal',
};

/** How one cell of the table looks in this step. */
function cellLook(step: FloydStep, i: number, j: number, finished: boolean): CellLook {
  const { k } = step;
  if (step.negative?.includes(i) && i === j) return 'negative';
  if (finished) return step.negative ? 'plain' : 'final';
  if (k !== undefined && step.i !== undefined && step.j !== undefined) {
    if (i === step.i && j === step.j) return step.improved ? 'improved' : 'target';
    if ((i === step.i && j === k) || (i === k && j === step.j)) return 'part';
  }
  if (step.changed.some(([a, b]) => a === i && b === j)) return 'changed';
  if (k !== undefined && (i === k || j === k)) return 'band';
  return 'plain';
}

/** The table of distances: a row for each "from" node and a column for each "to" node. */
function DistanceTable({ nodes, step, finished }: { nodes: string[]; step?: FloydStep; finished: boolean }) {
  const head = (at: number, isRow: boolean): HeadLook => {
    if (!step || finished) return 'plain';
    if (step.k === at) return 'k';
    if ((isRow ? step.i : step.j) === at) return 'pair';
    return 'plain';
  };
  return (
    <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line px-4 py-4">
      <p className="m-0 mb-3 text-sm text-muted">Each row is where a route starts, each column where it ends.</p>
      <div
        role="img"
        aria-label={
          step
            ? `Distance table. ${nodes.map((from, i) => `From ${from}: ${nodes.map((to, j) => `${to} ${num(step.dist[i][j])}`).join(', ')}`).join('. ')}.`
            : 'Distance table, not filled in yet.'
        }
        className="grid w-max gap-1.5"
        style={{ gridTemplateColumns: `2.75rem repeat(${nodes.length}, minmax(3.5rem, 4.5rem))` }}
      >
        <span />
        {nodes.map((node, j) => (
          <span
            key={`col-${node}`}
            className={cx('flex h-11 items-center justify-center rounded-md border font-mono text-lg font-bold transition-colors duration-200', headClass[head(j, false)])}
          >
            {node}
          </span>
        ))}
        {nodes.map((from, i) => (
          <Fragment key={from}>
            <span
              className={cx('flex h-12 items-center justify-center rounded-md border font-mono text-lg font-bold transition-colors duration-200', headClass[head(i, true)])}
            >
              {from}
            </span>
            {nodes.map((to, j) => {
              const value = step ? step.dist[i][j] : undefined;
              return (
                <span
                  key={to}
                  className={cx(
                    'flex h-12 items-center justify-center rounded-md border font-mono text-lg font-semibold tabular-nums transition-colors duration-200',
                    step ? cellClass[cellLook(step, i, j, finished)] : 'border-dashed border-line-strong text-muted',
                    value === Infinity && 'text-muted',
                  )}
                >
                  {value === undefined ? '' : num(value)}
                </span>
              );
            })}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

export function FloydWarshallPage() {
  const input = useGraphInput(PRESETS, RULES);
  const { graph } = input;
  const trace = useMemo(() => (graph ? runFloydWarshall(graph) : undefined), [graph]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (graph && trace ? floydTrace(graph, trace) : undefined), [graph, trace]);

  const [routeFrom, setRouteFrom] = useState('A');
  const [routeTo, setRouteTo] = useState('C');

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const finished = steps.length > 0 && player.step === steps.length;
  const nodes = graph?.nodes ?? [];
  const n = nodes.length;
  const from = nodes.includes(routeFrom) ? routeFrom : nodes[0];
  const to = nodes.includes(routeTo) ? routeTo : nodes[n - 1];

  // At the end, the graph shows the route picked under the table.
  let view: GraphView | undefined = current?.view;
  let routeText = '';
  if (finished && graph && trace && trace.negative.length === 0 && from && to) {
    const a = nodes.indexOf(from);
    const b = nodes.indexOf(to);
    const route = routeOf(trace.next, a, b);
    const fill: Record<string, NodeFill> = {};
    for (const node of nodes) fill[node] = 'idle';
    const edge: EdgeMark[] = graph.edges.map(() => 'idle');
    route.forEach((at, r) => {
      fill[nodes[at]] = 'done';
      if (r + 1 < route.length) {
        const found = edgeBetween(graph, nodes[at], nodes[route[r + 1]]);
        if (found) edge[found.id] = 'tree';
      }
    });
    view = { fill, edge };
    routeText =
      a === b
        ? `${from} is 0 away from itself.`
        : route.length === 0
          ? `There is no route from ${from} to ${to}.`
          : `${route.map((at) => nodes[at]).join(' → ')} costs ${num(trace.dist[a][b])}, the number in row ${from}, column ${to}.`;
  }

  const roundText = current?.k !== undefined ? `${nodes[current.k]} (${current.k + 1} of ${n})` : finished ? 'done' : 'not started';

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Shortest paths']}
        title="Floyd-Warshall"
        summary={FLOYD_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(V³)' },
          { label: 'Best, average, worst', value: 'Same as time' },
          { label: 'V', value: 'Nodes' },
          { label: 'Memory', value: 'O(V²)' },
          { label: 'Finds', value: 'All pairs' },
          { label: 'Weights', value: 'Negative allowed' },
          { label: 'Published', value: '1962' },
        ]}
      />

      <GraphInputCard input={input} presets={PRESETS} rules={RULES} />

      <StepCard
        name="Floyd-Warshall"
        ready={Boolean(graph && trace)}
        player={player}
        legend={
          <>
            <Swatch className="bg-compare">Pair being checked</Swatch>
            <Swatch className="bg-cyan">The two halves through k</Swatch>
            <Swatch className="bg-violet">The stop k</Swatch>
            <Swatch className="border-2 border-swap">Just got shorter</Swatch>
            <Swatch className="bg-done">Final</Swatch>
            <Swatch className="bg-danger">Negative cycle</Swatch>
          </>
        }
        code={<CodePanel sources={floydSources} pseudocode={floydPseudocode} line={current ? current.line : -1} />}
      >
        {graph && trace && (
          <>
            {/* Side by side only when there is room for both: a squeezed graph would make its numbers too small to read. */}
            <div className="@container">
              <div className="grid items-start gap-4 @6xl:grid-cols-[auto_minmax(0,1fr)]">
                <DistanceTable nodes={nodes} step={current} finished={finished} />
                <GraphPicture
                  graph={graph}
                  positions={input.positions}
                  view={view}
                  label={`The graph: ${nodesText(graph)}.${current?.k !== undefined ? ` Trying ${nodes[current.k]} as a stop.` : ''}`}
                />
              </div>
            </div>
            <StepNote error={finished && trace.negative.length > 0}>
              {current
                ? current.note
                : 'Press play, or step forward. The table starts with the edges alone, then lets each node in turn be a stop along the way.'}
            </StepNote>
            {log && <StepLog trace={log} player={player} />}

            {finished && trace.negative.length === 0 && (
              <Panel title="Read a route from the table" hint="drawn in green on the graph">
                <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                  <SelectField label="From" value={from} onChange={setRouteFrom} options={nodes.map((node) => ({ id: node, label: node }))} />
                  <SelectField label="To" value={to} onChange={setRouteTo} options={nodes.map((node) => ({ id: node, label: node }))} />
                  <p className="m-0 max-w-[72ch] pb-2 font-mono text-base text-ink">{routeText}</p>
                </div>
              </Panel>
            )}

            <CounterRow>
              <Counter label="Stop k" value={roundText} />
              <Counter label="Pairs checked" value={current?.compared ?? 0} />
              <Counter label="Shorter routes written" value={current?.improvements ?? 0} />
              <Counter label="Checks the loops make" value={n * n * n} />
            </CounterRow>
          </>
        )}
      </StepCard>

      <HowItWorks
        steps={[
          'Make a table with a row and a column for every node. Fill in each edge weight, 0 on the diagonal, and ∞ where there is no edge yet.',
          'Pick one node, k, and allow routes to stop at it. For every pair i and j, compare the table entry with going i to k and then k to j: the cell in row i, column k plus the cell in row k, column j.',
          'If the way through k is shorter, write it in. Row k and column k cannot change in their own round (unless a negative cycle runs through k), so the order of the pairs does not matter.',
          'Do this for every node in turn. After the round for k, each cell holds the shortest route that only stops at the nodes tried so far.',
          'After the last round, every stop has been allowed, so every cell is the shortest distance overall. That is n rounds of n × n checks: O(n³).',
          'Negative weights are fine. A cell on the diagonal below 0 means a node can get back to itself for less than nothing: a negative cycle.',
          'To read a route, the algorithm also keeps the first step of each best route, and updates it whenever a cell gets shorter.',
        ]}
      />
    </>
  );
}
