// The union-find page: the sets drawn as a forest, every element with an
// arrow up to its parent and every root with a loop to itself, and under it
// the parent and rank arrays the forest is kept in. The steps come from
// unionFind.ts.

import { motion } from 'motion/react';
import { useId } from 'react';
import { Counter, CounterRow, cx } from '../../components/ui';
import { Stage } from '../../structures/parts';
import { defineStructure, type CellState } from '../../structures/types';
import { KeyBox, SvgTag } from './parts';
import { UF_SIZE, countSets, emptyUf, runUnionFind, type UfState } from './unionFind';
import { unionFindPseudocode, unionFindSources } from './unionFindCode';

export const UNION_FIND_SUMMARY =
  'Keeps track of which items are in the same group, as a forest of trees. Two shortcuts make every union and find take almost constant time.';

// Sizes in the picture's own units.
const COLUMN = 62;
const WIDTH = COLUMN * UF_SIZE;
const RADIUS = 21;
const TOP = 92; // room for the loop, the rank and a pointer tag over each root
const LEVEL = 84;
// Union by rank keeps a tree of n elements at most log2(n) levels below its root: 3 for 10 elements.
const MAX_LEVELS = Math.floor(Math.log2(UF_SIZE)) + 1;
const spring = { type: 'spring', stiffness: 260, damping: 30 } as const;

/** Places each element: roots in index order, each parent centred over its children. */
export function layoutForest(parent: number[]) {
  const n = parent.length;
  const children: number[][] = Array.from({ length: n }, () => []);
  const roots: number[] = [];
  parent.forEach((p, i) => (p === i ? roots.push(i) : children[p].push(i)));
  const at: { column: number; level: number }[] = Array(n);
  let column = 0;
  let levels = 1;
  const place = (node: number, level: number) => {
    levels = Math.max(levels, level + 1);
    if (children[node].length === 0) {
      at[node] = { column: column + 0.5, level };
      column++;
      return;
    }
    const start = column;
    children[node].forEach((child) => place(child, level + 1));
    at[node] = { column: (start + column) / 2, level };
  };
  roots.forEach((root) => place(root, 0));
  return { at, columns: column, levels };
}

const fill: Record<CellState, string> = {
  idle: 'var(--raised)',
  active: 'var(--compare)',
  new: 'var(--done)',
  found: 'var(--done)',
  removed: 'var(--swap)',
};

