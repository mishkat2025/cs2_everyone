// Drawing pieces shared by this pack's pictures: a binary tree whose nodes
// glide to their new places when the tree is rotated, a pointer tag drawn in
// SVG, and the box that lets a wide picture scroll sideways instead of
// shrinking until it cannot be read.

import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import type { Mark, PicNode, TreePicture } from './logic/tree';

/** How long a node takes to glide to its new place, in seconds. */
export const GLIDE = { duration: 0.4, ease: 'easeInOut' } as const;

/** A drawing `width` units wide, shown at roughly one pixel per unit: never much smaller (it scrolls instead) or much larger. */
export function WideSvg({ width, height, label, children }: { width: number; height: number; label: string; children: ReactNode }) {
  return (
    <div className="scroll-thin overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto block w-full"
        style={{ minWidth: width * 0.85, maxWidth: width * 1.6 }}
        role="img"
        aria-label={label}
      >
        {children}
      </svg>
    </div>
  );
}

/** The name of a pointer (cur, z, p ...) in a small accent box. `anchor` says which side of x the box sits on. */
export function SvgTag({ x, y, anchor = 'middle', children }: { x: number; y: number; anchor?: 'start' | 'middle' | 'end'; children: string }) {
  const size = 14;
  const width = children.length * size * 0.62 + 10;
  const height = size + 6;
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return (
    <g>
      <rect x={left} y={y - height / 2} width={width} height={height} rx={2} fill="var(--accent)" />
      <text
        x={left + width / 2}
        y={y}
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="var(--font-mono)"
        fontSize={size}
        fontWeight={700}
        fill="var(--on-accent)"
      >
        {children}
      </text>
    </g>
  );
}

// Sizes in the drawing's own units.
const COL = 56;
const LEVEL = 90;
const R = 21;
const PAD_X = 44;
const TOP = R + 30;

/** Where each node goes: its column is its place in sorted order, its row its depth. */
export function placeNodes(picture: TreePicture) {
  const byId = new Map(picture.nodes.map((node) => [node.id, node]));
  const places = new Map<number, { x: number; y: number; side: 'left' | 'right' | 'root'; parent?: number }>();
  // A small tree sits in the middle of the room kept for the biggest one.
  const shift = (picture.columns - picture.nodes.length) / 2;
  let column = 0;
  const walk = (id: number | undefined, level: number, side: 'left' | 'right' | 'root', parent?: number) => {
    const node = id === undefined ? undefined : byId.get(id);
    if (!node) return;
    walk(node.left, level + 1, 'left', node.id);
    places.set(node.id, { x: PAD_X + (column + shift + 0.5) * COL, y: TOP + level * LEVEL, side, parent });
    column++;
    walk(node.right, level + 1, 'right', node.id);
  };
  walk(picture.root, 0, 'root');
  return places;
}

// Written out in full: the fill of a plain (uncoloured) node in each state.
const markFill: Record<Mark, string> = {
  active: 'var(--compare)',
  new: 'var(--done)',
  found: 'var(--done)',
  removed: 'var(--swap)',
};
const ringStroke: Record<Mark, string> = {
  active: 'var(--compare)',
  new: 'var(--done)',
  found: 'var(--done)',
  removed: 'var(--swap)',
};

