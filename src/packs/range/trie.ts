// A trie (prefix tree): a tree of letters. Each word is a path down from the
// root, and a mark on a node says "a word ends here". Words that share a
// start share the nodes of that start. No React here: run() returns the steps.

import type { Op, Step } from '../../structures/types';
import type { Tone } from './parts';

export interface TriePicNode {
  id: number;
  letter: string;
  parent?: number;
  end: boolean;
  tone: Tone;
  column: number;
  level: number;
  /** The edge up to the parent is part of the walk. */
  lit: boolean;
  tag?: string;
}

export interface TrieState {
  nodes: TriePicNode[];
  /** Room to keep, the same for every step of a run. */
  columns: number;
  levels: number;
  /** The word of the operation being carried out, and how each of its letters is drawn. */
  word?: string;
  letters?: Tone[];
  /** Every word stored, in alphabetical order. */
  words: string[];
}

export const emptyTrie: TrieState = { nodes: [{ id: 0, letter: '', end: false, tone: 'idle', column: 2, level: 0, lit: false }], columns: 5, levels: 4, words: [] };

interface Node {
  id: number;
  letter: string;
  parent?: Node;
  end: boolean;
  children: Map<string, Node>;
}

/** Places the nodes: every leaf gets its own column, and each parent sits over the middle of its children. */
function layout(root: Node) {
  const at = new Map<number, { column: number; level: number }>();
  let column = 0;
  const place = (node: Node, level: number) => {
    const kids = [...node.children.values()].sort((a, b) => a.letter.localeCompare(b.letter));
    if (kids.length === 0) {
      at.set(node.id, { column, level });
      column++;
      return;
    }
    kids.forEach((kid) => place(kid, level + 1));
    const first = at.get(kids[0].id)!.column;
    const last = at.get(kids[kids.length - 1].id)!.column;
    at.set(node.id, { column: (first + last) / 2, level });
  };
  place(root, 0);
  return { at, columns: column };
}

function allNodes(root: Node): Node[] {
  const out: Node[] = [];
  const walk = (node: Node) => {
    out.push(node);
    [...node.children.values()].forEach(walk);
  };
  walk(root);
  return out;
}

function wordsOf(root: Node): string[] {
  const out: string[] = [];
  const walk = (node: Node, prefix: string) => {
    if (node.end) out.push(prefix);
    [...node.children.values()].forEach((kid) => walk(kid, prefix + kid.letter));
  };
  walk(root, '');
  return out.sort();
}

export const triePseudocode = [
  'insert(word):',
  '  node ← root',
  '  for each letter c of word:',
  '    if node has no child c: make a new child c',
  '    node ← node.child[c]',
  '  mark node as the end of a word',
  'search(word):',
  '  node ← root',
  '  for each letter c of word:',
  '    if node has no child c: return false',
  '    node ← node.child[c]',
  '  return node is the end of a word',
  'startsWith(prefix):',
  '  walk down the letters as search does; a missing child: return false',
  '  return true',
  'delete(word):',
  '  walk down to the last node of word; missing, or not an end: stop',
  '  unmark it as the end of a word',
  '  while it has no children, is not an end and is not the root:',
  '    remove it, then go up to its parent',
];

