// The page frame the graph topics share: the edge-list input with its
// presets, the "Step by step" card, and the small node boxes used in the
// queues, stacks and lists beside the picture.

import { useMemo, useState, type ReactNode } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { Card, ErrorNote, Legend, PresetButton, SelectField, SimLayout, TextField, cx } from '../../components/ui';
import type { Player } from '../../hooks/usePlayer';
import { MAX_EDGES, MAX_NODES, layoutFor, num, parseGraph, type Graph, type NodeFill, type Point, type Preset, type Rules } from './graph';

/** The state behind the input card: the text, the layout of the last preset, and the start node. */
export function useGraphInput(presets: Preset[], rules: Rules) {
  const [text, setText] = useState(presets[0].edges);
  const [layout, setLayout] = useState<Record<string, Point> | undefined>(presets[0].positions);
  const [start, setStart] = useState(presets[0].start ?? 'A');

  const parsed = useMemo(() => parseGraph(text, rules), [text, rules]);
  const graph = parsed.graph;
  const positions = useMemo(() => (graph ? layoutFor(graph.nodes, layout) : {}), [graph, layout]);
  // If the chosen start node is no longer in the graph, fall back to the first node.
  const from = graph ? (graph.nodes.includes(start) ? start : graph.nodes[0]) : undefined;

  return {
    text,
    setText,
    graph,
    error: parsed.error,
    positions,
    start: from,
    setStart,
    choose: (preset: Preset) => {
      setText(preset.edges);
      setLayout(preset.positions);
      if (preset.start) setStart(preset.start);
    },
  };
}

export type GraphInput = ReturnType<typeof useGraphInput>;

/** How to write an edge on this page, for the hint under the text box. */
function hintFor(rules: Rules): string {
  const maxNodes = rules.maxNodes ?? MAX_NODES;
  const maxEdges = rules.maxEdges ?? MAX_EDGES;
  const weight = rules.weighted ? `:4` : '';
  const shape =
    rules.kinds === 'directed'
      ? `Write each arrow as "A>B${weight}".`
      : rules.kinds === 'undirected'
        ? `Write each edge as "A-B${weight}".`
        : `Write "A-B${weight}" for an edge that goes both ways and "A>B${weight}" for a one-way edge.`;
  const weights = rules.weighted
    ? ` Weights are whole numbers from ${rules.minWeight < 0 ? '−' : ''}${Math.abs(rules.minWeight)} to 99${rules.refuseNegativeUndirected ? ', and a negative weight needs a one-way edge' : ''}.`
    : '';
  return `${shape}${weights} Up to ${maxNodes} nodes (letters) and ${maxEdges} edges.`;
}

/** The input card: the edge list, the start node (on pages that have one) and the presets. */
export function GraphInputCard({
  input,
  presets,
  rules,
  withStart,
  title = 'Graph',
  extra,
}: {
  input: GraphInput;
  presets: Preset[];
  rules: Rules;
  withStart?: boolean;
  title?: string;
  /** More notes under the error, for example why a preset behaves as it does. */
  extra?: ReactNode;
}) {
  const nodes = input.graph?.nodes ?? [];
  return (
    <Card title={title}>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
        <TextField label="Edges" value={input.text} onChange={input.setText} className="flex-1 basis-80" help={hintFor(rules)} />
        {withStart && (
          <SelectField
            label="Start at"
            value={input.start ?? ''}
            onChange={input.setStart}
            options={nodes.map((node) => ({ id: node, label: node }))}
          />
        )}
        <div className="min-w-0 basis-full 2xl:basis-auto">
          <span className="mb-1.5 block text-sm font-medium text-ink">Try a graph</span>
          <div className="flex flex-wrap gap-2 2xl:min-h-10 2xl:items-center">
            {presets.map((preset) => (
              <PresetButton key={preset.label} onClick={() => input.choose(preset)}>
                {preset.label}
              </PresetButton>
            ))}
          </div>
        </div>
      </div>
      {input.error && <ErrorNote>{input.error}</ErrorNote>}
      {extra}
    </Card>
  );
}

/** The "Step by step" card: the colour key, the player, then the picture beside the code. */
export function StepCard({
  legend,
  player,
  code,
  ready,
  name,
  children,
}: {
  legend: ReactNode;
  player: Player;
  code?: ReactNode;
  /** False while the input has an error: the card then says so instead. */
  ready: boolean;
  /** The topic's name, for the label of the simulation's region: "<name>, step by step". */
  name: string;
  children: ReactNode;
}) {
  return (
    <Card title="Step by step" action={<Legend>{legend}</Legend>}>
      {ready ? (
        <div role="region" aria-label={`${name}, step by step`} className="flex flex-col gap-5">
          <PlayerControls player={player} />
          <SimLayout code={code}>{children}</SimLayout>
        </div>
      ) : (
        <p className="m-0 text-base text-ink-2">Fix the edges above to see the steps.</p>
      )}
    </Card>
  );
}

