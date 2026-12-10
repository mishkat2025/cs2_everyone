// Simplified DES: the classroom cipher with a 10-bit key and an 8-bit block.
// It has every part of real DES (permutations, a key schedule, S-boxes and a
// Feistel ladder) at a size that fits on a page. No React here: run() returns
// the answer together with every stage that produced it.

/** A row of bits, leftmost first. Each entry is 0 or 1. */
export type Bits = number[];

// The tables, as printed in the textbooks. Entry n means "take bit n of the
// input", counting from 1 at the left.
export const P10 = [3, 5, 2, 7, 4, 10, 1, 9, 8, 6];
export const P8 = [6, 3, 7, 4, 8, 5, 10, 9];
export const IP = [2, 6, 3, 1, 4, 8, 5, 7];
export const IP_INVERSE = [4, 1, 3, 5, 7, 2, 8, 6];
export const EP = [4, 1, 2, 3, 2, 3, 4, 1];
export const P4 = [2, 4, 3, 1];
/** Rotating both 5-bit halves left by one place, and by two, written as tables. */
export const LS1 = [2, 3, 4, 5, 1, 7, 8, 9, 10, 6];
export const LS2 = [3, 4, 5, 1, 2, 8, 9, 10, 6, 7];
/** Swapping the two 4-bit halves, written as a table. */
export const SWAP = [5, 6, 7, 8, 1, 2, 3, 4];

export const S0 = [
  [1, 0, 3, 2],
  [3, 2, 1, 0],
  [0, 2, 1, 3],
  [3, 1, 3, 2],
];
export const S1 = [
  [0, 1, 2, 3],
  [2, 0, 1, 3],
  [3, 0, 1, 0],
  [2, 1, 0, 3],
];

export const permute = (bits: Bits, table: number[]): Bits => table.map((position) => bits[position - 1]);
export const xorBits = (a: Bits, b: Bits): Bits => a.map((bit, i) => bit ^ b[i]);
export const bitsOf = (text: string): Bits => [...text].map(Number);
export const text = (bits: Bits) => bits.join('');

/** One S-box lookup: the outer two bits pick the row, the inner two the column. */
export interface SboxLookup {
  input: Bits;
  row: number;
  column: number;
  value: number;
  output: Bits;
}

function lookup(box: number[][], input: Bits): SboxLookup {
  const row = input[0] * 2 + input[3];
  const column = input[1] * 2 + input[2];
  const value = box[row][column];
  return { input, row, column, value, output: [value >> 1, value & 1] };
}

/** What the close-up beside the ladder shows for one step. */
export type Detail =
  | { kind: 'permute'; name: string; table: number[]; input: Bits; output: Bits; from: string; to: string; split?: number }
  | { kind: 'xor'; a: Bits; b: Bits; out: Bits; aName: string; bName: string; outName: string }
  | { kind: 'sbox'; s0: SboxLookup; s1: SboxLookup };

/** The steps, in order. The picture uses these names to know which boxes are filled in. */
export type StepId =
  | 'p10' | 'ls1' | 'k1' | 'ls2' | 'k2'
  | 'ip'
  | 'ep1' | 'xor1' | 'sbox1' | 'p4-1' | 'mix1'
  | 'swap'
  | 'ep2' | 'xor2' | 'sbox2' | 'p4-2' | 'mix2'
  | 'ip-inverse';

export interface SdesStep {
  id: StepId;
  /** Which part of the picture is working: the key schedule, a round, or the ladder between rounds. */
  part: 'key' | 'round1' | 'round2' | 'block';
  title: string;
  note: string;
  /** Line of the pseudocode. */
  line: number;
  detail: Detail;
}

/** Everything one round of the ladder computes. */
export interface Round {
  /** The halves going in. */
  left: Bits;
  right: Bits;
  keyName: 'K1' | 'K2';
  key: Bits;
  expanded: Bits;
  mixed: Bits;
  s0: SboxLookup;
  s1: SboxLookup;
  sOut: Bits;
  f: Bits;
  /** The new left half: left XOR f. The right half passes through unchanged. */
  newLeft: Bits;
}

