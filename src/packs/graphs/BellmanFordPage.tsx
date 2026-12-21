// The page for Bellman-Ford: the graph with a distance under every node, the
// edge list in the fixed order it is gone through, and a table with one row
// of distances for every pass.

import { useMemo } from 'react';
import { Counter, CounterRow, HowItWorks, PageHeader, Panel, StepNote, Swatch, cx } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { bellmanFordPseudocode, bellmanFordRules as RULES, runBellmanFord, type ArcState, type BellmanFordStep } from './bellmanFord';
import { bellmanFordSources } from './bellmanFordCode';
import { num, type Arc, type Preset } from './graph';
import { GraphPicture } from './GraphPicture';
import { Empty, GraphInputCard, RouteList, StepCard, nodesText, useGraphInput } from './parts';
import { bellmanFordTrace } from './trace';

export const BELLMAN_FORD_SUMMARY =
  'Shortest routes from one node even when some weights are negative. It relaxes every edge n − 1 times, then once more to catch a negative cycle.';

/** The chain used by the lucky and unlucky presets: the same edges, listed in opposite orders. */
const CHAIN = { A: [70, 300], B: [200, 120], C: [330, 300], D: [460, 120], E: [590, 300], F: [710, 120] } satisfies Preset['positions'];

export const PRESETS: Preset[] = [
  {
    label: 'Negative edges',
    edges: 'B>C:5, B>D:8, B>E:-4, C>B:-2, D>C:-3, D>E:9, E>C:7, E>A:2, A>B:6, A>D:7',
    start: 'A',
    positions: { A: [80, 205], B: [310, 70], C: [600, 70], D: [310, 340], E: [600, 340] },
  },
  {
    label: 'Negative cycle',
    edges: 'A>B:4, A>E:5, B>C:-2, C>D:3, D>B:-3, E>D:2, D>F:1',
    start: 'A',
    positions: { A: [80, 200], B: [290, 75], C: [540, 75], D: [440, 300], E: [210, 330], F: [680, 320] },
  },
  { label: 'Lucky order', edges: 'A>B:3, B>C:-1, C>D:2, D>E:-2, E>F:4', start: 'A', positions: CHAIN },
  { label: 'Unlucky order', edges: 'E>F:4, D>E:-2, C>D:2, B>C:-1, A>B:3', start: 'A', positions: CHAIN },
];

const NO_STEPS: BellmanFordStep[] = [];

// Written out in full so Tailwind can see the class names.
const arcClass: Record<ArcState | 'now' | 'nowLowered', string> = {
  waiting: 'border-line-strong bg-raised text-ink-2',
  kept: 'border-line bg-sunken text-muted',
  blocked: 'border-dashed border-line-strong bg-sunken text-muted',
  lowered: 'border-swap bg-raised text-ink',
  now: 'border-compare bg-compare text-on-signal',
  nowLowered: 'border-swap bg-swap text-on-signal',
};

const arcWord: Record<ArcState, string> = {
  waiting: '',
  kept: 'no change',
  blocked: 'from ∞',
  lowered: 'lowered',
};

/** The edges in the order every pass goes through them, with what happened to each in this pass. */
function ArcList({ arcs, step }: { arcs: Arc[]; step?: BellmanFordStep }) {
  return (
    <ol className="m-0 flex list-none flex-wrap gap-x-2 gap-y-1.5 p-0">
      {arcs.map((arc, i) => {
        const state = step?.arcStates[i] ?? 'waiting';
        const now = step?.at === i;
        const look = now ? (state === 'lowered' ? 'nowLowered' : 'now') : state;
        return (
          <li key={i} className="flex flex-col items-center gap-0.5">
            <span className={cx('rounded-md border px-2 py-1 font-mono text-sm font-semibold whitespace-nowrap transition-colors duration-200', arcClass[look])}>
              {arc.from}→{arc.to} {num(arc.weight)}
            </span>
            <span className="h-4 text-xs leading-4 text-muted">{now ? 'now' : arcWord[state]}</span>
          </li>
        );
      })}
    </ol>
  );
}

type CellLook = 'plain' | 'changed' | 'now' | 'look' | 'final' | 'unbounded';

