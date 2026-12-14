// S0 audit tool (read-only). Turns docs/audit/raw-catalog.json (what every page was seen to draw) into
// docs/TOPIC_INVENTORY.json in the R5 registry schema.
//
// Run from the repository root, after extract-catalog.test.tsx:
//   node docs/audit/build-inventory.mjs
//
// The catalog facts (id, name, description, route, controls) come from the source through raw-catalog.json.
// The family, fit and feasibility columns below are the auditor's classification and are open to owner review.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const raw = JSON.parse(readFileSync('docs/audit/raw-catalog.json', 'utf8'));

// ---- Renderer families: the 16 of R2, plus one the audit proposes (marked) ----
const FAMILIES = {
  'array-bars': 'Array bars and linear scan',
  'grid-table': 'Grid and table',
  graph: 'Graph',
  tree: 'Tree',
  'pointer-structures': 'Pointer structures',
  'hash-structures': 'Hash structures',
  'call-stack-recursion': 'Call stack and recursion tree',
  'string-processing': 'String processing',
  'text-transform': 'Text-transform ciphers',
  'bit-block-state': 'Bit, block and state',
  'number-theory': 'Number theory',
  'protocol-sequence': 'Protocol sequence',
  'attack-defense-panel': 'Attack and defense panel',
  'packet-network-flow': 'Packet and network flow',
  'memory-layout': 'Memory layout',
  geometry: 'Computational geometry',
  'interval-timeline': 'Interval timeline (PROPOSED by the audit, not in R2)',
};

