// Huffman coding as a trace: count the letters, join the two lightest trees
// again and again until one tree is left, read each letter's code off the
// tree, encode the message, then decode it by walking the tree.
//
// Ties are broken the same way in the four code samples: the tree with the
// smaller count comes first, and between equal counts the tree made earlier
// (letters in the order they first appear in the message, then joined trees
// in the order they were made). The first tree taken out becomes the left
// child, so it gets the 0.

export const MAX_MESSAGE = 32;
export const MAX_SYMBOLS = 12;

export const huffmanPseudocode = [
  'count how often each letter appears',
  'put every letter in a priority queue as a one-node tree',
  'while the queue holds more than one tree',
  '    take out the two lightest trees, x then y',
  '    join them under a new node weighing x + y, put it back',
  'read the codes: left adds 0, right adds 1, a leaf ends a code',
  'encode: replace each letter with its code',
  'decode: follow the bits from the root, at a leaf write its letter',
];

export interface HuffNode {
  id: number;
  weight: number;
  /** Set on leaves only. */
  symbol?: string;
  left?: number;
  right?: number;
}

export type HuffKind = 'count' | 'queue' | 'pick' | 'join' | 'code' | 'encode' | 'decode';

export interface HuffStep {
  kind: HuffKind;
  line: number;
  note: string;
  /** How many letters of the count table are filled in. */
  counted: number;
  /** Positions in the message to light up. */
  marks: number[];
  /** How many nodes exist so far. Nodes are made in id order. */
  made: number;
  /** The roots in the queue, lightest first. */
  queue: number[];
  /** The two trees just taken out. */
  picked: number[];
  /** The node just made. */
  fresh?: number;
  /** Nodes and edges walked in this step, from the root down. */
  path: number[];
  /** How many codes of the table are known. */
  coded: number;
  /** Whether the encoded bits are shown yet. */
  encoded: boolean;
  /** While decoding: which letter of the message, and which bits it used. */
  decoding?: { index: number; from: number; to: number };
  /** How many letters have been decoded. */
  decoded: number;
}

export interface HuffTrace {
  message: string;
  /** Distinct letters in the order they first appear. */
  symbols: string[];
  counts: number[];
  nodes: HuffNode[];
  root: number;
  /** The code of each symbol, in the order of `symbols`. */
  codes: string[];
  bits: string;
  steps: HuffStep[];
}

/** How a letter is shown: a space would be invisible, so it gets a sign of its own. */
export const show = (symbol: string) => (symbol === ' ' ? '␣' : symbol);
const quoted = (symbol: string) => (symbol === ' ' ? 'the space' : `"${symbol}"`);

export function checkMessage(message: string): string | undefined {
  const letters = [...message];
  if (letters.length === 0) return 'Type a message to compress, for example "abracadabra".';
  if (letters.length > MAX_MESSAGE) return `The message has ${letters.length} characters. Use at most ${MAX_MESSAGE} so every step fits.`;
  const distinct = new Set(letters).size;
  if (distinct > MAX_SYMBOLS) return `The message uses ${distinct} different characters. Use at most ${MAX_SYMBOLS} so the tree fits on the screen.`;
  return undefined;
}

/** The code tree and the codes, without the steps. Used by the page and the tests. */
export function buildHuffman(message: string) {
  const letters = [...message];
  const symbols: string[] = [];
  const counts: number[] = [];
  for (const letter of letters) {
    const at = symbols.indexOf(letter);
    if (at >= 0) counts[at]++;
    else {
      symbols.push(letter);
      counts.push(1);
    }
  }
  const nodes: HuffNode[] = symbols.map((symbol, id) => ({ id, weight: counts[id], symbol }));
  const order = (a: number, b: number) => nodes[a].weight - nodes[b].weight || a - b;
  let queue = nodes.map((node) => node.id).sort(order);
  const joins: { x: number; y: number; made: number; before: number[]; after: number[] }[] = [];
  while (queue.length > 1) {
    const before = queue;
    const [x, y, ...rest] = queue;
    const made = nodes.length;
    nodes.push({ id: made, weight: nodes[x].weight + nodes[y].weight, left: x, right: y });
    queue = [...rest, made].sort(order);
    joins.push({ x, y, made, before, after: queue });
  }
  const root = queue[0];
  const codes: string[] = symbols.map(() => '');
  const paths: number[][] = symbols.map(() => []);
  const walk = (id: number, code: string, path: number[]) => {
    const node = nodes[id];
    if (node.symbol !== undefined) {
      // A message of one repeated letter has a tree of one node: give it the code 0.
      codes[id] = code === '' ? '0' : code;
      paths[id] = [...path, id];
      return;
    }
    walk(node.left!, code + '0', [...path, id]);
    walk(node.right!, code + '1', [...path, id]);
  };
  walk(root, '', []);
  const bits = letters.map((letter) => codes[symbols.indexOf(letter)]).join('');
  return { letters, symbols, counts, nodes, root, codes, paths, joins, bits };
}

/** Bits needed for each letter if every letter had a code of the same length. */
export const fixedWidth = (distinct: number) => Math.max(1, Math.ceil(Math.log2(distinct)));

