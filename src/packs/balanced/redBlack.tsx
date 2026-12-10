// The red-black tree page: the tree with every node labelled R or B, the
// four rules with whether each holds at this step, and a few running totals.
// The steps come from logic/redBlack.ts.

import { Counter, CounterRow, Legend, Panel, Swatch, cx } from '../../components/ui';
import { Stage } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { pseudocode, sources } from './code/redBlack';
import { checkRules, emptyRb, runRedBlack, type RbState } from './logic/redBlack';
import { inOrderValues } from './logic/tree';
import { BinaryTreeSvg, treeHeight } from './parts';

/** One rule, and a word that says whether it holds right now. */
function Rule({ ok, children }: { ok: boolean; children: string }) {
  return (
    <li className="flex items-start gap-3">
      <span
        className={cx(
          'mt-0.5 w-16 shrink-0 rounded-sm border px-1.5 text-center text-sm font-semibold text-ink transition-colors duration-200',
          ok ? 'border-key bg-key-soft' : 'border-danger bg-danger-soft',
        )}
      >
        {ok ? 'holds' : 'broken'}
      </span>
      <span className="text-sm leading-relaxed text-ink-2">{children}</span>
    </li>
  );
}

function RedBlackView({ state }: { state: RbState }) {
  const values = inOrderValues(state);
  const root = state.nodes.find((node) => node.id === state.root);
  const rules = checkRules(state);
  const label = root
    ? `Red-black tree with root ${root.value}, ${values.length} nodes. In order: ${state.nodes
        .slice()
        .sort((a, b) => a.value - b.value)
        .map((node) => `${node.value} ${node.colour}`)
        .join(', ')}.`
    : 'An empty red-black tree.';
  return (
    <Stage caption="R and B under each node give its colour. A ring shows what the step is looking at; x, p, g and u are the new node, its parent, grandparent and uncle.">
      <div className="flex flex-col gap-5">
        <Legend>
          <Swatch className="bg-danger">Red node (R)</Swatch>
          <Swatch className="border-2 border-ink bg-raised">Black node (B)</Swatch>
        </Legend>
        <BinaryTreeSvg picture={state} label={label} />
        <CounterRow>
          <Counter label="Nodes" value={state.nodes.length} />
          <Counter label="Height" value={treeHeight(state)} />
          <Counter label="Black nodes per path" value={rules.blackHeight ?? 'uneven'} />
          <Counter label="Rotations" value={state.rotations} />
          <Counter label="Recolourings" value={state.recolours} />
        </CounterRow>
        <Panel title="The rules, at this step">
          <ol className="m-0 grid list-none gap-2 p-0 xl:grid-cols-2">
            <Rule ok>Every node is red or black, and an empty spot counts as black.</Rule>
            <Rule ok={rules.rootBlack}>The root is black.</Rule>
            <Rule ok={rules.noRedRed}>A red node never has a red child.</Rule>
            <Rule ok={rules.blackHeight !== undefined}>Every path from the root down to an empty spot passes the same number of black nodes.</Rule>
          </ol>
        </Panel>
      </div>
    </Stage>
  );
}

export const redBlack = defineStructure<RbState>({
  id: 'red-black-tree',
  name: 'Red-black tree',
  aka: 'symmetric binary B-tree',
  summary:
    'A binary search tree that colours each node red or black and repairs the colours after every insert, so no path is ever more than twice as long as another.',
  stats: [
    { label: 'Search, insert', value: 'O(log n)' },
    { label: 'Height at most', value: '2 log₂(n + 1)' },
    { label: 'Rotations per insert', value: 'at most 2' },
    { label: 'Used in', value: 'Java TreeMap, C++ std::map' },
    { label: 'Invented', value: '1972, named 1978' },
  ],
  howItWorks: [
    'Every node is red or black, and an empty spot below a leaf counts as black. The root is black, a red node never has a red child, and every path from the root down to an empty spot passes the same number of black nodes.',
    'Those rules keep the tree short: the longest path alternates red and black, the shortest is all black, so no path is more than twice as long as another and the height stays below 2 log₂(n + 1).',
    'Insert walks down as in any binary search tree and adds the new value as a red leaf. A red node adds no black node to any path, so only the red-child rule can break.',
    'If the new node x has a red parent p, look at the uncle u, the other child of the grandparent g. If u is red, recolour: p and u turn black and g turns red. The problem may move up to g, so the repair carries on from there.',
    'If u is black, rotate. When g, p and x make a bend, one rotation at p straightens them first. Then p turns black, g turns red, and a rotation at g lifts p into its place. That ends the repair.',
    'Last, the root is painted black. Search ignores the colours completely, so it is exactly the binary search tree walk. Delete (not shown here) uses the same tools with a few more cases.',
  ],
  pseudocode,
  sources,
  operations: [
    { name: 'insert', takesValue: true },
    { name: 'search', takesValue: true },
  ],
  defaultOps: 'insert 10, insert 20, insert 30, insert 15, insert 25, insert 5, insert 1, search 25, search 26',
  presets: [
    { label: 'Recolour and rotate', ops: 'insert 10, insert 20, insert 30, insert 15, insert 25, insert 5, insert 1, search 25, search 26' },
    { label: 'A bend: two rotations', ops: 'insert 41, insert 38, insert 31, insert 12, insert 19, insert 8' },
    { label: 'Red moves up the tree', ops: 'insert 11, insert 2, insert 14, insert 1, insert 7, insert 15, insert 5, insert 8, insert 4' },
    { label: 'Sorted input', ops: 'insert 1, insert 2, insert 3, insert 4, insert 5, insert 6, insert 7, insert 8, insert 9, insert 10' },
    { label: 'Repeats and misses', ops: 'insert 50, insert 25, insert 75, insert 25, search 60, search 75' },
  ],
  empty: emptyRb,
  run: runRedBlack,
  View: RedBlackView,
});
