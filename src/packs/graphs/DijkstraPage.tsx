// The page for Dijkstra's algorithm: the graph with a distance under every
// node, the priority queue beside it, and the best route known to each node.

import { useMemo } from 'react';
import { Counter, CounterRow, HowItWorks, PageHeader, Panel, StepNote, Swatch } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { dijkstraPseudocode, dijkstraRules as RULES, runDijkstra, type DijkstraStep } from './dijkstra';
import { dijkstraSources } from './dijkstraCode';
import { num, type Preset } from './graph';
import { GraphPicture } from './GraphPicture';
import { Empty, GraphInputCard, NodeBox, RouteList, StepCard, nodesText, useGraphInput } from './parts';
import { dijkstraTrace } from './trace';

export const DIJKSTRA_SUMMARY =
  'The shortest route from one node to every other, when no weight is negative. It always finishes the closest waiting node next, so each distance is final once found.';

export const PRESETS: Preset[] = [
  {
    label: 'Roads',
    edges: 'A-B:7, A-C:2, B-C:3, B-D:4, C-E:9, D-E:1, D-F:5, E-F:3, E-G:6, F-G:2',
    start: 'A',
    positions: { A: [70, 205], B: [240, 70], C: [240, 340], D: [430, 135], E: [450, 330], F: [610, 195], G: [700, 330] },
  },
  {
    label: 'One-way streets',
    edges: 'A>B:4, A>C:1, C>B:2, B>D:1, C>D:5, D>E:3, E>C:1, F>E:2',
    start: 'A',
    positions: { A: [80, 205], B: [300, 70], C: [300, 330], D: [520, 110], E: [520, 330], F: [700, 220] },
  },
  {
    label: 'Long way round',
    edges: 'A-B:10, A-C:1, C-D:2, D-E:1, E-B:2',
    start: 'A',
    positions: { A: [90, 110], B: [670, 110], C: [200, 320], D: [380, 350], E: [560, 320] },
  },
];

// One empty list for every render, so the player is not reset while the input is wrong.
const NO_STEPS: DijkstraStep[] = [];

