// The page for topological sort: the graph with each node's in-degree under
// it, the queue of nodes that are free to go, and the order so far drawn as
// a line with every arrow arching forward.

import { useMemo } from 'react';
import { Counter, CounterRow, HowItWorks, PageHeader, Panel, StepNote, Swatch } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import type { Graph, Preset } from './graph';
import { GraphPicture } from './GraphPicture';
import { Empty, GraphInputCard, NodeBox, StepCard, nodesText, useGraphInput } from './parts';
import { directedRules as RULES, runTopoSort, topoPseudocode, type TopoStep } from './topoSort';
import { topoSources } from './topoSortCode';
import { topoTrace } from './trace';

export const TOPO_SUMMARY =
  "Order the nodes of a directed graph so every arrow points forward, like tasks placed after the tasks they need. Kahn's algorithm uses in-degrees and a queue.";

export const PRESETS: Preset[] = [
  {
    label: 'Task plan',
    edges: 'D>A, D>F, B>F, A>C, F>C, F>E, C>G, E>G, B>H, H>E',
    positions: { B: [90, 110], D: [90, 320], H: [280, 55], F: [280, 215], A: [280, 365], E: [480, 125], C: [480, 320], G: [680, 220] },
  },
  {
    label: 'A cycle',
    edges: 'A>B, A>C, B>D, C>D, D>E, E>F, F>D, F>G',
    positions: { A: [80, 205], B: [240, 80], C: [240, 330], D: [410, 205], E: [570, 80], F: [570, 330], G: [710, 205] },
  },
  {
    label: 'Many free at once',
    edges: 'A>E, B>E, C>E, D>E, E>F, E>G, F>H, G>H',
    positions: { A: [90, 60], B: [90, 165], C: [90, 270], D: [90, 370], E: [300, 215], F: [490, 105], G: [490, 325], H: [690, 215] },
  },
  {
    label: 'Only one order',
    edges: 'A>B, B>C, C>D, D>E, A>C, B>D, C>E',
    positions: { A: [80, 260], B: [230, 140], C: [380, 260], D: [530, 140], E: [680, 260] },
  },
];

const NO_STEPS: TopoStep[] = [];

const GAP = 76;
const RADIUS = 20;
const BASE = 150;
const LINE_UP_HEIGHT = BASE + RADIUS + 8;

