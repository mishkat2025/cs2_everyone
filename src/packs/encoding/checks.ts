// Two small error checks: a parity bit on a byte, and the Luhn check digit
// used on card numbers. Each returns a trace for the page to draw.
// No React here.

/* ------------------------------------------------------------------ */
/* Parity                                                              */
/* ------------------------------------------------------------------ */

export type ParityKind = 'even' | 'odd';

export type ParityStepKind = 'count' | 'append' | 'transit' | 'check' | 'verdict';

export interface ParityStep {
  kind: ParityStepKind;
  /** The bit being looked at: 0 to 7 are data, 8 is the parity bit. -1 when none. */
  index: number;
  /** How many 1s have been counted on this side once the step is done. */
  ones: number;
  /** Pseudocode line, or -1. */
  line: number;
  note: string;
}

export interface ParityTrace {
  kind: ParityKind;
  /** What the byte stands for, for example the letter "K". */
  label: string;
  data: number[];
  parity: number;
  /** The nine bits that leave the sender. */
  sent: number[];
  /** The nine bits that arrive. */
  received: number[];
  /** Which of the nine were flipped on the way. */
  flips: number[];
  /** The receiver noticed something. */
  detected: boolean;
  /** Something really did change. */
  damaged: boolean;
  steps: ParityStep[];
}

export type ParityResult = { ok: true; trace: ParityTrace } | { ok: false; error: string };

/** Reads the visitor's byte: eight 0s and 1s, or one plain character. */
export function parseByte(text: string): { bits: number[]; label: string } | { error: string } {
  const packed = text.replace(/\s+/g, '');
  if (/^[01]{8}$/.test(packed)) return { bits: [...packed].map(Number), label: `the byte ${packed}` };
  if (text.length === 1 && text.charCodeAt(0) >= 32 && text.charCodeAt(0) <= 126) {
    const code = text.charCodeAt(0);
    return { bits: [...code.toString(2).padStart(8, '0')].map(Number), label: text === ' ' ? 'a space' : `the letter "${text}" (${code})` };
  }
  if (text.length === 0) return { error: 'Type one character, for example K, or eight bits such as 01001011.' };
  if (/^[01\s]+$/.test(text)) return { error: `That is ${packed.length} bits. A byte has exactly 8.` };
  return { error: 'Type exactly one plain character (a letter, digit or sign), or eight bits such as 01001011.' };
}

const evenOdd = (count: number) => (count % 2 === 0 ? 'even' : 'odd');
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
const position = (index: number) => (index === 8 ? 'the parity bit' : `bit ${index + 1}`);

