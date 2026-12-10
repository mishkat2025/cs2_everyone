// Every subset, and every ordering, of a short list, made by recursion.
// Subsets: for each item in turn, take it or skip it. Orderings: for each
// place in turn, pick any item not used yet. Both build a tree of calls; the
// trace walks it depth first, adding an item on the way down and removing it
// on the way back up, and records a result at every leaf.

export type ChoiceMode = 'subsets' | 'orderings';

export const MAX_SUBSET_ITEMS = 5;
export const MAX_ORDER_ITEMS = 4;

/** One call in the full tree. Built depth first, so ids are in the order the calls happen. */
export interface ChoiceNode {
  id: number;
  parent: number | null;
  depth: number;
  /** The items chosen on the way to this node. */
  chosen: string[];
  /** The label of the edge from the parent: "+a" for taking a, "−a" for skipping it. */
  edge: string;
  /** For subsets: whether the edge from the parent takes or skips an item. */
  take: boolean;
  /** Across position: leaves are 0, 1, 2 ... and a parent sits midway over its children. */
  x: number;
  children: number[];
}

export type ChoiceKind = 'down' | 'record' | 'up';

export interface ChoiceStep {
  kind: ChoiceKind;
  note: string;
  line: number;
  /** The node the search is at after this step. */
  node: number;
  /** The highest node id reached so far: every node up to it has been visited. */
  reached: number;
  /** How many results have been recorded. */
  results: number;
  calls: number;
}

export interface ChoiceTrace {
  mode: ChoiceMode;
  items: string[];
  nodes: ChoiceNode[];
  leaves: number;
  /** The results in the order they are recorded, each as the ids of its leaf and its items. */
  results: { leaf: number; items: string[] }[];
  steps: ChoiceStep[];
}

export const choicePseudocode: Record<ChoiceMode, string[]> = {
  subsets: [
    'subsets(i, chosen):',
    '  if i == n: record chosen; return',
    '  add items[i] to chosen',
    '  subsets(i + 1, chosen)',
    '  remove items[i] from chosen',
    '  subsets(i + 1, chosen)',
  ],
  orderings: [
    'permute(chosen, used):',
    '  if chosen has n items: record chosen; return',
    '  for each item x, in order:',
    '    if x is used: try the next item',
    '    add x to chosen and mark it used',
    '    permute(chosen, used)',
    '    remove x from chosen and unmark it',
  ],
};

/** How a result is written: a set in braces, an ordering in square brackets. */
export const showResult = (mode: ChoiceMode, items: string[]) => (mode === 'subsets' ? `{${items.join(', ')}}` : `[${items.join(', ')}]`);

/** Builds the full tree of calls, laid out for drawing. */
export function choiceTree(mode: ChoiceMode, items: string[]): { nodes: ChoiceNode[]; leaves: number } {
  const n = items.length;
  const nodes: ChoiceNode[] = [];
  let leaves = 0;
  const build = (parent: number | null, chosen: string[], edge: string, take: boolean): number => {
    const id = nodes.length;
    const depth = parent === null ? 0 : nodes[parent].depth + 1;
    nodes.push({ id, parent, depth, chosen, edge, take, x: 0, children: [] });
    const kids: number[] = [];
    if (mode === 'subsets') {
      if (depth < n) {
        kids.push(build(id, [...chosen, items[depth]], `+${items[depth]}`, true));
        kids.push(build(id, chosen, `−${items[depth]}`, false));
      }
    } else {
      for (const item of items) if (!chosen.includes(item)) kids.push(build(id, [...chosen, item], `+${item}`, true));
    }
    nodes[id].children = kids;
    nodes[id].x = kids.length === 0 ? leaves++ : (nodes[kids[0]].x + nodes[kids[kids.length - 1]].x) / 2;
    return id;
  };
  build(null, [], '', true);
  return { nodes, leaves };
}

/** Walks the tree of calls depth first and records every step. */
export function runChoices(mode: ChoiceMode, items: string[]): ChoiceTrace {
  const { nodes, leaves } = choiceTree(mode, items);
  const n = items.length;
  const steps: ChoiceStep[] = [];
  const results: ChoiceTrace['results'] = [];
  let reached = 0;
  let calls = 1;
  const show = (chosen: string[]) => showResult(mode, chosen);

  const visit = (id: number) => {
    const node = nodes[id];
    for (const kid of node.children) {
      const child = nodes[kid];
      reached = Math.max(reached, kid);
      calls++;
      const item = mode === 'subsets' ? items[node.depth] : child.chosen[child.chosen.length - 1];
      const leaf = child.children.length === 0;
      if (leaf) results.push({ leaf: kid, items: child.chosen });

      // Going down an edge.
      let note: string;
      if (mode === 'subsets') {
        const move = child.take ? `Take ${item}: add it, so the chosen items are ${show(child.chosen)}.` : `Skip ${item}: leave it out, so the chosen items stay ${show(child.chosen)}.`;
        note = leaf
          ? `${move} Every item has been decided, so record ${show(child.chosen)}. That is result ${results.length} of ${leaves}.`
          : `${move} Call subsets(${child.depth}) to decide about ${items[child.depth]}.`;
        steps.push({ kind: leaf ? 'record' : 'down', note, line: leaf ? 1 : child.take ? 2 : 5, node: kid, reached, results: results.length, calls });
      } else {
        const left = items.filter((x) => !child.chosen.includes(x));
        note = leaf
          ? `Pick ${item}: the ordering is ${show(child.chosen)}. Every item is used, so record it. That is result ${results.length} of ${leaves}.`
          : `Pick ${item} for place ${child.depth}: the ordering so far is ${show(child.chosen)}. Call permute to fill the rest from ${left.join(', ')}.`;
        steps.push({ kind: leaf ? 'record' : 'down', note, line: leaf ? 1 : 4, node: kid, reached, results: results.length, calls });
      }

      visit(kid);

      // Coming back up the same edge.
      if (mode === 'subsets') {
        note = child.take
          ? `Back from the take-${item} branch: remove ${item}, so the chosen items are ${show(node.chosen)} again. Now try leaving ${item} out.`
          : `subsets(${child.depth}) returns. Both choices for ${item}, take and skip, have been explored.`;
        steps.push({ kind: 'up', note, line: child.take ? 4 : 5, node: id, reached, results: results.length, calls });
      } else {
        const next = items.slice(items.indexOf(item) + 1).find((x) => !node.chosen.includes(x));
        note = `Back up: remove ${item} and mark it unused, so the ordering is ${show(node.chosen)} again. ${
          next ? `Next, try ${next} in place ${child.depth}.` : `No later item is left to try in place ${child.depth}, so this call is finished.`
        }`;
        steps.push({ kind: 'up', note, line: 6, node: id, reached, results: results.length, calls });
      }
    }
  };

  visit(0);
  const last = steps[steps.length - 1];
  if (last) last.note += ` The search is over: ${results.length} ${mode === 'subsets' ? 'subsets' : 'orderings'} of ${n} ${n === 1 ? 'item' : 'items'}.`;
  return { mode, items, nodes, leaves, results, steps };
}
