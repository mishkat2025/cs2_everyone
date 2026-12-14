# CS² for Everyone

**C**omputer **S**cience **C**oncept **S**imulation for everyone: an interactive web app that shows how computer science works, one step at a time. It has 149 simulations in four areas: cryptography, security, data structures and algorithms. Pick a topic, give it your own input, and play, pause or rewind every step.

It runs entirely in the browser. There is no backend: every algorithm is plain TypeScript logic, and the security demos run against small pretend systems on the page, never the network.

## What it covers

### Cryptography

| Group | Topics |
|---|---|
| Monoalphabetic substitution | Additive cipher, Multiplicative cipher, Affine cipher, Monoalphabetic substitution cipher, Atbash and ROT13 |
| Polyalphabetic substitution | Autokey cipher, Playfair cipher, Vigenère cipher, Hill cipher |
| Transposition | Rail fence cipher, Columnar transposition, Keyed transposition cipher |
| Rotor machines | Enigma machine |
| Stream ciphers | One-time pad, Linear feedback shift register, RC4, ChaCha20 |
| Block ciphers | Simplified DES, AES, Block cipher modes |
| Public-key cryptography | RSA, Diffie-Hellman key exchange, ElGamal encryption, Elliptic curves, Digital signatures |
| Number theory | Miller-Rabin primality test, Chinese remainder theorem |
| Secret sharing | Shamir secret sharing |
| Hashes and integrity | SHA-256 hashing, HMAC, Merkle tree |
| Breaking ciphers | Breaking Vigenère, Birthday attack, Length extension attack |

### Security

| Group | Topics |
|---|---|
| Passwords | Storing passwords, Rainbow tables, Password strength, Brute force and lockouts |
| Authentication | One-time codes (TOTP), JSON Web Tokens, Timing attack, Replay attacks and nonces |
| Web attacks | SQL injection, Cross-site scripting, Cross-site request forgery |
| Memory safety | Buffer overflow |
| Networks | TCP handshake and SYN flood, Port scanning, Firewall rules, ARP spoofing, DNS lookup and cache poisoning |
| Secure channels | TLS handshake, Man in the middle, Certificate chains, Forward secrecy |
| Encoding and hiding | Base64, Steganography |
| Error detection | Parity and check digits, Cyclic redundancy check, Hamming code |

Every attack page has a defence switch, so you can watch the same attack fail once the fix is on.

### Data structures

| Group | Topics |
|---|---|
| Linear | Stack, Queue, Linked list, Dynamic array, Doubly linked list, Deque, Circular queue, LRU cache, Skip list |
| Hashing and sets | Hash table: chaining, Hash table: open addressing, Bloom filter, Union-find, Hash set |
| Trees | Binary search tree, Min-heap (priority queue), Trie, Tree traversals, Max-heap and heapify |
| Balanced trees | AVL tree, Red-black tree, B-tree |
| Range queries | Segment tree, Fenwick tree, Sparse table |

### Algorithms

| Group | Topics |
|---|---|
| Searching | Linear search, Binary search, Jump search, Interpolation search, Exponential search, Ternary search |
| Sorting | Bubble sort, Selection sort, Insertion sort, Merge sort, Quick sort, Heap sort, Shell sort, Cocktail shaker sort, Comb sort, Counting sort, Radix sort, Bucket sort |
| Arrays | Two pointers, Sliding window, Kadane's algorithm, Prefix sums |
| Graphs | Breadth-first search, Depth-first search, Topological sort, Strongly connected components |
| Shortest paths | Dijkstra's algorithm, Bellman-Ford, Floyd-Warshall |
| Spanning trees | Prim's algorithm, Kruskal's algorithm |
| Grids and mazes | Pathfinding on a grid, A* search, Flood fill, Maze generation |
| Recursion and backtracking | Recursion and the call stack, Tower of Hanoi, Subsets and permutations, N-Queens, Sudoku solver |
| Dynamic programming | Fibonacci three ways, Longest common subsequence, Edit distance, 0/1 knapsack, Coin change, Longest increasing subsequence |
| Strings | Naive string search, Knuth-Morris-Pratt, Rabin-Karp, Boyer-Moore-Horspool, Longest palindrome, Run-length encoding |
| Greedy | Huffman coding, Activity selection, Fractional knapsack, Job scheduling with deadlines |
| Numbers | Sieve of Eratosthenes, Euclid's algorithm, Fast exponentiation, Binary and hexadecimal, Two's complement, Square roots by bisection |
| Geometry | Convex hull, Closest pair of points |