const cellClass: Record<CellLook, string> = {
  plain: 'border-line bg-raised text-ink',
  changed: 'border-swap bg-raised text-ink',
  now: 'border-swap bg-swap text-on-signal',
  look: 'border-compare bg-raised text-ink',
  final: 'border-done bg-key-soft text-ink',
  unbounded: 'border-danger bg-danger-soft text-ink',
};

/** One row of distances per pass. The row of the pass under way fills in as the pass goes. */
function PassTable({ nodes, arcs, step, finished }: { nodes: string[]; arcs: Arc[]; step: BellmanFordStep; finished: boolean }) {
  const lastRow = step.table.length - 1;
  // The node at the end of the edge being tried: its cell in the newest row is lit.
  const arcTo = step.at !== undefined ? arcs[step.at].to : undefined;
  const unbounded = step.cycle ? nodes.filter((node) => step.view.label?.[node] === '−∞') : [];
  const rows = step.table.map((row, r) => ({ ...row, live: r === lastRow && step.pass === r && !finished }));

  return (
    <div className="scroll-thin overflow-x-auto">
      <div className="grid min-w-max gap-1" style={{ gridTemplateColumns: `max-content repeat(${nodes.length}, minmax(3.25rem, 1fr))` }}>
        <span />
        {nodes.map((node) => (
          <span key={node} className="pb-0.5 text-center font-mono text-sm font-semibold text-ink-2">
            {node}
          </span>
        ))}
        {rows.map((row, r) => (
          <PassRowCells
            key={row.label}
            label={row.label}
            nodes={nodes}
            live={row.live}
            look={(node) => {
              if (r === lastRow && finished && !step.cycle && row.dist[node] < Infinity) return 'final';
              if (r === lastRow && arcTo === node) return step.view.ring?.[node] === 'changed' ? 'now' : 'look';
              return row.changed.includes(node) && r > 0 ? 'changed' : 'plain';
            }}
            value={(node) => num(row.dist[node])}
          />
        ))}
        {step.cycle && (
          <PassRowCells
            label="Answer"
            nodes={nodes}
            live={false}
            look={(node) => (unbounded.includes(node) ? 'unbounded' : step.dist[node] < Infinity ? 'final' : 'plain')}
            value={(node) => (unbounded.includes(node) ? '−∞' : num(step.dist[node]))}
          />
        )}
      </div>
    </div>
  );
}

function PassRowCells({
  label,
  nodes,
  live,
  look,
  value,
}: {
  label: string;
  nodes: string[];
  live: boolean;
  look: (node: string) => CellLook;
  value: (node: string) => string;
}) {
  return (
    <>
      <span className={cx('flex items-center pr-3 text-sm whitespace-nowrap', live ? 'font-semibold text-ink' : 'text-muted')}>{label}</span>
      {nodes.map((node) => (
        <span
          key={node}
          className={cx(
            'flex h-9 items-center justify-center rounded-md border font-mono text-sm font-semibold tabular-nums transition-colors duration-200',
            cellClass[look(node)],
          )}
        >
          {value(node)}
        </span>
      ))}
    </>
  );
}

