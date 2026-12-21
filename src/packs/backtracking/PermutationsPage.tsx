// The subsets and permutations page. The whole tree of calls is drawn in
// SVG as faint outlines, and fills in branch by branch as the search walks
// it: the path from the first call to the current one is lit, and each leaf
// turns green when its result is recorded in the list beside the tree.

import { useMemo, useState } from 'react';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, PageHeader, Panel, Segmented, StepNote, Swatch, TextField, cx } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { parseItems } from './parse';
import { Board, PresetRow, StepCard } from './parts';
import { MAX_ORDER_ITEMS, MAX_SUBSET_ITEMS, choicePseudocode, runChoices, showResult, type ChoiceMode, type ChoiceNode, type ChoiceStep, type ChoiceTrace } from './subsets';
import { choiceSources } from './subsetsCode';
import { choicesTrace } from './trace';

export const PERMUTATIONS_SUMMARY =
  'List every subset of a few items, then every ordering of them. One recursive function makes a choice, calls itself for the rest, and undoes the choice on the way back.';

const MODES: { id: ChoiceMode; label: string }[] = [
  { id: 'subsets', label: 'Every subset' },
  { id: 'orderings', label: 'Every ordering' },
];

const PRESETS: { label: string; items: string; mode: ChoiceMode }[] = [
  { label: 'Subsets of a b c: 8', items: 'a b c', mode: 'subsets' },
  { label: 'Orderings of a b c: 6', items: 'a b c', mode: 'orderings' },
  { label: 'Subsets of 1 2 3 4: 16', items: '1 2 3 4', mode: 'subsets' },
  { label: 'Orderings of a b c d: 24', items: 'a b c d', mode: 'orderings' },
  { label: 'Subsets of one item: 2', items: 'x', mode: 'subsets' },
  { label: 'Subsets of 5 items: 32', items: 'v w x y z', mode: 'subsets' },
];

const NO_STEPS: ChoiceStep[] = [];

// Sizes in the drawing's own units.
const LEAF = 46;
const LEVEL = 74;
const R = 15;
const PAD = 26;
const LINE = 17;

/** The ids from the first call down to `id`. */
function pathTo(nodes: ChoiceNode[], id: number): Set<number> {
  const path = new Set<number>();
  for (let at: number | null = id; at !== null; at = nodes[at].parent) path.add(at);
  return path;
}

