// The preview for the binary search tree: six values inserted by the structure's own steps, each one walking
// down from the root to its place.

import { bst } from '../../structures/bst';
import { parseOps, type CellState, type Step } from '../../structures/types';
import { sample, type PreviewKit } from '../index';

/** The topics this kit draws. */
export const ids = ['binary-search-tree'];

export const OPS = 'insert 4, insert 2, insert 6, insert 1, insert 3, insert 5';

interface Picture {
  nodes: { id: number; value: number; left?: number; right?: number; state: CellState }[];
  root?: number;
}

interface Dot {
  id: number;
  value: number;
  x: number;
  y: number;
  parent?: number;
  state: CellState;
}

export type TreeFrame = Dot[];

const WIDTH = 80;
const HEIGHT = 56;

/** Every node's place in the finished tree, so a node appears where it will stay. */
function places(last: Picture) {
  const byId = new Map(last.nodes.map((node) => [node.id, node]));
  const at = new Map<number, { x: number; y: number; parent?: number }>();
  let column = 0;
  const walk = (id: number | undefined, level: number, parent?: number) => {
    const node = id === undefined ? undefined : byId.get(id);
    if (!node) return;
    walk(node.left, level + 1, node.id);
    at.set(node.id, { x: column++, y: level, parent });
    walk(node.right, level + 1, node.id);
  };
  walk(last.root, 0);
  const levels = Math.max(...[...at.values()].map((place) => place.y)) + 1;
  for (const place of at.values()) {
    place.x = 9 + (place.x * (WIDTH - 18)) / Math.max(column - 1, 1);
    place.y = 10 + (place.y * (HEIGHT - 20)) / Math.max(levels - 1, 1);
  }
  return at;
}

function frames(id: string): TreeFrame[] | undefined {
  if (id !== bst.id) return undefined;
  const steps = bst.run(parseOps(OPS, bst.operations).ops!) as Step<Picture>[];
  const at = places(steps[steps.length - 1].state);
  const frameOf = (picture: Picture): TreeFrame => picture.nodes.map((node) => ({ id: node.id, value: node.value, state: node.state, ...at.get(node.id)! }));
  return sample([[], ...steps.map((step) => frameOf(step.state))]);
}

// Written out in full so Tailwind can see the class names.
const fill: Record<CellState, string> = {
  idle: 'fill-bar',
  active: 'fill-compare',
  new: 'fill-done',
  removed: 'fill-swap',
  found: 'fill-done',
};

function Picture({ frame }: { frame: unknown }) {
  const dots = frame as TreeFrame;
  const byId = new Map(dots.map((dot) => [dot.id, dot]));
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block h-full w-full font-mono" focusable="false">
      {dots.map((dot) => {
        const parent = dot.parent === undefined ? undefined : byId.get(dot.parent);
        return parent && <line key={dot.id} x1={parent.x} y1={parent.y} x2={dot.x} y2={dot.y} className="stroke-line-strong" strokeWidth={1.2} />;
      })}
      {dots.map((dot) => (
        <g key={dot.id}>
          <circle cx={dot.x} cy={dot.y} r={6.5} className={`preview-colour ${fill[dot.state]}`} />
          <text x={dot.x} y={dot.y + 3} textAnchor="middle" fontSize={8} fontWeight={700} className={dot.state === 'idle' ? 'fill-ink' : 'fill-on-signal'}>
            {dot.value}
          </text>
        </g>
      ))}
    </svg>
  );
}

// At rest the whole tree shows: a half-built one says less about what the structure is.
export const kit: PreviewKit = { frames, Picture, rest: 'last' };