export function BellmanFordPage() {
  const input = useGraphInput(PRESETS, RULES);
  const { graph, start } = input;
  const trace = useMemo(() => (graph && start ? runBellmanFord(graph, start) : undefined), [graph, start]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps as text, for the list under the step note.
  const log = useMemo(() => (graph && start && trace ? bellmanFordTrace(graph, start, trace) : undefined), [graph, start, trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const finished = steps.length > 0 && player.step === steps.length;
  const n = graph?.nodes.length ?? 0;
  const passText = !current || current.pass === 0 ? 'not started' : current.pass === n ? 'check' : `${current.pass} of ${n - 1}`;
  const tableRows = (steps.at(-1)?.table.length ?? 0) + (trace?.cycle ? 1 : 0);

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Shortest paths']}
        title="Bellman-Ford"
        summary={BELLMAN_FORD_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(V × E)' },
          { label: 'Best', value: 'O(V + E), early stop' },
          { label: 'Worst', value: 'O(V × E)' },
          { label: 'Extra memory', value: 'O(V)' },
          { label: 'V, E', value: 'Nodes, edges' },
          { label: 'Weights', value: 'Negative allowed' },
          { label: 'Detects', value: 'Negative cycles' },
          { label: 'Published', value: '1956, 1958' },
        ]}
      />

      <GraphInputCard input={input} presets={PRESETS} rules={RULES} withStart />

      <StepCard
        name="Bellman-Ford"
        ready={Boolean(graph && trace)}
        player={player}
        legend={
          <>
            <Swatch className="bg-compare">Edge being tried</Swatch>
            <Swatch className="bg-plain">Reached, best way so far</Swatch>
            <Swatch className="border-2 border-swap">Distance just lowered</Swatch>
            <Swatch className="bg-done">Final, shortest-path tree</Swatch>
            <Swatch className="bg-danger">Negative cycle, −∞</Swatch>
          </>
        }
        code={<CodePanel sources={bellmanFordSources} pseudocode={bellmanFordPseudocode} line={current ? current.line : -1} />}
      >
        {graph && trace && start && (
          <>
            <GraphPicture
              graph={graph}
              positions={input.positions}
              view={current?.view}
              label={`The graph: ${nodesText(graph)}. ${
                current ? `Distances: ${graph.nodes.map((node) => `${node} ${current.view.label?.[node] ?? '∞'}`).join(', ')}.` : 'Nothing has happened yet.'
              }`}
            />
            <StepNote error={finished && Boolean(trace.cycle)}>
              {current ? current.note : `Press play, or step forward. Every pass goes through the ${trace.arcs.length} edges below in the same order.`}
            </StepNote>
            {log && <StepLog trace={log} player={player} />}

            <Panel title="Edges, in the order every pass uses" hint={`pass ${passText}`}>
              <ArcList arcs={trace.arcs} step={current} />
            </Panel>

            <div className="@container">
              <div className="grid gap-4 @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <Panel title="Distances after each pass">
                  {/* Room for every row the run will add (a header, one row a pass, and the answer row after a negative cycle), so the page does not jump. */}
                  <div style={{ minHeight: `${1.75 + tableRows * 2.5}rem` }}>
                    {current ? <PassTable nodes={graph.nodes} arcs={trace.arcs} step={current} finished={finished} /> : <Empty>The table starts at the first step.</Empty>}
                  </div>
                </Panel>
                <Panel title={finished && !trace.cycle ? 'Shortest routes' : 'Best routes so far'} hint={`from ${start}`}>
                  {current && !(finished && trace.cycle) ? (
                    <RouteList nodes={graph.nodes} start={start} dist={current.dist} prev={current.prev} finished={() => finished} />
                  ) : (
                    <Empty>{current ? 'With a negative cycle there are no shortest routes to the red nodes.' : 'No routes yet'}</Empty>
                  )}
                </Panel>
              </div>
            </div>

            <CounterRow>
              <Counter label="Pass" value={passText} />
              <Counter label="Edges tried" value={current?.checked ?? 0} />
              <Counter label="Distances lowered" value={current?.lowered ?? 0} />
              <Counter label="Most edges tried" value={n * trace.arcs.length} />
            </CounterRow>
          </>
        )}
      </StepCard>

      <HowItWorks
        steps={[
          'Start with distance 0 at the start node and ∞ everywhere else.',
          'Go through every edge in a fixed order. For an edge u → v with weight w, if distance[u] + w is less than distance[v], lower distance[v] and remember u as the way in. This is called relaxing the edge.',
          'After pass 1, every shortest route made of one edge has been found; after pass 2, every one made of two edges, and so on. A shortest route never visits a node twice, so it has at most n − 1 edges, and n − 1 passes are enough.',
          'The order of the edges changes how soon the answer appears, never the answer itself. Try the lucky and the unlucky order: the same five edges give the final distances after one pass, or only after five.',
          'If a whole pass changes nothing, the next pass would not either, so the algorithm can stop early.',
          'After n − 1 passes nothing should change. If one more pass can still lower a distance, a cycle whose weights add up to less than zero can be reached, and going round it again and again makes a route as short as you like.',
        ]}
      />
    </>
  );
}
