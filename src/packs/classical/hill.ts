// The Hill cipher: the message is cut into blocks of n letters, and each block
// (as a column of numbers) is multiplied by an n by n key matrix, modulo 26.
// To decrypt, the same is done with the inverse of the key matrix.
//
// No React here. `runHill` returns a trace: the answer plus every small step.

import { gcd, letter, lettersOnly, mod, modInverse, num } from '../../ciphers/util';

export type HillMode = 'encrypt' | 'decrypt';
export type Matrix = number[][];

/** Longest message the page draws. */
export const HILL_MAX_LETTERS = 24;

export const HILL_PSEUDOCODE = [
  'd = determinant(K) mod 26',
  'find d⁻¹ with d × d⁻¹ mod 26 = 1, or stop: the key cannot be undone',
  'to decrypt: K = d⁻¹ × adjugate(K) mod 26',
  'pad the message with x and cut it into blocks of n letters',
  'for each block P:',
  '  for each row r of K: C[r] = (K[r][0]×P[0] + ... + K[r][n-1]×P[n-1]) mod 26',
  'join the blocks',
];

/** One block of the message and the working for each of its rows. */
export interface HillBlock {
  /** The block as numbers, a = 0 ... z = 25. */
  input: number[];
  /** products[r][c] = M[r][c] × input[c], before any reduction. */
  products: number[][];
  /** The sum of each row's products. */
  sums: number[];
  /** Each sum mod 26: the output letters as numbers. */
  output: number[];
}

export interface HillStep {
  kind: 'det' | 'det-inverse' | 'stuck' | 'cofactor' | 'inverse' | 'split' | 'block' | 'row' | 'done';
  /** Line of HILL_PSEUDOCODE this step belongs to. */
  line: number;
  note: string;
  /** For 'cofactor': which entry was just worked out. */
  at?: [row: number, col: number];
  /** How many cofactors are known after this step (decryption only). */
  cofactorsKnown: number;
  /** Whether the inverse matrix has been built yet. */
  inverseKnown: boolean;
  /** The block being worked on, or -1 before the first block. */
  block: number;
  /** How many rows of that block are finished. */
  rowsDone: number;
  /** True for a step that reports a problem. */
  error?: boolean;
}

export interface HillTrace {
  size: number;
  mode: HillMode;
  key: Matrix;
  /** The determinant as a whole number, and the working that gave it. */
  det: number;
  detWorking: string;
  detMod: number;
  /** The inverse of the determinant mod 26, or null when there is none. */
  detInverse: number | null;
  /** cofactors[i][j]: (-1)^(i+j) times the determinant left after crossing out row i and column j. */
  cofactors: Matrix;
  cofactorWorking: string[][];
  /** The inverse key matrix mod 26, or null when the key cannot be undone. */
  inverse: Matrix | null;
  /** The matrix the blocks are multiplied by: the key to encrypt, its inverse to decrypt. */
  used: Matrix;
  /** The letters going in, after padding. */
  input: string;
  /** How many x were added to fill the last block. */
  padded: number;
  blocks: HillBlock[];
  output: string;
  /** For a key that cannot be undone: two different blocks that give the same result. */
  collision?: { first: string; second: string; result: string };
  steps: HillStep[];
}

/** A whole number with a real minus sign, and brackets when negative inside a product. */
const signed = (n: number) => (n < 0 ? `−${-n}` : String(n));
const bracketed = (n: number) => (n < 0 ? `(−${-n})` : String(n));

/** Reads the key: either n × n letters, or n × n numbers from 0 to 25. */
export function parseHillKey(text: string, size: number): { key?: Matrix; error?: string } {
  const cells = size * size;
  let values: number[];
  if (/\d/.test(text)) {
    const parts = text.split(/[^0-9-]+/).filter(Boolean);
    values = parts.map(Number);
    const bad = parts.find((_, i) => !Number.isInteger(values[i]) || values[i] < 0 || values[i] > 25);
    if (bad !== undefined) return { error: `"${bad}" is not a whole number from 0 to 25. Each key number stands for a letter, a = 0 to z = 25.` };
  } else {
    values = lettersOnly(text).split('').map(num);
  }
  if (values.length !== cells) {
    return {
      error: `A ${size} by ${size} key needs exactly ${cells} numbers or letters, row by row. This one has ${values.length}.`,
    };
  }
  return { key: Array.from({ length: size }, (_, r) => values.slice(r * size, r * size + size)) };
}

