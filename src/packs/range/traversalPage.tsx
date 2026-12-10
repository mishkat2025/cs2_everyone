// The tree traversals page: the binary search tree, the call stack (or the
// queue, for level order) that drives the walk beside it, and the visiting
// order growing underneath. The steps come from traversal.ts.

import { Legend, Panel, Swatch, cx } from '../../components/ui';
import { Stage } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { Box, CircleTree, type CircleNode } from './parts';
import { emptyTraversal, runTraversals, traversalPseudocode, type TravState } from './traversal';
import { traversalSources } from './traversalCode';

export const TRAVERSAL_SUMMARY =
  'Four ways to visit every node of a binary tree once: inorder, preorder, postorder and level order. Each order suits a different job, from sorting to copying a tree.';

const ORDER_NAME: Record<string, string> = {
  inorder: 'Inorder: left subtree, node, right subtree',
  preorder: 'Preorder: node, left subtree, right subtree',
  postorder: 'Postorder: left subtree, right subtree, node',
  levelorder: 'Level order: top level first, left to right',
};

function Driver({ state }: { state: TravState }) {
  if (state.order === 'levelorder') {
    return (
      <Panel title="Queue" hint="front first">
        {state.queue.length === 0 ? (
          <p className="m-0 text-sm text-muted">The queue is empty.</p>
        ) : (
          <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Queue, front first">
            {state.queue.map((value, i) => (
              <li key={value} className="flex flex-col items-center gap-1">
                <Box tone="waiting">{value}</Box>
                <span className="h-5 text-xs text-muted">{i === 0 ? 'front' : ''}</span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    );
  }
  const frames = [...state.frames].reverse();
  return (
    <Panel title="Call stack" hint="top first">
      {frames.length === 0 ? (
        <p className="m-0 text-sm text-muted">{state.order ? 'The stack is empty.' : 'No traversal is running.'}</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label="Call stack, top first">
          {frames.map((frame, i) => (
            <li
              key={state.frames.length - i}
              className={cx(
                'flex flex-wrap items-baseline justify-between gap-x-3 rounded-md border px-3 py-1.5 transition-colors duration-200',
                i === 0 ? 'border-compare bg-accent-soft' : 'border-line-strong bg-raised',
              )}
            >
              <span className="font-mono text-sm font-semibold text-ink">{frame.label}</span>
              <span className="text-sm text-ink-2">{frame.doing}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function TraversalView({ state }: { state: TravState }) {
  const nodes: CircleNode[] = state.nodes.map((node) => ({
    id: node.value,
    column: node.column,
    level: node.level,
    label: String(node.value),
    tone: node.tone,
    sub: node.visit ? `#${node.visit}` : undefined,
    tag: node.tag,
    parent: node.parent,
    edgeLit: node.lit,
  }));
  const label =
    state.nodes.length === 0
      ? 'An empty binary search tree.'
      : `A binary search tree of ${state.nodes.length} nodes.${state.output.length ? ` Visited so far: ${state.output.join(', ')}.` : ''}`;

  return (
    <Stage caption="Under a visited node, #k is its place in the visiting order. A yellow outline marks a node whose call is open on the stack and has not visited it yet.">
      <div className="flex flex-col gap-5">
        <Legend>
          <Swatch className="border-2 border-compare bg-raised">Call open, not visited yet</Swatch>
          <Swatch className="bg-plain">Waiting in the queue</Swatch>
          <Swatch className="bg-done">Visited</Swatch>
        </Legend>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_18rem]">
          <CircleTree nodes={nodes} columns={state.columns} levels={state.levels} label={label} emptyText="The tree is empty: insert some values." />
          <Driver state={state} />
        </div>
        <Panel title={state.order ? ORDER_NAME[state.order] : 'Visiting order'} hint={`${state.output.length} of ${state.nodes.length} visited`}>
          {state.output.length === 0 ? (
            <p className="m-0 text-sm text-muted">Nothing visited yet.</p>
          ) : (
            <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Visiting order">
              {state.output.map((value, i) => (
                <li key={value}>
                  <Box tone={i === state.output.length - 1 ? 'look' : 'done'}>{value}</Box>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </Stage>
  );
}

export const treeTraversals = defineStructure<TravState>({
  id: 'tree-traversals',
  name: 'Tree traversals',
  aka: 'depth-first and breadth-first tree walks',
  summary: TRAVERSAL_SUMMARY,
  stats: [
    { label: 'Time', value: 'O(n)' },
    { label: 'Extra memory', value: 'O(height) or O(width)' },
    { label: 'Depth-first orders', value: '3' },
    { label: 'Breadth-first orders', value: '1' },
  ],
  howItWorks: [
    'A traversal visits every node exactly once. Visiting can mean printing the value, adding it up or copying it: the order is what matters.',
    'Inorder, preorder and postorder are depth-first: each call deals with its node and both subtrees, and only the place of the visit changes. The calls wait on the call stack, so the memory used is the height of the tree.',
    'Inorder visits the left subtree, then the node, then the right subtree. In a binary search tree that gives the values in sorted order.',
    'Preorder visits the node before its subtrees, so a parent always comes before its children: inserting the values in that order rebuilds the same tree. Postorder visits the node after its subtrees, which suits deleting a tree or adding up sizes from the bottom.',
    'Level order is breadth-first. A queue holds the nodes waiting their turn: take one from the front, visit it, and put its children at the back. The nodes come out one level at a time.',
    'Each node is visited once and each edge is followed once, so every order takes O(n) time for n nodes.',
  ],
  pseudocode: traversalPseudocode,
  sources: traversalSources,
  operations: [
    { name: 'insert', takesValue: true },
    { name: 'inorder', takesValue: false },
    { name: 'preorder', takesValue: false },
    { name: 'postorder', takesValue: false },
    { name: 'levelorder', takesValue: false },
  ],
  defaultOps: 'insert 50, insert 30, insert 70, insert 20, insert 40, insert 60, insert 80, inorder',
  presets: [
    { label: 'Inorder gives sorted order', ops: 'insert 50, insert 30, insert 70, insert 20, insert 40, insert 60, insert 80, inorder' },
    { label: 'Preorder', ops: 'insert 50, insert 30, insert 70, insert 20, insert 40, insert 60, insert 80, preorder' },
    { label: 'Postorder', ops: 'insert 50, insert 30, insert 70, insert 20, insert 40, insert 60, insert 80, postorder' },
    { label: 'Level order with a queue', ops: 'insert 50, insert 30, insert 70, insert 20, insert 40, insert 60, insert 80, levelorder' },
    { label: 'Lopsided tree', ops: 'insert 40, insert 20, insert 60, insert 10, insert 30, insert 25, insert 35, insert 33, preorder, inorder' },
  ],
  empty: emptyTraversal,
  run: runTraversals,
  View: TraversalView,
});