/** Adds a parity bit to a byte, sends it through a line that flips the chosen bits, and checks it. */
export function runParity(text: string, kind: ParityKind, flips: number[]): ParityResult {
  const parsed = parseByte(text);
  if ('error' in parsed) return { ok: false, error: parsed.error };
  const data = parsed.bits;
  const flipped = [...new Set(flips.filter((i) => Number.isInteger(i) && i >= 0 && i <= 8))].sort((a, b) => a - b);
  const steps: ParityStep[] = [];

  let ones = 0;
  data.forEach((bit, i) => {
    ones += bit;
    steps.push({
      kind: 'count',
      index: i,
      ones,
      line: 1,
      note: bit === 1 ? `Bit ${i + 1} is 1. That makes ${plural(ones, 'one')} so far, an ${evenOdd(ones)} number.` : `Bit ${i + 1} is 0. Still ${plural(ones, 'one')}, an ${evenOdd(ones)} number.`,
    });
  });

  const parity = kind === 'even' ? ones % 2 : 1 - (ones % 2);
  const sent = [...data, parity];
  steps.push({
    kind: 'append',
    index: 8,
    ones: ones + parity,
    line: 2,
    note: `The data has ${plural(ones, 'one')}. ${kind === 'even' ? 'Even' : 'Odd'} parity wants an ${kind} total, so the parity bit is ${parity}. All nine bits together now hold ${plural(ones + parity, 'one')}.`,
  });

  const received = sent.map((bit, i) => (flipped.includes(i) ? 1 - bit : bit));
  steps.push({
    kind: 'transit',
    index: -1,
    ones: 0,
    line: -1,
    note:
      flipped.length === 0
        ? 'The nine bits cross the line and nothing goes wrong. The receiver does not know that yet, so it checks.'
        : `On the way, noise flips ${flipped.map(position).join(' and ')}. The receiver sees only what arrives and does not know which bits to trust.`,
  });

  let seen = 0;
  received.forEach((bit, i) => {
    seen += bit;
    steps.push({
      kind: 'check',
      index: i,
      ones: seen,
      line: 3,
      note: `The receiver reads ${position(i)}: ${bit}. It has counted ${plural(seen, 'one')}, an ${evenOdd(seen)} number.`,
    });
  });

  const detected = evenOdd(seen) !== kind;
  const damaged = flipped.length > 0;
  let verdict: string;
  if (detected) {
    verdict = `${plural(seen, 'one')} is ${evenOdd(seen)}, but the total should be ${kind}. Something flipped, so the receiver throws the byte away and asks for it again. It cannot tell which bit was wrong.`;
  } else if (damaged) {
    verdict = `${plural(seen, 'one')} is ${kind}, so the receiver accepts the byte. It is wrong: ${plural(flipped.length, 'bit')} flipped, and an even number of flips leaves the count ${kind}. Parity cannot see this.`;
  } else {
    verdict = `${plural(seen, 'one')} is ${kind}, as it should be. The receiver accepts the byte, and it is right.`;
  }
  steps.push({ kind: 'verdict', index: -1, ones: seen, line: 4, note: verdict });

  return { ok: true, trace: { kind, label: parsed.label, data, parity, sent, received, flips: flipped, detected, damaged, steps } };
}

/* ------------------------------------------------------------------ */
/* Luhn                                                                */
/* ------------------------------------------------------------------ */

export const LUHN_MIN = 8;
export const LUHN_MAX = 16;

export interface LuhnStep {
  kind: 'digit' | 'verdict';
  /** Which digit, counted from the left starting at 0. -1 for the verdict. */
  index: number;
  /** Pseudocode line, or -1. */
  line: number;
  note: string;
}

/** What happens to one digit of the number. */
export interface LuhnColumn {
  digit: number;
  /** 1 for the rightmost digit, 2 for the one before it ... */
  place: number;
  doubled: boolean;
  /** The digit times 1 or 2. */
  product: number;
  /** What is added to the sum: the product, less 9 if it was over 9. */
  add: number;
  /** The sum once this digit has been added. Digits are added from the right. */
  sum: number;
}

export interface LuhnTrace {
  sent: number[];
  received: number[];
  /** Positions where what arrived is not what was sent. */
  changed: number[];
  columns: LuhnColumn[];
  sum: number;
  valid: boolean;
  /** The last digit that would make the received number pass. */
  wanted: number;
  steps: LuhnStep[];
}

export type LuhnResult = { ok: true; trace: LuhnTrace } | { ok: false; error: string };

/** Reads a number typed with spaces or dashes between groups. */
export function parseDigits(text: string): number[] | { error: string } {
  const packed = text.replace(/[\s-]+/g, '');
  if (packed.length === 0) return { error: 'Type a number, for example 4539 1488 0343 6467.' };
  if (!/^[0-9]+$/.test(packed)) return { error: 'Use digits only. Spaces and dashes between groups are fine.' };
  if (packed.length < LUHN_MIN || packed.length > LUHN_MAX) {
    return { error: `That is ${packed.length} digits. Type between ${LUHN_MIN} and ${LUHN_MAX} so the picture fits.` };
  }
  return [...packed].map(Number);
}

/** The Luhn working for every digit, and the total. */
export function luhnColumns(digits: number[]): LuhnColumn[] {
  const columns: LuhnColumn[] = digits.map((digit, i) => {
    const place = digits.length - i;
    const doubled = place % 2 === 0;
    const product = doubled ? digit * 2 : digit;
    return { digit, place, doubled, product, add: product > 9 ? product - 9 : product, sum: 0 };
  });
  let sum = 0;
  for (let i = columns.length - 1; i >= 0; i--) {
    sum += columns[i].add;
    columns[i].sum = sum;
  }
  return columns;
}