/** The numbers that are left after crossing out one index. */
const others = (skip: number, size: number) => Array.from({ length: size }, (_, i) => i).filter((i) => i !== skip);

/** The cofactor of entry (i, j) and the sum that gives it. */
function cofactor(key: Matrix, i: number, j: number): { value: number; working: string } {
  const sign = (i + j) % 2 === 0 ? 1 : -1;
  if (key.length === 2) {
    const left = key[1 - i][1 - j];
    return { value: sign * left, working: sign === 1 ? `+${left}` : `−${left}` };
  }
  const [r0, r1] = others(i, 3);
  const [c0, c1] = others(j, 3);
  const minor = key[r0][c0] * key[r1][c1] - key[r0][c1] * key[r1][c0];
  return {
    value: sign * minor,
    working: `${sign === 1 ? '+' : '−'}(${key[r0][c0]}×${key[r1][c1]} − ${key[r0][c1]}×${key[r1][c0]}) = ${signed(sign * minor)}`,
  };
}

/** Multiplies a matrix by a column of numbers, keeping the working. */
function multiply(matrix: Matrix, input: number[]): HillBlock {
  const products = matrix.map((row) => row.map((value, c) => value * input[c]));
  const sums = products.map((row) => row.reduce((sum, value) => sum + value, 0));
  return { input, products, sums, output: sums.map((sum) => mod(sum, 26)) };
}

/** A column of numbers, other than all zeros, that the key turns into all zeros. Only exists for a key with no inverse. */
function vanishingBlock(key: Matrix): number[] | undefined {
  const size = key.length;
  for (let code = 1; code < 26 ** size; code++) {
    const block = Array.from({ length: size }, (_, i) => Math.floor(code / 26 ** (size - 1 - i)) % 26);
    if (multiply(key, block).output.every((value) => value === 0)) return block;
  }
  return undefined;
}

const word = (numbers: number[]) => numbers.map(letter).join('');

/**
 * Encrypts or decrypts with the Hill cipher and records every step.
 * Returns an error instead when the key or the message cannot be used.
 */
