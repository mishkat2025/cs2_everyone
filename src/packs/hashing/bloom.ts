// A Bloom filter: an array of m bits and k hash functions. Adding an item sets
// its k bits to 1. Checking an item looks at the same k bits: one 0 proves the
// item was never added; all 1s only means it might have been, because other
// items may have set those bits. No React here: runBloom() returns the steps.

export const BLOOM_SIZES = [16, 24, 32] as const;
export const BLOOM_KS = [1, 2, 3, 4] as const;
export const MAX_BLOOM_OPS = 24;
export const MAX_ITEM = 12;

export interface BloomOp {
  name: 'add' | 'check';
  item: string;
}

/** Reads "add cat, check 42" into operations, or explains what is wrong. */
export function parseBloomOps(text: string): { ops?: BloomOp[]; error?: string } {
  const parts = text
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return { error: 'Enter some operations, separated by commas, for example "add cat, check dog".' };
  if (parts.length > MAX_BLOOM_OPS) return { error: `Use at most ${MAX_BLOOM_OPS} operations.` };
  const ops: BloomOp[] = [];
  for (const part of parts) {
    const match = part.match(/^([a-z]+)\s*\(?\s*([^\s()]*)\s*\)?$/i);
    const name = match?.[1].toLowerCase();
    if (!match || (name !== 'add' && name !== 'check')) return { error: `"${part}" is not an operation. Use "add" or "check", then a word or a number, for example "add cat".` };
    const item = match[2].toLowerCase();
    if (!/^[a-z0-9]+$/.test(item) || item.length > MAX_ITEM) {
      return { error: `"${part}": ${name} needs one word or number of up to ${MAX_ITEM} letters or digits, for example "${name} owl" or "${name} 42".` };
    }
    ops.push({ name, item });
  }
  return { ops };
}

