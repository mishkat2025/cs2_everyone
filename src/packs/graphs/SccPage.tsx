// The page for strongly connected components: Kosaraju's first search
// stacking nodes as they finish, then the arrows flipping round and each
// component lighting up in its own colour as the second search finds it.

import { useMemo } from 'react';
import { Counter, CounterRow, HowItWorks, PageHeader, Panel, StepNote, Swatch } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { groupMark, type Preset } from './graph';
import { GraphPicture } from './GraphPicture';
import { Empty, GraphInputCard, NodeBox, StepCard, nodesText, useGraphInput } from './parts';
import { runKosaraju, sccPseudocode, type SccStep } from './scc';
import { sccSources } from './sccCode';
import { directedRules as RULES } from './topoSort';
import { sccTrace } from './trace';

export const SCC_SUMMARY =
  "Split a directed graph into groups where every node can reach every other. Kosaraju's algorithm needs just two depth-first searches, the second on the reversed graph.";

export const PRESETS: Preset[] = [
  {
    // CLRS figure 22.9, a to h written as A to H (its loop from h to itself is left out).
    label: 'Textbook example',
    edges: 'A>B, B>C, B>E, B>F, C>D, C>G, D>C, D>H, E>A, E>F, F>G, G>F, G>H',
    positions: { A: [90, 95], B: [300, 95], C: [500, 95], D: [690, 95], E: [90, 315], F: [300, 315], G: [500, 315], H: [690, 315] },
  },
  {
    label: 'Two-way streets',
    edges: 'A>B, B>A, B>C, C>D, D>C, D>E, E>F, F>E',
    positions: { A: [100, 100], B: [100, 320], C: [380, 100], D: [380, 320], E: [660, 100], F: [660, 320] },
  },
  {
    label: 'One big loop',
    edges: 'A>B, B>C, C>D, D>E, E>A, B>D',
    positions: { A: [380, 55], B: [640, 160], C: [560, 350], D: [200, 350], E: [120, 160] },
  },
  {
    label: 'No loops',
    edges: 'A>B, A>C, B>D, C>D, D>E',
    positions: { A: [90, 205], B: [270, 80], C: [270, 330], D: [470, 205], E: [670, 205] },
  },
];

const NO_STEPS: SccStep[] = [];