export interface SdesTrace {
  mode: 'encrypt' | 'decrypt';
  key: Bits;
  input: Bits;
  output: Bits;
  afterP10: Bits;
  afterLs1: Bits;
  afterLs2: Bits;
  k1: Bits;
  k2: Bits;
  afterIp: Bits;
  rounds: [Round, Round];
  afterSwap: Bits;
  /** The two halves joined after the second round, before the last permutation. */
  preOutput: Bits;
  steps: SdesStep[];
}

/** The two round keys. */
export function roundKeys(key: Bits) {
  const afterP10 = permute(key, P10);
  const afterLs1 = permute(afterP10, LS1);
  const afterLs2 = permute(afterLs1, LS2);
  return { afterP10, afterLs1, afterLs2, k1: permute(afterLs1, P8), k2: permute(afterLs2, P8) };
}

function round(left: Bits, right: Bits, key: Bits, keyName: 'K1' | 'K2'): Round {
  const expanded = permute(right, EP);
  const mixed = xorBits(expanded, key);
  const s0 = lookup(S0, mixed.slice(0, 4));
  const s1 = lookup(S1, mixed.slice(4));
  const sOut = [...s0.output, ...s1.output];
  const f = permute(sOut, P4);
  return { left, right, keyName, key, expanded, mixed, s0, s1, sOut, f, newLeft: xorBits(left, f) };
}

const two = (value: number) => value.toString(2).padStart(2, '0');

/** Says why the input cannot be used, or returns undefined when it is fine. */
export function checkBits(value: string, length: number, name: string): string | undefined {
  const clean = value.replace(/\s+/g, '');
  if (clean.length === 0) return `Type the ${name}: ${length} digits, each 0 or 1.`;
  if (/[^01]/.test(clean)) return `The ${name} may only contain the digits 0 and 1.`;
  if (clean.length !== length) return `The ${name} needs exactly ${length} bits. It has ${clean.length}.`;
  return undefined;
}

/**
 * Runs S-DES on one 8-bit block. Decrypting is the same ladder with the two
 * round keys used in the opposite order.
 */
