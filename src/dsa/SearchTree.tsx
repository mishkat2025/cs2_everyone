// Binary search as a tree. The root is the middle of the whole array; its
// children are the middles of the left and right halves, and so on. A search
// walks one path down from the root, so the height of the tree is the most
// comparisons it can ever make.

import type { ArrayStep } from './types';

// Sizes in the drawing's own units. The picture is then scaled to fit its box.
const RADIUS = 20;
const LEVEL_HEIGHT = 72;
/** The least distance between two positions that are next to each other in the array. */
const SPACING = 28;
const MIN_WIDTH = 384;
/** Room round the edge, so a node at the side is not cut off. */
const PAD = RADIUS + 4;
/** The picture is never drawn smaller or larger than this many times its own size. */
const MIN_SCALE = 0.8;
const MAX_SCALE = 1.5;

interface TreeNode {
  /** Position in the array. */
  index: number;
  depth: number;
  parent?: number;
}

/** The middle of [low, high], then the middles of both halves, the same way the search picks them. */
function build(low: number, high: number, depth: number, parent: number | undefined, out: TreeNode[]) {
  if (low > high) return;
  const mid = Math.floor((low + high) / 2);
  out.push({ index: mid, depth, parent });
  build(low, mid - 1, depth + 1, mid, out);
  build(mid + 1, high, depth + 1, mid, out);
}

export function SearchTree({ step }: { step: ArrayStep }) {
  const n = step.array.length;
  if (n === 0) return null;
  const nodes: TreeNode[] = [];
  build(0, n - 1, 0, undefined, nodes);
  const depth = Math.max(...nodes.map((node) => node.depth));
  const inner = Math.max(MIN_WIDTH, n * SPACING);
  const width = inner + 2 * PAD;
  const height = 2 * PAD + depth * LEVEL_HEIGHT + 18;

  // Left to right the nodes are in the same order as the array, so a node sits over its own position.
  const x = (index: number) => PAD + ((index + 0.5) * inner) / n;
  const y = (level: number) => PAD + level * LEVEL_HEIGHT;
  // Positions outside the current range have been ruled out.
  const ruledOut = (index: number) => !!step.range && (index < step.range[0] || index > step.range[1]);

  return (
    <div className="stage-grid min-w-0 rounded-xl border border-line px-3 py-5">
      <div className="scroll-thin overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="mx-auto block w-full"
          style={{ minWidth: width * MIN_SCALE, maxWidth: width * MAX_SCALE }}
          role="img"
          aria-label="The middle positions binary search can visit, drawn as a tree"
        >
          {nodes.map((node) => {
            if (node.parent === undefined) return null;
            const faded = ruledOut(node.index) || ruledOut(node.parent);
            return (
              <line
                key={`edge-${node.index}`}
                x1={x(node.parent)}
                y1={y(node.depth - 1)}
                x2={x(node.index)}
                y2={y(node.depth)}
                stroke="var(--line-strong)"
                strokeWidth={2}
                opacity={faded ? 0.35 : 1}
              />
            );
          })}
          {nodes.map((node) => {
            const found = step.found === node.index;
            const comparing = step.compare.includes(node.index);
            const fill = found ? 'var(--done)' : comparing ? 'var(--compare)' : 'var(--raised)';
            return (
              <g key={`node-${node.index}`} opacity={ruledOut(node.index) ? 0.3 : 1} style={{ transition: 'opacity 0.2s' }}>
                <circle
                  cx={x(node.index)}
                  cy={y(node.depth)}
                  r={RADIUS}
                  fill={fill}
                  stroke="var(--line-strong)"
                  strokeWidth={2}
                  style={{ transition: 'fill 0.2s' }}
                />
                <text
                  x={x(node.index)}
                  y={y(node.depth)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontFamily="var(--font-mono)"
                  fontSize={17}
                  fontWeight={700}
                  fill={found || comparing ? 'var(--on-signal)' : 'var(--ink)'}
                >
                  {step.array[node.index]}
                </text>
                {/* The position in the array. The outline keeps a branch from running through the number. */}
                <text
                  x={x(node.index)}
                  y={y(node.depth) + RADIUS + 16}
                  textAnchor="middle"
                  fontFamily="var(--font-mono)"
                  fontSize={15}
                  fill="var(--muted)"
                  stroke="var(--sunken)"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                >
                  {node.index}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="m-0 mt-4 text-center text-sm text-muted">
        The same search as a tree: each node is a middle position, with its place in the array under it. Faded nodes have
        been ruled out.
      </p>
    </div>
  );
}
