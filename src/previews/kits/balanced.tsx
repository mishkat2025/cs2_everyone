// The previews for the three balanced search trees: the AVL tree, the red-black tree and the B-tree. Each one
// is a short run of the tree's own steps (the same function its page plays) on a few inserts in rising order:
// the input that turns a plain search tree into a long chain, so each tree has to show how it stays level.
//
// A run has many steps that only walk down the tree. The preview keeps the steps where the picture changes
// (a node arrives, a node goes out of balance, a rotation, a recolour, a split), so the few frames there is
// room for all show the tree repairing itself.

import type { Op, Step } from '../../structures/types';
import { runAvl } from '../../packs/balanced/logic/avl';
import { emptyBTree, runBTree, shape, type BPicNode, type BState } from '../../packs/balanced/logic/bTree';
import { runRedBlack } from '../../packs/balanced/logic/redBlack';
import { inOrderValues, type Mark, type PicNode, type TreePicture } from '../../packs/balanced/logic/tree';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Line, PAD, WIDTH, fill, inkOn, stroke, type Tone } from '../parts';

export const ids = ['avl-tree', 'red-black-tree', 'b-tree'];

/** The values each preview inserts, in this order. */
export const INPUTS: Record<string, number[]> = {
  // Five values in rising order. A plain search tree would become a chain of five; here the chain goes out of
  // balance twice (at 1, then at 3) and one left rotation fixes it each time.
  'avl-tree': [1, 2, 3, 4, 5],
  // Four values in rising order: enough for both repairs. The 3 has no uncle, so the tree rotates; the 4 has
  // a red uncle, so the tree only recolours.
  'red-black-tree': [1, 2, 3, 4],
  // Six values in rising order. A node holds three keys, so the 4 finds the root full and splits it (the tree
  // gets taller), and the 6 finds a full leaf and splits that (the tree gets wider).
  'b-tree': [1, 2, 3, 4, 5, 6],
};

const inserts = (values: number[]): Op[] => values.map((value) => ({ name: 'insert', value }));

// ---------- The two binary trees ----------

/** One node of a binary tree, placed in the picture. */
interface TreeDot {
  id: number;
  value: number;
  x: number;
  y: number;
  parent?: number;
  /** The fill: what the step does to the node, or for a red-black tree the node's own colour. */
  tone: Tone;
  /** Red-black trees only: the node's own colour. */
  red?: boolean;
  /** Red-black trees only: what the step does to the node, drawn as a ring round it. */
  ring?: Tone;
}

export interface BinaryFrame {
  kind: 'avl' | 'red-black';
  dots: TreeDot[];
  root?: number;
  /** Rotations so far in the run, as the steps count them. */
  rotations: number;
}

type BinaryState = TreePicture & { rotations: number };

/** Everything about a binary tree's picture that the preview draws, except the marks. */
const binarySignature = (state: TreePicture) =>
  `${state.root}|` + state.nodes.map((node) => [node.id, node.value, node.left, node.right, node.colour, node.alert ? '!' : ''].join(':')).join(',');

/** The steps where the picture is not the one before it. */
function changes<S>(steps: Step<S>[], signature: (state: S) => string, before?: string): { step: Step<S>; previous?: Step<S> }[] {
  const kept: { step: Step<S>; previous?: Step<S> }[] = [];
  let last = before;
  steps.forEach((step, i) => {
    const now = signature(step.state);
    if (now !== last) kept.push({ step, previous: steps[i - 1] });
    last = now;
  });
  return kept;
}

const NODE_R = 5;
/** Red-black trees: the ring that shows what the step does sits clear of the node's own outline. */
const RING_R = NODE_R + 2;
const RING_W = 1.2;
/** The farthest any part of a node reaches from its centre (the ring's outer edge), for the bounds test. */
export const NODE_REACH = RING_R + RING_W / 2;
// Node centres stay this far in, so even a ringed node keeps inside the 6-unit padding.
const TREE_TOP = 14;
const TREE_BOTTOM = 42;
const TREE_LEFT = 14;
const TREE_RIGHT = WIDTH - 14;

/** A node that the step marks: yellow while looked at, pink when a rotation has just moved it. */
const markTone = (mark: Mark | undefined, turned: boolean): Tone | undefined =>
  mark === undefined ? undefined : mark === 'active' ? (turned ? 'move' : 'look') : mark === 'removed' ? 'move' : 'done';

