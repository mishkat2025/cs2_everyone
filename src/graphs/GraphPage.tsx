// The page for one graph algorithm: the graph to walk, the animated picture
// with its queue or stack, a description of each step, and the code.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../components/PlayerControls';
import { StepLog } from '../components/StepLog';
import {
  Card,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  Panel,
  PresetButton,
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../components/ui';
import { CodePanel } from '../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../hooks/usePlayer';
import { Tag } from '../structures/parts';
import { graphTrace } from './trace';
import { MAX_EDGES, MAX_NODES, parseGraph, type GraphStep, type Traversal } from './traversals';

// Sizes in the drawing's own units. The picture is then scaled to fill its box.
const WIDTH = 640;
const HEIGHT = 320;
const RADIUS = 27;

type Point = [x: number, y: number];

/** Ready-made graphs, with a hand-placed position for every node. */
const PRESETS: { label: string; edges: string; positions: Record<string, Point> }[] = [
  {
    label: 'Branching',
    edges: 'A-B, A-C, B-D, B-E, C-F, E-F, F-G',
    positions: { A: [320, 45], B: [190, 130], C: [450, 130], D: [100, 235], E: [270, 235], F: [420, 235], G: [540, 285] },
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

/** Custom graphs have no hand-placed positions, so their nodes go round an oval. */
function circle(nodes: string[]): Record<string, Point> {
  const positions: Record<string, Point> = {};
  nodes.forEach((node, i) => {
    const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
    positions[node] = [WIDTH / 2 + 230 * Math.cos(angle), HEIGHT / 2 + 125 * Math.sin(angle)];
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
  // The same steps as text, for the list under the step note.
  const log = useMemo(
    () => (parsed.graph && from && steps.length > 0 ? graphTrace(traversal, parsed.graph, from, steps) : undefined),
    [traversal, parsed.graph, from, steps],
  );

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const shown: GraphStep = current ?? { line: -1, note: '', order: [], frontier: [], tree: [] };
  const positions = PRESETS.find((preset) => preset.edges === text)?.positions ?? circle(nodes);
  const isQueue = traversal.frontier === 'queue';

  return (
    <>
      <PageHeader tags={['Algorithms', 'Graphs']} title={traversal.name} summary={traversal.summary} stats={traversal.stats} />

      <Card title="Graph and start node">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Edges"
            value={text}
            onChange={setText}
            className="flex-1 basis-72"
            help={`Pairs of letters joined by a dash, separated by commas. Up to ${MAX_NODES} nodes and ${MAX_EDGES} edges.`}
          />
          <SelectField label="Start at" value={from ?? ''} onChange={setStart} options={nodes.map((node) => ({ id: node, label: node }))} />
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
          <Legend>
            <Swatch className="bg-compare">Working on</Swatch>
            <Swatch className="bg-plain">{isQueue ? 'In the queue' : 'On the stack'}</Swatch>
            <Swatch className="bg-done">Visited</Swatch>
          </Legend>
        }
      >
        {parsed.graph && parsed.edges && steps.length > 0 ? (
          <div role="region" aria-label={`${traversal.name}, step by step`} className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout code={<CodePanel sources={traversal.sources} pseudocode={traversal.pseudocode} line={shown.line} />}>
              {/* The graph fills the board. On a narrow screen it keeps a least width and the board scrolls. */}
              <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line px-3 py-4">
                <svg
                  viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                  className="mx-auto block w-full max-w-4xl min-w-80"
                  role="img"
                  aria-label={`The graph: ${nodes.length} nodes joined by ${parsed.edges.length} edges`}
                >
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
                        strokeWidth={looking || used ? 5 : 2}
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
                        <circle cx={x} cy={y} r={RADIUS} fill={fill} stroke="var(--line-strong)" strokeWidth={2} style={{ transition: 'fill 0.2s' }} />
                        <text
                          x={x}
                          y={y}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontFamily="var(--font-mono)"
                          fontSize={22}
                          fontWeight={700}
                          fill={plain ? 'var(--ink)' : 'var(--on-signal)'}
                        >
                          {node}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <StepNote>{current ? current.note : 'Press play, or step forward, to watch the search spread through the graph.'}</StepNote>
              {log && <StepLog trace={log} player={player} />}

              {/*
                Under the note, because these grow and shrink and nothing below them has to move.
                A container, so the two boxes sit side by side when this column is wide enough (the @lg class).
              */}
              <div className="@container">
                <div className="grid gap-4 @lg:grid-cols-2">
                  <Panel title={isQueue ? 'Queue' : 'Stack'} hint={isQueue ? 'first in, first out' : 'last in, first out'}>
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
                  </Panel>
                  <Panel title="Visited order" hint={`${shown.order.length} of ${nodes.length} nodes`}>
                    {shown.order.length === 0 ? (
                      <p className="m-0 py-1 text-sm text-muted">Nothing visited yet</p>
                    ) : (
                      <ol className="m-0 flex list-none flex-wrap items-start gap-1.5 p-0">
                        {shown.order.map((node, i) => (
                          <li key={node} className="flex flex-col items-center gap-1">
                            <NodeBox visited>{node}</NodeBox>
                            {/* First, second, third ... to be visited. */}
                            <span className="flex h-5 items-center font-mono text-sm text-muted tabular-nums">{i + 1}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </Panel>
                </div>
              </div>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the edges above to see the steps.</p>
        )}
      </Card>

      <HowItWorks steps={traversal.howItWorks} />
    </>
  );
}

/** A node in the queue, the stack or the visited list, filled with the same colour it has in the graph. */
function NodeBox({ children, visited }: { children: string; visited?: boolean }) {
  return (
    <span
      className={cx(
        'flex h-11 w-11 items-center justify-center rounded-md border font-mono text-lg font-semibold text-on-signal',
        visited ? 'border-done bg-done' : 'border-plain bg-plain',
      )}
    >
      {children}
    </span>
  );
}
