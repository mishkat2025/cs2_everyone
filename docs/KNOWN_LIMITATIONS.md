# Known limitations

Release record for session S11 of the motion program, 2026-12-21, branch `motion-program`. Gathered from
`docs/HARDENING.md` section 9, ADR-008 and ADR-011 to ADR-015 in `docs/DECISIONS.md`, and `STATE.md`. Nothing
here is fixed on the branch. Each item says where it comes from, so it can be checked.

## 1. Checks that were NOT RUN

| Check | Why it was not run | What was done instead | Source |
|---|---|---|---|
| A screen reader (NVDA, JAWS, VoiceOver, TalkBack) | None is available to the agent sessions | Names, roles, live regions and `aria-current` checked in the markup on all 153 routes | `docs/HARDENING.md` section 2 "Screen reader"; ADR-008 |
| INP (response time to a tap or key) | It needs real interactions over a visit; script clicks in a headless browser do not give meaningful Event Timing entries | None | `docs/HARDENING.md` section 3 "INP" |
| Firefox and Safari | Neither is installed (Windows; no Safari build) | Every browser check ran in Chromium engines only: the in-app browser and headless Microsoft Edge | `docs/HARDENING.md` section 8 |
| A real phone | No device available | Headless Edge with a phone profile (412×823 at 2×, touch, CPU slowed 4×, 1.6 Mbit/s, 150 ms latency) and all 154 routes at 375×812 and 812×375 | `docs/HARDENING.md` sections 3 and 5 |
| The owner's review of the explanations against their oracles | Waits for the owner; needed for every topic to reach `verified` | Oracle and known-answer tests for every topic (4,157 tests), which check results, not the wording | ADR-011 to ADR-014; `docs/COVERAGE_REPORT.md` |
| Lint | No linter exists (owner decision) | `tsc --noEmit` in strict mode on every build | ADR-004 |
| A pixel-by-pixel comparison with the live site | No image-diff tool without adding a dependency | Screenshots looked at in pairs and the visible text of ten pages compared line by line | `docs/HARDENING.md` section 7 |
| `npx wrangler deploy --dry-run` and any real Cloudflare build of this branch | Wrangler is not installed in the project, and installing it was not allowed; Cloudflare builds only `main` | The deployment files were compared with `main` and the build output layout was compared with a build of `main` | `docs/RELEASE_GATES.md` gate H |

Because of the first item, no topic is `verified`: verified coverage is **0 of 149**.

## 2. Performance: the start-up long task

R6 allows no main-thread task above 50 ms in normal use. When the site opens, the main file
(`assets/index-*.js`, 138.8 KB gzipped) is parsed and run as one task:

| Profile | Longest start-up task | Budget |
|---|---|---|
| Desktop, 1280×900, no slowdown | 69 ms | 50 ms |
| Phone profile, CPU slowed 4× | 74 to 338 ms over three runs | 50 ms |

Topic pages opened cold on the phone profile add one to three tasks of 62 to 155 ms while their pack loads
(`docs/HARDENING.md` section 3, heavy topic table). Once a page is open, playing it for 4 s produced no long task.

This is a **fail against R6**. The main file is already the one that S1 cut from 820 KiB to about 140 KB
(ADR-001). Going further means splitting the sidebar, search and home page out of it, which is a structural
change left for the owner (ADR-015, "Not done, on purpose").

## 3. Accessibility

1. **Older page controls under 44 px on touch screens.** Text and number boxes 40 px tall, example and mode
   buttons 32 to 34 px, code-language tabs 43 px, "Copy the code" 28 px, bit buttons 36 px. All meet
   WCAG 2.2 AA 2.5.8 (24 px). R4's 44 px covers the simulation controls, which pass on every page; raising every
   page's own controls would touch dozens of existing pages (`docs/HARDENING.md` section 2, touch targets;
   ADR-015).
2. **Light theme yellow bar** beside the "Simplified for learning" note is 1.61:1. It is decoration; the bold
   label carries the meaning (`docs/HARDENING.md` section 2, contrast).
3. **Arrow keys and space work anywhere on a topic page**, not only with focus inside the simulation as R4 asks.
   Kept because visitors are used to it (ADR-008).
4. **Elliptic curves, the one page with two players:** a manual step in one player is announced to screen
   readers only after the other stops playing (`STATE.md`, S3).

## 4. Algorithm pages slower than their stated complexity

