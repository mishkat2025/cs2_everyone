// The picture of a binary tree that the AVL and red-black steps carry. The
// logic files fill it in; ../parts.tsx draws it. No React here.

import type { Step } from '../../../structures/types';

/** What the current step is doing to a node. */
export type Mark = 'active' | 'new' | 'found' | 'removed';

export interface PicNode {
  /** Stays the same while the node is in the tree, so the drawing can move it smoothly. */
  id: number;
  value: number;
  left?: number;
  right?: number;
  /** Red-black trees only. */
  colour?: 'red' | 'black';
  mark?: Mark;
  /** Small text under the node, for example its height and balance factor. */
  sub?: string;
  /** Draws the small text in a warning box: the node is out of balance. */
  alert?: boolean;
  /** A pointer name beside the node: cur, z, y, x, p, u, g ... */
  tag?: string;
}

export interface TreePicture {
  nodes: PicNode[];
  root?: number;
  /**
   * How many columns and levels the drawing keeps room for. Every step of a
   * run gets the largest values of the whole run, so the picture keeps one
   * size while the tree grows and shrinks.
   */
  columns: number;
  levels: number;
}

/** The fewest columns the drawing makes room for, so a small tree is not blown up. */
export const MIN_COLUMNS = 7;

export const emptyPicture: TreePicture = { nodes: [], columns: MIN_COLUMNS, levels: 0 };

/** How deep the deepest node is (the root is level 0). An empty tree gives 0. */
export function deepestLevel(picture: TreePicture): number {
  const byId = new Map(picture.nodes.map((node) => [node.id, node]));
  const walk = (id: number | undefined, level: number): number => {
    const node = id === undefined ? undefined : byId.get(id);
    if (!node) return level - 1;
    return Math.max(walk(node.left, level + 1), walk(node.right, level + 1));
  };
  return Math.max(0, walk(picture.root, 0));
}

/** Gives every step of a run the same room: the most nodes and the deepest level that any step shows. */
export function fitRoom<S extends TreePicture>(steps: Step<S>[]): Step<S>[] {
  let columns = MIN_COLUMNS;
  let levels = 0;
  for (const step of steps) {
    columns = Math.max(columns, step.state.nodes.length);
    levels = Math.max(levels, deepestLevel(step.state));
  }
  for (const step of steps) {
    step.state.columns = columns;
    step.state.levels = levels;
  }
  return steps;
}

/** The values read left to right (in-order). For a search tree they come out sorted. */
export function inOrderValues(picture: TreePicture): number[] {
  const byId = new Map(picture.nodes.map((node) => [node.id, node]));
  const out: number[] = [];
  const walk = (id: number | undefined) => {
    const node = id === undefined ? undefined : byId.get(id);
    if (!node) return;
    walk(node.left);
    out.push(node.value);
    walk(node.right);
  };
  walk(picture.root);
  return out;
}

/** A sign in front of every non-zero number, with a real minus sign: +2, 0, −1. */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
