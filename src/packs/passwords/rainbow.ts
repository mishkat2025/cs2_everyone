// Rainbow tables on a tiny password space: four-digit PINs and a hash cut
// down to three bytes. No React here.
//
// A chain starts at a PIN and alternates two steps: hash the PIN, then
// "reduce" the hash back into some other PIN. Only the first and last PIN of
// each chain are kept. To look a stolen hash up, the thief guesses which
// column of a chain it sits in, walks from there to the end, and checks
// whether that end is in the table. runRainbow returns the whole story as a
// trace: building the table, then looking one stolen hash up.

import { shortHash } from './fastHash';

/** PINs have this many digits, so there are 10^DIGITS of them. */
export const DIGITS = 4;
export const SPACE = 10 ** DIGITS;
/** How many hash-and-reduce links each chain of the pictured table has. */
export const LENGTH = 4;
/** The columns of a chain: LENGTH + 1 PINs with LENGTH hashes between them. */
export const COLUMNS = 2 * LENGTH + 1;
/** The salt the site adds when salting is switched on. */
export const SALT = 'qz';

/**
 * Where the pictured table's chains start. A real table picks thousands of
 * random starts. These eight were picked so that no two chains share a PIN.
 */
export const STARTS = [1234, 4821, 7350, 2096, 9513, 6677, 305, 8142];

/** Turns a hash of some text into a number. The page uses three bytes of SHA-256. */
export type HashFn = (text: string) => number;

/** A PIN as the four characters a person types: 305 is "0305". */
export const pinText = (pin: number) => String(pin).padStart(DIGITS, '0');

/** A three-byte hash as six hex digits. */
export const hashText = (hash: number) => hash.toString(16).padStart(6, '0');

/**
 * The reduction for column i: add i to the hash and keep the last four
 * digits. It is not the inverse of the hash (nothing is), it just lands on
 * some PIN. Each column adds a different number, which is what makes this a
 * "rainbow" table: two chains that meet in different columns do not merge.
 */
export const reduce = (i: number, hash: number) => (hash + i) % SPACE;

/** Every value of a chain from `start`: PIN, hash, PIN, hash ... PIN. */
export function chainCells(start: number, length: number, hash: HashFn): number[] {
  const cells = [start];
  let pin = start;
  for (let i = 1; i <= length; i++) {
    const h = hash(pinText(pin));
    pin = reduce(i, h);
    cells.push(h, pin);
  }
  return cells;
}

/** The walk from a hash assumed to sit in column k (0 = the first hash) to the end of its chain. */
export function walkCells(y: number, k: number, length: number, hash: HashFn): number[] {
  let pin = reduce(k + 1, y);
  const cells = [y, pin];
  for (let i = k + 2; i <= length; i++) {
    const h = hash(pinText(pin));
    pin = reduce(i, h);
    cells.push(h, pin);
  }
  return cells;
}

/**
 * A lookup without the pictures, for tests and for checking the code samples:
 * the PIN found (or null), the hashes it cost, and the false alarms on the way.
 */
export function lookup(
  y: number,
  starts: number[],
  ends: number[],
  length: number,
  hash: HashFn,
): { found: number | null; hashes: number; falseAlarms: number } {
  let hashes = 0;
  let falseAlarms = 0;
  for (let k = length - 1; k >= 0; k--) {
    const walk = walkCells(y, k, length, hash);
    hashes += length - 1 - k;
    const end = walk[walk.length - 1];
    for (let c = 0; c < ends.length; c++) {
      if (ends[c] !== end) continue;
      const cells = chainCells(starts[c], k, hash);
      const q = cells[cells.length - 1];
      hashes += k + 1;
      if (hash(pinText(q)) === y) return { found: q, hashes, falseAlarms };
      falseAlarms += 1;
    }
  }
  return { found: null, hashes, falseAlarms };
}