export function runHuffman(message: string): HuffTrace {
  const { letters, symbols, counts, nodes, root, codes, paths, joins, bits } = buildHuffman(message);
  const steps: HuffStep[] = [];
  const blank = {
    counted: 0,
    marks: [] as number[],
    made: 0,
    queue: [] as number[],
    picked: [] as number[],
    path: [] as number[],
    coded: 0,
    encoded: false,
    decoded: 0,
  };
  let state = { ...blank };
  const push = (kind: HuffKind, line: number, note: string, change: Partial<HuffStep>) => {
    state = { ...state, picked: [], fresh: undefined, path: [], marks: [], decoding: undefined, ...change };
    steps.push({ kind, line, note, ...state });
  };

  // 1. Count each letter, one distinct letter per step.
  symbols.forEach((symbol, i) => {
    const marks = letters.flatMap((letter, at) => (letter === symbol ? [at] : []));
    push('count', 0, `${capital(quoted(symbol))} appears ${counts[i]} time${counts[i] === 1 ? '' : 's'} in the message.${i === symbols.length - 1 ? ` That is ${symbols.length} different characters in ${letters.length}.` : ''}`, {
      counted: i + 1,
      marks,
    });
  });

  // 2. One single-node tree per letter, lightest first.
  const firstQueue = joins.length > 0 ? joins[0].before : [root];
  push(
    'queue',
    1,
    `Each letter becomes a tree of one node, weighing its count. The priority queue keeps them lightest first: ${firstQueue.map((id) => `${show(nodes[id].symbol!)} (${nodes[id].weight})`).join(', ')}.`,
    { made: symbols.length, queue: firstQueue },
  );

  // 3. Join the two lightest trees until one is left.
  for (const join of joins) {
    const x = nodes[join.x];
    const y = nodes[join.y];
    push('pick', 3, `The two lightest trees are ${name(nodes, x)} weighing ${x.weight} and ${name(nodes, y)} weighing ${y.weight}. Take both out of the queue.`, {
      queue: join.before,
      picked: [join.x, join.y],
    });
    const left = join.after.length - 1;
    push(
      'join',
      4,
      `Join them under a new node weighing ${x.weight} + ${y.weight} = ${x.weight + y.weight}, with ${name(nodes, x)} on the left (bit 0) and ${name(nodes, y)} on the right (bit 1). ${left === 0 ? 'Only one tree is left: the code tree is finished.' : `It goes back in the queue, which now holds ${join.after.length} trees.`}`,
      { made: join.made + 1, queue: join.after, fresh: join.made },
    );
  }
  if (joins.length === 0) {
    push('join', 2, `There is only one kind of letter, so the queue holds one tree already and nothing needs joining. The lone letter gets the code 0.`, {});
  }

  // 4. Read each code off the tree.
  symbols.forEach((symbol, i) => {
    const code = codes[i];
    push(
      'code',
      5,
      joins.length === 0
        ? `${capital(quoted(symbol))} is the only letter, so it gets the one-bit code 0.`
        : `From the root to ${quoted(symbol)}: ${[...code].map((bit) => (bit === '0' ? 'left' : 'right')).join(', ')}. So ${quoted(symbol)} gets the code ${code}, ${code.length} bit${code.length === 1 ? '' : 's'} long. ${counts[i]} × ${code.length} = ${counts[i] * code.length} bits in all.`,
      { coded: i + 1, path: paths[i] },
    );
  });

  // 5. Encode.
  const plain = letters.length * 8;
  push(
    'encode',
    6,
    `Replace each letter with its code: ${bits.length} bits in all, against ${plain} bits at 8 bits per letter. That saves ${plain - bits.length} bits, or ${Math.round(((plain - bits.length) / plain) * 100)} percent.`,
    { encoded: true },
  );

  // 6. Decode, one letter per step.
  let at = 0;
  letters.forEach((letter, index) => {
    const id = symbols.indexOf(letter);
    const code = codes[id];
    push(
      'decode',
      7,
      joins.length === 0
        ? `Read the bit 0: it stands for ${quoted(letter)}.`
        : `Start at the root and follow ${code}: ${[...code].map((bit) => (bit === '0' ? 'left' : 'right')).join(', ')} reaches the leaf ${quoted(letter)}. Write it down and go back to the root.${index === letters.length - 1 ? ' The whole message is back.' : ''}`,
      { decoding: { index, from: at, to: at + code.length }, decoded: index + 1, path: paths[id], marks: [index] },
    );
    at += code.length;
  });

  return { message, symbols, counts, nodes, root, codes, bits, steps };
}

/** A tree's name in a note: the letter of a leaf, or the letters under a joined node. */
function name(nodes: HuffNode[], node: HuffNode): string {
  if (node.symbol !== undefined) return quoted(node.symbol);
  const letters: string[] = [];
  const collect = (id: number) => {
    const n = nodes[id];
    if (n.symbol !== undefined) letters.push(show(n.symbol));
    else {
      collect(n.left!);
      collect(n.right!);
    }
  };
  collect(node.id);
  return `the tree of ${letters.join('')}`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Where each node of the forest sits: leaves take one column each, left to
 * right through the trees in queue order, and a joined node sits half way
 * between its children. Depth 0 is the top of each tree.
 */
export function layoutForest(nodes: HuffNode[], queue: number[]): Map<number, { column: number; depth: number }> {
  const place = new Map<number, { column: number; depth: number }>();
  let next = 0;
  const visit = (id: number, depth: number): number => {
    const node = nodes[id];
    if (node.symbol !== undefined) {
      const column = next++;
      place.set(id, { column, depth });
      return column;
    }
    const a = visit(node.left!, depth + 1);
    const b = visit(node.right!, depth + 1);
    const column = (a + b) / 2;
    place.set(id, { column, depth });
    return column;
  };
  for (const id of queue) visit(id, 0);
  return place;
}

/** The deepest level of a tree. */
export function depthOf(nodes: HuffNode[], id: number): number {
  const node = nodes[id];
  if (node.symbol !== undefined) return 0;
  return 1 + Math.max(depthOf(nodes, node.left!), depthOf(nodes, node.right!));
}
