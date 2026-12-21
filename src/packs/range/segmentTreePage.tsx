// The segment tree page. Every node is drawn as a box exactly as wide as the
// stretch of the array it adds up, so the tree sits on the array like a
// staircase of sums. A query lights the nodes it uses, splits and skips; an
// update lights one path. The steps come from segmentTree.ts.

import { Counter, CounterRow } from '../../components/ui';
import { show, type CommandDef } from './input';
import { LabPage, type LabConfig } from './LabPage';
import { WideSvg, SvgTag, nodeFill, nodeInk, nodeStroke } from './parts';
import { MAX_SEG_VALUES, runSegmentTree, segPseudocode, type SegState } from './segmentTree';
import { segSources } from './segmentTreeCode';
import { segmentTrace } from './trace';

export const SEGMENT_SUMMARY =
  'A tree where every node stores the sum of one stretch of the array. Any range sum is a few stored nodes added together, and changing a value touches one path.';

// Sizes in the drawing's own units.
const COL = 96;
const PAD = 28;
const TOP = 16;
const LEVEL = 84;
const BOX = 56;
const GAP = 5;

export function SegmentView({ state }: { state: SegState }) {
  const n = state.values.length;
  const depth = Math.max(...state.nodes.map((node) => node.depth));
  const arrayY = TOP + (depth + 1) * LEVEL + 8;
  const width = 2 * PAD + n * COL;
  const height = arrayY + BOX + 84;
  const left = (l: number) => PAD + l * COL + GAP;
  const span = (l: number, r: number) => (r - l + 1) * COL - 2 * GAP;
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const label = `A segment tree over ${n} values: ${state.values.map(show).join(', ')}. The root stores ${
    byId.get(1)?.sum === undefined ? 'nothing yet' : show(byId.get(1)!.sum!)
  }.${state.query ? ` The query asks for the sum of positions ${state.query.l} to ${state.query.r}.` : ''}`;

  return (
    <div className="stage-grid rounded-xl border border-line px-3 py-5">
      <WideSvg width={width} height={height} label={label} grow={1.5}>
        {/* Edges from each parent's bottom to its children's tops. */}
        {state.nodes.map((node) => {
          const parent = byId.get(Math.floor(node.id / 2));
          if (node.id === 1 || !parent) return null;
          return (
            <line
              key={`edge-${node.id}`}
              x1={left(parent.l) + span(parent.l, parent.r) / 2}
              y1={TOP + parent.depth * LEVEL + BOX}
              x2={left(node.l) + span(node.l, node.r) / 2}
              y2={TOP + node.depth * LEVEL}
              stroke={node.tone === 'skip' || node.tone === 'idle' ? 'var(--line-strong)' : 'var(--compare)'}
              strokeWidth={node.tone === 'skip' || node.tone === 'idle' ? 1.5 : 3}
              strokeDasharray={node.tone === 'skip' ? '5 5' : undefined}
              style={{ transition: 'stroke 0.2s' }}
            />
          );
        })}
        {state.nodes.map((node) => {
          const x = left(node.l);
          const y = TOP + node.depth * LEVEL;
          const w = span(node.l, node.r);
          const empty = node.sum === undefined;
          return (
            <g key={`node-${node.id}`}>
              <rect
                x={x}
                y={y}
                width={w}
                height={BOX}
                rx={4}
                fill={empty ? 'var(--sunken)' : nodeFill[node.tone]}
                stroke={empty ? 'var(--line-strong)' : nodeStroke[node.tone]}
                strokeWidth={node.tone === 'path' ? 3.5 : 1.5}
                strokeDasharray={empty || node.tone === 'skip' ? '5 4' : undefined}
                style={{ transition: 'fill 0.2s, stroke 0.2s' }}
              />
              <text
                x={x + w / 2}
                y={y + 23}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontSize={20}
                fontWeight={700}
                fill={empty ? 'var(--muted)' : nodeInk[node.tone]}
              >
                {empty ? '?' : show(node.sum!)}
              </text>
              <text
                x={x + w / 2}
                y={y + 44}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontSize={14}
                fill={empty || node.tone === 'idle' || node.tone === 'path' || node.tone === 'skip' ? 'var(--muted)' : nodeInk[node.tone]}
              >
                {node.l === node.r ? `[${node.l}]` : `[${node.l}, ${node.r}]`}
              </text>
            </g>
          );
        })}

        {/* The array itself, under the tree. */}
        <text x={PAD} y={arrayY - 14} fontFamily="var(--font-sans)" fontSize={14} fill="var(--muted)">
          the array a
        </text>
        {state.values.map((value, i) => (
          <g key={`cell-${i}`}>
            <rect
              x={left(i)}
              y={arrayY}
              width={span(i, i)}
              height={BOX - 8}
              rx={4}
              fill={nodeFill[state.cells[i]]}
              stroke={nodeStroke[state.cells[i]]}
              strokeWidth={1.5}
              style={{ transition: 'fill 0.2s, stroke 0.2s' }}
            />
            <text
              x={left(i) + span(i, i) / 2}
              y={arrayY + (BOX - 8) / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="var(--font-mono)"
              fontSize={18}
              fontWeight={700}
              fill={nodeInk[state.cells[i]]}
            >
              {show(value)}
            </text>
            <text x={left(i) + span(i, i) / 2} y={arrayY + BOX + 8} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={14} fill="var(--muted)">
              {i}
            </text>
          </g>
        ))}

        {/* The range a query asks about, as a bracket under the positions. */}
        {state.query && (
          <g>
            <path
              d={`M ${left(state.query.l)} ${arrayY + BOX + 20} v 10 H ${left(state.query.r) + span(state.query.r, state.query.r)} v -10`}
              fill="none"
              stroke="var(--compare)"
              strokeWidth={3}
            />
            <SvgTag x={left(state.query.l) + (span(state.query.l, state.query.r)) / 2} y={arrayY + BOX + 48}>
              {`query ${state.query.l} to ${state.query.r}`}
            </SvgTag>
          </g>
        )}
        {state.changing !== undefined && (
          <SvgTag x={left(state.changing) + span(state.changing, state.changing) / 2} y={arrayY + BOX + 40}>
            i
          </SvgTag>
        )}
      </WideSvg>
      <p className="m-0 mt-3 text-sm text-muted">
        Each box spans the positions it adds up; the small text gives them. A dashed box is skipped, an outlined one was split into its two halves.
      </p>
    </div>
  );
}

function SegmentCounters({ state }: { state: SegState }) {
  const q = state.query;
  return (
    <CounterRow>
      <Counter label="Nodes in the tree" value={state.nodes.length} />
      <Counter label="Nodes looked at" value={state.visited} />
      {q && <Counter label="Total so far" value={show(state.total ?? 0)} />}
      {q && <Counter label="Values in the range" value={q.r - q.l + 1} />}
    </CounterRow>
  );
}

const commands: CommandDef[] = [
  {
    name: 'query',
    args: [
      { name: 'the first position', min: () => 0, max: (n) => n - 1 },
      { name: 'the last position', min: () => 0, max: (n) => n - 1 },
    ],
    check: ([l, r]) => (l > r ? 'the first position is after the last. Write the smaller one first.' : undefined),
  },
  {
    name: 'update',
    args: [
      { name: 'the position', min: () => 0, max: (n) => n - 1 },
      { name: 'the new value', min: () => -99, max: () => 99 },
    ],
  },
];

const config: LabConfig<SegState> = {
  name: 'Segment tree',
  group: 'Range queries',
  summary: SEGMENT_SUMMARY,
  stats: [
    { label: 'Build', value: 'O(n)' },
    { label: 'Range sum', value: 'O(log n)' },
    { label: 'Change a value', value: 'O(log n)' },
    { label: 'Memory', value: 'under 4n' },
  ],
  values: {
    label: 'Array',
    help: `Between 2 and ${MAX_SEG_VALUES} whole numbers from −99 to 99. Positions start at 0.`,
    min: -99,
    max: 99,
    minCount: 2,
    maxCount: MAX_SEG_VALUES,
    default: '5, 8, 6, 3, 2, 7, 2, 6',
  },
  commands,
  commandsHelp: 'query l r adds up positions l to r; update i v sets position i to v.',
  defaultCommands: 'query 2 6, update 3 10, query 2 6',
  buildLabel: 'build',
  presets: [
    { label: 'Query, update, query', values: '5, 8, 6, 3, 2, 7, 2, 6', commands: 'query 2 6, update 3 10, query 2 6' },
    { label: 'One node is enough', values: '5, 8, 6, 3, 2, 7, 2, 6', commands: 'query 0 3, query 4 7, query 0 7' },
    { label: 'Worst-shaped range', values: '1, 2, 3, 4, 5, 6, 7, 8', commands: 'query 1 6' },
    { label: 'Six values, uneven halves', values: '4, -2, 7, 1, -5, 3', commands: 'query 1 4, update 2 -7, query 0 2' },
    { label: 'A single position', values: '9, 4, 6, 1, 8', commands: 'query 3 3, update 3 5, query 3 4' },
  ],
  run: runSegmentTree,
  toTrace: segmentTrace,
  legend: [
    { className: 'bg-plain', label: 'Array value' },
    { className: 'bg-compare', label: 'Looking at' },
    { className: 'bg-done', label: 'Used whole' },
    { className: 'bg-swap', label: 'Just changed' },
  ],
  View: SegmentView,
  Extra: SegmentCounters,
  pseudocode: segPseudocode,
  sources: segSources,
  howItWorks: [
    'The root stands for the whole array. Each node is split at its middle: the left child covers the first half of its stretch and the right child the second half, down to nodes that cover a single position.',
    'Each node stores the sum of its stretch. The build fills the leaves from the array, then every parent adds its two children: n leaves and n − 1 parents, so O(n) work.',
    'A query starts at the root. A node outside the range adds nothing and is skipped. A node wholly inside adds its stored sum, without looking below it. A node that only partly overlaps asks both of its children.',
    'At most two nodes on each level are split, so a query looks at O(log n) nodes, however long the range is. Adding the values one by one would take up to n steps.',
    'An update changes one leaf, then walks back up and adds the two children again at each node on the way. Only one node per level changes, so it is O(log n) too.',
    'The same tree works for any way of combining two halves that is associative, such as the minimum, the maximum or the greatest common divisor, not only sums.',
  ],
};

export function SegmentTreePage() {
  return <LabPage config={config} />;
}