export const luhnSum = (digits: number[]) => (digits.length === 0 ? 0 : luhnColumns(digits)[0].sum);
export const luhnValid = (digits: number[]) => digits.length > 0 && luhnSum(digits) % 10 === 0;

/** The digit to put after `body` so that the whole number passes. */
export function checkDigit(body: number[]): number {
  return (10 - (luhnSum([...body, 0]) % 10)) % 10;
}

/** Runs the Luhn check on what arrived, one digit at a time from the right. */
export function runLuhn(sentText: string, arrived?: number[]): LuhnResult {
  const sent = parseDigits(sentText);
  if ('error' in sent) return { ok: false, error: sent.error };
  const received =
    arrived && arrived.length === sent.length && arrived.every((d) => Number.isInteger(d) && d >= 0 && d <= 9) ? arrived : sent;
  const changed = received.flatMap((digit, i) => (digit === sent[i] ? [] : [i]));
  const columns = luhnColumns(received);
  const steps: LuhnStep[] = [];

  for (let i = columns.length - 1; i >= 0; i--) {
    const { digit, place, doubled, product, add, sum } = columns[i];
    const start = place === 1 ? `Start at the right. The last digit is ${digit}, the check digit.` : `Digit ${place} from the right is ${digit}.`;
    let work: string;
    let line: number;
    if (!doubled) {
      work = `It is in an odd place, so it is not doubled. Add ${add}:`;
      line = 4;
    } else if (product > 9) {
      work = `It is in an even place, so double it: ${digit} × 2 = ${product}. That is over 9, so subtract 9 to get ${add} (the same as ${Math.floor(product / 10)} + ${product % 10}). Add ${add}:`;
      line = 3;
    } else {
      work = `It is in an even place, so double it: ${digit} × 2 = ${product}. Add ${add}:`;
      line = 2;
    }
    steps.push({ kind: 'digit', index: i, line, note: `${start} ${work} the sum is ${sum}.` });
  }

  const sum = columns[0].sum;
  const valid = sum % 10 === 0;
  const wanted = checkDigit(received.slice(0, -1));
  const damaged = changed.length > 0;
  let verdict: string;
  if (valid && !damaged) {
    verdict = `The sum is ${sum}. It ends in 0, so the number passes. That shows it was typed consistently, not that such a card exists.`;
  } else if (valid) {
    verdict = `The sum is ${sum}. It ends in 0, so the number passes, yet it is not the number that was sent. This mistake slips through the Luhn check.`;
  } else if (damaged) {
    verdict = `The sum is ${sum}. It does not end in 0, so the mistake is caught and the number is refused before anything else happens.`;
  } else {
    verdict = `The sum is ${sum}. It does not end in 0, so this number fails. With a last digit of ${wanted} it would pass.`;
  }
  steps.push({ kind: 'verdict', index: -1, line: 5, note: verdict });

  return { ok: true, trace: { sent, received, changed, columns, sum, valid, wanted, steps } };
}

export type SwapFate = 'same' | 'caught' | 'missed';

/**
 * Tries every single-digit mistake and every swap of two neighbours on a
 * number that passes, and says which ones the check notices.
 */
export function luhnErrorMap(digits: number[]): { singles: number[]; swaps: SwapFate[] } {
  const singles = digits.map((digit, i) => {
    let caught = 0;
    for (let other = 0; other <= 9; other++) {
      if (other === digit) continue;
      const wrong = [...digits];
      wrong[i] = other;
      if (!luhnValid(wrong)) caught++;
    }
    return caught;
  });
  const swaps: SwapFate[] = [];
  for (let i = 0; i + 1 < digits.length; i++) {
    if (digits[i] === digits[i + 1]) {
      swaps.push('same');
      continue;
    }
    const wrong = [...digits];
    [wrong[i], wrong[i + 1]] = [wrong[i + 1], wrong[i]];
    swaps.push(luhnValid(wrong) ? 'missed' : 'caught');
  }
  return { singles, swaps };
}