### On every page

- A picture first: bars that slide, trees that rebalance, grids that fill, packets that cross a wire.
- Play, pause, step and scrub controls, with the arrow keys and space as shortcuts.
- Ready-made examples, including the textbook worked examples, and your own input.
- A code panel with pseudocode and real Python, Java, C++ and C. The lines for the current step light up in whichever language is picked. Every code sample was compiled, run and checked against the simulation.
- A light and a dark theme, a topic search (Ctrl+K), and a layout that works on phones.

The classical ciphers follow a university lecture on traditional symmetric-key ciphers (Forouzan, chapter 3). The modern ones are checked against the official test vectors (FIPS 180-4 and 197, RFC 2202, 4231, 4648, 6238 and 8439, NIST SP 800-38A).

## Run it locally

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

Other commands:

| Command | What it does |
|---|---|
| `npm test` | Runs about 1,600 tests: worked examples, official test vectors, brute-force cross-checks, and a check that every page draws |
| `npm run build` | Type-checks the code and builds the site into `dist/` |
| `npm run preview` | Serves the built site locally |
| `npm run catalog` | Rewrites `src/catalog.ts`, the list of topics, from the topics' own files. Run it after adding, removing or rewording a topic |
| `npm run check:size` | Builds the site, then checks the download sizes against the budgets in `scripts/check-bundle.mjs` |

## How the code is organised

```
src/
  topics.tsx        The one list of every topic, grouped into areas; used by the sidebar, search and address bar
  areas.ts          The four areas and the group headings inside each
  catalog.ts        Generated by npm run catalog: every topic's name, group and summary, with no page code
  loadTopic.tsx     Fetches a topic's page the first time it is opened, so the site starts small
  originals/        The first topics (ciphers, labs, structures, sorts, graph searches) listed as topics
  motion.ts         The motion timings, and the visitor's choice of full, reduced or no motion
  topic.ts          The shape of a topic: id, name, group, summary, render
  packs/            The newer topics, one folder per family (24 in all)
    classical/      Hill, Atbash, Enigma, breaking Vigenère
    stream/  block/  publickey/  integrity/
    passwords/  auth/  web/  network/  channels/  encoding/
    linear/  hashing/  range/  balanced/
    sorting/  arrays/  graphs/  grid/  backtracking/  dp/  strings/  greedy/  numbers/
      index.tsx       The pack's list of topics
      <topic>.ts      The logic: returns every step. No React here.
      <topic>Code.ts  The code samples in four languages
      <Topic>Page.tsx The page that plays the steps back
      <pack>.test.tsx Tests for the logic and a check that each page draws
  ciphers/          The original letter-by-letter ciphers, their code samples and tests
  attacks/          Brute force, letter counting, English scoring
  labs/             RSA, Diffie-Hellman and SHA-256
  dsa/              The shared array-algorithm page: bars, pointers, extra rows, call stack
  structures/       The shared operation-list page used by stacks, queues, trees and the rest
  graphs/           The shared graph picture and editor
  lib/hash.ts       SHA-256, SHA-1, HMAC and Base64, used by several packs
  hooks/usePlayer.ts  The current step and the play timer
  components/
    ui.tsx          The design kit: cards, buttons, tabs, fields, page header, the picture-and-code layout
    App.tsx, Sidebar.tsx, SearchPalette.tsx, HomePage.tsx, CodePanel.tsx, PlayerControls.tsx ...
  index.css         The colour tokens for light and dark mode
```

