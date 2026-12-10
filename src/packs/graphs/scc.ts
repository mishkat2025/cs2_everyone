// Strongly connected components with Kosaraju's algorithm. A component is a
// largest set of nodes that can all reach each other. Pass one is a
// depth-first search that stacks the nodes in the order they finish. Pass
// two reverses every arrow and searches again, taking start nodes off the
// stack: each search now stays inside exactly one component.

import { type EdgeMark, type Graph, type GraphView, type NodeFill, type NodeRing, groupMark, incoming, listWords, outgoing } from './graph';

export interface SccStep {
  line: number;
  note: string;
  view: GraphView;
  pass: 1 | 2;
  /** The stack of finished nodes, bottom first. */
  stack: string[];
  /** The chain of calls the search is inside, outermost first. */
  path: string[];
  /** The components found so far, in the order they were found. */
  groups: string[][];
}

export interface SccTrace {
  steps: SccStep[];
  groups: string[][];
  /** The order pass one finished the nodes in. */
  finishOrder: string[];
}

export const sccPseudocode = [
  'kosaraju(graph):',
  '  for each node u, in order:',
  '    if u is not visited: visit(u)',
  '  reverse every arrow',
  '  while the stack is not empty:',
  '    u ← pop the top of the stack',
  '    if u has no group: start a new group and assign(u)',
  '',
  'visit(u):',
  '  mark u as visited',
  '  for each arrow u → v:',
  '    if v is not visited: visit(v)',
  '  push u on the stack: u is finished',
  '',
  'assign(u):',
  '  put u in the current group',
  '  for each reversed arrow u → v:',
  '    if v has no group: assign(v)',
];

const ordinal = (k: number) => {
  const tens = k % 100;
  if (tens >= 11 && tens <= 13) return `${k}th`;
  return `${k}${k % 10 === 1 ? 'st' : k % 10 === 2 ? 'nd' : k % 10 === 3 ? 'rd' : 'th'}`;
};

export function runKosaraju(graph: Graph): SccTrace {
  const out = outgoing(graph);
  const into = incoming(graph);
  const visited = new Set<string>();
  const stack: string[] = [];
  const finishOrder: string[] = [];
  const path: string[] = [];
  const groupOf: Record<string, number> = {};
  const groups: string[][] = [];
  const steps: SccStep[] = [];
  let pass: 1 | 2 = 1;
  let reversed = false;

  const snap = (line: number, note: string, show: { current?: string; edge?: number; look?: string } = {}) => {
    const fill: Record<string, NodeFill> = {};
    const ring: Record<string, NodeRing> = {};
    const label: Record<string, string> = {};
    for (const node of graph.nodes) {
      const finish = finishOrder.indexOf(node);
      if (groupOf[node] !== undefined) {
        fill[node] = groupMark(groupOf[node]);
        label[node] = `group ${groupOf[node] + 1}`;
      } else {
        fill[node] = pass === 1 ? (finish >= 0 ? 'done' : path.includes(node) ? 'wait' : 'idle') : 'idle';
        if (finish >= 0) label[node] = `finish ${finish + 1}`;
      }
    }
    const edge: EdgeMark[] = graph.edges.map((e) =>
      groupOf[e.from] !== undefined && groupOf[e.from] === groupOf[e.to] ? groupMark(groupOf[e.from]) : 'idle',
    );
    if (show.current) {
      if (pass === 1) fill[show.current] = 'current';
      else ring[show.current] = 'look';
    }
    if (show.look) ring[show.look] = 'look';
    if (show.edge !== undefined) edge[show.edge] = 'look';
    steps.push({
      line,
      note,
      view: { fill, ring, label, edge, reversed },
      pass,
      stack: [...stack],
      path: [...path],
      groups: groups.map((group) => [...group]),
    });
  };

  /* ---------- pass one: depth-first search, recording finish order ---------- */

  const visit = (u: string) => {
    for (const arc of out[u]) {
      const v = arc.to;
      if (visited.has(v)) {
        snap(11, `Arrow ${u} → ${v}: ${v} is already visited, so there is nothing to do.`, { current: u, edge: arc.edge, look: v });
        continue;
      }
      visited.add(v);
      path.push(v);
      snap(11, `Arrow ${u} → ${v}: ${v} is not visited yet. Go to ${v} and mark it as visited.`, { current: v, edge: arc.edge });
      visit(v);
    }
    path.pop();
    stack.push(u);
    finishOrder.push(u);
    snap(
      12,
      `Every arrow out of ${u} has been followed, so ${u} is finished, the ${ordinal(finishOrder.length)} node to finish. Push it on the stack.${
        path.length > 0 ? ` The search goes back to ${path[path.length - 1]}.` : ''
      }`,
      { current: u },
    );
  };

  for (const u of graph.nodes) {
    if (visited.has(u)) continue;
    visited.add(u);
    path.push(u);
    snap(
      2,
      finishOrder.length === 0
        ? `Pass one is a depth-first search that notes the order the nodes finish in. ${u} is not visited yet: start there and mark it.`
        : `${u} has not been visited by the searches so far. Start a new search from ${u} and mark it.`,
      { current: u },
    );
    visit(u);
  }

  /* ---------- pass two: search the reversed graph, taking starts off the stack ---------- */

  pass = 2;
  reversed = true;
  snap(
    3,
    `Pass one is over. ${stack[stack.length - 1]} finished last, so it is on top of the stack. Now reverse every arrow. A component stays a component, but the arrows that led out of it now lead in.`,
  );

  const assign = (u: string, group: number) => {
    for (const arc of into[u]) {
      // The original arrow x → u is the reversed arrow u → x.
      const x = arc.from;
      if (groupOf[x] !== undefined) {
        snap(
          17,
          `Reversed arrow ${u} → ${x} (it was ${x} → ${u}): ${x} is already in group ${groupOf[x] + 1}${groupOf[x] === group ? '' : ', found earlier'}. Nothing to do.`,
          { current: u, edge: arc.edge, look: x },
        );
        continue;
      }
      groupOf[x] = group;
      groups[group].push(x);
      path.push(x);
      snap(17, `Reversed arrow ${u} → ${x} (it was ${x} → ${u}): ${x} has no group yet. Go there and put it in group ${group + 1}.`, {
        current: x,
        edge: arc.edge,
      });
      assign(x, group);
      path.pop();
    }
  };

  while (stack.length > 0) {
    const u = stack.pop()!;
    if (groupOf[u] !== undefined) {
      snap(6, `Pop ${u} off the stack. It is already in group ${groupOf[u] + 1}, so skip it.`);
      continue;
    }
    const group = groups.length;
    groupOf[u] = group;
    groups.push([u]);
    path.push(u);
    snap(6, `Pop ${u} off the stack. It has no group yet, so start group ${group + 1} and put ${u} in it.`, { current: u });
    assign(u, group);
    path.pop();
    const members = groups[group];
    snap(
      6,
      members.length === 1
        ? `Nothing new can be reached from ${u} along the reversed arrows, so group ${group + 1} is ${u} on its own.`
        : `Nothing new can be reached, so group ${group + 1} is ${listWords([...members].sort())}. ${
            members.length === 2 ? 'The two can reach each other.' : 'Each of them can reach every other one.'
          }`,
    );
  }

  reversed = false;
  snap(
    4,
    `The stack is empty, so the search is finished. ${groups.length} strongly connected ${groups.length === 1 ? 'component' : 'components'}: ${groups
      .map((group) => `{${[...group].sort().join(' ')}}`)
      .join(', ')}. Inside a group every node can reach every other; between groups the arrows only go one way.`,
  );

  return { steps, groups, finishOrder };
}
