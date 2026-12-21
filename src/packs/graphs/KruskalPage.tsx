// The page for Kruskal's algorithm: the graph with each joined group in its
// own colour, the edges sorted from cheapest to dearest, and the union-find
// parent table that says which group every node is in.

import { useMemo } from 'react';
import { Counter, CounterRow, HowItWorks, PageHeader, Panel, StepNote, Swatch } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { groupMark, num, type Graph } from './graph';
import { GraphPicture } from './GraphPicture';
import { kruskalPseudocode, runKruskal, type KruskalStep, type SortedState } from './kruskal';
import { kruskalSources } from './kruskalCode';
import { EdgeChip, Empty, GraphInputCard, NodeBox, StepCard, nodesText, useGraphInput, type ChipLook } from './parts';
import { spanningRules as RULES } from './prim';
import { SPANNING_PRESETS as PRESETS } from './spanningPresets';
import { kruskalTrace } from './trace';

export const KRUSKAL_SUMMARY =
  'Build a minimum spanning tree by taking edges from cheapest to dearest, skipping any that would close a loop. Union-find tells whether two nodes are already joined.';

const NO_STEPS: KruskalStep[] = [];

const chipLook: Record<SortedState, ChipLook> = { waiting: 'waiting', taken: 'taken', skipped: 'stale', unused: 'unused' };
const chipWord: Record<SortedState, string | undefined> = { waiting: undefined, taken: 'in tree', skipped: 'loop', unused: 'not needed' };

