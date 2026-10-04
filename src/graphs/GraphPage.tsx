// The page for one graph algorithm: the graph to walk, the animated picture
// with its queue or stack, a description of each step, and the code.

import { useMemo, useState, type ReactNode } from 'react';
import { PlayerControls } from '../components/PlayerControls';
import { Card, ErrorNote, PageHeader, PresetButton, cx } from '../components/ui';
import { CodePanel } from '../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../hooks/usePlayer';
import { Tag } from '../structures/parts';
import { MAX_EDGES, MAX_NODES, parseGraph, type GraphStep, type Traversal } from './traversals';

const WIDTH = 640;
const HEIGHT = 320;
const RADIUS = 20;

type Point = [x: number, y: number];

/** Ready-made graphs, with a hand-placed position for every node. */
const PRESETS: { label: string; edges: string; positions: Record<string, Point> }[] = [
  {
    label: 'Branching',
    edges: 'A-B, A-C, B-D, B-E, C-F, E-F, F-G',
    positions: { A: [320, 45], B: [190, 130], C: [450, 130], D: [100, 235], E: [270, 235], F: [420, 235], G: [540, 290] },
  },
  {
    label: 'Grid with cycles',
    edges: 'A-B, B-C, A-D, B-E, C-F, D-E, E-F, D-G, E-H, G-H',
    positions: { A: [170, 50], B: [320, 50], C: [470, 50], D: [170, 160], E: [320, 160], F: [470, 160], G: [170, 270], H: [320, 270] },
  },
  {
    label: 'Two separate parts',
    edges: 'A-B, B-C, A-C, C-D, E-F, F-G',
    positions: { A: [120, 80], B: [260, 60], C: [200, 190], D: [300, 270], E: [440, 80], F: [530, 180], G: [430, 260] },
  },
];

/** Custom graphs have no hand-placed positions, so their nodes go round a circle. */
function circle(nodes: string[]): Record<string, Point> {
  const positions: Record<string, Point> = {};
  nodes.forEach((node, i) => {
    const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
    positions[node] = [WIDTH / 2 + 190 * Math.cos(angle), HEIGHT / 2 + 115 * Math.sin(angle)];
  });
  return positions;
}

const sameEdge = (a: [string, string], b: [string, string]) => (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);

