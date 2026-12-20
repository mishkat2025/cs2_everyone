// The small live pictures on the home page's topic rows.
//
// A preview is a miniature run of the topic's own steps on a small fixed input. This file is the part the
// home page carries: which topics have a preview, how to fetch the code that draws one, and the rule that at
// most four play at once. The drawing code is in one file per kind (the kits folder) and is fetched only when
// a row that needs it comes into view.

import type { ReactNode } from 'react';

/** The name of a file in the kits folder. */
export type PreviewKind = string;

/** What one kind of preview gives the row: the frames of a topic's miniature run, and how to draw a frame. */
export interface PreviewKit {
  /** The frames for a topic, at most MAX_FRAMES of them, or nothing if this kit does not know the topic. */
  frames(id: string): unknown[] | undefined;
  Picture(props: { frame: unknown }): ReactNode;
  /** Which frame shows at rest: one from the middle of the run (the default), or the last one. */
  rest?: 'middle' | 'last';
}

/** A run is cut down to at most this many frames, so a loop lasts a few seconds. */
export const MAX_FRAMES = 9;

/** The topics each kit draws. Kept here, and not read from the kits, so the home page does not have to fetch them. */
export const kinds: Record<PreviewKind, string[]> = {
  bars: [
    'linear-search',
    'binary-search',
    'bubble-sort',
    'selection-sort',
    'insertion-sort',
    'merge-sort',
    'quick-sort',
    'heap-sort',
    'shell-sort',
    'cocktail-sort',
    'comb-sort',
  ],
  letters: ['additive', 'multiplicative', 'affine', 'substitution', 'autokey', 'vigenere'],
  tree: ['binary-search-tree'],
  arrays: ['jump-search', 'interpolation-search', 'exponential-search', 'ternary-search', 'two-pointers', 'sliding-window', 'kadane', 'prefix-sums'],
  auth: ['totp', 'jwt', 'timing-attack', 'replay-attack'],
  backtracking: ['recursion', 'tower-of-hanoi', 'permutations', 'n-queens', 'sudoku'],
  balanced: ['avl-tree', 'red-black-tree', 'b-tree'],
  block: ['s-des', 'aes', 'block-modes'],
  channels: ['tls-handshake', 'man-in-the-middle', 'certificate-chain', 'forward-secrecy'],
  ciphers2: ['playfair', 'rail-fence', 'columnar', 'keyed-transposition'],
  classical: ['atbash', 'hill-cipher', 'enigma', 'vigenere-attack'],
  dp: ['fibonacci', 'longest-common-subsequence', 'edit-distance', 'knapsack', 'coin-change', 'longest-increasing-subsequence'],
  encoding: ['base64', 'steganography', 'check-digits', 'crc', 'hamming-code'],
  graphs: ['topological-sort', 'strongly-connected-components', 'dijkstra', 'bellman-ford', 'floyd-warshall', 'prim', 'kruskal'],
  greedy: ['huffman-coding', 'activity-selection', 'fractional-knapsack', 'job-scheduling', 'convex-hull', 'closest-pair'],
  grid: ['grid-pathfinding', 'a-star', 'flood-fill', 'maze-generation'],
  hashing: ['hash-table-chaining', 'hash-table-probing', 'bloom-filter', 'union-find', 'hash-set'],
  integrity: ['hmac', 'merkle-tree', 'birthday-attack', 'length-extension'],
  labs: ['rsa', 'diffie-hellman', 'sha-256'],
  linear: ['dynamic-array', 'doubly-linked-list', 'deque', 'circular-queue', 'lru-cache', 'skip-list'],
  network: ['tcp-handshake', 'port-scanning', 'firewall', 'arp-spoofing', 'dns-poisoning'],
  numbers: ['sieve-of-eratosthenes', 'euclid-gcd', 'fast-exponentiation', 'number-bases', 'twos-complement', 'binary-search-answer'],
  passwords: ['password-storage', 'rainbow-tables', 'password-strength', 'brute-force'],
  publickey: ['elgamal', 'elliptic-curves', 'digital-signatures', 'miller-rabin', 'chinese-remainder', 'secret-sharing'],
  range: ['trie', 'tree-traversals', 'max-heap', 'segment-tree', 'fenwick-tree', 'sparse-table'],
  sorting: ['counting-sort', 'radix-sort', 'bucket-sort'],
  stream: ['one-time-pad', 'lfsr', 'rc4', 'chacha20'],
  strings: ['naive-string-search', 'kmp', 'rabin-karp', 'boyer-moore-horspool', 'longest-palindrome', 'run-length-encoding'],
  structures: ['stack', 'queue', 'linked-list', 'min-heap'],
  traversals: ['bfs', 'dfs'],
  web: ['sql-injection', 'xss', 'csrf', 'buffer-overflow'],
};

