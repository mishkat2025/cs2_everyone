// The four ways to visit every node of a binary tree. The tree is a binary
// search tree built from inserts; inorder, preorder and postorder are
// recursive and run on a call stack, level order runs on a queue. No React
// here: run() returns the steps.

import type { Op, Step } from '../../structures/types';
import type { Tone } from './parts';

export type Order = 'inorder' | 'preorder' | 'postorder' | 'levelorder';
export const ORDERS: Order[] = ['inorder', 'preorder', 'postorder', 'levelorder'];

export interface TravPicNode {
  value: number;
  parent?: number;
  tone: Tone;
  column: number;
  level: number;
  /** Its place in the visiting order, once visited. */
  visit?: number;
  tag?: string;
  lit: boolean;
}

export interface Frame {
  /** For example "inorder(40)". */
  label: string;
  /** What the call is doing or waiting for. */
  doing: string;
}

export interface TravState {
  nodes: TravPicNode[];
  columns: number;
  levels: number;
  order?: Order;
  /** The call stack, bottom first (recursive orders), or the queue, front first (level order). */
  frames: Frame[];
  queue: number[];
  output: number[];
}

export const emptyTraversal: TravState = { nodes: [], columns: 7, levels: 2, frames: [], queue: [], output: [] };

/** The deepest level a node may sit on, so the drawing always fits. The root is level 0. */
export const MAX_LEVEL = 6;

export const traversalPseudocode = [
  'insert(x):',
  '  start at the root; go left if x is smaller, right if it is larger',
  '  put x in the empty place found (a value already there is ignored)',
  'inorder(node):',
  '  if node.left exists: inorder(node.left)',
  '  visit node',
  '  if node.right exists: inorder(node.right)',
  'preorder(node):',
  '  visit node',
  '  if node.left exists: preorder(node.left)',
  '  if node.right exists: preorder(node.right)',
  'postorder(node):',
  '  if node.left exists: postorder(node.left)',
  '  if node.right exists: postorder(node.right)',
  '  visit node',
  'levelorder(root):',
  '  queue ← [root]',
  '  while queue is not empty:',
  '    node ← take the front of queue; visit node',
  '    add node.left, then node.right, to the back of queue if they exist',
];

/** Where each order's lines are in the pseudocode. */
const LINES: Record<Exclude<Order, 'levelorder'>, { header: number; left: number; visit: number; right: number }> = {
  inorder: { header: 3, left: 4, visit: 5, right: 6 },
  preorder: { header: 7, visit: 8, left: 9, right: 10 },
  postorder: { header: 11, left: 12, right: 13, visit: 14 },
};

/** The order of the three jobs inside each recursive call. */
const JOBS: Record<Exclude<Order, 'levelorder'>, ('left' | 'visit' | 'right')[]> = {
  inorder: ['left', 'visit', 'right'],
  preorder: ['visit', 'left', 'right'],
  postorder: ['left', 'right', 'visit'],
};

interface Node {
  value: number;
  left?: Node;
  right?: Node;
  parent?: Node;
}