/** The tree of calls at one step. Calls not made yet are faint dashed outlines. */
function ChoiceTree({ trace, step }: { trace: ChoiceTrace; step?: ChoiceStep }) {
  const { nodes, leaves, items } = trace;
  const n = items.length;
  const width = leaves * LEAF + PAD * 2;
  const height = PAD + n * LEVEL + R + 14 + Math.max(1, n) * LINE + 8;
  const x = (node: ChoiceNode) => PAD + node.x * LEAF + LEAF / 2;
  const y = (node: ChoiceNode) => PAD + node.depth * LEVEL;
  const reached = step ? step.reached : 0;
  const current = step ? step.node : 0;
  const path = pathTo(nodes, current);
  const label = step
    ? `Tree of calls. The search is at ${showResult(trace.mode, nodes[current].chosen)}, with ${step.results} of ${leaves} results recorded.`
    : `Tree of calls with ${leaves} leaves, one for each result. No calls made yet.`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mx-auto block w-full"
      // Never smaller than 0.85 of its natural size, so the text stays readable; a wide tree scrolls inside the board.
      style={{ maxWidth: width * 1.5, minWidth: width * 0.85 }}
      role="img"
      aria-label={label}
    >
      {nodes.map((node) => {
        if (node.parent === null) return null;
        const parent = nodes[node.parent];
        const made = node.id <= reached;
        const lit = path.has(node.id);
        // The label sits a little past the middle of the edge, so neighbouring labels do not touch.
        const lx = x(parent) + (x(node) - x(parent)) * 0.6;
        const ly = y(parent) + (y(node) - y(parent)) * 0.6;
        return (
          <g key={`edge-${node.id}`}>
            <line
              x1={x(parent)}
              y1={y(parent)}
              x2={x(node)}
              y2={y(node)}
              stroke={lit ? 'var(--compare)' : 'var(--line-strong)'}
              strokeWidth={lit ? 3.5 : made ? 2 : 1.5}
              strokeDasharray={made ? undefined : '4 5'}
              opacity={made ? 1 : 0.55}
              style={{ transition: 'stroke 0.2s' }}
            />
            <rect x={lx - 16} y={ly - 10} width={32} height={20} rx={3} fill="var(--sunken)" opacity={made ? 1 : 0.6} />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="var(--font-mono)"
              fontSize={14}
              fontWeight={lit ? 700 : 400}
              fill={made ? 'var(--ink)' : 'var(--muted)'}
            >
              {node.edge}
            </text>
          </g>
        );
      })}

      {nodes.map((node) => {
        const made = node.id <= reached;
        const leaf = node.children.length === 0;
        const isCurrent = node.id === current;
        const onPath = path.has(node.id);
        const fill = isCurrent ? 'var(--compare)' : leaf && made ? 'var(--done)' : made ? 'var(--raised)' : 'none';
        return (
          <g key={`node-${node.id}`} opacity={made || node.id === 0 ? 1 : 0.55}>
            <circle
              cx={x(node)}
              cy={y(node)}
              r={R}
              fill={fill}
              stroke={onPath ? 'var(--compare)' : leaf && made ? 'var(--done)' : 'var(--line-strong)'}
              strokeWidth={onPath ? 3 : 1.5}
              strokeDasharray={made || node.id === 0 ? undefined : '4 4'}
              style={{ transition: 'fill 0.2s, stroke 0.2s' }}
            />
            {leaf && (
              // The result under its leaf, one item per line so even five items stay narrow.
              <g fontFamily="var(--font-mono)" fontSize={15} textAnchor="middle" fill={made ? 'var(--ink)' : 'var(--muted)'} fontWeight={made ? 700 : 400}>
                {node.chosen.length === 0 ? (
                  <text x={x(node)} y={y(node) + R + 16}>
                    {'{}'}
                  </text>
                ) : (
                  node.chosen.map((item, i) => (
                    <text key={item} x={x(node)} y={y(node) + R + 16 + i * LINE}>
                      {item}
                    </text>
                  ))
                )}
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function PermutationsPage() {
  const [itemsText, setItemsText] = useState('a b c');
  const [mode, setMode] = useState<ChoiceMode>('subsets');

  const most = mode === 'subsets' ? MAX_SUBSET_ITEMS : MAX_ORDER_ITEMS;
  const parsed = useMemo(() => parseItems(itemsText, most), [itemsText, most]);
  const trace = useMemo(() => (parsed.value ? runChoices(mode, parsed.value) : undefined), [parsed.value, mode]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  const log = useMemo(() => (trace ? choicesTrace(trace) : undefined), [trace]);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const found = trace ? trace.results.slice(0, current?.results ?? 0) : [];
  const depth = current && trace ? trace.nodes[current.node].depth : 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Recursion and backtracking']}
        title="Subsets and permutations"
        aka="power set, permutations, combinatorial search"
        summary={PERMUTATIONS_SUMMARY}
        stats={[
          { label: 'Subsets of n items', value: '2ⁿ' },
          { label: 'Orderings of n items', value: 'n!' },
          { label: 'Call stack depth', value: 'n + 1' },
          { label: 'Time, best = average = worst', value: 'O(n · 2ⁿ) subsets, O(n · n!) orderings' },
          { label: 'Orderings of 10 items', value: '3,628,800' },
        ]}
      />

      <Card title="Items and what to list">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Items"
            value={itemsText}
            onChange={setItemsText}
            tone="plain"
            help={`Up to ${MAX_SUBSET_ITEMS} for subsets and ${MAX_ORDER_ITEMS} for orderings, separated by spaces. Each item is one or two letters or digits.`}
            className="w-full max-w-md"
            maxLength={40}
          />
          <div className="min-w-0">
            <span className="mb-1.5 block text-sm font-medium text-ink">List</span>
            <Segmented label="What to list" options={MODES} current={mode} onChange={setMode} />
          </div>
          <PresetRow
            presets={PRESETS}
            onPick={(preset) => {
              setItemsText(preset.items);
              setMode(preset.mode);
            }}
          />
        </div>
        {parsed.error && <ErrorNote>{parsed.error}</ErrorNote>}
      </Card>

      <StepCard
        ready={!!trace}
        player={player}
        region="Subsets and permutations, step by step"
        legend={
          <>
            <Swatch className="bg-compare">The call running now</Swatch>
            <Swatch className="border-2 border-compare">The path to it</Swatch>
            <Swatch className="bg-raised border border-line-strong">Already explored</Swatch>
            <Swatch className="bg-done">Result recorded</Swatch>
            <Swatch className="border border-dashed border-line-strong">Not called yet</Swatch>
          </>
        }
        code={<CodePanel sources={choiceSources[mode]} pseudocode={choicePseudocode[mode]} line={current ? current.line : -1} />}
      >
        {trace && (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,15rem)]">
            <Board
              caption={
                mode === 'subsets'
                  ? 'Each circle is one call. Going down a level decides one item: +a takes it, −a leaves it out. Each leaf is one subset, written underneath.'
                  : 'Each circle is one call. Going down a level picks the item for the next place: +b puts b there. Each leaf is one ordering, read from top to bottom.'
              }
            >
              <ChoiceTree trace={trace} step={current} />
            </Board>
            <Panel title="Results" hint={`${found.length} of ${trace.leaves}`}>
              {found.length === 0 ? (
                <p className="m-0 text-sm text-muted">None yet. A result is recorded at every leaf.</p>
              ) : (
                <ol className="scroll-thin m-0 flex max-h-96 list-none flex-wrap gap-1.5 overflow-y-auto p-0">
                  {found.map((result, i) => (
                    <li
                      key={result.leaf}
                      className={cx(
                        'rounded-md border px-2 py-0.5 font-mono text-sm transition-colors duration-200',
                        i === found.length - 1 && current?.kind === 'record' ? 'border-done bg-key-soft text-ink' : 'border-line bg-surface text-ink-2',
                      )}
                    >
                      {showResult(mode, result.items)}
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
          </div>
        )}

        <StepNote>
          {current
            ? current.note
            : `Press play to list every ${mode === 'subsets' ? 'subset' : 'ordering'} of ${trace ? trace.items.join(', ') : 'the items'}. The faint tree shows every call the search will make.`}
        </StepNote>
        {log && <StepLog trace={log} player={player} />}

        <CounterRow>
          <Counter label={mode === 'subsets' ? 'Subsets found' : 'Orderings found'} value={`${current?.results ?? 0} of ${trace?.leaves ?? 0}`} />
          <Counter label="Calls made" value={current?.calls ?? 1} />
          <Counter label="On the stack now" value={depth + 1} />
        </CounterRow>
      </StepCard>

      <HowItWorks
        steps={[
          'Both lists are built by the same pattern: make one choice, call the function again to make the rest, then undo the choice and try the next one.',
          'For subsets, the choice is about one item at a time: take it or leave it. Two choices for each of n items give 2ⁿ subsets.',
          'For orderings, the choice is which unused item goes in the next place: n choices for the first place, n − 1 for the second, and so on, giving n! orderings.',
          'The calls form a tree. The search goes as deep as it can first, so the path from the top to the current call is exactly the call stack.',
          'At a leaf every choice has been made, so the result is recorded. Then the search backs up, undoing the last choice, and tries the next branch.',
          'Undoing the choice on the way back is what lets one list of chosen items be shared by every call. Backtracking puzzles such as N-Queens and Sudoku use the same idea, but skip branches that cannot work.',
        ]}
      />
    </>
  );
}