// id -> [family, fit, note]. fit: 'clean' (the family's shared picture would draw it) or 'partial'
// (closest family, but the page has a one-off picture). A note starting "R2:" marks a correction to R2.
const F = {
  // Cryptography
  additive: ['text-transform', 'clean'],
  multiplicative: ['text-transform', 'clean'],
  affine: ['text-transform', 'clean'],
  substitution: ['text-transform', 'clean'],
  atbash: ['text-transform', 'clean', 'Two alphabet strips joined by wires.'],
  autokey: ['text-transform', 'clean'],
  playfair: ['text-transform', 'clean', '5 × 5 key square view.'],
  vigenere: ['text-transform', 'clean'],
  'hill-cipher': ['text-transform', 'clean', 'Key matrix times letter blocks.'],
  'rail-fence': ['text-transform', 'clean', 'Zig-zag grid view.'],
  columnar: ['text-transform', 'clean', 'Column grid view.'],
  'keyed-transposition': ['text-transform', 'clean', 'Permutation view.'],
  enigma: ['text-transform', 'partial', 'One-off SVG: the current path through plugboard, rotors and reflector.'],
  'one-time-pad': ['bit-block-state', 'clean'],
  lfsr: ['bit-block-state', 'clean', 'Register drawn as a circuit.'],
  rc4: ['bit-block-state', 'clean', 'S array with i and j pointers.'],
  chacha20: ['bit-block-state', 'clean'],
  's-des': ['bit-block-state', 'clean', 'Feistel ladder. R8 gives a vector for full DES; this topic is Simplified DES, so that vector does not apply.'],
  aes: ['bit-block-state', 'clean'],
  'block-modes': ['bit-block-state', 'clean'],
  rsa: ['number-theory', 'clean'],
  'diffie-hellman': ['number-theory', 'clean'],
  elgamal: ['number-theory', 'clean'],
  'elliptic-curves': ['number-theory', 'partial', 'One-off point plot of the curve; the page has two players.'],
  'digital-signatures': ['number-theory', 'clean'],
  'miller-rabin': ['number-theory', 'clean'],
  'chinese-remainder': ['number-theory', 'partial', 'Wheels and a narrowing number grid.'],
  'secret-sharing': ['number-theory', 'partial', 'One-off polynomial plot.'],
  'sha-256': ['bit-block-state', 'clean'],
  hmac: ['bit-block-state', 'clean'],
  'merkle-tree': ['tree', 'clean', 'R2: listed under bit/block/state, but the page draws a tree of hashes.'],
  'vigenere-attack': ['text-transform', 'partial', 'Letter grid plus frequency and index-of-coincidence charts.'],
  'birthday-attack': ['bit-block-state', 'partial', 'Value map plus a probability chart.'],
  'length-extension': ['bit-block-state', 'clean'],
  // Security
  'password-storage': ['attack-defense-panel', 'clean'],
  'rainbow-tables': ['attack-defense-panel', 'clean', 'Chains of PINs and hashes.'],
  'password-strength': ['attack-defense-panel', 'partial', 'No attack/defence switch: an analysis of the typed password with a time scale.'],
  'brute-force': ['attack-defense-panel', 'clean', 'Grid of every PIN.'],
  totp: ['bit-block-state', 'clean', 'R2: listed under protocol sequence, but the page shows the bytes of each stage from secret to six digits.'],
  jwt: ['attack-defense-panel', 'clean', 'R2: listed under protocol sequence, but the page is a token, the server checks and attack presets.'],
  'timing-attack': ['attack-defense-panel', 'clean', 'Bar chart of timings per guess.'],
  'replay-attack': ['protocol-sequence', 'clean', 'R2: listed under attack/defense, but the page is a sequence diagram with defence switches.'],
  'sql-injection': ['attack-defense-panel', 'clean'],
  xss: ['attack-defense-panel', 'clean', 'Draws the element tree as boxes.'],
  csrf: ['protocol-sequence', 'clean', 'R2: listed under attack/defense, but the page is a sequence diagram with cookie jar and ledger.'],
  'buffer-overflow': ['memory-layout', 'clean'],
  'tcp-handshake': ['protocol-sequence', 'clean'],
  'port-scanning': ['packet-network-flow', 'clean', 'Port squares plus probe packets.'],
  firewall: ['packet-network-flow', 'clean'],
  'arp-spoofing': ['packet-network-flow', 'clean', 'R2: listed under protocol sequence, but the page is a network of boxes and wires.'],
  'dns-poisoning': ['packet-network-flow', 'clean', 'R2: listed under protocol sequence, but the page is a network of boxes and wires.'],
  'tls-handshake': ['protocol-sequence', 'clean'],
  'man-in-the-middle': ['protocol-sequence', 'clean', 'Three lanes.'],
  'certificate-chain': ['protocol-sequence', 'partial', 'Linked certificate boxes, not message arrows.'],
  'forward-secrecy': ['protocol-sequence', 'partial', 'A timeline of recorded sessions.'],
  base64: ['bit-block-state', 'clean'],
  steganography: ['bit-block-state', 'partial', '16 × 16 pixel picture.'],
  'check-digits': ['bit-block-state', 'clean', 'The page has two players (parity, Luhn).'],
  crc: ['bit-block-state', 'clean'],
  'hamming-code': ['bit-block-state', 'clean'],
  // Data structures
  stack: ['pointer-structures', 'clean'],
  queue: ['pointer-structures', 'clean'],
  'linked-list': ['pointer-structures', 'clean'],
  'dynamic-array': ['pointer-structures', 'clean'],
  'doubly-linked-list': ['pointer-structures', 'clean'],
  deque: ['pointer-structures', 'clean'],
  'circular-queue': ['pointer-structures', 'clean', 'Slots drawn as a ring.'],
  'lru-cache': ['pointer-structures', 'clean'],
  'skip-list': ['pointer-structures', 'clean'],
  'hash-table-chaining': ['hash-structures', 'clean'],
  'hash-table-probing': ['hash-structures', 'clean'],
  'bloom-filter': ['hash-structures', 'clean'],
  'union-find': ['tree', 'clean', 'R2: not listed. A forest plus the parent and rank arrays.'],
  'hash-set': ['hash-structures', 'clean'],
  'binary-search-tree': ['tree', 'clean'],
  'min-heap': ['tree', 'clean'],
  trie: ['tree', 'clean'],
  'tree-traversals': ['tree', 'clean'],
  'max-heap': ['tree', 'clean'],
  'avl-tree': ['tree', 'clean'],
  'red-black-tree': ['tree', 'clean'],
  'b-tree': ['tree', 'clean', 'Multi-key nodes.'],
  'segment-tree': ['tree', 'clean', 'Nodes as wide as the stretch they cover.'],
  'fenwick-tree': ['tree', 'partial', 'Drawn as bars over array stretches, not as nodes and edges.'],
  'sparse-table': ['grid-table', 'clean', 'R2: not listed.'],
  // Algorithms
  'linear-search': ['array-bars', 'clean'],
  'binary-search': ['array-bars', 'clean'],
  'jump-search': ['array-bars', 'clean'],
  'interpolation-search': ['array-bars', 'clean'],
  'exponential-search': ['array-bars', 'clean'],
  'ternary-search': ['array-bars', 'clean'],
  'bubble-sort': ['array-bars', 'clean'],
  'selection-sort': ['array-bars', 'clean'],
  'insertion-sort': ['array-bars', 'clean'],
  'merge-sort': ['array-bars', 'clean'],
  'quick-sort': ['array-bars', 'clean'],
  'heap-sort': ['array-bars', 'clean', 'Also draws the heap as a tree.'],
  'shell-sort': ['array-bars', 'clean'],
  'cocktail-sort': ['array-bars', 'clean'],
  'comb-sort': ['array-bars', 'clean'],
  'counting-sort': ['array-bars', 'clean', 'Cards moving between array, counts and output (DistributionPage).'],
  'radix-sort': ['array-bars', 'clean', 'Cards moving between array, buckets and output (DistributionPage).'],
  'bucket-sort': ['array-bars', 'clean', 'Cards moving between array, buckets and output (DistributionPage).'],
  'two-pointers': ['array-bars', 'clean'],
  'sliding-window': ['array-bars', 'clean'],
  kadane: ['array-bars', 'clean', 'Bars above and below a zero line.'],
  'prefix-sums': ['array-bars', 'clean', 'Two rows of cells with tapes.'],
  bfs: ['graph', 'clean'],
  dfs: ['graph', 'clean'],
  'topological-sort': ['graph', 'clean'],
  'strongly-connected-components': ['graph', 'clean'],
  dijkstra: ['graph', 'clean'],
  'bellman-ford': ['graph', 'clean'],
  'floyd-warshall': ['graph', 'clean', 'Graph plus distance matrix.'],
  prim: ['graph', 'clean'],
  kruskal: ['graph', 'clean'],
  'grid-pathfinding': ['grid-table', 'clean'],
  'a-star': ['grid-table', 'clean', 'R2: listed under graph, but the page runs on a grid of squares.'],
  'flood-fill': ['grid-table', 'clean'],
  'maze-generation': ['grid-table', 'clean'],
  recursion: ['call-stack-recursion', 'clean'],
  'tower-of-hanoi': ['call-stack-recursion', 'clean', 'Pegs and discs beside the call stack.'],
  permutations: ['call-stack-recursion', 'clean'],
  'n-queens': ['grid-table', 'clean'],
  sudoku: ['grid-table', 'clean'],
  fibonacci: ['call-stack-recursion', 'clean', 'Tree of calls; the bottom-up version is a one-row table.'],
  'longest-common-subsequence': ['grid-table', 'clean'],
  'edit-distance': ['grid-table', 'clean'],
  knapsack: ['grid-table', 'clean'],
  'coin-change': ['grid-table', 'clean'],
  'longest-increasing-subsequence': ['array-bars', 'clean', 'R2: not listed. Bars above a two-row table.'],
  'naive-string-search': ['string-processing', 'clean'],
  kmp: ['string-processing', 'clean'],
  'rabin-karp': ['string-processing', 'clean'],
  'boyer-moore-horspool': ['string-processing', 'clean'],
  'longest-palindrome': ['string-processing', 'clean'],
  'run-length-encoding': ['string-processing', 'clean'],
  'huffman-coding': ['tree', 'clean', 'R2: listed under string processing, but the main picture is a forest joining into a code tree.'],
  'activity-selection': ['interval-timeline', 'clean', 'R2: no family fits. Bars on a timeline.'],
  'fractional-knapsack': ['interval-timeline', 'partial', 'R2: no family fits. Item bars and a bag filling up.'],
  'job-scheduling': ['interval-timeline', 'clean', 'R2: no family fits. Time slots per job.'],
  'sieve-of-eratosthenes': ['grid-table', 'clean', 'R2: listed under number theory, but the page is a grid of numbers.'],
  'euclid-gcd': ['number-theory', 'clean', 'Rectangle cut into squares beside the remainder table.'],
  'fast-exponentiation': ['number-theory', 'clean'],
  'number-bases': ['bit-block-state', 'clean', 'R2: not listed.'],
  'twos-complement': ['bit-block-state', 'clean', 'R2: not listed. Number wheel plus adder.'],
  'binary-search-answer': ['number-theory', 'partial', 'R2: not listed. Two number lines.'],
  'convex-hull': ['geometry', 'clean'],
  'closest-pair': ['geometry', 'clean'],
};

