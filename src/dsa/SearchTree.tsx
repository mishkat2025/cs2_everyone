// Binary search as a tree. The root is the middle of the whole array; its
// children are the middles of the left and right halves, and so on. A search
// walks one path down from the root, so the height of the tree is the most
// comparisons it can ever make.

import type { ArrayStep } from './types';

const WIDTH = 640;
const LEVEL_HEIGHT = 62;
const RADIUS = 17;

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
  const height = RADIUS * 2 + 26 + depth * LEVEL_HEIGHT;

  // A node sits above its position in the array, so the tree lines up with the bars.
  const x = (index: number) => ((index + 0.5) * WIDTH) / n;
  const y = (level: number) => RADIUS + 6 + level * LEVEL_HEIGHT;
  // Positions outside the current range have been ruled out.
  const ruledOut = (index: number) => !!step.range && (index < step.range[0] || index > step.range[1]);

  return (
    <div className="rounded-xl border border-line bg-sunken px-3 py-4">
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        className="mx-auto block w-full max-w-2xl"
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
              strokeWidth={1.5}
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
                strokeWidth={1.5}
                style={{ transition: 'fill 0.2s' }}
              />
              <text
                x={x(node.index)}
                y={y(node.depth)}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontSize={13}
                fontWeight={700}
                fill={found || comparing ? '#101216' : 'var(--ink)'}
              >
                {step.array[node.index]}
              </text>
              <text
                x={x(node.index)}
                y={y(node.depth) + RADIUS + 11}
                textAnchor="middle"
                fontFamily="var(--font-mono)"
                fontSize={10}
                fill="var(--muted)"
              >
                {node.index}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="m-0 mt-2 text-center text-xs text-muted">
        The same search as a tree: each node is a middle position. Faded nodes have been ruled out.
      </p>
    </div>
  );
}