// Written out in full so Tailwind can see the class names.
const boxFill: Record<NodeFill | 'stale', string> = {
  idle: 'border-line-strong bg-raised text-ink',
  wait: 'border-plain bg-plain text-on-signal',
  current: 'border-compare bg-compare text-on-signal',
  done: 'border-done bg-done text-on-signal',
  danger: 'border-danger bg-danger text-on-signal',
  k: 'border-violet bg-violet text-on-signal',
  group0: 'border-violet bg-violet text-on-signal',
  group1: 'border-cyan bg-cyan text-on-signal',
  group2: 'border-cipher bg-cipher text-on-signal',
  group3: 'border-plain bg-plain text-on-signal',
  stale: 'border-dashed border-line-strong bg-sunken text-muted',
};

/** A node letter in a square, filled with the colour it has in the picture. */
export function NodeBox({ children, fill = 'idle', wide }: { children: ReactNode; fill?: NodeFill | 'stale'; wide?: boolean }) {
  return (
    <span
      className={cx(
        'flex h-10 items-center justify-center rounded-md border font-mono text-base font-semibold whitespace-nowrap tabular-nums transition-colors duration-200',
        wide ? 'min-w-10 px-2' : 'w-10',
        boxFill[fill],
      )}
    >
      {children}
    </span>
  );
}

/**
 * The best route known to each node, found by following the remembered
 * links back to the start. Used by the single-start shortest-path pages.
 */
export function RouteList({
  nodes,
  start,
  dist,
  prev,
  finished,
}: {
  nodes: string[];
  start: string;
  dist: Record<string, number>;
  prev: Record<string, string | undefined>;
  /** Nodes whose route is final, drawn in green. */
  finished: (node: string) => boolean;
}) {
  return (
    <ul className="m-0 grid list-none gap-1.5 p-0">
      {nodes
        .filter((node) => node !== start)
        .map((node) => {
          const route: string[] = [node];
          // Follow the links back. The length check stops a loop, which a negative cycle can make.
          while (route[0] !== start && prev[route[0]] !== undefined && route.length <= nodes.length) route.unshift(prev[route[0]]!);
          const known = route[0] === start && dist[node] < Infinity;
          return (
            <li key={node} className="flex min-w-0 items-center gap-3">
              <NodeBox fill={known ? (finished(node) ? 'done' : 'wait') : 'idle'}>{node}</NodeBox>
              <span className="min-w-0 font-mono text-sm text-ink-2">
                {known ? (
                  <>
                    {route.join(' → ')} <span className="text-muted">costs</span> <span className="font-semibold text-ink">{num(dist[node])}</span>
                  </>
                ) : (
                  <span className="text-muted">no route yet</span>
                )}
              </span>
            </li>
          );
        })}
    </ul>
  );
}

/** How an edge looks in a list beside the picture. */
export type ChipLook = 'waiting' | 'queued' | 'now' | 'taken' | 'reject' | 'stale' | 'unused';

const chipClass: Record<ChipLook, string> = {
  waiting: 'border-line-strong bg-raised text-ink-2',
  queued: 'border-plain bg-plain-soft text-ink',
  now: 'border-compare bg-compare text-on-signal',
  taken: 'border-done bg-done text-on-signal',
  reject: 'border-swap bg-swap text-on-signal',
  stale: 'border-dashed border-line-strong bg-sunken text-muted',
  unused: 'border-line bg-sunken text-muted',
};

/** An edge in a list, such as "A–B 4", with a word under it so its state does not rest on colour alone. */
export function EdgeChip({ text, look, word, tag }: { text: string; look: ChipLook; word?: string; tag?: ReactNode }) {
  return (
    <li className="flex flex-col items-center gap-0.5">
      <span className={cx('rounded-md border px-2 py-1 font-mono text-sm font-semibold whitespace-nowrap transition-colors duration-200', chipClass[look])}>
        {text}
      </span>
      <span className="flex h-5 items-center text-xs text-muted">{tag ?? word}</span>
    </li>
  );
}

/** What a panel says when it has nothing in it. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 py-1 text-sm text-muted">{children}</p>;
}

/** The text shown in place of a picture when there is no graph to draw. */
export function nodesText(graph: Graph): string {
  return `${graph.nodes.length} nodes joined by ${graph.edges.length} edges`;
}