/** Carries out the inserts and traversals and records every step. */
export function runTraversals(ops: Op[]): Step<TravState>[] {
  const steps: Step<TravState>[] = [];
  let root: Node | undefined;

  ops.forEach((op, index) => {
    let tones = new Map<number, Tone>();
    let lit = new Set<number>();
    let tag: { value: number; text: string } | undefined;
    let frames: Frame[] = [];
    let queue: number[] = [];
    let output: number[] = [];
    let order: Order | undefined;

    const snap = (line: number, note: string, extra: { result?: string; error?: boolean } = {}) => {
      // Columns are the in-order places, so every left subtree sits left of its parent.
      const nodes: TravPicNode[] = [];
      let column = 0;
      const place = (node: Node | undefined, level: number) => {
        if (!node) return;
        place(node.left, level + 1);
        const visit = output.indexOf(node.value);
        nodes.push({
          value: node.value,
          parent: node.parent?.value,
          tone: tones.get(node.value) ?? (visit >= 0 ? 'done' : 'idle'),
          column: column++,
          level,
          visit: visit >= 0 ? visit + 1 : undefined,
          tag: tag?.value === node.value ? tag.text : undefined,
          lit: lit.has(node.value),
        });
        place(node.right, level + 1);
      };
      place(root, 0);
      steps.push({
        op: index,
        line,
        note,
        ...extra,
        state: {
          nodes,
          columns: nodes.length,
          levels: 0,
          order,
          frames: frames.map((frame) => ({ ...frame })),
          queue: [...queue],
          output: [...output],
        },
      });
    };

    if (op.name === 'insert') {
      const x = op.value!;
      if (!root) {
        root = { value: x };
        tones = new Map([[x, 'done']]);
        tag = { value: x, text: 'root' };
        snap(2, `The tree is empty, so ${x} becomes the root.`);
        return;
      }
      let cur = root;
      let level = 0;
      for (;;) {
        tones = new Map([[cur.value, 'look']]);
        tag = { value: cur.value, text: 'cur' };
        // The edge into cur is part of the walk from the moment cur is reached.
        lit.add(cur.value);
        if (x === cur.value) {
          snap(2, `${x} is already in the tree, so it is ignored: a search tree keeps one copy of each value.`);
          return;
        }
        const side = x < cur.value ? 'left' : 'right';
        const next = side === 'left' ? cur.left : cur.right;
        if (!next && level + 1 > MAX_LEVEL) {
          snap(2, `${x} would go ${MAX_LEVEL + 2} levels deep, which is too deep to draw here. It is left out; try values that keep the tree bushier.`, {
            error: true,
          });
          return;
        }
        snap(
          1,
          `${x} is ${side === 'left' ? 'smaller' : 'larger'} than ${cur.value}, so go ${side}${next ? `, to ${next.value}` : ''}.${
            next ? '' : ` There is no ${side} child.`
          }`,
        );
        if (!next) {
          const node: Node = { value: x, parent: cur };
          if (side === 'left') cur.left = node;
          else cur.right = node;
          tones = new Map([[x, 'done']]);
          lit = new Set([...lit, x]);
          tag = { value: x, text: 'new' };
          snap(2, `${x} goes in the empty place as the ${side} child of ${cur.value}.`);
          return;
        }
        cur = next;
        level++;
      }
    }

    order = op.name as Order;
    tag = undefined;
    if (!root) {
      snap(order === 'levelorder' ? 16 : LINES[order].header, `The tree is empty, so there is nothing to visit.`, { result: `${order}: (empty)` });
      return;
    }

    /** The nodes whose calls are still open are drawn with an outline; the one being worked on is yellow. */
    const visit = (node: Node, line: number, note: string) => {
      output.push(node.value);
      tones.set(node.value, 'look');
      tag = { value: node.value, text: 'visit' };
      snap(line, note, { result: `${order}: ${output.join(' ')}` });
      tones.delete(node.value);
    };

    if (order === 'levelorder') {
      queue = [root.value];
      tones = new Map([[root.value, 'waiting']]);
      snap(16, `Level order uses a queue (first in, first out). It starts with just the root, ${root.value}.`);
      const byValue = new Map<number, Node>();
      const collect = (node?: Node) => {
        if (!node) return;
        byValue.set(node.value, node);
        collect(node.left);
        collect(node.right);
      };
      collect(root);
      while (queue.length > 0) {
        const node = byValue.get(queue.shift()!)!;
        const kids = [node.left, node.right].filter((kid): kid is Node => kid !== undefined);
        visit(node, 18, `Take ${node.value} from the front of the queue and visit it. It is number ${output.length + 1} in the order.`);
        for (const kid of kids) {
          queue.push(kid.value);
          tones.set(kid.value, 'waiting');
        }
        tag = { value: node.value, text: 'node' };
        snap(
          19,
          kids.length === 0
            ? `${node.value} has no children, so nothing joins the queue.${queue.length ? ` Next in line: ${queue[0]}.` : ' The queue is empty.'}`
            : `${kids.map((kid) => kid.value).join(' and ')} join${kids.length === 1 ? 's' : ''} the back of the queue. They wait until every node above them has been visited.`,
        );
      }
      tag = undefined;
      snap(17, `The queue is empty, so every node has been visited, level by level from the top: ${output.join(', ')}.`, {
        result: `${order}: ${output.join(' ')}`,
      });
      return;
    }

    const lines = LINES[order];
    const jobs = JOBS[order];
    const name = order;
    const call = (node: Node, line: number, note: string) => {
      frames.push({ label: `${name}(${node.value})`, doing: `starting` });
      tones.set(node.value, 'path');
      tag = { value: node.value, text: 'node' };
      snap(line, note);
      for (const job of jobs) {
        const top = frames[frames.length - 1];
        if (job === 'visit') {
          top.doing = 'visiting';
          const leftDone = node.left ? `its left subtree is finished` : `it has no left child`;
          const why =
            order === 'inorder'
              ? `${leftDone}, so visit ${node.value} now, before its right subtree.`
              : order === 'preorder'
                ? `preorder visits a node first, before either subtree.`
                : `both subtrees are finished, so visit ${node.value} last.`;
          visit(node, lines.visit, `${order === 'preorder' ? `In ${name}(${node.value}), ` : `${name}(${node.value}): `}${why}`);
          tones.set(node.value, 'done');
          tag = { value: node.value, text: 'node' };
          continue;
        }
        const kid = job === 'left' ? node.left : node.right;
        if (!kid) continue;
        top.doing = `waiting for ${job} subtree`;
        tones.set(node.value, tones.get(node.value) === 'done' ? 'done' : 'path');
        call(kid, job === 'left' ? lines.left : lines.right, `${node.value} has a ${job} child, ${kid.value}. Call ${name}(${kid.value}); ${name}(${node.value}) waits on the stack until it returns.`);
        tag = { value: node.value, text: 'node' };
      }
      frames.pop();
      const back = frames[frames.length - 1];
      tones.set(node.value, 'done');
      tag = undefined;
      snap(
        jobs[jobs.length - 1] === 'visit' ? lines.visit : lines.right,
        back
          ? `${name}(${node.value}) is finished, so it returns. Back in ${back.label}.`
          : `${name}(${node.value}) returns, and the stack is empty. Every node has been visited: ${output.join(', ')}.`,
        back ? {} : { result: `${order}: ${output.join(' ')}` },
      );
    };
    tones = new Map();
    output = [];
    frames = [];
    call(
      root,
      lines.header,
      `Call ${name}(${root.value}) on the root. Each call goes on the call stack, and it ${
        order === 'inorder' ? 'visits its node between its left and right subtrees' : order === 'preorder' ? 'visits its node before both subtrees' : 'visits its node after both subtrees'
      }.`,
    );
  });

  // Every step keeps room for the biggest tree of the run, and a small tree sits in the middle.
  let columns = emptyTraversal.columns;
  let levels = 1;
  for (const step of steps) {
    columns = Math.max(columns, step.state.nodes.length);
    for (const node of step.state.nodes) levels = Math.max(levels, node.level);
  }
  for (const step of steps) {
    const shift = (columns - step.state.nodes.length) / 2;
    step.state.columns = columns;
    step.state.levels = levels;
    for (const node of step.state.nodes) node.column += shift;
  }
  return steps;
}
