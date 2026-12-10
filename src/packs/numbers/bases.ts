// Converting a number between decimal, binary and hexadecimal. From decimal,
// repeated division by 2 gives the bits as remainders, read upwards; from
// binary or hex, the place values are added back up. Four bits make one hex
// digit either way. No React here.

import { fmt, intIn, reject } from './parse';

export const MAX_VALUE = 65_535;
export const HEX_DIGITS = '0123456789ABCDEF';

export type BaseFrom = 'dec' | 'bin' | 'hex';

/** One division n = 2 × q + r, as written in the ladder. */
export interface DivisionRow {
  n: number;
  q: number;
  r: number;
}

/** One place value added to the running total. */
export interface PlaceRow {
  digit: number;
  weight: number;
  /** Which bit (from) or hex digit (from hex) this is, counted from the right. */
  place: number;
  total: number;
}

export interface BaseStep {
  note: string;
  line: number;
  /** Each bit, rightmost first: null while it is not known yet. */
  bits: (0 | 1 | null)[];
  /** Each hex digit, rightmost first: null while not known. */
  hex: (string | null)[];
  /** Division rows shown (from decimal). */
  divisions: number;
  /** Place-value rows shown (from binary or hex). */
  places: number;
  /** The bit (counted from the right) this step is about, or -1. */
  focusBit: number;
  /** The group of four bits this step is about, or -1. */
  focusGroup: number;
  /** The decimal value known so far: the input, the running total, or null. */
  decimal: number | null;
  done: boolean;
}

export interface BaseTrace {
  from: BaseFrom;
  value: number;
  /** Width in bits: a whole number of groups of four. */
  width: number;
  binary: string;
  hex: string;
  divisionRows: DivisionRow[];
  placeRows: PlaceRow[];
  steps: BaseStep[];
}

/** The value written in base 2 or 16, without steps. */
export function toBase(n: number, base: number): string {
  let digits = '';
  while (n > 0) {
    digits = HEX_DIGITS[n % base] + digits;
    n = Math.floor(n / base);
  }
  return digits || '0';
}

/** Reads the visitor's text as a number written in `from`. */
export function readValue(text: string, from: BaseFrom): number {
  if (from === 'dec') return intIn(text.replace(/[\s_]/g, ''), 'the number', 0, MAX_VALUE);
  const clean = text.trim().replace(/[\s_]/g, '');
  if (from === 'bin') {
    const bits = clean.replace(/^0b/i, '');
    if (bits === '') reject('Type a binary number: up to 16 digits, each 0 or 1.');
    if (!/^[01]+$/.test(bits)) reject(`Binary uses only the digits 0 and 1; "${shorten(text)}" has others.`);
    if (bits.length > 16) reject(`Use at most 16 binary digits; that has ${bits.length}.`);
    return parseInt(bits, 2);
  }
  const digits = clean.replace(/^0x/i, '');
  if (digits === '') reject('Type a hexadecimal number: up to 4 digits from 0 to 9 and A to F.');
  if (!/^[0-9a-f]+$/i.test(digits)) reject(`Hexadecimal uses 0 to 9 and A to F; "${shorten(text)}" has other characters.`);
  if (digits.length > 4) reject(`Use at most 4 hexadecimal digits; that has ${digits.length}.`);
  return parseInt(digits, 16);
}

const shorten = (text: string) => (text.length > 20 ? `${text.slice(0, 20)}…` : text);

/** The four bits of one group, top bit first, as text. */
const groupText = (bits: number[], group: number) => [3, 2, 1, 0].map((k) => bits[group * 4 + k]).join('');

/** How a hex digit is made from its bits, for example "8 + 4 + 2 = 14 = E". */
function groupSum(bits: number[], group: number): string {
  const parts = [3, 2, 1, 0].filter((k) => bits[group * 4 + k] === 1).map((k) => 2 ** k);
  const value = parts.reduce((sum, part) => sum + part, 0);
  const sum = parts.length === 0 ? '0' : parts.length === 1 ? String(parts[0]) : `${parts.join(' + ')} = ${value}`;
  return value >= 10 ? `${sum}, written ${HEX_DIGITS[value]}` : sum;
}