Each page states the textbook bound. A few programs as written do more work than that (ADR-014, "Left for the
owner"). The results are correct (checked by oracles); only the running time differs, and inputs are small.

| Page | What the code does | Stated on the page |
|---|---|---|
| Dijkstra | re-sorts an array on every take | O((V + E) log V) (`src/packs/graphs/DijkstraPage.tsx:64`) |
| Prim | re-sorts an array on every take | O(E log E) (`src/packs/graphs/PrimPage.tsx:44`) |
| Grid pathfinding | scans the whole open list each time (O(n²)) | Dijkstra and A* O(n log n) (`src/packs/grid/PathfindingPage.tsx:145`) |
| A* | scans the whole open list each time (O(n²)) | O(E log V) (`src/packs/grid/AStarPage.tsx:179`) |
| Maze generation (Prim) | removes from the frontier with `splice` (O(cells²)) | O(cells) (`src/packs/grid/MazePage.tsx:117`) |
| Merge sort (picture) | merges in place by sliding cards | the spare-array merge, which How it works explains |

## 5. Wording questions for the owner

Existing educational text, left unchanged because changing teaching text needs the owner's word (CLAUDE.md 1.5).

**Cryptography (ADR-011)**
- ChaCha20: "leaks nothing through timing" and "the addition makes that impossible" overclaim.
- SHA-256 header says it "cannot be run backwards"; the page body says "no practical way".
- Length extension summary says "sign" for a keyed hash.
- The signature verdict says the signature "unlocks" the digest.
- Birthday and length-extension attacks sit in the group "Breaking ciphers", though they attack hashes.
- Block modes: the CBC note calls the IV random, while the page default is fixed.
- Cipher pages: a message error says "Fix the key above".
- RSA and Diffie-Hellman read an empty field as 0.

**Security (ADR-012)**
- TOTP calls HMAC "a hash" and says the counter is "signed"; it does not say whether its server refuses a code
  used twice (RFC 6238 says it must).
- JWT's verdict runs authentication and authorization together.
- XSS closing note, with the policy on, says the page "would have accepted a script", though the policy would
  still block it.
- Base64: the fix panel is smaller than the decode demo. Check digits names no keyed check for deliberate
  tampering (both would need new teaching text).

**Data structures (ADR-013)**
- BST, AVL, red-black and B-tree pictures highlight only the node being compared; showing the whole path would
  change existing steps (the text version already lists it).
- Doubly linked list search could keep passed nodes outlined.
- Red-black and B-tree pages have no delete.
- Hash set's final note says "1 values in"; popping a stack's last value says "top moves down to index -1".

**Algorithms (ADR-014)**
- Quick sort colours an unmoved pivot "Just moved".
- Grid note "Every open square next to it has been seen already" when a start has no open neighbours.
- Recursion's "factorial(n): n calls deep" is out by one at n = 0.
- Sudoku's "Best case, no undos: at most 9e tries" reads oddly.
- Run-length encoding's best and worst stats are about output size.
- Huffman's older "Time O(n log n)" does not say what n is.
- Coin change's summary says "the coins 2" for one value.
- SCC's counter `arrowsFollowed` also counts arrows to visited nodes.
- LCS, edit distance and knapsack notes name cells as "above" or "diagonal" (the text version prefixes each with
  its cell).

## 6. Other known items

- **No `robots.txt`:** Lighthouse SEO `robots-txt` fails. Pre-existing on the live site (`STATE.md`, known
  failing checks).
- **Offline:** a tab that lost its connection cannot open a topic it has not fetched yet. The remaining topic
  files download quietly three seconds after the site opens, unless data-saver is on (ADR-001, `STATE.md`).
- **Motion setting:** switching between full and less motion redraws the open page from its first step
  (`STATE.md`, open after S1).
- **Two sets of timings:** existing transitions keep their original timings; the R3 motion tokens apply to motion
  added by this program (ADR-002).
- **Preview kits for structures and trees** fetch about 9.5 KB gzipped of page code they do not draw with
  (`STATE.md`, S4). Within budget.
- **Small preview details:** some first frames are sparse (RSA, birthday attack, man in the middle); check digits
  shows the parity half only; the trie draws nodes at their final places from the start; grid search draws start
  and goal in one colour (`STATE.md`, S4).
- **The S0 record** `docs/audit/raw-catalog.json` was not regenerated after the owner-requested AES, SHA-256 and
  highlight changes (`STATE.md`).