export function SccPage() {
  const input = useGraphInput(PRESETS, RULES);
  const { graph } = input;
  const trace = useMemo(() => (graph ? runKosaraju(graph) : undefined), [graph]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (graph && trace ? sccTrace(graph, trace) : undefined), [graph, trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const n = graph?.nodes.length ?? 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Graphs']}
        title="Strongly connected components"
        aka="Kosaraju's algorithm"
        summary={SCC_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(V + E)' },
          { label: 'Best, average, worst', value: 'Same as time' },
          { label: 'Extra memory', value: 'O(V + E)' },
          { label: 'V, E', value: 'Nodes, edges' },
          { label: 'Searches', value: '2 depth-first' },
          { label: 'Second search', value: 'Arrows reversed' },
          { label: 'Devised', value: '1978' },
        ]}
      />

      <GraphInputCard input={input} presets={PRESETS} rules={RULES} />

      <StepCard
        name="Strongly connected components"
        ready={Boolean(graph && trace)}
        player={player}
        legend={
          <>
            <Swatch className="bg-compare">Working on (pass one)</Swatch>
            <Swatch className="bg-plain">On the search path</Swatch>
            <Swatch className="bg-done">Finished in pass one</Swatch>
            <Swatch className="border-2 border-compare">Working on (pass two)</Swatch>
            <Swatch className="bg-violet">A component, one colour each</Swatch>
          </>
        }
        code={<CodePanel sources={sccSources} pseudocode={sccPseudocode} line={current ? current.line : -1} />}
      >
        {graph && trace && (
          <>
            <GraphPicture
              graph={graph}
              positions={input.positions}
              view={current?.view}
              label={`The graph: ${nodesText(graph)}.${current?.view.reversed ? ' The arrows are drawn reversed.' : ''} ${
                current && current.groups.length > 0 ? `Components so far: ${current.groups.map((group) => group.join(' ')).join('; ')}.` : ''
              }`}
            />
            <StepNote>
              {current
                ? current.note
                : 'Press play, or step forward. Pass one searches the graph and stacks the nodes as they finish; pass two flips the arrows and peels off one component at a time.'}
            </StepNote>
            {log && <StepLog trace={log} player={player} />}

            <div className="@container">
              <div className="grid gap-4 @2xl:grid-cols-3">
                <Panel title="Stack" hint="last finished on top">
                  {/* Room for every node, so the page below does not jump as the stack grows and shrinks.
                      The bottom of the stack stays put and new nodes land on top. */}
                  <div className="flex flex-col justify-end" style={{ minHeight: `${n * 2.5 + (n - 1) * 0.375}rem` }}>
                    {!current || current.stack.length === 0 ? (
                      <Empty>{current?.pass === 2 ? 'Empty' : 'Nothing finished yet'}</Empty>
                    ) : (
                      // The top of the stack is drawn at the top.
                      <ol className="m-0 flex list-none flex-col-reverse gap-1.5 p-0">
                        {current.stack.map((node, i) => (
                          <li key={node} className="flex items-center gap-2">
                            <NodeBox fill={current.pass === 1 ? 'done' : 'idle'}>{node}</NodeBox>
                            {i === current.stack.length - 1 && <Tag>top</Tag>}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                </Panel>
                <Panel title="Search path" hint={current?.pass === 2 ? 'on reversed arrows' : 'calls in progress'}>
                  {!current || current.path.length === 0 ? (
                    <Empty>No search running</Empty>
                  ) : (
                    <ol className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0">
                      {current.path.map((node, i) => (
                        <li key={node} className="flex items-center gap-1.5">
                          {i > 0 && (
                            <span aria-hidden="true" className="text-muted">
                              →
                            </span>
                          )}
                          <NodeBox fill={current.pass === 2 ? groupMark(current.groups.length - 1) : i === current.path.length - 1 ? 'current' : 'wait'}>
                            {node}
                          </NodeBox>
                        </li>
                      ))}
                    </ol>
                  )}
                </Panel>
                <Panel title="Components found" hint={current ? `${current.groups.length}` : undefined}>
                  {!current || current.groups.length === 0 ? (
                    <Empty>{current?.pass === 2 ? 'None yet' : 'Found in pass two'}</Empty>
                  ) : (
                    <ol className="m-0 flex list-none flex-col gap-2 p-0">
                      {current.groups.map((group, g) => (
                        <li key={group[0]} className="flex flex-wrap items-center gap-1.5">
                          <span className="w-16 text-sm text-muted">Group {g + 1}</span>
                          {group.map((node) => (
                            <NodeBox key={node} fill={groupMark(g)}>
                              {node}
                            </NodeBox>
                          ))}
                        </li>
                      ))}
                    </ol>
                  )}
                </Panel>
              </div>
            </div>

            <CounterRow>
              <Counter label="Pass" value={current ? (current.pass === 1 ? 'one: finish order' : 'two: reversed') : 'not started'} />
              <Counter label="On the stack" value={current?.stack.length ?? 0} />
              <Counter label="Finished in pass one" value={`${current ? (current.pass === 1 ? current.stack.length : n) : 0} of ${n}`} />
              <Counter label="Components" value={current?.groups.length ?? 0} />
            </CounterRow>
          </>
        )}
      </StepCard>

      <HowItWorks
        steps={[
          'Two nodes are strongly connected when each can reach the other by following arrows. A strongly connected component is a largest group of nodes that are all strongly connected to each other.',
          'Pass one: run a depth-first search from every node that has not been visited. When a node has no unvisited arrows left, it is finished: push it on a stack.',
          'The node that finishes last lies in a component that no other component has an arrow into.',
          'Pass two: reverse every arrow. Now that component has no arrow leading out, so a search started from its node reaches exactly the nodes of the component and nothing else.',
          'Keep taking nodes off the stack. Each one without a group starts a new search on the reversed arrows, and everything it reaches is the next component. Arrows into components already found lead nowhere new.',
          'Two depth-first searches and one reversal: O(V + E) time in all. Squash each component to a single node and what is left has no cycles, so it can be put in topological order.',
        ]}
      />
    </>
  );
}
