# CS² for Everyone

**C**omputer **S**cience **C**oncept **S**imulation for everyone: an interactive web app that shows how computer science concepts work, one step at a time. There are two areas so far: cryptography, and data structures and algorithms. Pick a topic, give it some input, and watch each step happen. In the cryptography area you can then switch sides and break it the way an attacker would.

It runs entirely in the browser. There is no backend: every algorithm is plain TypeScript logic.

## What it covers

The classical ciphers follow a university lecture on traditional symmetric-key ciphers (Forouzan, chapter 3).

| Family | Topics |
|---|---|
| Monoalphabetic substitution | Additive (Caesar/shift), multiplicative, affine, substitution table |
| Polyalphabetic substitution | Autokey, Playfair, Vigenère |
| Transposition | Rail fence, columnar, keyed (permutation key) |
| Public-key cryptography | RSA, Diffie-Hellman key exchange |
| Hash functions | SHA-256 |
| Searching | Linear search, binary search |
| Sorting | Bubble, selection, insertion, merge, quick and heap sort |

Attacks:

- **Brute force** on the additive, multiplicative and affine ciphers: every key is tried and the most English-looking result is marked.
- **Statistical attack** on the additive and substitution ciphers: a letter-frequency chart of the ciphertext next to typical English.
- **Factoring** a small RSA modulus by trial division to rebuild the private key.
- **Discrete logarithm by trial** on a small Diffie-Hellman exchange to recover the shared key.

The sorting and searching pages draw the array as bars that slide as values move, with running counts of comparisons and moves. Beside the bars, the code is shown as pseudocode or as real Python, Java, C++ or C, and the lines for the current step are highlighted in whichever language is picked. Heap sort also draws the array as the binary tree it stands for, binary search draws the tree of middle positions it can visit, and merge sort and quick sort show their call stack.

The data structure pages (stack, queue, linked list, binary search tree and min-heap) take a list of operations such as `push 5, push 3, pop` and carry them out one small step at a time, with the same five-language code panel.

Breadth-first and depth-first search walk a graph you can edit, and show the queue or stack that decides which node comes next.

Every page has a code panel. The cryptography pages show each cipher, RSA, Diffie-Hellman and SHA-256 as a small program in Python, Java, C++ and C. All of the code samples on the site were compiled and run in all four languages and checked against the simulations.

The modern cryptography topics show their working: the extended Euclidean algorithm and square-and-multiply for RSA and Diffie-Hellman, and for SHA-256 the padding, all 64 rounds, and the avalanche effect between two messages. SHA-256 is implemented from scratch and checked against the official test vectors.

Other features: play, pause and step controls, keyboard shortcuts (arrow keys and space), the lecture's worked examples as one-click presets, a dark theme (default) and a light theme, and a layout that works on phones.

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
| `npm test` | Runs the tests, which check every cipher against the lecture's worked examples |
| `npm run build` | Type-checks the code and builds the site into `dist/` |
| `npm run preview` | Serves the built site locally |

## How the code is organised

```
src/
  ciphers/          The cipher logic. No React here, only functions.
    types.ts        The shapes of the data every cipher returns
    util.ts         Small helpers: mod, letter <-> number, key checks
    additive.ts     One file per cipher ...
    index.ts        The list of all ciphers
    code.ts         Each cipher as a small program in Python, Java, C++ and C
    ciphers.test.ts Tests against the lecture examples
  attacks/
    attacks.ts      Brute force, letter counting, English scoring
  dsa/              Sorting and searching: the algorithms, their code in four languages, their page, and the bar, tree and call-stack views
  structures/       Data structures: one file each (logic, picture and code), plus the page they share
  graphs/           Breadth-first and depth-first search, and their page
  topics.tsx        The one list of every topic, used by the sidebar and the address bar
  labs/             Cryptography topics with their own page layout
    numberTheory.ts Primes, modular inverse, fast powers, RSA and Diffie-Hellman
    sha256.ts       SHA-256, recording every round
    RsaLab.tsx, DiffieHellmanLab.tsx, HashLab.tsx
    index.ts        The list of labs
    code.ts         RSA, Diffie-Hellman and SHA-256 as small programs
    labs.test.ts
  hooks/
    usePlayer.ts    Keeps track of the current step and the play timer
  components/
    views/          One visual for each kind of cipher (see below)
    CipherPage.tsx  The page shared by all classical ciphers
    AttackPanel.tsx The "Break it" tab
    StepTimeline.tsx, MathTables.tsx
    FrequencyChart.tsx
    PlayerControls.tsx, KeyInputs.tsx, Sidebar.tsx, ui.tsx, Icons.tsx
  App.tsx           The frame: header, sidebar, and which topic to show
  index.css         Colours for light and dark mode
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

1. `App.tsx` reads the topic from the address bar (`#vigenere`, `#rsa`) and shows its page.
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

### Adding a topic that is not a letter-by-letter cipher

RSA, Diffie-Hellman and SHA-256 do not fit the cipher mould, so each is a "lab": a component with its own layout, listed in `src/labs/index.ts`. A lab keeps the same split as the ciphers: the logic lives in a plain `.ts` file that returns its working, and the component only draws it.

## Deploying for free

The build output is a folder of static files, so any static host works.

**Vercel:** push the project to GitHub, go to vercel.com, choose "Add New Project" and import the repository. Vercel detects Vite and fills in the settings. Every push to GitHub redeploys the site.

**Netlify:** same idea. Import the repository at netlify.com. If asked, the build command is `npm run build` and the publish directory is `dist`.

## Notes

- Conventions follow the lecture: plaintext is lowercase, ciphertext is uppercase, and everything except the letters a to z is dropped.
- The lecture's Example 3.13 prints a ciphertext that is one letter short (it skips the last "e" of "message"). The app gives the full 45-letter answer.
- RSA and Diffie-Hellman use small numbers (moduli below one million) so every step fits on a page and stays exact in JavaScript numbers.
- Everything here is for learning. The classical ciphers can all be broken, the modern ones are shown at toy sizes, and none of it should protect real data.

## Built with

React, TypeScript, Vite, Tailwind CSS, Motion (animation) and Vitest (tests).