export function runHill(text: string, keyText: string, size: number, mode: HillMode): { trace?: HillTrace; error?: string } {
  if (size !== 2 && size !== 3) return { error: 'The key matrix must be 2 by 2 or 3 by 3.' };
  const parsed = parseHillKey(keyText, size);
  if (!parsed.key) return { error: parsed.error };
  const key = parsed.key;

  let input = lettersOnly(text);
  if (input.length === 0) return { error: 'Type a message with at least one letter.' };
  if (input.length > HILL_MAX_LETTERS) return { error: `Use at most ${HILL_MAX_LETTERS} letters so every block fits on the page.` };
  let padded = 0;
  if (input.length % size !== 0) {
    if (mode === 'decrypt') {
      return {
        error: `A ciphertext made with a ${size} by ${size} key has a multiple of ${size} letters. This one has ${input.length}.`,
      };
    }
    padded = size - (input.length % size);
    input += 'x'.repeat(padded);
  }

  // The determinant, expanded along the first row.
  const cofactors = key.map((_, i) => key.map((__, j) => cofactor(key, i, j).value));
  const cofactorWorking = key.map((_, i) => key.map((__, j) => cofactor(key, i, j).working));
  const det = key[0].reduce((sum, value, j) => sum + value * cofactors[0][j], 0);
  const detWorking =
    size === 2
      ? `${key[0][0]}×${key[1][1]} − ${key[0][1]}×${key[1][0]} = ${signed(det)}`
      : `${key[0].map((value, j) => `${value}×${bracketed(cofactors[0][j])}`).join(' + ')} = ${signed(det)}`;
  const detMod = mod(det, 26);
  const detInverse = modInverse(detMod, 26);
  const inverse = detInverse === null ? null : key.map((_, i) => key.map((__, j) => mod(detInverse * cofactors[j][i], 26)));
  const used = mode === 'decrypt' && inverse ? inverse : key;

  const steps: HillStep[] = [];
  const state = { cofactorsKnown: 0, inverseKnown: false, block: -1, rowsDone: 0 };
  const add = (kind: HillStep['kind'], line: number, note: string, extra: Partial<HillStep> = {}) =>
    steps.push({ kind, line, note, ...state, ...extra });

  add(
    'det',
    0,
    size === 2
      ? `The determinant of the key is ${detWorking}. Modulo 26 that is ${detMod}.`
      : `The determinant of the key, worked out along its first row: each number there is multiplied by its cofactor (the 2 by 2 determinant left when its row and column are crossed out, signed plus, minus, plus), giving ${detWorking}. Modulo 26 that is ${detMod}.`,
  );

  const trace: HillTrace = {
    size,
    mode,
    key,
    det,
    detWorking,
    detMod,
    detInverse,
    cofactors,
    cofactorWorking,
    inverse,
    used,
    input,
    padded,
    blocks: [],
    output: '',
    steps,
  };

  if (detInverse === null || inverse === null) {
    const shared = gcd(detMod, 26);
    add(
      'det-inverse',
      1,
      detMod === 0
        ? 'The determinant is 0 modulo 26. Nothing multiplied by 0 gives 1, so it has no inverse.'
        : `${detMod} and 26 are both divisible by ${shared}, so no multiple of ${detMod} is 1 more than a multiple of 26. The determinant has no inverse.`,
      { error: true },
    );
    // Show the damage: two different blocks that this key sends to the same place.
    const zero = vanishingBlock(key);
    if (zero) {
      const first = input.slice(0, size).split('').map(num);
      const second = first.map((value, i) => mod(value + zero[i], 26));
      const result = word(multiply(key, first).output).toUpperCase();
      trace.collision = { first: word(first), second: word(second), result };
      add(
        'stuck',
        1,
        `This key cannot be undone. The blocks "${word(first)}" and "${word(second)}" both encrypt to ${result}, so the receiver could not tell which one was sent. Choose a key whose determinant is odd and not a multiple of 13.`,
        { error: true },
      );
    }
    return { trace };
  }

  add(
    'det-inverse',
    1,
    `${detMod} × ${detInverse} = ${detMod * detInverse}, which is 1 modulo 26. So the determinant has the inverse ${detInverse}, and the key can be undone.`,
  );

  if (mode === 'decrypt') {
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size; j++) {
        state.cofactorsKnown++;
        add(
          'cofactor',
          2,
          size === 2
            ? `Cross out row ${i + 1} and column ${j + 1}. The number left is ${key[1 - i][1 - j]}, and the sign for this place is ${(i + j) % 2 === 0 ? 'plus' : 'minus'}: the cofactor is ${signed(cofactors[i][j])}.`
            : `Cross out row ${i + 1} and column ${j + 1}. The four numbers left give ${cofactorWorking[i][j]}.`,
          { at: [i, j] },
        );
      }
    }
    state.inverseKnown = true;
    add(
      'inverse',
      2,
      `Flip the cofactors over the diagonal, multiply each by ${detInverse} and reduce modulo 26. That is the inverse key: multiplying by it undoes the key.`,
    );
  }

  const count = input.length / size;
  add(
    'split',
    3,
    padded > 0
      ? `The message has ${input.length - padded} letters, so ${padded} x ${padded === 1 ? 'is' : 'are'} added to fill the last block. That gives ${count} ${count === 1 ? 'block' : 'blocks'} of ${size}.`
      : `The message is cut into ${count} ${count === 1 ? 'block' : 'blocks'} of ${size} letters.`,
  );

  const matrixName = mode === 'decrypt' ? 'inverse key' : 'key';
  for (let b = 0; b < count; b++) {
    const block = multiply(used, input.slice(b * size, b * size + size).split('').map(num));
    trace.blocks.push(block);
    state.block = b;
    state.rowsDone = 0;
    const shown = mode === 'decrypt' ? word(block.input).toUpperCase() : word(block.input);
    add('block', 4, `Block ${b + 1} is ${shown}. As numbers, with a = 0 and z = 25, it is ${block.input.join(', ')}.`);
    for (let r = 0; r < size; r++) {
      state.rowsDone = r + 1;
      const working = used[r].map((value, c) => `${value}×${block.input[c]}`).join(' + ');
      const out = mode === 'decrypt' ? letter(block.output[r]) : letter(block.output[r]).toUpperCase();
      add(
        'row',
        5,
        `Row ${r + 1} of the ${matrixName} times the block: ${working} = ${block.sums[r]}. ${block.sums[r]} mod 26 = ${block.output[r]}, the letter ${out}.`,
      );
    }
  }

  const output = trace.blocks.map((block) => word(block.output)).join('');
  trace.output = mode === 'decrypt' ? output : output.toUpperCase();
  add(
    'done',
    6,
    mode === 'decrypt'
      ? `Every block is done. The plaintext is ${trace.output}.`
      : `Every block is done. The ciphertext is ${trace.output}. Each letter of it was mixed from a whole block, not from one letter.`,
  );
  return { trace };
}
