// Union-find (disjoint sets) over the elements 0 to 9. Each set is a tree
// kept in a parent array: find follows parent pointers up to the root and then
// points every node it passed straight at the root (path compression); union
// joins two roots, putting the tree of lower rank under the other (union by
// rank). No React here: runUnionFind() returns the steps.

import type { CellState, Op, Step } from '../../structures/types';

export const UF_SIZE = 10;

export interface UfState {
  parent: number[];
  rank: number[];
  /** How each element is drawn. */
  nodes: CellState[];
  /** The pointer from an element to its parent: being followed, just made, or (for one step) the old one being replaced. */
  edges: Partial<Record<number, 'active' | 'new'>>;
  /** A pointer that was just replaced, drawn dashed for one step. */
  old?: { child: number; parent: number };
  /** Names shown under elements, for example x, ra, rb. */
  tags: Record<number, string>;
  /** The cells of the parent array being read or written. */
  cells: Record<number, CellState>;
  /** Pointers followed by the current operation so far. */
  hops: number;
}

export const emptyUf = (): UfState => ({
  parent: Array.from({ length: UF_SIZE }, (_, i) => i),
  rank: Array(UF_SIZE).fill(0),
  nodes: Array(UF_SIZE).fill('idle'),
  edges: {},
  tags: {},
  cells: {},
  hops: 0,
});

/** How many separate sets there are: one per root. */
export const countSets = (parent: number[]) => parent.filter((p, i) => p === i).length;