// ---- Adapter feasibility ----
// easy:     the steps come from a pure function in its own module; the page reads one step through the shared player.
// moderate: the same, but something needs untangling first (reason given).
// rewrite:  logic and drawing cannot be separated. The audit found none.
const MODERATE = {
  ...Object.fromEntries(
    ['additive', 'multiplicative', 'affine', 'substitution', 'autokey', 'playfair', 'vigenere', 'rail-fence', 'columnar', 'keyed-transposition'].map((id) => [
      id,
      'A step holds one letter of work; the four views draw every step up to the current one, and the page has a second "Break it" tab.',
    ]),
  ),
  rsa: 'One 1,100-line page file with two tabs; steps are built for the page layout.',
  'diffie-hellman': 'One 540-line page file; steps are built for the page layout.',
  'sha-256': 'No list of steps: the step number is mapped by arithmetic onto blocks × 64 rounds.',
  stack: 'The step generator is pure but lives in the same .tsx file as its picture.',
  queue: 'The step generator is pure but lives in the same .tsx file as its picture.',
  'linked-list': 'The step generator is pure but lives in the same .tsx file as its picture.',
  'binary-search-tree': 'The step generator is pure but lives in the same .tsx file as its picture.',
  'min-heap': 'The step generator is pure but lives in the same .tsx file as its picture.',
  'elliptic-curves': 'Two players on one page.',
  'check-digits': 'Two players on one page.',
};