function binaryFrames(kind: BinaryFrame['kind'], steps: Step<BinaryState>[]): BinaryFrame[] {
  const final = steps[steps.length - 1].state;
  // A search tree read left to right is in order, so a value's column never changes: its rank among the final
  // values. A rotation then only moves nodes up and down, which is what a rotation is.
  const order = inOrderValues(final);
  const x = (value: number) => (order.length < 2 ? WIDTH / 2 : TREE_LEFT + (order.indexOf(value) * (TREE_RIGHT - TREE_LEFT)) / (order.length - 1));
  // The run's deepest level, as the steps themselves report it, so the picture keeps one size.
  const y = (level: number) => (final.levels < 1 ? (TREE_TOP + TREE_BOTTOM) / 2 : TREE_TOP + (level * (TREE_BOTTOM - TREE_TOP)) / final.levels);

  const frameOf = ({ step, previous }: { step: Step<BinaryState>; previous?: Step<BinaryState> }): BinaryFrame => {
    const state = step.state;
    const turned = state.rotations > (previous?.state.rotations ?? 0);
    const byId = new Map(state.nodes.map((node) => [node.id, node]));
    const dots: TreeDot[] = [];
    const walk = (id: number | undefined, level: number, parent?: number) => {
      const node: PicNode | undefined = id === undefined ? undefined : byId.get(id);
      if (!node) return;
      const marked = markTone(node.mark, turned);
      const dot: TreeDot = { id: node.id, value: node.value, x: x(node.value), y: y(level), parent, tone: node.alert ? 'danger' : (marked ?? 'idle') };
      if (kind === 'red-black') {
        dot.red = node.colour === 'red';
        dot.tone = dot.red ? 'danger' : 'idle';
        dot.ring = marked;
      }
      dots.push(dot);
      walk(node.left, level + 1, node.id);
      walk(node.right, level + 1, node.id);
    };
    walk(state.root, 0);
    // Always in the same order, so each circle keeps its node and can glide to its new place.
    dots.sort((a, b) => a.id - b.id);
    return { kind, dots, root: state.root, rotations: state.rotations };
  };

  return sample(changes(steps, binarySignature).map(frameOf));
}

function BinaryPicture({ frame }: { frame: BinaryFrame }) {
  const byId = new Map(frame.dots.map((dot) => [dot.id, dot]));
  return (
    <Canvas>
      {frame.dots.map((dot) => {
        const parent = dot.parent === undefined ? undefined : byId.get(dot.parent);
        return parent && <Line key={`edge-${dot.id}`} from={[parent.x, parent.y]} to={[dot.x, dot.y]} />;
      })}
      {frame.dots.map((dot) => (
        <g key={dot.id} className="preview-move" style={{ transform: `translate(${dot.x}px, ${dot.y}px)` }}>
          {dot.ring && <circle r={RING_R} strokeWidth={RING_W} className={`fill-none ${stroke[dot.ring]}`} />}
          <circle r={NODE_R} strokeWidth={frame.kind === 'red-black' && !dot.red ? 1.5 : 0} className={`preview-colour stroke-ink ${fill[dot.tone]}`} />
          <text y={2.5} textAnchor="middle" fontSize={7} fontWeight={700} className={inkOn[dot.tone]}>
            {dot.value}
          </text>
        </g>
      ))}
    </Canvas>
  );
}

// ---------- The B-tree ----------

/** One key, placed in the picture. It keeps its value for the whole run, so it can glide when a split moves it. */
interface KeyBox {
  value: number;
  /** The node that holds it, and its place among that node's keys. */
  node: number;
  at: number;
  x: number;
  y: number;
  tone: Tone;
}

export interface BTreeFrame {
  kind: 'b-tree';
  /** The outline of each node: its left edge, top and width. */
  nodes: { id: number; x: number; y: number; width: number }[];
  keys: KeyBox[];
  /** A line from a node down to each of its children. */
  edges: { child: number; from: [number, number]; to: [number, number] }[];
  root: number;
  /** Splits so far in the run, as the steps count them. */
  splits: number;
}