/** The kind of preview each topic has. A topic that is not listed has none yet. */
export const previewKind: Record<string, PreviewKind> = Object.fromEntries(
  Object.keys(kinds).flatMap((kind) => kinds[kind].map((id) => [id, kind])),
);

const files = import.meta.glob<{ kit: PreviewKit }>(['./kits/*.tsx', '!./kits/*.test.tsx']);
const loaders: Record<PreviewKind, () => Promise<{ kit: PreviewKit }>> = Object.fromEntries(
  Object.entries(files).map(([path, load]) => [path.slice('./kits/'.length, -'.tsx'.length), load]),
);
/** The kits there are files for. */
export const kitNames = Object.keys(loaders);
const loaded = new Map<PreviewKind, Promise<PreviewKit>>();

/** Fetches the drawing code for one kind of preview, once. */
export function loadPreviewKit(kind: PreviewKind): Promise<PreviewKit> {
  let kit = loaded.get(kind);
  if (!kit) {
    kit = loaders[kind]().then((module) => module.kit);
    loaded.set(kind, kit);
    // A failed fetch is forgotten, so the next row that asks tries again.
    kit.catch(() => loaded.delete(kind));
  }
  return kit;
}

/** Picks at most `most` items, evenly spread, always keeping the first and the last. */
export function sample<T>(items: T[], most = MAX_FRAMES): T[] {
  if (items.length <= most) return items;
  return Array.from({ length: most }, (_, i) => items[Math.round((i * (items.length - 1)) / (most - 1))]);
}

// ---------- At most four at once ----------
//
// A preview asks for a turn before it plays. One started by the visitor (pointing at a row, or moving the
// keyboard focus to it) always gets a turn: if four are playing, the oldest one that merely scrolled into
// view gives up its place. One that scrolled into view waits until a place is free.

export const MAX_PLAYING = 4;

interface Turn {
  key: object;
  /** Started by the visitor, not by scrolling. */
  asked: boolean;
  stop(): void;
}

const playing: Turn[] = [];
const waiting = new Set<() => void>();

/** Asks for a turn. `stop` is called if the turn is later taken away. Returns whether the preview may play. */
export function takeTurn(key: object, asked: boolean, stop: () => void): boolean {
  const mine = playing.find((turn) => turn.key === key);
  if (mine) {
    mine.asked = asked;
    mine.stop = stop;
    return true;
  }
  if (playing.length >= MAX_PLAYING) {
    if (!asked) return false;
    const loser = playing.find((turn) => !turn.asked) ?? playing[0];
    playing.splice(playing.indexOf(loser), 1);
    loser.stop();
  }
  playing.push({ key, asked, stop });
  return true;
}

/** Gives the turn back, and tells the previews that are waiting. */
export function endTurn(key: object) {
  const at = playing.findIndex((turn) => turn.key === key);
  if (at < 0) return;
  playing.splice(at, 1);
  for (const tell of [...waiting]) tell();
}

/** Calls `tell` whenever a place becomes free. Returns a function that stops the calls. */
export function whenFree(tell: () => void): () => void {
  waiting.add(tell);
  return () => {
    waiting.delete(tell);
  };
}

export const playingNow = () => playing.length;