export function run(keyText: string, blockText: string, mode: 'encrypt' | 'decrypt'): SdesTrace {
  const key = bitsOf(keyText.replace(/\s+/g, ''));
  const input = bitsOf(blockText.replace(/\s+/g, ''));
  const { afterP10, afterLs1, afterLs2, k1, k2 } = roundKeys(key);
  const order = mode === 'encrypt' ? ([['K1', k1], ['K2', k2]] as const) : ([['K2', k2], ['K1', k1]] as const);

  const afterIp = permute(input, IP);
  const first = round(afterIp.slice(0, 4), afterIp.slice(4), order[0][1], order[0][0]);
  const afterSwap = [...first.right, ...first.newLeft];
  const second = round(afterSwap.slice(0, 4), afterSwap.slice(4), order[1][1], order[1][0]);
  const preOutput = [...second.newLeft, ...second.right];
  const output = permute(preOutput, IP_INVERSE);

  const inName = mode === 'encrypt' ? 'plaintext' : 'ciphertext';
  const outName = mode === 'encrypt' ? 'ciphertext' : 'plaintext';

  const steps: SdesStep[] = [
    {
      id: 'p10',
      part: 'key',
      title: 'Shuffle the key with P10',
      note: `P10 puts the 10 key bits in a fixed new order: ${text(key)} becomes ${text(afterP10)}. Follow a wire to see where each bit goes.`,
      line: 0,
      detail: { kind: 'permute', name: 'P10', table: P10, input: key, output: afterP10, from: 'Key', to: 'After P10', split: 5 },
    },
    {
      id: 'ls1',
      part: 'key',
      title: 'Rotate each half left by one',
      note: `The key is cut into two halves of 5 bits. Each half turns one place to the left, and the bit that falls off the front goes to the back: ${text(afterP10.slice(0, 5))} ${text(afterP10.slice(5))} becomes ${text(afterLs1.slice(0, 5))} ${text(afterLs1.slice(5))}.`,
      line: 1,
      detail: { kind: 'permute', name: 'LS-1', table: LS1, input: afterP10, output: afterLs1, from: 'After P10', to: 'After LS-1', split: 5 },
    },
    {
      id: 'k1',
      part: 'key',
      title: 'Pick 8 bits with P8: round key K1',
      note: `P8 keeps 8 of the 10 bits, in a new order, and drops the first two. The result is the first round key, K1 = ${text(k1)}.`,
      line: 1,
      detail: { kind: 'permute', name: 'P8', table: P8, input: afterLs1, output: k1, from: 'After LS-1', to: 'K1' },
    },
    {
      id: 'ls2',
      part: 'key',
      title: 'Rotate each half left by two more',
      note: `The same two halves turn two more places to the left: ${text(afterLs1.slice(0, 5))} ${text(afterLs1.slice(5))} becomes ${text(afterLs2.slice(0, 5))} ${text(afterLs2.slice(5))}.`,
      line: 2,
      detail: { kind: 'permute', name: 'LS-2', table: LS2, input: afterLs1, output: afterLs2, from: 'After LS-1', to: 'After LS-2', split: 5 },
    },
    {
      id: 'k2',
      part: 'key',
      title: 'Pick 8 bits with P8: round key K2',
      note: `P8 again, on the rotated halves. The second round key is K2 = ${text(k2)}. Both round keys are now ready.`,
      line: 2,
      detail: { kind: 'permute', name: 'P8', table: P8, input: afterLs2, output: k2, from: 'After LS-2', to: 'K2' },
    },
    {
      id: 'ip',
      part: 'block',
      title: 'Initial permutation',
      note: `IP shuffles the 8 bits of the ${inName}: ${text(input)} becomes ${text(afterIp)}. The left 4 bits are L = ${text(first.left)} and the right 4 bits are R = ${text(first.right)}.`,
      line: 3,
      detail: { kind: 'permute', name: 'IP', table: IP, input, output: afterIp, from: mode === 'encrypt' ? 'Plaintext' : 'Ciphertext', to: 'L and R', split: 4 },
    },
    ...roundSteps(first, 1),
    {
      id: 'swap',
      part: 'block',
      title: 'Swap the halves',
      note: `So far only the left half has changed. Swapping the halves, ${text(first.newLeft)} ${text(first.right)} to ${text(first.right)} ${text(first.newLeft)}, lets the next round change the other half.`,
      line: 8,
      detail: { kind: 'permute', name: 'SW', table: SWAP, input: [...first.newLeft, ...first.right], output: afterSwap, from: 'After round 1', to: 'After the swap', split: 4 },
    },
    ...roundSteps(second, 2),
    {
      id: 'ip-inverse',
      part: 'block',
      title: 'Final permutation',
      note: `The inverse of IP puts every bit back where IP took it from: ${text(preOutput)} becomes ${text(output)}. That is the ${outName}.`,
      line: 9,
      detail: { kind: 'permute', name: 'IP inverse', table: IP_INVERSE, input: preOutput, output, from: 'After round 2', to: mode === 'encrypt' ? 'Ciphertext' : 'Plaintext' },
    },
  ];

  return { mode, key, input, output, afterP10, afterLs1, afterLs2, k1, k2, afterIp, rounds: [first, second], afterSwap, preOutput, steps };
}