const KEY_W = 7;
const KEY_H = 10;
/** From one key's left edge to the next one's. */
const KEY_STEP = 8;
const B_TOP = 8;
const B_BOTTOM = 38;

const bSignature = (state: BState) => `${state.root}|` + state.nodes.map((node) => `${node.id}:${node.keys.join(' ')}:${node.children.join(' ')}`).join(',');

const keyTone: Record<Mark, Tone> = { active: 'look', new: 'done', found: 'done', removed: 'move' };

function bFrame(state: BState, levels: number): BTreeFrame {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const leaves = shape(state).leaves;
  const frame: BTreeFrame = { kind: 'b-tree', nodes: [], keys: [], edges: [], root: state.root, splits: state.splits };
  const top = (depth: number) => B_TOP + (depth * (B_BOTTOM - B_TOP)) / Math.max(levels - 1, 1);
  const widthOf = (node: BPicNode) => Math.max(node.keys.length, 1) * KEY_STEP + 1;

  /** Places a node and everything under it, and returns the node's centre. */
  const place = (id: number, depth: number): number => {
    const node = byId.get(id)!;
    const centres = node.children.map((child) => place(child, depth + 1));
    // The leaves share the width evenly; a node above sits over the middle of its children.
    const centre = centres.length > 0 ? (centres[0] + centres[centres.length - 1]) / 2 : PAD + ((leaves.indexOf(node) + 0.5) * (WIDTH - 2 * PAD)) / leaves.length;
    const width = widthOf(node);
    const left = centre - width / 2;
    frame.nodes.push({ id, x: left, y: top(depth) - 1, width });
    node.keys.forEach((value, at) => {
      const mark = node.keyMarks?.[value];
      frame.keys.push({ value, node: id, at, x: left + 1 + at * KEY_STEP, y: top(depth), tone: mark ? keyTone[mark] : 'idle' });
    });
    node.children.forEach((child, i) => {
      const from = left + (i * width) / (node.children.length - 1);
      frame.edges.push({ child, from: [from, top(depth) + KEY_H + 1], to: [centres[i], top(depth + 1) - 1] });
    });
    return centre;
  };
  place(state.root, 0);
  // Always in the same order, so each box keeps its key and can glide to its new place.
  frame.keys.sort((a, b) => a.value - b.value);
  frame.nodes.sort((a, b) => a.id - b.id);
  return frame;
}

function bTreeFrames(): BTreeFrame[] {
  const steps = runBTree(inserts(INPUTS['b-tree']));
  // The run's tallest tree, as the steps themselves report it, so the root stays at the top all along.
  const levels = steps[steps.length - 1].state.levels;
  const kept = changes(steps, bSignature, bSignature(emptyBTree));
  // The first frame is the empty tree the page starts from: one node with no keys.
  return sample([bFrame(emptyBTree, levels), ...kept.map(({ step }) => bFrame(step.state, levels))]);
}

function BTreePicture({ frame }: { frame: BTreeFrame }) {
  return (
    <Canvas>
      {frame.edges.map((edge) => (
        <Line key={`edge-${edge.child}`} from={edge.from} to={edge.to} />
      ))}
      {frame.nodes.map((node) => (
        <Box key={`node-${node.id}`} w={node.width} h={KEY_H + 2} tone="faint" slide={{ x: node.x, y: node.y }} />
      ))}
      {frame.keys.map((key) => (
        <Box key={key.value} w={KEY_W} h={KEY_H} tone={key.tone} text={key.value} size={7} slide={{ x: key.x, y: key.y }} />
      ))}
    </Canvas>
  );
}

// ---------- The kit ----------

export type BalancedFrame = BinaryFrame | BTreeFrame;

function frames(id: string): BalancedFrame[] | undefined {
  if (id === 'avl-tree') return binaryFrames('avl', runAvl(inserts(INPUTS[id])));
  if (id === 'red-black-tree') return binaryFrames('red-black', runRedBlack(inserts(INPUTS[id])));
  if (id === 'b-tree') return bTreeFrames();
  return undefined;
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as BalancedFrame;
  return one.kind === 'b-tree' ? <BTreePicture frame={one} /> : <BinaryPicture frame={one} />;
}

// At rest the finished tree shows: a level tree is the point of all three topics.
export const kit: PreviewKit = { frames, Picture, rest: 'last' };