// ---- Oracles named in R8 ----
const sorts = new Set(raw.topics.filter((t) => t.group === 'Sorting').map((t) => t.id));
const searches = new Set(raw.topics.filter((t) => t.group === 'Searching').map((t) => t.id));
const graphPaths = new Set(raw.topics.filter((t) => ['Graphs', 'Shortest paths', 'Spanning trees'].includes(t.group)).map((t) => t.id));
const ORACLE = {
  additive: 'caesar-roundtrip',
  rsa: 'rsa-toy-textbook',
  'diffie-hellman': 'dh-toy',
  'sha-256': 'sha256-fips-180-4',
  aes: 'aes128-fips-197-appendix-b',
  hmac: 'hmac-sha256-rfc-4231-case-2',
  'binary-search-tree': 'bst-invariants',
  'avl-tree': 'avl-invariants',
  'min-heap': 'heap-invariants',
  'max-heap': 'heap-invariants',
};
const oracleFor = (id) =>
  ORACLE[id] ?? (sorts.has(id) ? 'sort-property' : searches.has(id) ? 'search-reference' : graphPaths.has(id) ? 'graph-cross-check' : null);

// ---- Existing tests, by where the topic's code lives ----
const testsIn = (dir) =>
  readdirSync(dir)
    .filter((name) => /\.test\.tsx?$/.test(name))
    .map((name) => `${dir}/${name}`);

const missing = raw.topics.filter((t) => !F[t.id]).map((t) => t.id);
const extra = Object.keys(F).filter((id) => !raw.topics.some((t) => t.id === id));
if (missing.length || extra.length) throw new Error(`family map out of step with the catalog: missing ${missing}, extra ${extra}`);

const topics = raw.topics.map((t) => {
  const [family, fit, note] = F[t.id];
  const c = t.controls;
  const controls = [
    c.play && 'play',
    c.play && 'pause',
    c.previous && c.next && 'step',
    c.restart && 'rewind',
    c.end && 'skip-to-end',
    c.scrub && 'scrub',
    c.speed && 'speed',
    t.inputs.text + t.inputs.number + t.inputs.textarea + t.inputs.checkbox + t.inputs.pressedToggles + (t.inputs.select - (c.speed ? 1 : 0)) > 0 && 'input',
  ].filter(Boolean);
  const stepped = c.play && c.previous && c.next;
  return {
    id: t.id,
    category: t.area,
    subcategory: t.group,
    name: t.name,
    description: t.summary,
    route: t.route,
    existing: {
      experience: stepped && controls.includes('input') ? 'interactive-sim' : stepped ? 'animated' : 'static',
      level: stepped && controls.includes('input') && c.speed ? 3 : stepped ? 2 : 0,
      controls,
      defaultRunSteps: t.player.steps,
      source: t.source,
      tests: testsIn(t.source),
      adapterFeasibility: MODERATE[t.id] ? 'moderate' : 'easy',
      ...(MODERATE[t.id] ? { adapterNote: MODERATE[t.id] } : {}),
    },
    target: { level: 3, family, familyFit: fit, ...(note ? { familyNote: note } : {}), preview: 'mini-trace', retained: true },
    status: 'not-started',
    evidence: { tests: [], screenshots: [], oracle: oracleFor(t.id) },
    limitations: [],
  };
});

const tally = (key) => topics.reduce((acc, t) => ((acc[key(t)] = (acc[key(t)] ?? 0) + 1), acc), {});

const out = {
  schema: 'R5',
  generatedBy: 'docs/audit/extract-catalog.test.tsx + docs/audit/build-inventory.mjs',
  session: 'S0',
  totals: {
    topics: topics.length,
    byCategory: tally((t) => t.category),
    byExistingExperience: tally((t) => t.existing.experience),
    byExistingLevel: tally((t) => `L${t.existing.level}`),
    byAdapterFeasibility: tally((t) => t.existing.adapterFeasibility),
    byFamily: tally((t) => t.target.family),
    byFamilyFit: tally((t) => t.target.familyFit),
    byStatus: tally((t) => t.status),
    withR8Oracle: topics.filter((t) => t.evidence.oracle).length,
  },
  categories: raw.areas.map((area) => ({ id: area.id, name: area.name, topics: area.topics, subcategories: area.groups })),
  families: FAMILIES,
  topics,
};

writeFileSync('docs/TOPIC_INVENTORY.json', JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out.totals, null, 2));