export function runBases(text: string, from: BaseFrom): BaseTrace {
  const value = readValue(text, from);
  const binary = toBase(value, 2);
  const hex = toBase(value, 16);
  const groups = Math.max(1, Math.ceil(binary.length / 4));
  const width = groups * 4;
  const allBits = Array.from({ length: width }, (_, k) => (value >> k) & 1);
  const allHex = Array.from({ length: groups }, (_, g) => HEX_DIGITS[(value >> (4 * g)) & 15]);

  const steps: BaseStep[] = [];
  const divisionRows: DivisionRow[] = [];
  const placeRows: PlaceRow[] = [];
  const bits: (0 | 1 | null)[] = new Array(width).fill(null);
  const hexNow: (string | null)[] = new Array(groups).fill(null);
  let divisions = 0;
  let places = 0;
  let decimal: number | null = null;

  const push = (note: string, line: number, focusBit = -1, focusGroup = -1, done = false) =>
    steps.push({ note, line, bits: [...bits], hex: [...hexNow], divisions, places, focusBit, focusGroup, decimal, done });

  /** Steps that turn the known bits into hex digits, one group of four at a time from the right. */
  const groupBits = () => {
    for (let g = 0; g < groups; g++) {
      hexNow[g] = allHex[g];
      const top = g === groups - 1;
      const pad = top && binary.length < width ? ` Fill the empty places on the left with 0s: they add nothing.` : '';
      push(
        `Group ${g + 1} from the right holds the bits ${groupText(allBits, g)}.${pad} Their place values in the group are 8, 4, 2 and 1, so the group is worth ${groupSum(allBits, g)}: hex digit ${allHex[g]}.`,
        -1,
        -1,
        g,
      );
    }
  };

  if (from === 'dec') {
    decimal = value;
    push(`Start with ${fmt(value)} and no binary digits. Each division by 2 gives one bit: the remainder.`, 1);
    let n = value;
    let k = 0;
    while (n > 0) {
      const q = Math.floor(n / 2);
      const r = n % 2;
      divisionRows.push({ n, q, r });
      divisions++;
      bits[k] = r as 0 | 1;
      push(
        `${fmt(n)} ÷ 2 = ${fmt(q)} remainder ${r}. ${r === 1 ? `${fmt(n)} is odd` : `${fmt(n)} is even`}, so bit ${k}, worth ${fmt(2 ** k)}, is ${r}.${q === 0 ? ' The quotient is 0, so that was the last division.' : ` Carry on with ${fmt(q)}.`}`,
        3,
        k,
      );
      n = q;
      k++;
    }
    if (value === 0) bits[0] = 0;
    push(
      value === 0
        ? 'The number is 0, so there is nothing to divide: it is written 0 in every base.'
        : `Read the remainders from the bottom of the ladder up: ${binary}. The last remainder is the leftmost bit, because it counts the biggest power of 2.`,
      5,
    );
    for (let k2 = 0; k2 < width; k2++) bits[k2] = allBits[k2] as 0 | 1;
    groupBits();
    push(`Done: ${fmt(value)} in decimal is ${binary} in binary and ${hex} in hexadecimal (often written 0x${hex}).`, -1, -1, -1, true);
  } else if (from === 'bin') {
    for (let k = 0; k < binary.length; k++) bits[k] = allBits[k] as 0 | 1;
    decimal = 0;
    push(`Start with the bits ${binary} and a total of 0. Bit k, counted from 0 on the right, is worth 2 to the power k.`, 7);
    let total = 0;
    for (let k = 0; k < binary.length; k++) {
      const weight = 2 ** k;
      total += allBits[k] * weight;
      placeRows.push({ digit: allBits[k], weight, place: k, total });
      places++;
      decimal = total;
      push(
        allBits[k] === 1
          ? `Bit ${k} is 1 and is worth ${fmt(weight)}, so add ${fmt(weight)}: the total is ${fmt(total)}.`
          : `Bit ${k} is 0, so its place value ${fmt(weight)} adds nothing: the total stays ${fmt(total)}.`,
        9,
        k,
      );
    }
    for (let k = 0; k < width; k++) bits[k] = allBits[k] as 0 | 1;
    groupBits();
    push(`Done: ${binary} in binary is ${fmt(value)} in decimal and ${hex} in hexadecimal.`, 11, -1, -1, true);
  } else {
    for (let g = 0; g < hex.length; g++) hexNow[g] = allHex[g];
    push(`Start with the hex digits ${hex}. Each one stands for exactly four bits, because 16 = 2 × 2 × 2 × 2.`, -1);
    for (let g = 0; g < groups; g++) {
      for (let k = 0; k < 4; k++) bits[g * 4 + k] = allBits[g * 4 + k] as 0 | 1;
      const digitValue = (value >> (4 * g)) & 15;
      const parts = [3, 2, 1, 0].filter((k) => allBits[g * 4 + k] === 1).map((k) => 2 ** k);
      const sum = parts.length > 1 ? ` = ${parts.join(' + ')}` : '';
      push(`Hex digit ${allHex[g]} is worth ${digitValue}${sum}, so its four bits, worth 8, 4, 2 and 1, are ${groupText(allBits, g)}.`, -1, -1, g);
    }
    decimal = 0;
    let total = 0;
    push(`Now add up the place values. Hex digit k, counted from 0 on the right, is worth 16 to the power k: 1, 16, 256, 4096.`, 7);
    for (let g = 0; g < groups; g++) {
      const digit = (value >> (4 * g)) & 15;
      const weight = 16 ** g;
      total += digit * weight;
      placeRows.push({ digit, weight, place: g, total });
      places++;
      decimal = total;
      push(`Hex digit ${allHex[g]} = ${digit} in place ${g}: add ${digit} × ${fmt(weight)} = ${fmt(digit * weight)}. The total is ${fmt(total)}.`, 9, -1, g);
    }
    push(`Done: ${hex} in hexadecimal is ${binary} in binary and ${fmt(value)} in decimal.`, 11, -1, -1, true);
  }

  return { from, value, width, binary, hex, divisionRows, placeRows, steps };
}