/** The five steps inside one round: expand, add the key, S-boxes, P4, and the XOR into the left half. */
function roundSteps(r: Round, number: 1 | 2): SdesStep[] {
  const part = number === 1 ? 'round1' : 'round2';
  const id = (first: StepId, second: StepId) => (number === 1 ? first : second);
  return [
    {
      id: id('ep1', 'ep2'),
      part,
      title: `Round ${number}: expand the right half`,
      note: `The round key has 8 bits but R has only 4. E/P stretches R = ${text(r.right)} to 8 bits by using every bit twice: ${text(r.expanded)}.`,
      line: 5,
      detail: { kind: 'permute', name: 'E/P', table: EP, input: r.right, output: r.expanded, from: 'R', to: 'Expanded R', split: 4 },
    },
    {
      id: id('xor1', 'xor2'),
      part,
      title: `Round ${number}: XOR with ${r.keyName}`,
      note: `This is where the key comes in. XOR gives 1 where the two bits differ: ${text(r.expanded)} XOR ${text(r.key)} = ${text(r.mixed)}.`,
      line: 5,
      detail: { kind: 'xor', a: r.expanded, b: r.key, out: r.mixed, aName: 'Expanded R', bName: r.keyName, outName: 'Result' },
    },
    {
      id: id('sbox1', 'sbox2'),
      part,
      title: `Round ${number}: look up the S-boxes`,
      note: `The left 4 bits ${text(r.s0.input)} go to S0: outer bits ${r.s0.input[0]}${r.s0.input[3]} pick row ${r.s0.row}, inner bits ${r.s0.input[1]}${r.s0.input[2]} pick column ${r.s0.column}, giving ${two(r.s0.value)}. The right 4 bits ${text(r.s1.input)} go to S1: row ${r.s1.row}, column ${r.s1.column}, giving ${two(r.s1.value)}.`,
      line: 6,
      detail: { kind: 'sbox', s0: r.s0, s1: r.s1 },
    },
    {
      id: id('p4-1', 'p4-2'),
      part,
      title: `Round ${number}: shuffle with P4`,
      note: `P4 reorders the four S-box bits: ${text(r.sOut)} becomes ${text(r.f)}. This is the output of the round function F.`,
      line: 7,
      detail: { kind: 'permute', name: 'P4', table: P4, input: r.sOut, output: r.f, from: 'S-box output', to: 'F output' },
    },
    {
      id: id('mix1', 'mix2'),
      part,
      title: `Round ${number}: XOR F into the left half`,
      note: `L XOR F = ${text(r.left)} XOR ${text(r.f)} = ${text(r.newLeft)}. The right half ${text(r.right)} passes through untouched, which is what makes the round easy to undo.`,
      line: 7,
      detail: { kind: 'xor', a: r.left, b: r.f, out: r.newLeft, aName: 'L', bName: 'F output', outName: 'New L' },
    },
  ];
}

/**
 * The two halves at four points of the ladder: after IP, after round 1,
 * after the swap and after round 2. Decrypting passes through the same four
 * values in the opposite order, which the page shows side by side.
 */
export function checkpoints(trace: SdesTrace): Bits[] {
  const [first, second] = trace.rounds;
  return [trace.afterIp, [...first.newLeft, ...first.right], trace.afterSwap, [...second.newLeft, ...second.right]];
}

/** Just the answer, for the tests and for trying every key. */
export const encrypt = (key: string, block: string) => text(run(key, block, 'encrypt').output);
export const decrypt = (key: string, block: string) => text(run(key, block, 'decrypt').output);

/** The answer without the steps: quick enough to try every key. */
export function quick(key: Bits, block: Bits, mode: 'encrypt' | 'decrypt' = 'encrypt'): Bits {
  const { k1, k2 } = roundKeys(key);
  const [first, second] = mode === 'encrypt' ? [k1, k2] : [k2, k1];
  const afterIp = permute(block, IP);
  const a = round(afterIp.slice(0, 4), afterIp.slice(4), first, 'K1');
  const b = round(a.right, a.newLeft, second, 'K2');
  return permute([...b.newLeft, ...b.right], IP_INVERSE);
}

/** How many keys there are: 2 to the power 10. */
export const KEY_COUNT = 1024;

/**
 * Brute force: tries all 1,024 keys and returns the ones (as numbers, 0 to
 * 1023) that turn this plaintext into this ciphertext. A block has only 8
 * bits, so several keys usually fit a single pair.
 */
export function keysThatFit(plain: Bits, cipher: Bits): number[] {
  const wanted = text(cipher);
  const fits: number[] = [];
  for (let key = 0; key < KEY_COUNT; key++) {
    if (text(quick(bitsOf(key.toString(2).padStart(10, '0')), plain)) === wanted) fits.push(key);
  }
  return fits;
}