/** The 32-bit FNV-1a hash of the item's bytes (the items are plain letters and digits, one byte each). */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** MurmurHash3's finaliser: scrambles a 32-bit number so that every input bit affects every output bit. */
export function mix(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** The i-th hash function (i = 1, 2, 3 ...): the same FNV-1a hash, mixed with i. */
export const hashOf = (item: string, i: number) => mix((fnv1a(item) ^ i) >>> 0);

/** The k bit positions of an item. Two of them can be the same bit. */
export const bitsOf = (item: string, k: number, m: number) => Array.from({ length: k }, (_, j) => hashOf(item, j + 1) % m);

/** The usual estimate of the false-positive rate after n different items: (1 − e^(−kn/m))^k. */
export const falsePositiveRate = (n: number, k: number, m: number) => Math.pow(1 - Math.exp((-k * n) / m), k);

export interface BloomHash {
  i: number;
  value: number;
  bit: number;
}

export interface BloomStep {
  op: number;
  line: number;
  note: string;
  result?: string;
  /** The bit array after this step. */
  bits: number[];
  /** For each bit, the items whose hashes set it, in the order they did. */
  owners: string[][];
  /** The item being added or checked, its hashes worked out so far, and what each hash did. */
  item?: string;
  name?: 'add' | 'check';
  hashes: (BloomHash & { kind: 'set' | 'already' | 'one' | 'zero' })[];
  /** The different items added so far: the truth the filter is trying to remember. */
  added: string[];
  verdict?: 'definitely-not' | 'right' | 'false-positive';
  checks: number;
  falsePositives: number;
}

export interface BloomTrace {
  steps: BloomStep[];
  m: number;
  k: number;
}

const ordinal = (i: number) => `h${i}`;

export function runBloom(ops: BloomOp[], m: number, k: number): BloomTrace {
  const steps: BloomStep[] = [];
  const bits: number[] = Array(m).fill(0);
  const owners: string[][] = Array.from({ length: m }, () => []);
  const added: string[] = [];
  let checks = 0;
  let falsePositives = 0;

  ops.forEach((op, index) => {
    const hashes: BloomStep['hashes'] = [];
    const snap = (line: number, note: string, extra: Partial<Pick<BloomStep, 'verdict' | 'result'>> = {}) =>
      steps.push({
        op: index,
        line,
        note,
        bits: [...bits],
        owners: owners.map((list) => [...list]),
        item: op.item,
        name: op.name,
        hashes: hashes.map((hash) => ({ ...hash })),
        added: [...added],
        checks,
        falsePositives,
        ...extra,
      });

    if (op.name === 'add') {
      const again = added.includes(op.item);
      for (let i = 1; i <= k; i++) {
        const value = hashOf(op.item, i);
        const bit = value % m;
        const already = bits[bit] === 1;
        bits[bit] = 1;
        if (!owners[bit].includes(op.item)) owners[bit].push(op.item);
        hashes.push({ i, value, bit, kind: already ? 'already' : 'set' });
        if (i === k && !again) added.push(op.item);
        const lead = i === 1 ? `To add ${op.item}, work out ${k === 1 ? 'its bit position' : `its ${k} bit positions`}. ` : '';
        const what = already
          ? hashes.slice(0, -1).some((h) => h.bit === bit)
            ? `bit ${bit} again, the same bit as ${ordinal(hashes.find((h) => h.bit === bit)!.i)}. It stays 1`
            : `bit ${bit}, which is already 1 (set by ${owners[bit].filter((item) => item !== op.item).join(', ') || op.item}). It stays 1`
          : `bit ${bit}. Set it to 1`;
        const ones = bits.filter(Boolean).length;
        const tail =
          i < k
            ? ''
            : again
              ? ` ${op.item} was added before, so nothing new is remembered.`
              : added.length === 1
                ? ` ${op.item} is now remembered, but only as bits: the filter never stores the item itself.`
                : ` ${op.item} is in. ${ones} of ${m} bits are now 1.`;
        snap(2, `${lead}${ordinal(i)}(${op.item}) gives ${what}.${tail}`, i === k ? { result: `add ${op.item}` } : {});
      }
      return;
    }

    // check
    checks++;
    const truth = added.includes(op.item);
    for (let i = 1; i <= k; i++) {
      const value = hashOf(op.item, i);
      const bit = value % m;
      const lead = i === 1 ? `To check ${op.item}, look at ${k === 1 ? 'its bit' : `its ${k} bits`}. ` : '';
      if (bits[bit] === 0) {
        hashes.push({ i, value, bit, kind: 'zero' });
        snap(
          5,
          `${lead}${ordinal(i)}(${op.item}) gives bit ${bit}, and bit ${bit} is 0. Adding ${op.item} would have set it, so ${op.item} was definitely never added. No need to look further.`,
          { verdict: 'definitely-not', result: `check ${op.item}: definitely not` },
        );
        return;
      }
      hashes.push({ i, value, bit, kind: 'one' });
      snap(
        5,
        i === 1
          ? `${lead}${ordinal(i)}(${op.item}) gives bit ${bit}, and bit ${bit} is 1. That fits ${op.item} having been added, but does not prove it.${i < k ? ' Keep checking.' : ''}`
          : `${ordinal(i)}(${op.item}) gives bit ${bit}: also 1.${i < k ? ' Keep checking.' : ''}`,
      );
    }
    const allOnes = k === 1 ? 'Its only bit is 1,' : `All ${k} bits are 1,`;
    if (truth) {
      snap(6, `${allOnes} so the answer is "might contain". ${op.item} really was added, so the answer is right.`, {
        verdict: 'right',
        result: `check ${op.item}: might contain (right)`,
      });
    } else {
      falsePositives++;
      const setters = [...new Set(hashes.map((hash) => hash.bit))].map((bit) => `bit ${bit} by ${owners[bit].join(' and ')}`);
      snap(6, `${allOnes} so the answer is "might contain". But ${op.item} was never added: this is a false positive. Other items set ${setters.length === 1 ? 'that bit' : 'those bits'}: ${setters.join(', ')}.`, {
        verdict: 'false-positive',
        result: `check ${op.item}: might contain (false positive)`,
      });
    }
  });

  return { steps, m, k };
}