export function GraphPage({ traversal }: { traversal: Traversal }) {
  const [text, setText] = useState(PRESETS[0].edges);
  const [start, setStart] = useState('A');

  const parsed = useMemo(() => parseGraph(text), [text]);
  const nodes = useMemo(() => (parsed.graph ? Object.keys(parsed.graph) : []), [parsed.graph]);
  // If the chosen start node is no longer in the graph, fall back to the first node.
  const from = nodes.includes(start) ? start : nodes[0];

  const steps = useMemo(() => (parsed.graph && from ? traversal.run(parsed.graph, from) : []), [traversal, parsed.graph, from]);
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const shown: GraphStep = current ?? { line: -1, note: '', order: [], frontier: [], tree: [] };
  const positions = PRESETS.find((preset) => preset.edges === text)?.positions ?? circle(nodes);
  const isQueue = traversal.frontier === 'queue';

  return (
    <>
      <PageHeader tags={['Algorithms', 'Graphs']} title={traversal.name} summary={traversal.summary} stats={traversal.stats} />

      <Card title="Graph and start node">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <label className="min-w-0 flex-1 basis-72">
            <span className="mb-1.5 block text-sm font-medium text-ink">Edges</span>
            <input
              type="text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              spellCheck={false}
              autoComplete="off"
              className="h-10 w-full min-w-0 rounded-lg border border-line-strong bg-sunken px-3 font-mono text-sm text-ink"
            />
            <span className="mt-1.5 block text-xs text-muted">
              Pairs of letters joined by a dash, separated by commas. Up to {MAX_NODES} nodes and {MAX_EDGES} edges.
            </span>
          </label>
          <label>
            <span className="mb-1.5 block text-sm font-medium text-ink">Start at</span>
            <select
              value={from ?? ''}
              onChange={(event) => setStart(event.target.value)}
              className="h-10 rounded-lg border border-line-strong bg-sunken px-3 font-mono text-sm text-ink"
            >
              {nodes.map((node) => (
                <option key={node} value={node}>
                  {node}
                </option>
              ))}
            </select>
          </label>
          <div className="min-w-0 basis-full xl:basis-auto">
            <span className="mb-1.5 block text-sm font-medium text-ink">Try a graph</span>
            <div className="flex flex-wrap gap-2 xl:h-10 xl:items-center">
              {PRESETS.map((preset) => (
                <PresetButton key={preset.label} onClick={() => setText(preset.edges)}>
                  {preset.label}
                </PresetButton>
              ))}
            </div>
          </div>
        </div>
        {parsed.error && <ErrorNote>{parsed.error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Swatch className="bg-compare">Working on</Swatch>
            <Swatch className="bg-plain">{isQueue ? 'In the queue' : 'On the stack'}</Swatch>
            <Swatch className="bg-done">Visited</Swatch>
          </div>
        }
      >
        {parsed.graph && parsed.edges && steps.length > 0 ? (
          <div className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
              <div className="flex min-w-0 flex-col gap-4">
                <div className="rounded-xl border border-line bg-sunken px-3 py-3">
                  <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mx-auto block w-full max-w-2xl" role="img" aria-label="The graph">
                    {parsed.edges.map((edge) => {
                      const [a, b] = [positions[edge[0]], positions[edge[1]]];
                      const looking = shown.edge && sameEdge(shown.edge, edge);
                      const used = shown.tree.some((treeEdge) => sameEdge(treeEdge, edge));
                      return (
                        <line
                          key={edge.join('-')}
                          x1={a[0]}
                          y1={a[1]}
                          x2={b[0]}
                          y2={b[1]}
                          stroke={looking ? 'var(--compare)' : used ? 'var(--done)' : 'var(--line-strong)'}
                          strokeWidth={looking || used ? 3 : 1.5}
                          strokeLinecap="round"
                          style={{ transition: 'stroke 0.2s' }}
                        />
                      );
                    })}
                    {nodes.map((node) => {
                      const [x, y] = positions[node];
                      const working = shown.current === node;
                      const visited = shown.order.includes(node);
                      const waiting = shown.frontier.includes(node);
                      const fill = working ? 'var(--compare)' : visited ? 'var(--done)' : waiting ? 'var(--plain)' : 'var(--raised)';
                      const plain = !working && !visited && !waiting;
                      return (
                        <g key={node}>
                          <circle cx={x} cy={y} r={RADIUS} fill={fill} stroke="var(--line-strong)" strokeWidth={1.5} style={{ transition: 'fill 0.2s' }} />
                          <text
                            x={x}
                            y={y}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fontFamily="var(--font-mono)"
                            fontSize={15}
                            fontWeight={700}
                            fill={plain ? 'var(--ink)' : '#101216'}
                          >
                            {node}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Holder title={isQueue ? 'Queue' : 'Stack'} hint={isQueue ? 'first in, first out' : 'last in, first out'}>
                    {shown.frontier.length === 0 ? (
                      <p className="m-0 py-1 text-sm text-muted">Empty</p>
                    ) : isQueue ? (
                      <div className="flex flex-wrap items-start gap-1.5">
                        {shown.frontier.map((node, i) => (
                          <div key={i} className="flex flex-col items-center gap-1">
                            <NodeBox>{node}</NodeBox>
                            <span className="flex h-5 items-center">
                              {i === 0 ? <Tag>front</Tag> : i === shown.frontier.length - 1 ? <Tag>back</Tag> : null}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      // The top of the stack is drawn at the top.
                      <div className="flex flex-col-reverse gap-1.5">
                        {shown.frontier.map((node, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <NodeBox>{node}</NodeBox>
                            {i === shown.frontier.length - 1 && <Tag>top</Tag>}
                          </div>
                        ))}
                      </div>
                    )}
                  </Holder>
                  <Holder title="Visited order" hint={`${shown.order.length} of ${nodes.length} nodes`}>
                    {shown.order.length === 0 ? (
                      <p className="m-0 py-1 text-sm text-muted">Nothing visited yet</p>
                    ) : (
                      <p className="m-0 font-mono text-base font-semibold tracking-wide text-ink">{shown.order.join(' → ')}</p>
                    )}
                  </Holder>
                </div>

                <p aria-live="polite" className="m-0 min-h-12 rounded-xl border-l-4 border-accent-ink bg-accent-soft px-4 py-3 text-sm leading-relaxed text-ink">
                  {current ? current.note : 'Press play, or step forward, to watch the search spread through the graph.'}
                </p>
              </div>

              <CodePanel sources={traversal.sources} pseudocode={traversal.pseudocode} line={shown.line} />
            </div>
          </div>
        ) : (
          <p className="m-0 text-sm text-ink-2">Fix the edges above to see the steps.</p>
        )}
      </Card>

      <Card title="How it works">
        <ol className="m-0 max-w-3xl list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-2 marker:font-semibold marker:text-accent-ink">
          {traversal.howItWorks.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </Card>
    </>
  );
}

function Holder({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-sunken px-4 py-3">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="m-0 text-[11px] font-semibold tracking-wider text-muted uppercase">{title}</h3>
        <span className="text-xs text-muted">{hint}</span>
      </div>
      {children}
    </div>
  );
}

function NodeBox({ children }: { children: string }) {
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-plain bg-plain-soft font-mono text-sm font-semibold text-ink">
      {children}
    </span>
  );
}

function Swatch({ className, children }: { className: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
      <span className={cx('h-2.5 w-2.5 rounded-sm', className)} />
      {children}
    </span>
  );
}