/** The hash of a PIN as the pages compute it: the first three bytes of SHA-256 of its four digits. */
export const pinHash: HashFn = shortHash;

/** The steps of the attack in plain words. Steps point at these lines by number. */
export const PSEUDOCODE = [
  'build the table:',
  '  for each start PIN s:',
  '    p ← s',
  '    repeat for i from 1 to t: p ← R(i, H(p))',
  '    store only the pair (s, p)',
  'look up a stolen hash y:',
  '  for k from t − 1 down to 0:',
  '    p ← R(k + 1, y), then p ← R(i, H(p)) for i from k + 2 to t',
  '    if p is the end of a stored pair (s, p):',
  '      rebuild the chain from s for k links, giving q',
  '      if H(q) = y: return q',
  '      else: a false alarm, keep going',
  '  return not found',
];

/** The walk of one lookup guess, drawn under the table. */
export interface Walk {
  /** The column of hashes the stolen hash is assumed to sit in: 0 to LENGTH − 1. */
  k: number;
  /** The values from table column 2k + 1 to the last column: the stolen hash, a PIN, a hash ... the end PIN. */
  cells: number[];
  /** The chains whose end equals the end of this walk. */
  matches: number[];
}

export interface RainbowStep {
  note: string;
  /** The line of PSEUDOCODE this step belongs to, or -1. */
  line: number;
  phase: 'build' | 'lookup';
  /** For every chain: how many of its columns are written in, from the left. */
  shown: number[];
  /** True once the middle columns have been thrown away. */
  forgotten: boolean;
  /** Cells of the table being looked at, as [chain, column]. */
  focus: [number, number][];
  /** A chain rebuilt from its start during the lookup: up to which column, and what came of it. */
  rebuilt: { chain: number; upTo: number; verdict: 'found' | 'false' } | null;
  /** The walks made so far. */
  walks: Walk[];
  /** Hashes computed so far while building, and while looking up. */
  buildHashes: number;
  lookupHashes: number;
  falseAlarms: number;
  /** The PIN recovered, once it is. */
  found: number | null;
}

export interface RainbowTrace {
  pin: number;
  salted: boolean;
  /** The stolen hash. */
  target: number;
  /** Every value of every chain, as a thief would compute them. */
  chains: number[][];
  steps: RainbowStep[];
}

/** Reads a typed PIN. Returns the number, or a message for the visitor. */
export function parsePin(text: string): number | { error: string } {
  const trimmed = text.trim();
  if (trimmed === '') return { error: 'Type a PIN of four digits, for example 6022.' };
  if (!/^\d{4}$/.test(trimmed)) return { error: `"${trimmed.slice(0, 12)}" is not a PIN. Type exactly four digits, from 0000 to 9999.` };
  return Number(trimmed);
}

const n = (value: number) => value.toLocaleString('en-GB');

