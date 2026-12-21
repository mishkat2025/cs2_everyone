// The page for Prim's algorithm: the tree growing from one node in green,
// the edges waiting in the priority queue in blue, and the cheapest link to
// the tree under every node outside it.

import { useMemo } from 'react';
import { Counter, CounterRow, HowItWorks, PageHeader, Panel, StepNote, Swatch } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { num } from './graph';
import { GraphPicture } from './GraphPicture';
import { EdgeChip, Empty, GraphInputCard, StepCard, nodesText, useGraphInput } from './parts';
import { primPseudocode, runPrim, spanningRules as RULES, type PrimStep } from './prim';
import { primSources } from './primCode';
import { SPANNING_PRESETS as PRESETS } from './spanningPresets';
import { primTrace } from './trace';

export const PRIM_SUMMARY =
  'Grow a minimum spanning tree from one node: the cheapest set of edges that joins every node. Each step adds the cheapest edge leaving the tree.';

const NO_STEPS: PrimStep[] = [];

export function PrimPage() {
  const input = useGraphInput(PRESETS, RULES);
  const { graph, start } = input;
  const trace = useMemo(() => (graph && start ? runPrim(graph, start) : undefined), [graph, start]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (graph && start && trace ? primTrace(graph, start, trace) : undefined), [graph, start, trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const n = graph?.nodes.length ?? 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Spanning trees']}
        title="Prim's algorithm"
        summary={PRIM_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(E log E)' },
          { label: 'Best, average, worst', value: 'Same as time' },
          { label: 'Extra memory', value: 'O(E)' },
          { label: 'V, E', value: 'Nodes, edges' },
          { label: 'Grows', value: 'One tree' },
          { label: 'Edges in the tree', value: 'n − 1' },
          { label: 'Published', value: '1930, 1957' },
        ]}
      />

      <GraphInputCard input={input} presets={PRESETS} rules={RULES} withStart />

      <StepCard
        name="Prim's algorithm"
        ready={Boolean(graph && trace)}
        player={player}
        legend={
          <>
            <Swatch className="bg-compare">Just added</Swatch>
            <Swatch className="bg-done">In the tree</Swatch>
            <Swatch className="bg-plain">Edge in the queue, node linked to the tree</Swatch>
            <Swatch className="bg-swap">Skipped: closes a loop</Swatch>
            <Swatch className="border border-dashed border-line-strong bg-sunken">Old entry: both ends in the tree</Swatch>
            <Swatch className="border border-line-strong bg-raised">Not linked yet</Swatch>
          </>
        }
        code={<CodePanel sources={primSources} pseudocode={primPseudocode} line={current ? current.line : -1} />}
      >
        {graph && trace && start && (
          <>
            <GraphPicture
              graph={graph}
              positions={input.positions}
              view={current?.view}
              label={`The graph: ${nodesText(graph)}. ${
                current ? `In the tree: ${current.inTree.join(', ')}. Tree weight ${num(current.total)}.` : 'Nothing has happened yet.'
              }`}
            />
            <StepNote>
              {current
                ? current.note
                : `Press play, or step forward, to grow the tree from ${start}. Under each node outside the tree you will see its cheapest link to the tree.`}
            </StepNote>
            {log && <StepLog trace={log} player={player} />}

            <div className="@container">
              <div className="grid gap-4 @xl:grid-cols-2">
                <Panel title="Priority queue" hint="cheapest first">
                  {!current || current.queue.length === 0 ? (
                    <Empty>{current ? 'Empty' : 'Nothing in it yet'}</Empty>
                  ) : (
                    <ol className="m-0 flex list-none flex-wrap items-start gap-x-2 gap-y-1.5 p-0">
                      {current.queue.map((entry, i) => (
                        <EdgeChip
                          key={entry.edge}
                          text={`${entry.from}–${entry.to} ${num(entry.weight)}`}
                          look={entry.stale ? 'stale' : 'queued'}
                          word={entry.stale ? 'loop' : undefined}
                          // The first entry is the one that comes out next, even an old one that will be skipped.
                          tag={i === 0 ? <Tag>{entry.stale ? 'next, loop' : 'next'}</Tag> : undefined}
                        />
                      ))}
                    </ol>
                  )}
                </Panel>
                <Panel title="Tree so far" hint={current ? `weighs ${num(current.total)}` : undefined}>
                  {!current || current.treeEdges.length === 0 ? (
                    <Empty>{current ? `Only ${start}, no edges yet` : 'Empty'}</Empty>
                  ) : (
                    <ol className="m-0 flex list-none flex-wrap items-start gap-x-2 gap-y-1.5 p-0">
                      {current.links.map((link, k) => (
                        <EdgeChip key={`${link.from}-${link.to}`} text={`${link.from}–${link.to} ${num(link.weight)}`} look="taken" word={`${k + 1}`} />
                      ))}
                    </ol>
                  )}
                </Panel>
              </div>
            </div>

            <CounterRow>
              <Counter label="Tree weight" value={current ? num(current.total) : '0'} />
              <Counter label="Edges in the tree" value={`${current?.treeEdges.length ?? 0} of ${n - 1}`} />
              <Counter label="Taken from the queue" value={current?.taken ?? 0} />
              <Counter label="In the queue" value={current?.queue.length ?? 0} />
            </CounterRow>
          </>
        )}
      </StepCard>

      <HowItWorks
        steps={[
          'A spanning tree joins every node with no loops, using n − 1 edges. A minimum spanning tree is the one whose weights add up to the least: the cheapest way to wire every node together.',
          'Start the tree at any node. Put every edge from it into a priority queue, a list that always gives back its cheapest edge first.',
          "Take the cheapest edge out. If its far end is not in the tree yet, add that node and the edge, then queue the new node's edges to nodes outside the tree.",
          'If its far end has joined the tree since the edge was queued, the edge would close a loop, so skip it.',
          'Why is the cheapest edge leaving the tree always safe to take? Any spanning tree has to cross from the tree to the rest somewhere, and swapping that crossing for the cheapest one can never make the total higher.',
          "Prim grows one tree outward from the start. If part of the graph cannot be reached, that part is left out. Kruskal's algorithm, which joins the cheapest edges anywhere, builds a tree for every part.",
        ]}
      />
    </>
  );
}
