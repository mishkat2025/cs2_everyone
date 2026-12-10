// The trie page: the tree of letters with the walk lit edge by edge, the word
// being carried out letter by letter above it, and the words stored so far.
// The steps come from trie.ts.

import { Legend, Panel, Swatch } from '../../components/ui';
import { Stage } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { Box, CircleTree, type CircleNode } from './parts';
import { emptyTrie, runTrie, triePseudocode, type TrieState } from './trie';
import { trieSources } from './trieCode';

export const TRIE_SUMMARY =
  'A tree of letters where every word is a path from the root. Words that start the same share nodes, so looking up a word or a prefix takes one step per letter.';

function TrieView({ state }: { state: TrieState }) {
  const nodes: CircleNode[] = state.nodes.map((node) => ({
    id: node.id,
    column: node.column,
    level: node.level,
    label: node.letter,
    tone: node.tone,
    ring: node.end,
    sub: node.parent === undefined ? 'root' : node.end ? 'end' : undefined,
    tag: node.tag,
    parent: node.parent,
    edgeLit: node.lit,
  }));
  const label =
    state.words.length === 0
      ? 'An empty trie: only the root.'
      : `A trie with ${state.nodes.length - 1} letter nodes holding the words ${state.words.join(', ')}.`;

  return (
    <Stage caption="Each node is one letter; read a word by following the edges down from the root. A green ring (and the word end under it) marks a node where a stored word ends.">
      <div className="flex flex-col gap-5">
        <Legend>
          <Swatch className="border-2 border-done bg-raised">End of a word (ring)</Swatch>
          <Swatch className="bg-compare">The walk so far (thick edges)</Swatch>
        </Legend>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="text-sm text-ink-2">Word</span>
          {state.word ? (
            <div className="flex flex-wrap gap-1" aria-label={`The word ${state.word}, letter by letter`}>
              {[...state.word].map((letter, i) => (
                <Box key={i} tone={state.letters?.[i] ?? 'idle'} className="text-lg!">
                  {letter}
                </Box>
              ))}
            </div>
          ) : (
            <span className="font-mono text-sm text-muted">none yet</span>
          )}
        </div>
        <CircleTree nodes={nodes} columns={state.columns} levels={state.levels} label={label} />
        <Panel title="Words stored" hint={`${state.words.length} word${state.words.length === 1 ? '' : 's'}, in alphabetical order`}>
          {state.words.length === 0 ? (
            <p className="m-0 text-sm text-muted">No words yet.</p>
          ) : (
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {state.words.map((word) => (
                <li key={word} className="rounded-md border border-line-strong bg-raised px-2 py-0.5 font-mono text-sm text-ink">
                  {word}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Stage>
  );
}

export const trie = defineStructure<TrieState>({
  id: 'trie',
  name: 'Trie',
  aka: 'prefix tree, digital tree',
  summary: TRIE_SUMMARY,
  stats: [
    { label: 'Insert, search', value: 'O(length)' },
    { label: 'startsWith', value: 'O(length)' },
    { label: 'Children per node', value: 'up to 26' },
    { label: 'Named', value: '1960' },
  ],
  howItWorks: [
    'The root stands for the empty start of every word. Each edge going down adds one letter, so every node stands for the prefix (the start of a word) spelt by the path to it.',
    'Insert walks down the letters of the word. Where a letter has no node yet, it makes one. At the last letter it puts an end mark on the node.',
    'Search walks the same way. A missing letter means the word is not there. If every letter is found, the answer is whether the last node has an end mark: "car" can be a path inside "cart" without being a word.',
    'startsWith is the same walk without the end-mark check: if every letter is found, some stored word begins with the prefix. This is what makes tries good for autocomplete.',
    'Delete takes the end mark off, then removes nodes from the bottom up for as long as they have no children and no end mark. Nodes shared with other words stay.',
    'Every operation costs one step per letter, however many words are stored. The price is memory: each node keeps room for its children.',
  ],
  pseudocode: triePseudocode,
  sources: trieSources,
  operations: [
    { name: 'insert', takesValue: true, kind: 'word' },
    { name: 'search', takesValue: true, kind: 'word' },
    { name: 'startsWith', takesValue: true, kind: 'word' },
    { name: 'delete', takesValue: true, kind: 'word' },
  ],
  defaultOps: 'insert car, insert cat, insert cart, insert do, insert dog, search car, search ca, startsWith ca, delete cart',
  presets: [
    { label: 'Shared prefixes', ops: 'insert car, insert cat, insert cart, insert do, insert dog, search car, search ca, startsWith ca, delete cart' },
    { label: 'A word inside a word', ops: 'insert tea, insert team, insert ten, search te, startsWith te, search tea, delete tea, search team' },
    { label: 'Autocomplete', ops: 'insert in, insert inn, insert ink, insert into, insert tin, startsWith in, startsWith it, search ink' },
    { label: 'Delete keeps shared nodes', ops: 'insert dot, insert dog, insert do, delete dot, delete do, search dog, delete dog' },
    { label: 'Missing words', ops: 'insert sun, search sum, startsWith sa, delete sunny, delete su, insert sun' },
  ],
  empty: emptyTrie,
  run: runTrie,
  View: TrieView,
});