/** The circle, value and small text of one node, drawn around (0, 0). */
function NodeShape({ node }: { node: PicNode }) {
  let fill = node.mark ? markFill[node.mark] : 'var(--raised)';
  let stroke = 'var(--line-strong)';
  let strokeWidth = 1.5;
  let ink = node.mark ? 'var(--on-signal)' : 'var(--ink)';
  // A red-black node keeps its own colour; what the step is doing to it is shown by a ring round it.
  if (node.colour === 'red') {
    fill = 'var(--danger)';
    stroke = 'var(--danger)';
    ink = 'var(--on-signal)';
  } else if (node.colour === 'black') {
    fill = 'var(--raised)';
    stroke = 'var(--ink)';
    strokeWidth = 2.5;
    ink = 'var(--ink)';
  }
  const subWidth = (node.sub?.length ?? 0) * 8.7 + 10;
  return (
    <>
      {node.colour && node.mark && (
        <circle r={R + 6} fill="none" stroke={ringStroke[node.mark]} strokeWidth={3.5} style={{ transition: 'stroke 0.2s' }} />
      )}
      <circle
        r={R}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={node.mark === 'removed' ? '5 4' : undefined}
        style={{ transition: 'fill 0.2s, stroke 0.2s' }}
      />
      <text textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={18} fontWeight={700} fill={ink}>
        {node.value}
      </text>
      {node.sub && node.alert && <rect x={-subWidth / 2} y={R + 6} width={subWidth} height={20} rx={2} fill="var(--danger)" />}
      {node.sub && (
        // The outline keeps an edge from running through the text.
        <text
          y={R + 16}
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily="var(--font-mono)"
          fontSize={14.5}
          fontWeight={node.alert ? 700 : 400}
          fill={node.alert ? 'var(--on-signal)' : 'var(--ink-2)'}
          stroke={node.alert ? 'none' : 'var(--sunken)'}
          strokeWidth={4}
          strokeLinejoin="round"
          paintOrder="stroke"
        >
          {node.sub}
        </text>
      )}
    </>
  );
}

/**
 * A binary tree. Each node keeps its id from step to step, so when a rotation
 * moves it, it glides to its new place and its edges follow.
 */
export function BinaryTreeSvg({ picture, label }: { picture: TreePicture; label: string }) {
  const places = placeNodes(picture);
  const width = 2 * PAD_X + picture.columns * COL;
  const height = TOP + picture.levels * LEVEL + R + 42;

  return (
    <WideSvg width={width} height={height} label={label}>
      {/* An empty tree keeps the same room, so the picture does not jump when the last node is deleted. */}
      {picture.nodes.length === 0 && (
        <text x={PAD_X} y={TOP} dominantBaseline="central" fontFamily="var(--font-sans)" fontSize={16} fill="var(--muted)">
          The tree is empty: root is null.
        </text>
      )}
      {picture.nodes.map((node) => {
        const place = places.get(node.id);
        const parent = place?.parent === undefined ? undefined : places.get(place.parent);
        if (!place || !parent) return null;
        return (
          <motion.line
            key={`edge-${node.id}`}
            initial={false}
            animate={{ x1: parent.x, y1: parent.y, x2: place.x, y2: place.y }}
            transition={GLIDE}
            stroke="var(--line-strong)"
            strokeWidth={2}
            strokeDasharray={node.mark === 'removed' ? '5 5' : undefined}
          />
        );
      })}
      {picture.nodes.map((node) => {
        const place = places.get(node.id);
        if (!place) return null;
        return (
          <motion.g key={`node-${node.id}`} initial={false} animate={{ x: place.x, y: place.y }} transition={GLIDE}>
            <NodeShape node={node} />
          </motion.g>
        );
      })}
      {/* Tags go on top, on the side away from the edge up to the parent. */}
      {picture.nodes.map((node) => {
        const place = places.get(node.id);
        if (!place || !node.tag) return null;
        const left = place.side === 'left';
        const reach = R + (node.colour && node.mark ? 9 : 4);
        return (
          <motion.g key={`tag-${node.id}`} initial={false} animate={{ x: place.x, y: place.y }} transition={GLIDE}>
            <SvgTag x={left ? -reach + 4 : reach - 4} y={-R - 6} anchor={left ? 'end' : 'start'}>
              {node.tag}
            </SvgTag>
          </motion.g>
        );
      })}
    </WideSvg>
  );
}

/** How tall a tree is, counted in nodes: an empty tree is 0 and a single node is 1. */
export function treeHeight(picture: TreePicture): number {
  const byId = new Map(picture.nodes.map((node) => [node.id, node]));
  const walk = (id: number | undefined): number => {
    const node = id === undefined ? undefined : byId.get(id);
    return node ? 1 + Math.max(walk(node.left), walk(node.right)) : 0;
  };
  return walk(picture.root);
}

/** The least height any binary tree with n nodes can have: the number of levels a perfectly packed tree needs. */
export const leastHeight = (n: number) => Math.ceil(Math.log2(n + 1));
