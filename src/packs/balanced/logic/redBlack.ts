// A red-black tree: a binary search tree whose nodes are coloured red or
// black, with rules that keep every path from the root within a factor of two
// of every other. Insert adds a red leaf, then repairs any red node with a red
// parent, one case at a time: recolour when the uncle is red, rotate when it
// is black. This file works out the steps; ../redBlack.tsx draws them.
//
// The fix-up is the one in Cormen, Leiserson, Rivest and Stein, Introduction
// to Algorithms, chapter 13, with empty children counted as black.

import type { Op, Step } from '../../../structures/types';
import { emptyPicture, fitRoom, type Mark, type PicNode, type TreePicture } from './tree';

export interface RbState extends TreePicture {
  /** Running totals for the whole run. */
  rotations: number;
  recolours: number;
}

export const emptyRb: RbState = { ...emptyPicture, rotations: 0, recolours: 0 };

type Colour = 'red' | 'black';
type Side = 'left' | 'right';
const other = (side: Side): Side => (side === 'left' ? 'right' : 'left');

interface RbNode {
  id: number;
  value: number;
  colour: Colour;
  left?: number;
  right?: number;
  parent?: number;
}

// Pseudocode lines (see ../code/redBlack.ts).
const L = {
  duplicate: 3,
  walk: 4,
  add: 5,
  loop: 8,
  uncleRed: 10,
  recolour: 11,
  uncleBlack: 12,
  bend: 14,
  line: 15,
  root: 16,
  searchFound: 20,
  searchStep: 21,
  searchMissing: 22,
} as const;

/** Which of the red-black rules a picture keeps right now. During a fix-up some are broken for a few steps. */
export interface RbRules {
  rootBlack: boolean;
  noRedRed: boolean;
  /** The number of black nodes on every path from the root down to an empty spot, or undefined if the paths disagree. */
  blackHeight?: number;
}

export function checkRules(picture: TreePicture): RbRules {
  const byId = new Map(picture.nodes.map((node) => [node.id, node]));
  let noRedRed = true;
  let even = true;
  // Black nodes from this node down to an empty spot, counting this node.
  const walk = (id: number | undefined, parentRed: boolean): number => {
    const node = id === undefined ? undefined : byId.get(id);
    if (!node) return 0;
    const red = node.colour === 'red';
    if (red && parentRed) noRedRed = false;
    const left = walk(node.left, red);
    const right = walk(node.right, red);
    if (left !== right) even = false;
    return Math.max(left, right) + (red ? 0 : 1);
  };
  const height = walk(picture.root, false);
  const root = picture.root === undefined ? undefined : byId.get(picture.root);
  return { rootBlack: !root || root.colour === 'black', noRedRed, blackHeight: even ? height : undefined };
}