export function runUnionFind(ops: Op[]): Step<UfState>[] {
  const steps: Step<UfState>[] = [];
  const parent = Array.from({ length: UF_SIZE }, (_, i) => i);
  const rank: number[] = Array(UF_SIZE).fill(0);

  ops.forEach((op, index) => {
    let hops = 0;
    const snap = (
      line: number,
      note: string,
      look: Partial<Pick<UfState, 'edges' | 'old' | 'tags' | 'cells'>> & { nodes?: Record<number, CellState>; result?: string } = {},
    ) =>
      steps.push({
        op: index,
        line,
        note,
        result: look.result,
        state: {
          parent: [...parent],
          rank: [...rank],
          nodes: parent.map((_, i) => look.nodes?.[i] ?? 'idle'),
          edges: look.edges ?? {},
          old: look.old,
          tags: look.tags ?? {},
          cells: look.cells ?? {},
          hops,
        },
      });

    /**
     * find with path compression, one step per pointer. `who` names the call in
     * the notes, for example "find(3)". `keep` keeps other marks on the picture
     * (the first root of a union) while the second find runs.
     */
    const find = (x: number, who: string, keep: Record<number, CellState> = {}, keepTags: Record<number, string> = {}): number => {
      const path = [x];
      let root = x;
      if (parent[root] === root) {
        snap(2, `${who}: parent[${x}] = ${x}, so ${x} is its own parent. It is the root of its set.`, {
          nodes: { ...keep, [x]: 'found' },
          tags: { ...keepTags, [x]: 'x' },
          cells: { [x]: 'found' },
        });
        return root;
      }
      snap(1, `${who}: start at ${x} and follow the parent pointers up until an element is its own parent.`, {
        nodes: { ...keep, [x]: 'active' },
        tags: { ...keepTags, [x]: 'x' },
      });
      while (parent[root] !== root) {
        const up = parent[root];
        hops++;
        const marks: Record<number, CellState> = { ...keep };
        path.forEach((p) => (marks[p] = 'active'));
        const isRoot = parent[up] === up;
        marks[up] = isRoot ? 'found' : 'active';
        snap(2, `parent[${root}] = ${up}, so move up to ${up}.${isRoot ? ` parent[${up}] = ${up}: ${up} is the root.` : ''}`, {
          nodes: marks,
          edges: { [root]: 'active' },
          tags: { ...keepTags, [x]: 'x' },
          cells: { [root]: 'active', ...(isRoot ? { [up]: 'found' } : {}) },
        });
        root = up;
        path.push(root);
      }
      // Path compression: everything below the root's child on the path now points at the root.
      const changed = path.slice(0, -2);
      if (changed.length === 0) return root;
      for (const node of changed) {
        const was = parent[node];
        parent[node] = root;
        snap(4, `Path compression: point ${node} straight at the root ${root}, instead of at ${was}. Next time, a find from ${node} takes one step.`, {
          nodes: { ...keep, [root]: 'found', [node]: 'new' },
          edges: { [node]: 'new' },
          old: { child: node, parent: was },
          tags: { ...keepTags },
          cells: { [node]: 'new' },
        });
      }
      snap(5, `${who} returns ${root}. Every element on the path now points straight at ${root}.`, {
        nodes: { ...keep, [root]: 'found' },
        tags: { ...keepTags },
        cells: { [root]: 'found' },
      });
      return root;
    };

    const a = op.value ?? 0;
    const b = op.value2 ?? 0;

    if (op.name === 'find') {
      const root = find(a, `find(${a})`);
      steps[steps.length - 1].result = `find ${a} returns ${root}`;
      return;
    }

    if (op.name === 'connected') {
      const ra = find(a, `connected(${a}, ${b}) first finds the root of ${a}`);
      const rb = find(b, `Then the root of ${b}`, { [ra]: 'found' }, { [ra]: 'root a' });
      const same = ra === rb;
      snap(
        13,
        same
          ? `Both have the root ${ra}, so ${a} and ${b} are in the same set.`
          : `The roots differ (${ra} and ${rb}), so ${a} and ${b} are in different sets.`,
        { nodes: { [ra]: 'found', [rb]: same ? 'found' : 'active' }, tags: same ? { [ra]: 'root' } : { [ra]: 'root a', [rb]: 'root b' }, result: `connected ${a} ${b}: ${same ? 'yes' : 'no'}` },
      );
      return;
    }

    // union
    let ra = find(a, `union(${a}, ${b}) first finds the root of ${a}`);
    let rb = find(b, `Then the root of ${b}`, { [ra]: 'found' }, { [ra]: 'ra' });
    if (ra === rb) {
      snap(8, `Both roots are ${ra}: ${a} and ${b} are already in the same set, so there is nothing to join.`, {
        nodes: { [ra]: 'found' },
        tags: { [ra]: 'ra = rb' },
        result: `union ${a} ${b}: already joined`,
      });
      return;
    }
    if (rank[ra] < rank[rb]) {
      snap(9, `rank[${ra}] = ${rank[ra]} is less than rank[${rb}] = ${rank[rb]}, so swap them: the tree of higher rank, under ${rb}, stays on top.`, {
        nodes: { [ra]: 'found', [rb]: 'found' },
        tags: { [ra]: 'rb', [rb]: 'ra' },
      });
      [ra, rb] = [rb, ra];
    }
    const equal = rank[ra] === rank[rb];
    parent[rb] = ra;
    snap(
      10,
      `${equal ? `Both roots have rank ${rank[ra]}, so either can go on top.` : `rank[${ra}] = ${rank[ra]} is more than rank[${rb}] = ${rank[rb]}, so the shorter tree goes underneath and the joined tree is no taller.`} parent[${rb}] ← ${ra}: ${rb} now points at ${ra}. ${countSets(parent)} sets left.`,
      {
        nodes: { [ra]: 'found', [rb]: 'new' },
        edges: { [rb]: 'new' },
        tags: { [ra]: 'ra', [rb]: 'rb' },
        cells: { [rb]: 'new' },
        result: equal ? undefined : `union ${a} ${b}: joined under ${ra}`,
      },
    );
    if (equal) {
      rank[ra]++;
      snap(11, `The two trees had the same rank, so the joined tree may be one level taller: rank[${ra}] goes up to ${rank[ra]}.`, {
        nodes: { [ra]: 'found' },
        tags: { [ra]: 'ra' },
        result: `union ${a} ${b}: joined under ${ra}`,
      });
    }
  });

  return steps;
}