export function DijkstraPage() {
  const input = useGraphInput(PRESETS, RULES);
  const { graph, start } = input;
  const trace = useMemo(() => (graph && start ? runDijkstra(graph, start) : undefined), [graph, start]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (graph && start && trace ? dijkstraTrace(graph, start, trace) : undefined), [graph, start, trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const done = steps.length > 0 && player.step === steps.length;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Shortest paths']}
        title="Dijkstra's algorithm"
        summary={DIJKSTRA_SUMMARY}
        stats={[
          { label: 'Time', value: 'O((V + E) log V)' },
          { label: 'Best, average, worst', value: 'Same as time' },
          { label: 'Extra memory', value: 'O(V + E)' },
          { label: 'V, E', value: 'Nodes, edges' },
          { label: 'Weights', value: '0 or more' },
          { label: 'Finds', value: 'One to all' },
          { label: 'Published', value: '1959' },
        ]}
      />

      <GraphInputCard input={input} presets={PRESETS} rules={RULES} withStart />

      <StepCard
        name="Dijkstra's algorithm"
        ready={Boolean(graph && trace)}
        player={player}
        legend={
          <>
            <Swatch className="bg-compare">Working on</Swatch>
            <Swatch className="bg-plain">Waiting, best way in so far</Swatch>
            <Swatch className="bg-done">Finished, shortest-path tree</Swatch>
            <Swatch className="border-2 border-swap">Distance just lowered</Swatch>
            <Swatch className="border border-line-strong bg-raised">Not reached</Swatch>
          </>
        }
        code={<CodePanel sources={dijkstraSources} pseudocode={dijkstraPseudocode} line={current ? current.line : -1} />}
      >
        {graph && trace && start && (
          <>
            <GraphPicture
              graph={graph}
              positions={input.positions}
              view={current?.view}
              label={`The graph: ${nodesText(graph)}. ${
                current ? `Distances: ${graph.nodes.map((node) => `${node} ${num(current.dist[node])}`).join(', ')}.` : 'Nothing has happened yet.'
              }`}
            />
            <StepNote>
              {current
                ? current.note
                : `Press play, or step forward, to watch the distances spread out from ${start}. The number under each node will be its distance.`}
            </StepNote>
            {log && <StepLog trace={log} player={player} />}

            <div className="@container">
              <div className="grid gap-4 @xl:grid-cols-2">
                <Panel title="Priority queue" hint="smallest distance first">
                  {!current || current.queue.length === 0 ? (
                    <Empty>{current ? 'Empty' : 'Nothing in it yet'}</Empty>
                  ) : (
                    <ol className="m-0 flex list-none flex-wrap items-start gap-2 p-0">
                      {current.queue.map((entry, i) => (
                        <li key={`${entry.node}-${entry.dist}`} className="flex flex-col items-center gap-1">
                          <NodeBox fill={entry.stale ? 'stale' : 'wait'}>{entry.node}</NodeBox>
                          <span className="font-mono text-sm text-ink tabular-nums">{num(entry.dist)}</span>
                          {/* The first entry is the one that comes out next, even an old one that will be skipped. */}
                          <span className="flex h-5 items-center">
                            {i === 0 ? <Tag>{entry.stale ? 'next, old' : 'next'}</Tag> : entry.stale ? <span className="text-xs text-muted">old</span> : null}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </Panel>
                <Panel title="Finished, in order" hint={`${current?.finished.length ?? 0} of ${graph.nodes.length}`}>
                  {!current || current.finished.length === 0 ? (
                    <Empty>None yet</Empty>
                  ) : (
                    <ol className="m-0 flex list-none flex-wrap items-start gap-2 p-0">
                      {current.finished.map((node) => (
                        <li key={node} className="flex flex-col items-center gap-1">
                          <NodeBox fill="done">{node}</NodeBox>
                          <span className="font-mono text-sm text-ink tabular-nums">{num(current.dist[node])}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </Panel>
              </div>
            </div>

            <Panel title={done ? 'Shortest routes' : 'Best routes so far'} hint={`from ${start}`}>
              {current ? (
                <RouteList
                  nodes={graph.nodes}
                  start={start}
                  dist={current.dist}
                  prev={current.prev}
                  finished={(node) => current.finished.includes(node)}
                />
              ) : (
                <Empty>No routes yet</Empty>
              )}
            </Panel>

            <CounterRow>
              <Counter label="Edges looked at" value={current?.relaxed ?? 0} />
              <Counter label="Distances lowered" value={current?.lowered ?? 0} />
              <Counter label="Finished" value={`${current?.finished.length ?? 0} of ${graph.nodes.length}`} />
              <Counter label="In the queue" value={current?.queue.length ?? 0} />
            </CounterRow>
          </>
        )}
      </StepCard>

      <HowItWorks
        steps={[
          'Give every node a distance: 0 for the start and ∞ for the rest, meaning no route found yet. Put the start in a priority queue, a list that always gives back its smallest entry first.',
          'Take the smallest entry out. Its node is finished: any other route to it would have to pass a node that is at least as far away, and with no negative weights the rest of that route cannot make it shorter.',
          'Look along each edge out of the finished node. If going through it gives a neighbour a shorter distance, lower that distance, remember the way in, and put the new distance in the queue. This is called relaxing the edge.',
          'The old, longer entry stays in the queue. When it comes out later its node is already finished, so it is skipped.',
          'When the queue is empty, every node that can be reached has its shortest distance, and the remembered ways in form the shortest-path tree.',
          'A negative weight breaks the second step: a finished node could still be reached more cheaply later. Bellman-Ford handles that case, more slowly.',
        ]}
      />
    </>
  );
}