### The main idea: a cipher returns a "trace"

A normal encrypt function returns only the answer. Here, each cipher's `run` function returns a **trace**: the answer plus the list of small steps that produced it.

```ts
const trace = additive.run('hello', { k: '15' }, 'encrypt');
trace.output;   // "WTAAD"
trace.steps[0]; // { inChar: 'h', calc: '(07 + 15) mod 26 = 22', outChar: 'W', ... }
```

The UI never does any cipher maths. It only draws `trace.steps` up to the current step. That separation is why the logic can be tested without a browser.

### Four views for ten ciphers

Each trace says which view draws it:

| `trace.view` | Component | Used by |
|---|---|---|
| `strip` | `StripView` | Additive, multiplicative, affine, substitution, autokey, Vigenère |
| `playfair` | `PlayfairView` | Playfair |
| `grid` | `GridView` | Rail fence, columnar |
| `permutation` | `PermutationView` | Keyed transposition |

### How data flows through React

1. `App.tsx` reads the topic from the address bar (`#vigenere`, `#rsa`), fetches that topic's page if it has not been fetched yet, and shows it.
2. `CipherPage.tsx` holds the state for a cipher: the message, the key, and encrypt or decrypt.
3. When any of those change, it calls `cipher.run(...)` to get a new trace.
4. The `usePlayer` hook holds one number, `step`: how many steps have been shown.
5. The page passes `trace` and `step` down to the view, which draws the picture for that step.

Pressing play only changes `step`. React redraws the view each time it does.

### Adding a cipher

1. Create `src/ciphers/yourCipher.ts` that exports a `Cipher` object (copy `additive.ts` as a starting point).
2. Add it to the list in `src/ciphers/index.ts`.
3. Add its worked examples to `ciphers.test.ts`.

If it fits one of the four existing views, there is nothing else to do: it appears in the sidebar with a working step-through.

### Adding any other topic

1. Pick the pack folder it belongs in under `src/packs/`, or make a new one with an `index.tsx` that exports `topics`.
2. Write the logic in a plain `.ts` file that returns the list of steps. Test it against known answers.
3. Write a page that takes those steps and draws the current one with `usePlayer` and `PlayerControls`, inside the `SimLayout` from `components/ui.tsx`.
4. Add an entry to the pack's `topics` with an id, name, group and one-line summary. If the group is new, add it to its area in `src/areas.ts`. A new pack also needs a line in `scripts/build-catalog.test.tsx` saying which area it belongs to.
5. Run `npm run catalog` so the sidebar, home page and search learn about it.

`src/topics.test.tsx` then checks the id is unique, the group is listed, the catalog matches the topic's own file, and the page draws.

Two shortcuts: an array algorithm can be an `Algorithm` object that uses the shared bar page in `src/dsa/`, and a structure driven by a list of operations (`push 5, pop`) can use `defineStructure` and the shared page in `src/structures/`.

## Deploying for free

The build output is a folder of static files, so any static host works.

**Vercel:** push the project to GitHub, go to vercel.com, choose "Add New Project" and import the repository. Vercel detects Vite and fills in the settings. Every push to GitHub redeploys the site.

**Netlify:** same idea. Import the repository at netlify.com. If asked, the build command is `npm run build` and the publish directory is `dist`.

## Notes

- Conventions follow the lecture: plaintext is lowercase, ciphertext is uppercase, and everything except the letters a to z is dropped.
- The lecture's Example 3.13 prints a ciphertext that is one letter short (it skips the last "e" of "message"). The app gives the full 45-letter answer.
- RSA, Diffie-Hellman, ElGamal and the elliptic curves use small numbers so every step fits on a page and stays exact in JavaScript numbers.
- Red-black and B-tree pages show insert and search; delete is left out to keep the code samples short.
- Everything here is for learning. The classical ciphers can all be broken, the modern ones are shown at toy sizes, and none of it should protect real data.

## Built with

React, TypeScript, Vite, Tailwind CSS, Motion (animation) and Vitest (tests).