/** The parent of every node, and the groups that the parent links make. */
function UnionFind({ graph, step }: { graph: Graph; step?: KruskalStep }) {
  const groupOf = (node: string) => step?.groups.find((group) => group.members.includes(node));
  return (
    <div className="flex flex-col gap-4">
      <div className="scroll-thin overflow-x-auto">
        <div className="grid w-max gap-1.5" style={{ gridTemplateColumns: `max-content repeat(${graph.nodes.length}, 2.5rem)` }}>
          <span className="flex items-center pr-3 text-sm text-muted">Node</span>
          {graph.nodes.map((node) => {
            const group = groupOf(node);
            return (
              <NodeBox key={node} fill={group ? groupMark(group.colour) : 'idle'}>
                {node}
              </NodeBox>
            );
          })}
          <span className="flex items-center pr-3 text-sm text-muted">Parent</span>
          {graph.nodes.map((node) => {
            const parent = step?.parent[node] ?? node;
            return (
              <span
                key={node}
                className="flex h-10 items-center justify-center rounded-md border border-line bg-raised font-mono text-base font-semibold text-ink transition-colors duration-200"
                title={parent === node ? `${node} is a root` : `${node} points to ${parent}`}
              >
                {parent === node ? <span className="text-muted">{parent}</span> : parent}
              </span>
            );
          })}
        </div>
      </div>
      <div>
        <p className="m-0 mb-2 text-sm text-muted">Groups of joined nodes, named by their root (a node that is its own parent):</p>
        {!step || step.groups.length === 0 ? (
          <Empty>Every node is still on its own.</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
            {step.groups.map((group) => (
              <li key={group.root} className="flex flex-wrap items-center gap-1.5">
                {group.members.map((member) => (
                  <NodeBox key={member} fill={groupMark(group.colour)}>
                    {member}
                  </NodeBox>
                ))}
                <span className="ml-1">
                  <Tag>root {group.root}</Tag>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function KruskalPage() {
  const input = useGraphInput(PRESETS, RULES);
  const { graph } = input;
  const trace = useMemo(() => (graph ? runKruskal(graph) : undefined), [graph]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (graph && trace ? kruskalTrace(graph, trace) : undefined), [graph, trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const n = graph?.nodes.length ?? 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Spanning trees']}
        title="Kruskal's algorithm"
        summary={KRUSKAL_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(E log E)' },
          { label: 'Best, average, worst', value: 'Same as time' },
          { label: 'Extra memory', value: 'O(V + E)' },
          { label: 'V, E', value: 'Nodes, edges' },
          { label: 'Uses', value: 'Union-find' },
          { label: 'Edges in the tree', value: 'n − 1' },
          { label: 'Published', value: '1956' },
        ]}
      />

      <GraphInputCard input={input} presets={PRESETS} rules={RULES} />

      <StepCard
        name="Kruskal's algorithm"
        ready={Boolean(graph && trace)}
        player={player}
        legend={
          <>
            <Swatch className="border-2 border-compare">Ends of the edge being checked</Swatch>
            <Swatch className="bg-done">In the tree</Swatch>
            <Swatch className="bg-swap">Skipped: closes a loop</Swatch>
            <Swatch className="border border-dashed border-line-strong bg-sunken">Skipped earlier</Swatch>
            <Swatch className="bg-violet">A joined group (one colour each)</Swatch>
            <Swatch className="border border-line-strong bg-raised">On its own</Swatch>
          </>
        }
        code={<CodePanel sources={kruskalSources} pseudocode={kruskalPseudocode} line={current ? current.line : -1} />}
      >
        {graph && trace && (
          <>
            <GraphPicture
              graph={graph}
              positions={input.positions}
              view={current?.view}
              label={`The graph: ${nodesText(graph)}. ${
                current ? `${current.taken} edges in the tree, weighing ${num(current.total)}.` : 'Nothing has happened yet.'
              }`}
            />
            <StepNote>
              {current ? current.note : 'Press play, or step forward. First the edges are sorted, then each one is taken or skipped in turn.'}
            </StepNote>
            {log && <StepLog trace={log} player={player} />}

            <Panel title="Edges, cheapest first" hint={current ? `${current.taken} of ${n - 1} taken` : undefined}>
              {current ? (
                <ol className="m-0 flex list-none flex-wrap items-start gap-x-2 gap-y-1.5 p-0">
                  {trace.sorted.map((edge, i) => {
                    const state = current.states[i];
                    const now = current.at === i;
                    return (
                      <EdgeChip
                        key={edge.id}
                        text={`${edge.from}–${edge.to} ${num(edge.weight)}`}
                        look={now ? (state === 'taken' ? 'taken' : 'reject') : chipLook[state]}
                        word={chipWord[state]}
                        tag={now ? <Tag>now</Tag> : undefined}
                      />
                    );
                  })}
                </ol>
              ) : (
                <Empty>The list appears once the edges are sorted.</Empty>
              )}
            </Panel>

            <Panel title="Union-find" hint="who is joined to whom">
              <UnionFind graph={graph} step={current} />
            </Panel>

            <CounterRow>
              <Counter label="Tree weight" value={current ? num(current.total) : '0'} />
              <Counter label="Edges in the tree" value={`${current?.taken ?? 0} of ${n - 1}`} />
              <Counter label="Edges looked at" value={current ? current.states.filter((state) => state === 'taken' || state === 'skipped').length : 0} />
              <Counter label="Groups" value={current ? graph.nodes.filter((node) => current.parent[node] === node).length : n} />
            </CounterRow>
          </>
        )}
      </StepCard>

      <HowItWorks
        steps={[
          'Sort all the edges from cheapest to dearest.',
          'Go down the list. Take an edge if its two ends are not joined yet. If they are, the edge would close a loop, so skip it.',
          'To answer "joined yet?" quickly, keep the nodes in groups with union-find. Every node points to a parent, and following the parents leads to a root that names the group. Two nodes are joined exactly when they reach the same root.',
          "Taking an edge joins two groups: point one root at the other. Pointing the smaller group's root at the bigger one keeps every path short, at most about log n links.",
          'Stop once the tree has n − 1 edges. If the edges run out first, the graph is in several parts and the result is a forest, one tree for each part.',
          "Sorting takes O(E log E) time and is the slowest part. Prim's algorithm reaches the same total weight by growing one tree outward instead.",
        ]}
      />
    </>
  );
}