/** Builds the pictured table, then looks up the hash of `pinInput`, salted or not. */
export function runRainbow(pinInput: string, salted: boolean): RainbowTrace | { error: string } {
  const pin = parsePin(pinInput);
  if (typeof pin !== 'number') return pin;

  const chains = STARTS.map((start) => chainCells(start, LENGTH, pinHash));
  const ends = chains.map((cells) => cells[COLUMNS - 1]);
  const target = salted ? pinHash(SALT + pinText(pin)) : pinHash(pinText(pin));

  const steps: RainbowStep[] = [];
  const shown = STARTS.map(() => 0);
  const walks: Walk[] = [];
  let forgotten = false;
  let buildHashes = 0;
  let lookupHashes = 0;
  let falseAlarms = 0;
  let found: number | null = null;
  const push = (step: Pick<RainbowStep, 'note' | 'line' | 'phase' | 'focus'> & { rebuilt?: RainbowStep['rebuilt'] }) =>
    steps.push({
      rebuilt: null,
      ...step,
      shown: [...shown],
      forgotten,
      walks: walks.map((walk) => ({ ...walk })),
      buildHashes,
      lookupHashes,
      falseAlarms,
      found,
    });

  /* Building. The first chain link by link, the others one chain per step. */
  const first = chains[0];
  shown[0] = 1;
  push({
    note: `Chain 1 starts at the PIN ${pinText(first[0])}. Every chain starts at a different PIN.`,
    line: 2,
    phase: 'build',
    focus: [[0, 0]],
  });
  for (let i = 1; i <= LENGTH; i++) {
    const before = first[2 * i - 2];
    const h = first[2 * i - 1];
    const after = first[2 * i];
    shown[0] = 2 * i;
    buildHashes += 1;
    push({
      note: `Hash ${pinText(before)}: H gives ${hashText(h)}, the first three bytes of SHA-256 of the text "${pinText(before)}".`,
      line: 3,
      phase: 'build',
      focus: [[0, 2 * i - 1]],
    });
    shown[0] = 2 * i + 1;
    const last = i === LENGTH;
    push({
      note: `Reduce ${hashText(h)} with R${i}: as a number it is ${n(h)}. Add ${i} and keep the last four digits: ${pinText(after)}.${
        last ? ` That is the end of chain 1.` : ''
      }`,
      line: last ? 4 : 3,
      phase: 'build',
      focus: [[0, 2 * i]],
    });
  }
  for (let c = 1; c < chains.length; c++) {
    shown[c] = COLUMNS;
    buildHashes += LENGTH;
    push({
      note: `Chain ${c + 1} starts at ${pinText(chains[c][0])} and after ${LENGTH} hashes and ${LENGTH} reductions ends at ${pinText(
        chains[c][COLUMNS - 1],
      )}.`,
      line: 3,
      phase: 'build',
      focus: [
        [c, 0],
        [c, COLUMNS - 1],
      ],
    });
  }
  forgotten = true;
  const pins = chains.length * LENGTH;
  push({
    note: `Keep only the first and last PIN of each chain: ${chains.length} pairs instead of ${pins} PINs with their ${pins} hashes. Anything in the middle can be worked out again from the start.`,
    line: 4,
    phase: 'build',
    focus: chains.flatMap((_, c): [number, number][] => [
      [c, 0],
      [c, COLUMNS - 1],
    ]),
  });

  /* Looking up. */
  push({
    note: salted
      ? `The thief steals the hash ${hashText(target)}. The site salted it: it is the hash of "${SALT}${pinText(pin)}", not of a bare PIN. The thief only sees the hash and the salt.`
      : `The thief steals the hash ${hashText(target)}. (It belongs to the PIN ${pinText(pin)}, but the thief does not know that.) Which chain could it be in, and in which column?`,
    line: 5,
    phase: 'lookup',
    focus: [],
  });

  for (let k = LENGTH - 1; k >= 0 && found === null; k--) {
    const cells = walkCells(target, k, LENGTH, pinHash);
    const end = cells[cells.length - 1];
    const matches = ends.flatMap((value, c) => (value === end ? [c] : []));
    walks.push({ k, cells, matches });
    const cost = LENGTH - 1 - k;
    lookupHashes += cost;
    const column = `hash column ${k + 1} of ${LENGTH}`;
    const path =
      cost === 0
        ? `Reduce it with R${k + 1}: ${pinText(end)}.`
        : `Reduce it with R${k + 1}, then hash and reduce ${cost === 1 ? 'once more' : `${cost} more times`}: the walk ends at ${pinText(end)}.`;
    push({
      note: `Suppose the stolen hash sits in ${column}. ${path} ${
        matches.length > 0
          ? `That is the end of chain ${matches.map((c) => c + 1).join(' and ')}.`
          : 'No stored chain ends there, so it is not in that column of any chain.'
      }`,
      line: matches.length > 0 ? 8 : 7,
      phase: 'lookup',
      focus: matches.map((c): [number, number] => [c, COLUMNS - 1]),
    });

    for (const c of matches) {
      const q = chains[c][2 * k];
      const qHash = chains[c][2 * k + 1];
      lookupHashes += k + 1;
      const real = qHash === target;
      const rebuild =
        k === 0
          ? `The start of chain ${c + 1} is ${pinText(q)}, and its hash is ${hashText(qHash)}`
          : `Rebuild chain ${c + 1} from its start ${pinText(chains[c][0])} for ${k} ${k === 1 ? 'link' : 'links'}: it reaches ${pinText(q)}, whose hash is ${hashText(qHash)}`;
      if (real) {
        found = q;
        // Three bytes of hash are few enough that two PINs can share them.
        const verdict = salted
          ? `That is pure chance: the site hashes "${SALT}" with whatever is typed, so ${pinText(q)} would not open the account.`
          : q === pin
            ? `The PIN is ${pinText(q)}, found with ${n(lookupHashes)} hashes instead of trying up to ${n(SPACE)} PINs.`
            : `${pinText(q)} is not the PIN the user chose (${pinText(pin)}), but the two share the same three-byte hash, so it opens the account just as well. Short hashes collide.`;
        push({
          note: `${rebuild}: exactly the stolen hash. ${verdict}`,
          line: 10,
          phase: 'lookup',
          focus: [[c, 2 * k]],
          rebuilt: { chain: c, upTo: 2 * k + 1, verdict: 'found' },
        });
        break;
      }
      falseAlarms += 1;
      push({
        note: `${rebuild}, not the stolen ${hashText(target)}. A false alarm: a different hash happened to reduce onto the same chain. Keep looking.`,
        line: 11,
        phase: 'lookup',
        focus: [[c, 2 * k + 1]],
        rebuilt: { chain: c, upTo: 2 * k + 1, verdict: 'false' },
      });
    }
  }

  if (found === null) {
    push({
      note: salted
        ? `Every column has been tried and no chain holds ${hashText(target)}. The table holds hashes of bare PINs, and this one was made from "${SALT}" plus the PIN. The thief would need a new table for this salt, and every user has a different salt.`
        : `Every column has been tried and no chain holds ${hashText(target)}. This small table covers only ${pins} of the ${n(SPACE)} PINs. A real one has many more chains.`,
      line: 12,
      phase: 'lookup',
      focus: [],
    });
  }

  return { pin, salted, target, chains, steps };
}

