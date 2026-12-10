// The picture of a Merkle tree: the leaves along the bottom, a box for every
// hash above them, and lines from each pair hash down to the two it was made
// from. Each box gets its colour and its text from the page, so the same
// drawing serves the build, the proof and the check.

import { cx } from '../../components/ui';
import { shortHash, type MerkleTree } from './merkle';

/** What a box in the tree is, which decides its colour. */
export type NodeTone = 'empty' | 'idle' | 'current' | 'root' | 'proof' | 'agree' | 'differ' | 'changed';

/** What a leaf at the bottom is. */
export type LeafTone = 'leaf' | 'chosen' | 'changed';

// Written out in full so Tailwind can see the class names.
const boxClass: Record<NodeTone, string> = {
  empty: 'fill-surface stroke-line-strong',
  idle: 'fill-raised stroke-line-strong',
  current: 'fill-compare stroke-compare',
  root: 'fill-cipher stroke-cipher',
  proof: 'fill-cyan stroke-cyan',
  agree: 'fill-done stroke-done',
  differ: 'fill-danger stroke-danger',
  changed: 'fill-danger stroke-danger',
};
const textClass: Record<NodeTone, string> = {
  empty: 'fill-muted',
  idle: 'fill-ink',
  current: 'fill-on-signal',
  root: 'fill-on-signal',
  proof: 'fill-on-signal',
  agree: 'fill-on-signal',
  differ: 'fill-on-signal',
  changed: 'fill-on-signal',
};
const leafClass: Record<LeafTone, string> = {
  leaf: 'fill-plain-soft stroke-plain',
  chosen: 'fill-plain stroke-plain',
  changed: 'fill-danger stroke-danger',
};
const leafTextClass: Record<LeafTone, string> = {
  leaf: 'fill-ink',
  chosen: 'fill-on-signal',
  changed: 'fill-on-signal',
};

const COLUMN = 140;
const PAD = 14;
const BOX_W = 112;
const BOX_H = 34;
const LEVEL_H = 78;
// Room above the root for its 14-unit label, whose baseline sits 8 units above the box.
const TOP = 42;

export interface NodeLook {
  tone: NodeTone;
  /** Shown in the box in place of the node's own hash, for example the verifier's hash. */
  hash?: Uint8Array;
  /** A word above the box, for example "root" or "proof 2". */
  label?: string;
  /** Drawn faintly: the verifier never sees this node. */
  faded?: boolean;
  /** A thick yellow outline: this is the node the current step is about. */
  ring?: boolean;
  /** A violet outline: this node is on the path from the chosen leaf to the root. */
  path?: boolean;
}

export function MerkleTreePicture({
  tree,
  leaves,
  look,
  leafLook,
  label,
}: {
  tree: MerkleTree;
  /** The text of each leaf, as shown along the bottom. */
  leaves: string[];
  look: (node: number) => NodeLook;
  leafLook: (leaf: number) => { tone: LeafTone; tag?: string; faded?: boolean };
  /** Read by screen readers in place of the picture. */
  label: string;
}) {
  const n = leaves.length;
  const width = n * COLUMN + 2 * PAD;
  const y = (level: number) => TOP + (tree.height - level) * LEVEL_H;
  const leafY = y(0) + LEVEL_H - 10;
  const height = leafY + BOX_H + 34;
  const x = (lo: number, hi: number) => PAD + ((lo + hi) / 2) * COLUMN;

  return (
    <div className="scroll-thin overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full"
        // Never shrunk below 85%, so the 13-unit leaf text stays at 11px or more; a narrower box scrolls instead.
        style={{ minWidth: Math.round(width * 0.85), maxWidth: Math.round(width * 1.3) }}
        role="img"
        aria-label={label}
      >
        {/* Lines first, so the boxes sit on top of them. */}
        {tree.nodes.map((node) => {
          const from = look(node.id);
          const lines = [];
          if (node.level === 0) {
            const leaf = leafLook(node.lo);
            lines.push(
              <line
                key={`leaf-${node.id}`}
                x1={x(node.lo, node.hi)}
                y1={y(0) + BOX_H / 2}
                x2={x(node.lo, node.hi)}
                y2={leafY - BOX_H / 2}
                stroke="var(--line-strong)"
                strokeWidth={1.5}
                opacity={leaf.faded ? 0.3 : 1}
              />,
            );
          }
          for (const child of [node.left, node.right]) {
            if (child === undefined) continue;
            const to = tree.nodes[child];
            lines.push(
              <line
                key={`edge-${node.id}-${child}`}
                x1={x(node.lo, node.hi)}
                y1={y(node.level) + BOX_H / 2}
                x2={x(to.lo, to.hi)}
                y2={y(to.level) - BOX_H / 2}
                stroke={from.path && look(child).path ? 'var(--violet)' : 'var(--line-strong)'}
                strokeWidth={from.path && look(child).path ? 3 : 1.5}
                opacity={from.faded && look(child).faded ? 0.3 : 1}
                className="transition-colors duration-200"
              />,
            );
          }
          return lines;
        })}

        {tree.nodes.map((node) => {
          const it = look(node.id);
          const cx0 = x(node.lo, node.hi);
          const cy0 = y(node.level);
          return (
            <g key={`node-${node.id}`} opacity={it.faded ? 0.3 : 1} style={{ transition: 'opacity 0.2s' }}>
              <rect
                x={cx0 - BOX_W / 2}
                y={cy0 - BOX_H / 2}
                width={BOX_W}
                height={BOX_H}
                rx={3}
                strokeWidth={it.ring ? 4 : it.path ? 3 : 1.5}
                strokeDasharray={it.tone === 'empty' ? '5 4' : undefined}
                className={cx(
                  'transition-colors duration-200',
                  boxClass[it.tone],
                  it.ring ? 'stroke-compare' : it.path && it.tone !== 'current' ? 'stroke-violet' : undefined,
                )}
              />
              {it.tone !== 'empty' && (
                <text
                  x={cx0}
                  y={cy0}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontFamily="var(--font-mono)"
                  fontSize={16}
                  fontWeight={600}
                  className={textClass[it.tone]}
                >
                  {shortHash(it.hash ?? node.hash)}
                </text>
              )}
              {it.label && (
                <text x={cx0} y={cy0 - BOX_H / 2 - 8} textAnchor="middle" fontSize={14} fontWeight={600} className="fill-ink-2">
                  {it.label}
                </text>
              )}
            </g>
          );
        })}

        {leaves.map((text, i) => {
          const it = leafLook(i);
          const cx0 = x(i, i + 1);
          return (
            <g key={`leaf-${i}`} opacity={it.faded ? 0.3 : 1} style={{ transition: 'opacity 0.2s' }}>
              <rect
                x={cx0 - (COLUMN - 8) / 2}
                y={leafY - BOX_H / 2}
                width={COLUMN - 8}
                height={BOX_H}
                rx={3}
                strokeWidth={1.5}
                className={cx('transition-colors duration-200', leafClass[it.tone])}
              />
              <text
                x={cx0}
                y={leafY}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontSize={13}
                className={leafTextClass[it.tone]}
              >
                {text}
              </text>
              <text x={cx0} y={leafY + BOX_H / 2 + 18} textAnchor="middle" fontSize={14} className="fill-muted">
                {it.tag ? `leaf ${i}, ${it.tag}` : `leaf ${i}`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
