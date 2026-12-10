// The AVL tree page: the tree with each node's height and balance factor
// under it, nodes that glide to their new places during a rotation, and a
// few running totals. The steps come from logic/avl.ts.

import { Counter, CounterRow } from '../../components/ui';
import { Stage } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { pseudocode, sources } from './code/avl';
import { emptyAvl, runAvl, type AvlState } from './logic/avl';
import { inOrderValues } from './logic/tree';
import { BinaryTreeSvg, leastHeight, treeHeight } from './parts';

function AvlView({ state }: { state: AvlState }) {
  const values = inOrderValues(state);
  const root = state.nodes.find((node) => node.id === state.root);
  const label = root
    ? `AVL tree with root ${root.value}, ${values.length} nodes and height ${treeHeight(state)}. Values in order: ${values.join(', ')}.`
    : 'An empty AVL tree.';
  return (
    <Stage caption="Under each node: h is its height, b its balance factor (left height minus right height). A red box marks a node out of balance; z, y and x are the nodes a rotation moves.">
      <div className="flex flex-col gap-5">
        <BinaryTreeSvg picture={state} label={label} />
        <CounterRow>
          <Counter label="Nodes" value={state.nodes.length} />
          <Counter label="Height" value={treeHeight(state)} />
          <Counter label="Least possible height" value={leastHeight(state.nodes.length)} />
          <Counter label="Rotations so far" value={state.rotations} />
        </CounterRow>
      </div>
    </Stage>
  );
}

export const avl = defineStructure<AvlState>({
  id: 'avl-tree',
  name: 'AVL tree',
  aka: 'Adelson-Velsky and Landis tree, height-balanced tree',
  summary:
    'A binary search tree that rebalances itself with rotations after every insert and delete, so its height stays close to log n and every operation stays fast.',
  stats: [
    { label: 'Search', value: 'O(log n)' },
    { label: 'Insert, delete', value: 'O(log n)' },
    { label: 'Height at most', value: '1.44 log₂ n' },
    { label: 'Balance factor', value: '−1, 0 or +1' },
    { label: 'Invented', value: '1962' },
  ],
  howItWorks: [
    'Every node stores its height: a leaf has height 1 and an empty subtree counts as 0. Its balance factor is the height of its left subtree minus the height of its right subtree.',
    'The AVL rule says every balance factor is −1, 0 or +1. A tree that keeps this rule is never more than about 1.44 times as tall as the best possible tree, so search, insert and delete take O(log n) steps.',
    'Insert and delete start out like a plain binary search tree. Then, on the way back up the path, each node updates its height and balance factor.',
    'A node whose balance factor reaches +2 or −2 is fixed with a rotation: three pointers change, the taller side moves up one level, and the values stay in sorted order.',
    'Left-left and right-right: the taller child leans the same way as the node, and one rotation fixes it. Left-right and right-left: the child leans the other way, so it is rotated first to line it up, then the node itself is rotated.',
    'After an insert, one single or double rotation is always enough. A delete can need a rotation at every level on the way up.',
  ],
  pseudocode,
  sources,
  operations: [
    { name: 'insert', takesValue: true },
    { name: 'delete', takesValue: true },
    { name: 'search', takesValue: true },
  ],
  defaultOps: 'insert 30, insert 20, insert 10, insert 40, insert 50, insert 25, insert 22, insert 23, delete 50, search 22',
  presets: [
    { label: 'All four rotations', ops: 'insert 30, insert 20, insert 10, insert 40, insert 50, insert 25, insert 22, insert 23, delete 50, search 22' },
    { label: 'Sorted input stays short', ops: 'insert 10, insert 20, insert 30, insert 40, insert 50, insert 60, insert 70, search 70' },
    { label: 'Delete with two children', ops: 'insert 50, insert 30, insert 70, insert 20, insert 40, insert 60, insert 80, insert 65, delete 50, search 65' },
    { label: 'Delete causes a rotation', ops: 'insert 20, insert 10, insert 30, insert 40, delete 10' },
    { label: 'Missing values', ops: 'insert 41, insert 20, insert 65, search 50, delete 99, insert 20' },
  ],
  empty: emptyAvl,
  run: runAvl,
  View: AvlView,
});