/* ---------- The trade at full size ---------- */

export interface TradeRow {
  /** Links per chain. 1 means a plain list of every PIN and its hash. */
  length: number;
  /** Chains stored: the memory the table takes. */
  chains: number;
  /** Hashes computed to build it. */
  buildHashes: number;
  /** Distinct PINs whose hash sits somewhere in a chain. */
  covered: number;
  /** The most hashes the walks of one lookup can cost: t(t − 1) / 2. */
  walkHashes: number;
}

let trade: TradeRow[] | null = null;

/**
 * Real tables for all 10,000 PINs, with longer and longer chains. Each one
 * is built (about 20,000 hashes) and the PINs it covers are counted. The
 * starts are spread evenly over the PINs. Computed once, on first use.
 */
export function tradeOff(): TradeRow[] {
  if (trade) return trade;
  const plan: [number, number][] = [
    [1, SPACE],
    [10, 2_000],
    [100, 200],
    [1_000, 20],
  ];
  trade = plan.map(([length, count]) => {
    const seen = new Uint8Array(SPACE);
    let covered = 0;
    for (let c = 0; c < count; c++) {
      let pin = Math.floor((c * SPACE) / count);
      for (let i = 1; i <= length; i++) {
        if (!seen[pin]) {
          seen[pin] = 1;
          covered += 1;
        }
        pin = reduce(i, pinHash(pinText(pin)));
      }
    }
    return { length, chains: count, buildHashes: count * length, covered, walkHashes: (length * (length - 1)) / 2 };
  });
  return trade;
}