export function runRedBlack(ops: Op[]): Step<RbState>[] {
  const steps: Step<RbState>[] = [];
  const nodes = new Map<number, RbNode>();
  let root: number | undefined;
  let nextId = 0;
  let rotations = 0;
  let recolours = 0;

  const get = (id: number) => nodes.get(id)!;
  const isRed = (id: number | undefined) => id !== undefined && get(id).colour === 'red';
  const sideOf = (id: number): Side => (get(get(id).parent!).left === id ? 'left' : 'right');
  const paint = (id: number, colour: Colour) => {
    if (get(id).colour !== colour) recolours++;
    get(id).colour = colour;
  };

  /**
   * Lifts one of x's children into x's place. Rotating left lifts the right
   * child, and x goes down to the left; rotating right is the mirror image.
   */
  const rotate = (x: number, direction: Side) => {
    const xNode = get(x);
    const y = direction === 'left' ? xNode.right! : xNode.left!;
    const yNode = get(y);
    const moved = direction === 'left' ? yNode.left : yNode.right;
    if (direction === 'left') {
      xNode.right = moved;
      yNode.left = x;
    } else {
      xNode.left = moved;
      yNode.right = x;
    }
    if (moved !== undefined) get(moved).parent = x;
    yNode.parent = xNode.parent;
    if (xNode.parent === undefined) root = y;
    else if (get(xNode.parent).left === x) get(xNode.parent).left = y;
    else get(xNode.parent).right = y;
    xNode.parent = y;
    rotations++;
  };

  ops.forEach((op, index) => {
    const v = op.value!;
    const snap = (line: number, note: string, extra: { marks?: Record<number, Mark>; tags?: Record<number, string>; result?: string } = {}) => {
      const pic: PicNode[] = [...nodes.values()].map((node) => ({
        id: node.id,
        value: node.value,
        left: node.left,
        right: node.right,
        colour: node.colour,
        sub: node.colour === 'red' ? 'R' : 'B',
        mark: extra.marks?.[node.id],
        tag: extra.tags?.[node.id],
      }));
      steps.push({ op: index, line, note, result: extra.result, state: { nodes: pic, root, columns: 0, levels: 0, rotations, recolours } });
    };
    const colourWord = (id: number | undefined) => (id === undefined ? 'empty' : get(id).colour);

    if (op.name === 'search') {
      let cur = root;
      let looked = 0;
      while (cur !== undefined) {
        const node = get(cur);
        looked++;
        if (v === node.value) {
          snap(L.searchFound, `${v} is here. Found after ${looked} ${looked === 1 ? 'comparison' : 'comparisons'}. The colours play no part in a search.`, {
            marks: { [cur]: 'found' },
            tags: { [cur]: 'cur' },
            result: `search ${v}: found`,
          });
          return;
        }
        const side: Side = v < node.value ? 'left' : 'right';
        const next = node[side];
        snap(
          L.searchStep,
          `${v} is ${side === 'left' ? 'smaller' : 'larger'} than ${node.value}, so go ${side}.` + (next === undefined ? ' There is nothing there.' : ''),
          { marks: { [cur]: 'active' }, tags: { [cur]: 'cur' } },
        );
        cur = next;
      }
      snap(L.searchMissing, root === undefined ? `The tree is empty, so ${v} is not in it.` : `The path ran off the tree, so ${v} is not in it.`, {
        result: `search ${v}: not found`,
      });
      return;
    }

    // Insert: walk down as in a plain binary search tree.
    let cur = root;
    let parent: number | undefined;
    while (cur !== undefined) {
      const node = get(cur);
      if (v === node.value) {
        snap(L.duplicate, `${v} is already in the tree. Each value is kept once, so nothing changes.`, { marks: { [cur]: 'found' }, tags: { [cur]: 'cur' } });
        return;
      }
      const side: Side = v < node.value ? 'left' : 'right';
      const next = node[side];
      snap(
        L.walk,
        `${v} is ${side === 'left' ? 'smaller' : 'larger'} than ${node.value}, so go ${side}.` +
          (next === undefined ? ` ${node.value} has no ${side} child, so the new node goes there.` : ''),
        { marks: { [cur]: 'active' }, tags: { [cur]: 'cur' } },
      );
      parent = cur;
      cur = next;
    }

    const id = nextId++;
    nodes.set(id, { id, value: v, colour: 'red', parent });
    if (parent === undefined) root = id;
    else if (v < get(parent).value) get(parent).left = id;
    else get(parent).right = id;
    snap(
      L.add,
      parent === undefined
        ? `The tree is empty, so ${v} becomes the root. Like every new node it starts out red.`
        : `${v} goes in as a red leaf under ${get(parent).value}. A new node is red so that no path gains a black node.`,
      { marks: { [id]: 'new' }, tags: { [id]: 'x' } },
    );

    // Fix-up: repair a red node whose parent is red, moving up the tree.
    let x = id;
    let first = true;
    for (;;) {
      const xNode = get(x);
      if (xNode.parent === undefined) {
        if (!first) snap(L.loop, `x is now the root, so it has no parent to clash with. The loop stops.`, { marks: { [x]: 'active' }, tags: { [x]: 'x' } });
        break;
      }
      const p = xNode.parent;
      if (!isRed(p)) {
        snap(
          L.loop,
          `x (${xNode.value}) has a black parent, ${get(p).value}, so no red node has a red child. The loop stops.`,
          { marks: { [x]: 'active' }, tags: { [x]: 'x', [p]: 'p' } },
        );
        break;
      }
      first = false;
      // A red parent is never the root, so the grandparent exists.
      const g = get(p).parent!;
      const pSide = sideOf(p);
      const u = get(g)[other(pSide)];
      const family = { [x]: 'x', [p]: 'p', [g]: 'g', ...(u === undefined ? {} : { [u]: 'u' }) };
      const clash = `x (${xNode.value}) and its parent p (${get(p).value}) are both red, which breaks the rule that a red node has no red child.`;
      const uncle = u === undefined ? `g (${get(g).value}) has no other child, and an empty spot counts as black` : `the uncle u (${get(u).value}), g's other child, is ${colourWord(u)}`;

      if (isRed(u)) {
        snap(L.uncleRed, `${clash} Look at the uncle: ${uncle}. That is the recolour case.`, { marks: { [x]: 'active', [p]: 'active' }, tags: family });
        paint(p, 'black');
        paint(u!, 'black');
        paint(g, 'red');
        snap(
          L.recolour,
          `Recolour: p (${get(p).value}) and u (${get(u!).value}) turn black and g (${get(g).value}) turns red. Every path through g still meets the same number of black nodes. ` +
            `But g is red now and may clash with its own parent, so x moves up to g.`,
          { marks: { [p]: 'active', [u!]: 'active', [g]: 'active' }, tags: { [g]: 'x' } },
        );
        x = g;
        continue;
      }

      snap(L.uncleBlack, `${clash} Look at the uncle: ${uncle}. Recolouring is not enough here, so rotate.`, {
        marks: { [x]: 'active', [p]: 'active' },
        tags: family,
      });

      let lower = x;
      let upper = p;
      if (sideOf(x) !== pSide) {
        // x is the inner grandchild: g, p and x make a bend. Rotate it straight first.
        rotate(p, pSide);
        lower = p;
        upper = x;
        snap(
          L.bend,
          `x is on the inside: it is a ${other(pSide)} child, but p is a ${pSide} child, so g, p and x make a bend. ` +
            `Rotate ${pSide} at p (${get(p).value}) to straighten it: ${get(x).value} moves up and ${get(p).value} goes down. Now swap the names, so the lower red node is x.`,
          { marks: { [lower]: 'active', [upper]: 'active' }, tags: { [lower]: 'x', [upper]: 'p', [g]: 'g', ...(u === undefined ? {} : { [u]: 'u' }) } },
        );
      }

      const turn = other(pSide);
      paint(upper, 'black');
      paint(g, 'red');
      const lineTags = { [lower]: 'x', [upper]: 'p', [g]: 'g', ...(u === undefined ? {} : { [u]: 'u' }) };
      snap(
        L.line,
        `Now g, p and x are in a straight line. p (${get(upper).value}) turns black and g (${get(g).value}) turns red, ready for a ${turn} rotation at g.`,
        { marks: { [upper]: 'active', [g]: 'active' }, tags: lineTags },
      );
      rotate(g, turn);
      snap(
        L.line,
        `Rotate ${turn} at g: p (${get(upper).value}) moves up into g's place, with x (${get(lower).value}) and g (${get(g).value}) as its two children. ` +
          `p is black and its children are red, so every rule holds again and the fix-up is done.`,
        { marks: { [upper]: 'active', [lower]: 'active', [g]: 'active' }, tags: lineTags },
      );
      break;
    }

    if (isRed(root)) {
      paint(root!, 'black');
      snap(L.root, `The root must be black, so ${get(root!).value} is coloured black. That adds one black node to every path at once, so they all still match.`, {
        marks: { [root!]: 'active' },
      });
    }
  });

  return fitRoom(steps);
}
