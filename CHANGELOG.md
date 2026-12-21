# Changelog

## Motion program (sessions S0 to S11), branch `motion-program`, 2026-12-15 to 2026-12-21

Not live yet. The live site is still the build of `912c1f3` on `main`; these changes go live only when the
owner merges `motion-program` into `main`. Built from `git log main..motion-program` and
`STATE.md`. Grouped by what a visitor would notice; the technical record is in `docs/DECISIONS.md`
(ADR-001 to ADR-016) and `docs/HARDENING.md`.

No topic was added, removed, renamed or reworded, and no simulation gives a different answer.

### The site opens faster

- Each topic's simulation now downloads only when it is opened, instead of all 149 at once. What a visitor
  downloads before the first page shows fell from about 820 KB to 145 KB (compressed). (S1, ADR-001)
- A few seconds after the site opens, the remaining topics download quietly in the background, so they open
  instantly later. This is skipped when the browser's data-saver is on. (S1)
- The first time a topic opens there is a short "Loading the simulation…" moment. On phones the page no longer
  jumps when the topic arrives. (S1, fixed in S10)
- A built-in size check (`npm run check:size`) stops the site growing past agreed limits. (S1)

### Topic rows show a live preview

- Every topic row on the home page and area pages has a small moving picture of that topic's main idea, drawn
  from the topic's own steps: a few frames in a two-to-four-second loop. (S4, ADR-010)
- At most four play at once, they rest when scrolled away, and they do not play when less or no motion is
  chosen. In narrow rows the picture sits above the text. (S4)

### Every simulation can be read as text

- Every one of the 149 topics has "All N steps as text": the whole run written out, one line per step, with the
  current step marked. Clicking a line jumps to that step. This helps screen-reader users and anyone who prefers
  to read. (S3 for three pilots, then S5 to S8 for every area)
- Tree, list and hash pages also say which links changed and which nodes were compared on the way. (S7)

### Clearer and more honest pages

- 44 cryptography and security pages say what they simplify, for example "toy primes, not secure", under a
  "Simplified for learning" note. Pages that run the real method at full size have none. (S5, S6)
- Every algorithm page gives its best, average and worst running time and says what n (or V, E and so on)
  stands for, with extra memory and stability where they apply. Quick sort's extra memory now says
  "O(log n), worst O(n)". (S8)
- Every attack page covers the weakness, the attack, the risk and the defence, with its own switch for the
  defence. (S6)

### Calmer, consistent motion, under the visitor's control

- A motion button in the top bar chooses full, less or no motion. It follows the device's "reduce motion"
  setting until the visitor picks. (S1, ADR-003)
- The home page's parts rise in gently once; area headings and topic groups fade up once when scrolled to; the
  sidebar's marker slides to the chosen topic; buttons dip slightly when pressed. The home page's live quick
  sort rests when off screen. (S2)
- At the owner's request: the AES steps settle in smoothly and the key-expansion chain stays still; SHA-256 has
  a five-step overview, a message-schedule card and a worked T1 and T2; the yellow highlight of the current
  letter or item now glides from one to the next on the cipher table and several other pages. (owner requests,
  2026-12-15)

### Easier to use with a keyboard, a screen reader or a phone

- Playback controls: `-` and `+` change the speed, `Home` goes back to the start, and the arrow keys step even
  when a playback button has focus. (S3, S10)
- Screen readers hear the explanation when stepping, pausing and at the end, instead of every step during
  autoplay. (S3)
- On touch screens the playback controls, the top-bar buttons and the home page's pause button are at least
  44 px. (S3, S10)
- The search box keeps keyboard focus inside while open, gives it back on close, and tells screen readers which
  result is picked. Before, Tab could slip behind it and Escape then stopped working. (S10)
- The current step's number in the step list has enough contrast in both themes. (S10)
- The area pages' headings are in the right order for screen readers. (S10)
- The Hill cipher page no longer scrolls sideways; the home page no longer jumps under the live quick sort on
  small screens. (S10)
- The motion button's words show only on the widest screens, so the area tabs fit at 1,280 px. (S10)

### Behind the scenes (no visible change)

- The player that every simulation runs on was moved into one tested core. (S3, ADR-007)
- Test count rose from about 1,600 to 4,157: known answers from the standards (FIPS, RFCs), oracle checks against
  independent reference code for every topic, structure invariants after every operation, and a check that every
  page draws. None disagreed with the site. (S3 to S8)
- New project documents: the topic registry (`docs/TOPIC_INVENTORY.json`), the coverage report, known
  limitations, release gates, and the decision log. (S0, S11)

### Session by session

| Session | What it did |
|---|---|
| S0 Audit | Listed all 149 topics, measured the starting point, recorded the existing look |
| S1 Foundations | Download split per topic, motion tokens and setting, size check |
| S2 Interface motion | Home page, sidebar and control motion |
| S3 Engine | Tested player core, shared keys and touch sizes, text steps for three pilots |
| S4 Previews | Live previews on all 149 topic rows |
| S5 Cryptography | Text steps, known-answer tests and "simplified" notes on 34 topics |
| S6 Security | Text steps, known-answer tests and defence checks on 26 topics |
| S7 Data structures | Text steps and invariant tests on 25 topics |
| S8 Algorithms | Text steps, oracle tests and full complexity figures on 64 topics |
| S9 Remaining categories | Nothing to do: the site has only the four areas above |
| S10 Hardening | Accessibility, speed, memory and phone audits; ten fixes |
| S11 Release | Production build, deployment check, coverage report, limitations, release gates |

What is still open is listed in `docs/KNOWN_LIMITATIONS.md`, and what the owner must decide before going live is
in `docs/RELEASE_GATES.md`.