/** Carries out the operations on a trie and records every step. */
export function runTrie(ops: Op[]): Step<TrieState>[] {
  const steps: Step<TrieState>[] = [];
  let nextId = 1;
  const root: Node = { id: 0, letter: '', end: false, children: new Map() };

  ops.forEach((op, index) => {
    const word = op.text ?? '';
    const letters: Tone[] = [...word].map(() => 'idle');

    /** Records the trie as it is now. `tones` colours nodes, `path` lights the edges walked, `cur` gets the pointer tag. */
    const snap = (
      line: number,
      note: string,
      opts: { tones?: Map<number, Tone>; path?: Set<number>; cur?: Node; result?: string; error?: boolean } = {},
    ) => {
      const { at, columns } = layout(root);
      const nodes = allNodes(root).map(
        (node): TriePicNode => ({
          id: node.id,
          letter: node.letter,
          parent: node.parent?.id,
          end: node.end,
          tone: opts.tones?.get(node.id) ?? 'idle',
          column: at.get(node.id)!.column,
          level: at.get(node.id)!.level,
          lit: opts.path?.has(node.id) ?? false,
          tag: opts.cur === node ? 'node' : undefined,
        }),
      );
      steps.push({
        op: index,
        line,
        note,
        result: opts.result,
        error: opts.error,
        state: { nodes, columns, levels: 0, word, letters: [...letters], words: wordsOf(root) },
      });
    };

    /** Walks down the letters of `text`, one step per letter. Returns the nodes on the path, or the place a letter was missing. */
    const walk = (text: string, lineFollow: number, lineMissing: number, name: string) => {
      const path: Node[] = [root];
      const lit = new Set<number>();
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        const node = path[path.length - 1];
        const next = node.children.get(c);
        letters[i] = 'look';
        if (!next) {
          letters[i] = 'changed';
          snap(
            lineMissing,
            `${node === root ? 'The root' : `The node for "${text.slice(0, i)}"`} has no child "${c}", so no stored word starts with "${text.slice(0, i + 1)}". ${name} stops here.`,
            { tones: new Map([[node.id, 'look']]), path: lit, cur: node },
          );
          return { path, missing: i };
        }
        path.push(next);
        lit.add(next.id);
        snap(lineFollow, `"${c}" is there: follow the edge down to it. The path so far spells "${text.slice(0, i + 1)}".`, {
          tones: new Map([[next.id, 'look']]),
          path: lit,
          cur: next,
        });
        letters[i] = 'path';
      }
      return { path, missing: -1, lit };
    };

    if (op.name === 'insert') {
      let node = root;
      const lit = new Set<number>();
      snap(1, `Insert "${word}": start at the root, which stands for the empty start of every word.`, { cur: root, tones: new Map([[0, 'look']]) });
      let made = 0;
      for (let i = 0; i < word.length; i++) {
        const c = word[i];
        letters[i] = 'look';
        let next = node.children.get(c);
        if (!next) {
          next = { id: nextId++, letter: c, parent: node, end: false, children: new Map() };
          node.children.set(c, next);
          made++;
          lit.add(next.id);
          snap(3, `${node === root ? 'The root' : `The node for "${word.slice(0, i)}"`} has no child "${c}", so a new node for "${c}" is made under it.`, {
            tones: new Map([[next.id, 'done']]),
            path: lit,
            cur: next,
          });
        } else {
          lit.add(next.id);
          snap(4, `"${c}" is already there, shared with words that start "${word.slice(0, i + 1)}". Follow it down.`, {
            tones: new Map([[next.id, 'look']]),
            path: lit,
            cur: next,
          });
        }
        letters[i] = 'path';
        node = next;
      }
      const already = node.end;
      node.end = true;
      letters.fill('done');
      snap(
        5,
        already
          ? `The last node already carries the end mark: "${word}" was stored before, so nothing changes.`
          : made === 0
            ? `Every letter was already there, as the start of a longer word. Marking the last node is all it takes to store "${word}".`
            : `The last letter's node gets the end mark (the green ring). "${word}" is stored, using ${made} new node${made === 1 ? '' : 's'}.`,
        { tones: new Map([[node.id, 'done']]), path: lit, cur: node },
      );
    } else if (op.name === 'search' || op.name === 'startsWith') {
      const isSearch = op.name === 'search';
      snap(isSearch ? 7 : 13, `${isSearch ? 'Search' : 'startsWith'} "${word}": start at the root and follow one letter at a time.`, {
        cur: root,
        tones: new Map([[0, 'look']]),
      });
      const found = walk(word, isSearch ? 10 : 13, isSearch ? 9 : 13, isSearch ? 'The search' : 'The walk');
      if (found.missing >= 0) {
        snap(isSearch ? 9 : 13, `A letter was missing, so ${op.name} "${word}" returns false.`, {
          tones: new Map([[found.path[found.path.length - 1].id, 'changed']]),
          result: `${op.name} ${word}: false`,
        });
        return;
      }
      const last = found.path[found.path.length - 1];
      if (isSearch) {
        letters.fill(last.end ? 'done' : 'changed');
        snap(
          11,
          last.end
            ? `Every letter was found and the last node has the end mark, so "${word}" is a stored word: true.`
            : `Every letter was found, but the last node has no end mark. "${word}" is only the start of longer words, so search returns false.`,
          { tones: new Map([[last.id, last.end ? 'done' : 'changed']]), path: found.lit, cur: last, result: `search ${word}: ${last.end}` },
        );
      } else {
        letters.fill('done');
        snap(14, `Every letter was found, so at least one stored word starts with "${word}": true. The end mark does not matter here.`, {
          tones: new Map([[last.id, 'done']]),
          path: found.lit,
          cur: last,
          result: `startsWith ${word}: true`,
        });
      }
    } else {
      snap(16, `Delete "${word}": first walk down its letters to find its last node.`, { cur: root, tones: new Map([[0, 'look']]) });
      const found = walk(word, 16, 16, 'The walk');
      if (found.missing >= 0) {
        snap(16, `"${word}" is not in the trie, so there is nothing to delete.`, { result: `delete ${word}: not found` });
        return;
      }
      let node = found.path[found.path.length - 1];
      if (!node.end) {
        letters.fill('changed');
        snap(16, `The path exists but has no end mark: "${word}" was never stored as a word, so nothing is deleted.`, {
          tones: new Map([[node.id, 'changed']]),
          cur: node,
          result: `delete ${word}: not found`,
        });
        return;
      }
      node.end = false;
      snap(17, `Take the end mark off the last node. "${word}" is no longer a word, but its nodes may still be needed by other words.`, {
        tones: new Map([[node.id, 'changed']]),
        path: found.lit,
        cur: node,
      });
      let removed = 0;
      while (node !== root && node.children.size === 0 && !node.end) {
        const parent = node.parent!;
        snap(18, `The node for "${word.slice(0, found.path.indexOf(node))}" has no children and no end mark, so no word needs it any more.`, {
          tones: new Map([[node.id, 'changed']]),
          cur: node,
        });
        parent.children.delete(node.letter);
        removed++;
        node = parent;
        snap(19, `It is removed. Go up to its parent and check again.`, { cur: node, tones: new Map([[node.id, 'look']]) });
      }
      letters.fill('done');
      snap(
        18,
        node === root
          ? `Back at the root. "${word}" is deleted and ${removed} node${removed === 1 ? ' was' : 's were'} removed.`
          : node.end
            ? `This node ends the word "${word.slice(0, found.path.indexOf(node))}", so it stays. ${removed} node${removed === 1 ? ' was' : 's were'} removed.`
            : `This node still has children that other words use, so it stays. ${removed} node${removed === 1 ? ' was' : 's were'} removed.`,
        { tones: new Map([[node.id, 'done']]), cur: node, result: `delete ${word}: done` },
      );
    }
  });

  // Every step keeps room for the widest and deepest the trie gets in this run.
  let columns = emptyTrie.columns;
  let levels = 1;
  for (const step of steps) {
    columns = Math.max(columns, step.state.columns);
    for (const node of step.state.nodes) levels = Math.max(levels, node.level);
  }
  for (const step of steps) {
    const shift = (columns - step.state.columns) / 2;
    step.state.columns = columns;
    step.state.levels = levels;
    for (const node of step.state.nodes) node.column += shift;
  }
  return steps;
}

/** The words a trie holds after the operations, for the tests. */
export function trieWords(steps: Step<TrieState>[]): string[] {
  return steps.length === 0 ? [] : steps[steps.length - 1].state.words;
}