function ForestView({ state }: { state: UfState }) {
  const marker = `uf${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { at, columns, levels } = layoutForest(state.parent);
  const offset = ((UF_SIZE - columns) / 2) * COLUMN;
  const pos = (node: number) => ({ x: offset + at[node].column * COLUMN, y: TOP + at[node].level * LEVEL });
  // Room for the tallest tree union by rank allows, so the picture keeps one height on every step.
  const height = TOP + (Math.max(levels, MAX_LEVELS) - 1) * LEVEL + RADIUS + 36;
  const sets = countSets(state.parent);

  /** A pointer from one element to another, stopped short of the circles so the arrowhead shows. */
  const ends = (from: number, to: number) => {
    const a = pos(from);
    const b = pos(to);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const cut = (RADIUS + 3) / length;
    return { x1: a.x + dx * cut, y1: a.y + dy * cut, x2: b.x - dx * cut, y2: b.y - dy * cut };
  };
  const edgeColour = (child: number) =>
    state.edges[child] === 'active' ? 'var(--compare)' : state.edges[child] === 'new' ? 'var(--done)' : 'var(--ink-2)';

  const groups = new Map<number, number[]>();
  state.parent.forEach((_, i) => {
    let root = i;
    while (state.parent[root] !== root) root = state.parent[root];
    groups.set(root, [...(groups.get(root) ?? []), i]);
  });
  const label = `${sets} sets: ${[...groups.values()].map((members) => `{${members.join(', ')}}`).join(', ')}. Parent array: ${state.parent.join(', ')}.`;

  return (
    <Stage caption="Each arrow points from an element to its parent. A root points to itself: it names its set. The arrays under the forest are all the computer stores.">
      <div className="flex flex-col gap-5">
        <div className="scroll-thin overflow-x-auto">
          {/* Never drawn narrower than 93% of its own width, so its smallest text stays at least 12px. */}
          <svg viewBox={`0 0 ${WIDTH} ${height}`} className="mx-auto block w-full max-w-4xl" style={{ minWidth: Math.round(WIDTH * 0.93) }} role="img" aria-label={label}>
            <defs>
              {(['idle', 'active', 'new'] as const).map((kind) => (
                <marker key={kind} id={`${marker}-${kind}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
                  <path d="M0 0L10 5L0 10z" fill={kind === 'active' ? 'var(--compare)' : kind === 'new' ? 'var(--done)' : 'var(--ink-2)'} />
                </marker>
              ))}
              <marker id={`${marker}-old`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
                <path d="M0 0L10 5L0 10z" fill="var(--swap)" />
              </marker>
            </defs>

            {/* The old pointer that path compression just replaced, for one step. */}
            {state.old && (
              <line {...ends(state.old.child, state.old.parent)} stroke="var(--swap)" strokeWidth={2} strokeDasharray="5 4" markerEnd={`url(#${marker}-old)`} />
            )}

            {state.parent.map((p, child) => {
              if (p === child) return null;
              const kind: 'idle' | 'active' | 'new' = state.edges[child] ?? 'idle';
              return (
                <motion.line
                  key={`edge-${child}`}
                  initial={false}
                  animate={ends(child, p)}
                  transition={spring}
                  stroke={edgeColour(child)}
                  strokeWidth={kind === 'idle' ? 2 : 3.5}
                  markerEnd={`url(#${marker}-${kind})`}
                />
              );
            })}

            {state.parent.map((_, node) => {
              const { x, y } = pos(node);
              const isRoot = state.parent[node] === node;
              const nodeState = state.nodes[node];
              // A tag goes under an element with nothing below it. Otherwise the arrows from its children
              // come in from below, so the tag goes above: over the rank of a root, or over the element.
              const hasChild = state.parent.some((p, child) => p === node && child !== node);
              const tagY = !hasChild ? RADIUS + 6 : isRoot ? -86 : -RADIUS - 24;
              return (
                <motion.g key={`node-${node}`} initial={false} animate={{ x, y }} transition={spring}>
                  {isRoot && (
                    <>
                      {/* A root's parent is itself: a small loop over the circle. */}
                      <path d={`M-9 ${-RADIUS + 1}C-16 -48 16 -48 9 ${-RADIUS + 1}`} fill="none" stroke="var(--ink-2)" strokeWidth={1.5} markerEnd={`url(#${marker}-idle)`} />
                      <text x={0} y={-50} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
                        rank {state.rank[node]}
                      </text>
                    </>
                  )}
                  <circle r={RADIUS} fill={fill[nodeState]} stroke="var(--line-strong)" strokeWidth={1.5} style={{ transition: 'fill 0.2s' }} />
                  <text textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={18} fontWeight={700} fill={nodeState === 'idle' ? 'var(--ink)' : 'var(--on-signal)'}>
                    {node}
                  </text>
                  {state.tags[node] && (
                    <SvgTag x={0} y={tagY}>
                      {state.tags[node]}
                    </SvgTag>
                  )}
                </motion.g>
              );
            })}
          </svg>
        </div>

        {/* The two arrays the forest is stored in. */}
        <div className="scroll-thin overflow-x-auto">
          <table className="mx-auto border-separate border-spacing-1.5">
            <tbody>
              <tr>
                <th scope="row" className="pr-2 text-left text-sm font-normal text-muted">
                  element
                </th>
                {state.parent.map((_, i) => (
                  <td key={i} className="text-center font-mono text-sm text-muted">
                    {i}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="pr-2 text-left text-sm font-medium text-ink-2">
                  parent
                </th>
                {state.parent.map((p, i) => (
                  <td key={i}>
                    <KeyBox state={state.cells[i] ?? 'idle'} className={cx('w-11', p === i && 'text-muted')}>
                      {p}
                    </KeyBox>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="pr-2 text-left text-sm font-medium text-ink-2">
                  rank
                </th>
                {state.rank.map((r, i) => (
                  <td key={i} className="text-center font-mono text-sm text-ink-2">
                    {state.parent[i] === i ? r : <span className="text-muted">{r}</span>}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        <CounterRow>
          <Counter label="Sets" value={sets} />
          <Counter label="Pointers followed this operation" value={state.hops} />
          <Counter label="Tallest tree" value={levels - 1} />
        </CounterRow>
      </div>
    </Stage>
  );
}

export const unionFind = defineStructure<UfState>({
  id: 'union-find',
  name: 'Union-find',
  aka: 'disjoint-set union, DSU, merge-find',
  summary: UNION_FIND_SUMMARY,
  stats: [
    { label: 'Union and find', value: 'O(α(n))' },
    { label: 'α(n) for any real n', value: '≤ 4' },
    { label: 'Memory', value: '2 arrays of n' },
    { label: 'Used by', value: 'Kruskal' },
  ],
  howItWorks: [
    'Union-find keeps items in separate groups (disjoint sets). Each group is a tree, stored as one parent array: parent[x] is the element x points at, and a root points at itself.',
    'find(x) follows the parent pointers up from x to the root. Two elements are in the same set exactly when they lead to the same root.',
    'union(a, b) finds both roots and makes one point at the other, which joins the two trees into one.',
    'Union by rank: the rank of a root is an upper limit on the height of its tree. The root of lower rank goes underneath, so trees stay short. Only when two ranks are equal does the new root\'s rank go up by one.',
    'Path compression: after a find reaches the root, every element it passed is pointed straight at the root, so the next find from any of them takes one step.',
    'With both shortcuts, a long run of operations costs about O(α(n)) each, where α is the inverse Ackermann function. It is at most 4 for any number of items that fits in the universe.',
    'Kruskal\'s algorithm uses union-find to build a minimum spanning tree: an edge is kept only when its two ends are not yet connected.',
  ],
  pseudocode: unionFindPseudocode,
  sources: unionFindSources,
  operations: [
    { name: 'union', takesValue: true, kind: 'pair', min: 0, max: UF_SIZE - 1 },
    { name: 'find', takesValue: true, min: 0, max: UF_SIZE - 1 },
    { name: 'connected', takesValue: true, kind: 'pair', min: 0, max: UF_SIZE - 1 },
  ],
  defaultOps: 'union 0 1, union 2 3, union 0 2, union 4 5, union 6 4, union 0 4, find 3, find 5, connected 1 5, connected 7 8',
  presets: [
    { label: 'Join, then find', ops: 'union 0 1, union 2 3, union 0 2, union 4 5, union 6 4, union 0 4, find 3, find 5, connected 1 5, connected 7 8' },
    { label: 'Path compression', ops: 'union 0 1, union 2 3, union 0 2, union 4 5, union 6 7, union 4 6, union 0 4, find 7, find 7' },
    { label: 'Union by rank', ops: 'union 1 2, union 1 3, union 1 4, union 1 5, union 6 1, find 6, connected 6 2' },
    { label: 'Already connected', ops: 'union 3 4, union 4 5, connected 3 5, union 5 3' },
    { label: 'Everything in one set', ops: 'union 0 1, union 2 3, union 4 5, union 6 7, union 8 9, union 0 2, union 4 6, union 0 4, union 8 0, connected 3 9' },
  ],
  empty: emptyUf(),
  run: (ops) => runUnionFind(ops),
  View: ForestView,
});