/** The order so far as a row of nodes. Every arrow between placed nodes arches from left to right. */
function LineUp({ graph, order }: { graph: Graph; order: string[] }) {
  const x = (node: string) => 36 + order.indexOf(node) * GAP;
  const width = 36 * 2 + Math.max(0, order.length - 1) * GAP;
  const arrows = graph.edges.filter((edge) => order.includes(edge.from) && order.includes(edge.to));
  return (
    <div className="scroll-thin overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${LINE_UP_HEIGHT}`}
        style={{ width: `${width}px`, maxWidth: 'none' }}
        className="block h-auto"
        role="img"
        aria-label={`The order so far: ${order.join(', ')}. ${arrows.length} arrows between them, all pointing forward.`}
      >
        {arrows.map((edge) => {
          const [x1, x2] = [x(edge.from), x(edge.to)];
          const lift = Math.min(110, 22 + 0.3 * (x2 - x1));
          const [sx, sy] = [x1 + 6, BASE - RADIUS + 1];
          const [ex, ey] = [x2 - 6, BASE - RADIUS + 1];
          const [cx, cy] = [(sx + ex) / 2, sy - lift * 2];
          // The arrowhead follows the curve's direction where it lands.
          const dx = ex - cx;
          const dy = ey - cy;
          const length = Math.hypot(dx, dy);
          const [ux, uy] = [dx / length, dy / length];
          const [bx, by] = [ex - ux * 11, ey - uy * 11];
          const head = `${ex},${ey} ${bx - uy * 5.5},${by + ux * 5.5} ${bx + uy * 5.5},${by - ux * 5.5}`;
          return (
            <g key={edge.id}>
              <path d={`M ${sx} ${sy} Q ${cx} ${cy} ${bx} ${by}`} fill="none" stroke="var(--done)" strokeWidth={2.5} />
              <polygon points={head} fill="var(--done)" />
            </g>
          );
        })}
        {order.map((node, i) => (
          <g key={node}>
            <circle cx={x(node)} cy={BASE} r={RADIUS} fill="var(--done)" stroke="var(--line-strong)" strokeWidth={2} />
            <text x={x(node)} y={BASE} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={18} fontWeight={700} fill="var(--on-signal)">
              {node}
            </text>
            <title>{`Place ${i + 1}: ${node}`}</title>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function TopoSortPage() {
  const input = useGraphInput(PRESETS, RULES);
  const { graph } = input;
  const trace = useMemo(() => (graph ? runTopoSort(graph) : undefined), [graph]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (graph && trace ? topoTrace(graph, trace) : undefined), [graph, trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const finished = steps.length > 0 && player.step === steps.length;
  const n = graph?.nodes.length ?? 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Graphs']}
        title="Topological sort"
        aka="Kahn's algorithm, dependency order"
        summary={TOPO_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(V + E)' },
          { label: 'Best, average, worst', value: 'Same as time' },
          { label: 'Extra memory', value: 'O(V)' },
          { label: 'V, E', value: 'Nodes, edges' },
          { label: 'Needs', value: 'No cycles' },
          { label: 'Uses a', value: 'Queue' },
          { label: 'Published', value: '1962' },
        ]}
      />

      <GraphInputCard input={input} presets={PRESETS} rules={RULES} />

      <StepCard
        name="Topological sort"
        ready={Boolean(graph && trace)}
        player={player}
        legend={
          <>
            <Swatch className="bg-compare">Being placed</Swatch>
            <Swatch className="bg-plain">In the queue, free to go</Swatch>
            <Swatch className="bg-done">Placed</Swatch>
            <Swatch className="border-2 border-swap">In-degree just dropped</Swatch>
            <Swatch className="border border-dashed border-line-strong bg-sunken">Arrow removed</Swatch>
            <Swatch className="bg-danger">Stuck on a cycle</Swatch>
          </>
        }
        code={<CodePanel sources={topoSources} pseudocode={topoPseudocode} line={current ? current.line : -1} />}
      >
        {graph && trace && (
          <>
            <GraphPicture
              graph={graph}
              positions={input.positions}
              view={current?.view}
              label={`The graph: ${nodesText(graph)}. ${current ? `Placed so far: ${current.order.join(', ') || 'none'}.` : 'Nothing has happened yet.'}`}
            />
            <StepNote error={finished && Boolean(trace.cycle)}>
              {current
                ? current.note
                : 'Press play, or step forward. The number under each node will be its in-degree: how many arrows still point at it.'}
            </StepNote>
            {log && <StepLog trace={log} player={player} />}

            <div className="@container">
              <div className="grid gap-4 @2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <Panel title="Order so far" hint="every arrow points right">
                  {/* As tall as the line-up from the start, so nothing jumps when the first node is placed. */}
                  <div style={{ minHeight: `${LINE_UP_HEIGHT}px` }}>
                    {current && current.order.length > 0 ? <LineUp graph={graph} order={current.order} /> : <Empty>Nothing placed yet</Empty>}
                  </div>
                </Panel>
                <Panel title="Queue" hint="first in, first out">
                  {!current || current.queue.length === 0 ? (
                    <Empty>{current ? 'Empty' : 'Nothing in it yet'}</Empty>
                  ) : (
                    <ol className="m-0 flex list-none flex-wrap items-start gap-1.5 p-0">
                      {current.queue.map((node, i) => (
                        <li key={node} className="flex flex-col items-center gap-1">
                          <NodeBox fill="wait">{node}</NodeBox>
                          <span className="flex h-5 items-center">
                            {i === 0 ? <Tag>front</Tag> : i === current.queue.length - 1 ? <Tag>back</Tag> : null}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </Panel>
              </div>
            </div>

            <CounterRow>
              <Counter label="Placed" value={`${current?.order.length ?? 0} of ${n}`} />
              <Counter label="Arrows removed" value={`${current?.removed.length ?? 0} of ${graph.edges.length}`} />
              <Counter label="In the queue" value={current?.queue.length ?? 0} />
            </CounterRow>
          </>
        )}
      </StepCard>

      <HowItWorks
        steps={[
          'A topological order lists the nodes so that every arrow points from an earlier node to a later one, like doing each task only after the tasks it depends on.',
          "Count each node's in-degree: the number of arrows coming into it. A node with in-degree 0 depends on nothing that is still waiting.",
          'Put those nodes in a queue. Take one out, place it next, and remove its arrows: every node it pointed at loses one from its in-degree.',
          'Whenever a node reaches in-degree 0, it joins the back of the queue.',
          'If the queue empties while nodes are left, each of them still has an arrow coming in from another leftover node. Follow those arrows backwards and you go round a cycle, so no order can exist.',
          'Each node and each arrow is handled once, so the sort takes O(V + E) time. A graph often has many valid orders; the queue picks one of them.',
        ]}
      />
    </>
  );
}
