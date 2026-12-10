// Drawing pieces shared by the data structure views: a value in a box, a
// pointer tag, and a tree drawn from nodes and edges.

import type { ReactNode } from 'react';
import { cx } from '../components/ui';
import type { CellState } from './types';

// Written out in full so Tailwind can see the class names.
const boxClass: Record<CellState, string> = {
  idle: 'border-line-strong bg-raised text-ink',
  active: 'border-compare bg-compare/20 text-ink',
  new: 'border-done bg-done/20 text-ink',
  found: 'border-done bg-done text-on-signal',
  removed: 'border-swap border-dashed bg-swap/15 text-ink-2',
};

/** A value in a box. Pass no value for an empty slot. */
export function ValueBox({ value, state = 'idle', className }: { value?: number; state?: CellState; className?: string }) {
  return (
    <span
      className={cx(
        'flex h-11 min-w-11 items-center justify-center rounded-lg border px-2 font-mono text-base font-semibold tabular-nums transition-colors duration-200',
        value === undefined ? 'border-dashed border-line-strong text-muted' : boxClass[state],
        className,
      )}
    >
      {value ?? ''}
    </span>
  );
}

/** The name of a pointer (top, front, head, cur ...) shown next to what it points at. */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-sm bg-accent px-1.5 font-mono text-xs leading-5 font-semibold whitespace-nowrap text-on-accent">
      {children}
    </span>
  );
}

/** The frame every view sits in. */
export function Stage({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <div className="stage-grid min-w-0 rounded-xl border border-line px-4 py-6">
      {children}
      {caption && <p className="m-0 mt-4 text-center text-sm text-muted">{caption}</p>}
    </div>
  );
}

const fill: Record<CellState, string> = {
  idle: 'var(--raised)',
  active: 'var(--compare)',
  new: 'var(--done)',
  found: 'var(--done)',
  removed: 'var(--swap)',
};

export interface TreeNode {
  key: number;
  value: number;
  state: CellState;
  /** Column (0, 1, 2 ...) and level (0 = root). The drawing spaces them out. */
  column: number;
  level: number;
  /** Small text under the node, for example its array index. */
  sub?: string;
  /** Key of the parent, to draw the edge. */
  parent?: number;
}

const WIDTH = 640;
const LEVEL_HEIGHT = 72;
const RADIUS = 20;

/** Draws nodes and the edges to their parents. `columns` is how many columns the tree is wide. */
export function TreeSvg({ nodes, columns, label }: { nodes: TreeNode[]; columns: number; label: string }) {
  const levels = Math.max(0, ...nodes.map((node) => node.level));
  const height = RADIUS * 2 + 30 + levels * LEVEL_HEIGHT;
  const x = (node: TreeNode) => ((node.column + 0.5) * WIDTH) / columns;
  const y = (node: TreeNode) => RADIUS + 6 + node.level * LEVEL_HEIGHT;
  const byKey = new Map(nodes.map((node) => [node.key, node]));

  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} className="mx-auto block w-full max-w-3xl" role="img" aria-label={label}>
      {nodes.map((node) => {
        const parent = node.parent === undefined ? undefined : byKey.get(node.parent);
        if (!parent) return null;
        return (
          <line
            key={`edge-${node.key}`}
            x1={x(parent)}
            y1={y(parent)}
            x2={x(node)}
            y2={y(node)}
            stroke="var(--line-strong)"
            strokeWidth={1.5}
            strokeDasharray={node.state === 'removed' ? '4 4' : undefined}
          />
        );
      })}
      {nodes.map((node) => (
        <g key={`node-${node.key}`} opacity={node.state === 'removed' ? 0.6 : 1}>
          <circle
            cx={x(node)}
            cy={y(node)}
            r={RADIUS}
            fill={fill[node.state]}
            stroke="var(--line-strong)"
            strokeWidth={1.5}
            style={{ transition: 'fill 0.2s' }}
          />
          <text
            x={x(node)}
            y={y(node)}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="var(--font-mono)"
            fontSize={16}
            fontWeight={700}
            fill={node.state === 'idle' ? 'var(--ink)' : 'var(--on-signal)'}
          >
            {node.value}
          </text>
          {node.sub && (
            <text x={x(node)} y={y(node) + RADIUS + 14} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
              {node.sub}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
