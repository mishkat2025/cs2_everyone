// The cyclic redundancy check: the message bits are divided by a generator
// with XOR long division, and the remainder travels with the message. The
// receiver divides again and expects nothing left over. No React here.

export interface Generator {
  id: 'crc3' | 'crc4' | 'crc8';
  name: string;
  /** The generator's bits, highest power first. */
  bits: number[];
  /** The same written as a polynomial. */
  poly: string;
}

export const GENERATORS: Generator[] = [
  { id: 'crc3', name: 'CRC-3', bits: [1, 0, 1, 1], poly: 'x³ + x + 1' },
  { id: 'crc4', name: 'CRC-4', bits: [1, 0, 0, 1, 1], poly: 'x⁴ + x + 1' },
  { id: 'crc8', name: 'CRC-8', bits: [1, 0, 0, 0, 0, 0, 1, 1, 1], poly: 'x⁸ + x² + x + 1' },
];

export const generatorOf = (id: Generator['id']) => GENERATORS.find((g) => g.id === id) ?? GENERATORS[0];

/** The longest message the page will step through. */
export const MAX_MESSAGE_BITS = 16;

/**
 * Divides `bits` by the generator and returns the last r bits that are left,
 * where r is one less than the generator's length. No trace.
 */
export function remainderOf(bits: number[], generator: number[]): number[] {
  const work = [...bits];
  const r = generator.length - 1;
  for (let i = 0; i + r < work.length; i++) {
    if (work[i] === 1) for (let j = 0; j <= r; j++) work[i + j] ^= generator[j];
  }
  return work.slice(work.length - r);
}

/** The check value for some message bits: the remainder after appending r zeros. */
export const crcOf = (message: number[], generator: number[]) =>
  remainderOf([...message, ...new Array<number>(generator.length - 1).fill(0)], generator);

/** The bits of some bytes, most significant first. */
export const bitsOfBytes = (bytes: Iterable<number>) => [...bytes].flatMap((byte) => [...byte.toString(2).padStart(8, '0')].map(Number));

export type CrcStepKind = 'start' | 'xor' | 'skip' | 'remainder' | 'append' | 'transit' | 'verdict';

export interface CrcStep {
  kind: CrcStepKind;
  /** Whose division this is. */
  side: 'send' | 'receive';
  /** Where the generator sits (xor, skip), or -1. */
  at: number;
  /** The working bits before this step. */
  before: number[];
  /** The working bits after it. */
  after: number[];
  /** How many XORs have been done on this side once the step is done. */
  xors: number;
  /** Pseudocode line, or -1. */
  line: number;
  note: string;
}

export interface CrcTrace {
  generator: Generator;
  r: number;
  message: number[];
  /** The message with r zeros after it. */
  padded: number[];
  /** The remainder: r bits. */
  check: number[];
  /** What the sender sends: the message, then the check value. */
  codeword: number[];
  received: number[];
  flips: number[];
  /** What is left after the receiver's division. All zeros means "looks fine". */
  syndrome: number[];
  detected: boolean;
  damaged: boolean;
  steps: CrcStep[];
}

export type CrcResult = { ok: true; trace: CrcTrace } | { ok: false; error: string };

/** Reads the message: 0s and 1s, spaces allowed. */
export function parseBits(text: string): number[] | { error: string } {
  const packed = text.replace(/\s+/g, '');
  if (packed.length === 0) return { error: 'Type some message bits, for example 11010011101100.' };
  if (!/^[01]+$/.test(packed)) return { error: 'Use only the digits 0 and 1. Spaces between groups are fine.' };
  if (packed.length > MAX_MESSAGE_BITS) {
    return { error: `That is ${packed.length} bits. Keep it to ${MAX_MESSAGE_BITS} or fewer so the division fits on the screen.` };
  }
  return [...packed].map(Number);
}

const join = (bits: number[]) => bits.join('');

/** Records one division, a step for each place the generator could go. */
function divide(start: number[], generator: number[], side: 'send' | 'receive', steps: CrcStep[]): number[] {
  const r = generator.length - 1;
  let work = [...start];
  let xors = 0;
  for (let i = 0; i + r < work.length; i++) {
    const before = work;
    const place = `position ${i + 1}`;
    if (before[i] === 0) {
      steps.push({
        kind: 'skip',
        side,
        at: i,
        before,
        after: before,
        xors,
        line: 2,
        note: `The bit at ${place} is 0, so the generator does not go in here. XOR with all zeros would change nothing. Slide one place to the right.`,
      });
      continue;
    }
    const after = [...before];
    for (let j = 0; j <= r; j++) after[i + j] ^= generator[j];
    xors++;
    const window = join(before.slice(i, i + r + 1));
    const result = join(after.slice(i, i + r + 1));
    const first = xors === 1 && side === 'send';
    steps.push({
      kind: 'xor',
      side,
      at: i,
      before,
      after,
      xors,
      line: 3,
      note:
        `The bit at ${place} is 1, so put the generator under positions ${i + 1} to ${i + r + 1} and XOR: ${window} XOR ${join(generator)} = ${result}.` +
        (first ? ' XOR is subtraction without borrowing: equal bits give 0, different bits give 1.' : ` Position ${i + 1} is now 0.`),
    });
    work = after;
  }
  return work;
}

/** Computes the check value, sends the codeword through a line that flips the chosen bits, and checks it. */
export function runCrc(messageText: string, generatorId: Generator['id'], flips: number[]): CrcResult {
  const message = parseBits(messageText);
  if ('error' in message) return { ok: false, error: message.error };
  const generator = generatorOf(generatorId);
  const g = generator.bits;
  const r = g.length - 1;
  const n = message.length;
  const padded = [...message, ...new Array<number>(r).fill(0)];
  const steps: CrcStep[] = [];

  steps.push({
    kind: 'start',
    side: 'send',
    at: -1,
    before: padded,
    after: padded,
    xors: 0,
    line: 0,
    note: `The generator ${join(g)} (${generator.poly}) has ${r + 1} bits, so the check value will have ${r}. Write ${r} zeros after the ${n} message bits to make room: ${join(padded)}.`,
  });

  const sendEnd = divide(padded, g, 'send', steps);
  const check = sendEnd.slice(n);
  const sendXors = steps.filter((s) => s.side === 'send' && s.kind === 'xor').length;
  steps.push({
    kind: 'remainder',
    side: 'send',
    at: -1,
    before: sendEnd,
    after: sendEnd,
    xors: sendXors,
    line: 4,
    note: `Every message position is now 0. What is left in the last ${r} places, ${join(check)}, is the remainder of the division. That is the check value.`,
  });

  const codeword = [...message, ...check];
  steps.push({
    kind: 'append',
    side: 'send',
    at: -1,
    before: codeword,
    after: codeword,
    xors: sendXors,
    line: 4,
    note: `The sender puts the check value where the zeros were and sends ${join(message)} ${join(check)}. These ${n + r} bits divide by the generator with nothing left over.`,
  });

  const flipped = [...new Set(flips.filter((i) => Number.isInteger(i) && i >= 0 && i < n + r))].sort((a, b) => a - b);
  const received = codeword.map((bit, i) => (flipped.includes(i) ? 1 - bit : bit));
  const burst = flipped.length > 1 ? flipped[flipped.length - 1] - flipped[0] + 1 : flipped.length;
  steps.push({
    kind: 'transit',
    side: 'receive',
    at: -1,
    before: received,
    after: received,
    xors: 0,
    line: -1,
    note:
      flipped.length === 0
        ? `The bits cross the line untouched and arrive as ${join(received)}. The receiver cannot know that, so it divides them by the same generator.`
        : `Noise flips ${flipped.length === 1 ? `bit ${flipped[0] + 1}` : `${flipped.length} bits, spread over ${burst} places`}. The receiver gets ${join(received)} and divides it by the same generator.`,
  });

  const receiveEnd = divide(received, g, 'receive', steps);
  const syndrome = receiveEnd.slice(n);
  const detected = syndrome.some((bit) => bit === 1);
  const damaged = flipped.length > 0;
  let verdict: string;
  if (detected) {
    verdict = `The remainder is ${join(syndrome)}, not all zeros, so the receiver knows the bits were damaged and asks for them again.`;
  } else if (damaged) {
    verdict = `The remainder is ${join(syndrome)}, so the receiver accepts the bits, wrongly. The flips formed a pattern that the generator divides exactly, and such patterns slip through.`;
  } else {
    verdict = `The remainder is ${join(syndrome)}, so the receiver accepts the bits and keeps the first ${n} as the message. They are right.`;
  }
  steps.push({
    kind: 'verdict',
    side: 'receive',
    at: -1,
    before: receiveEnd,
    after: receiveEnd,
    xors: steps.filter((s) => s.side === 'receive' && s.kind === 'xor').length,
    line: 5,
    note: verdict,
  });

  return {
    ok: true,
    trace: { generator, r, message, padded, check, codeword, received, flips: flipped, syndrome, detected, damaged, steps },
  };
}

/** How many error patterns of each kind the generator notices, on a codeword of `length` bits. */
export interface Coverage {
  singles: [number, number];
  doubles: [number, number];
  /** Bursts no longer than r: the first and last flipped bits are at most r places apart, counted inclusively. */
  shortBursts: [number, number];
  /** Bursts exactly r + 1 long. */
  nextBursts: [number, number];
}

/**
 * Tries error patterns on their own. Whether a flip pattern is noticed does
 * not depend on the message, because dividing is the same as XOR: the
 * remainder of (codeword XOR errors) is the remainder of the errors alone.
 */
export function coverage(length: number, generator: number[]): Coverage {
  const r = generator.length - 1;
  const noticed = (flips: number[]) => {
    const pattern = new Array<number>(length).fill(0);
    for (const i of flips) pattern[i] = 1;
    return remainderOf(pattern, generator).some((bit) => bit === 1);
  };
  const tally = (patterns: number[][]): [number, number] => [patterns.filter(noticed).length, patterns.length];

  const singles = Array.from({ length }, (_, i) => [i]);
  const doubles: number[][] = [];
  for (let i = 0; i < length; i++) for (let j = i + 1; j < length; j++) doubles.push([i, j]);
  const bursts = (span: number) => {
    const out: number[][] = [];
    if (span < 1 || span > length) return out;
    for (let start = 0; start + span <= length; start++) {
      if (span === 1) {
        out.push([start]);
        continue;
      }
      // The first and last bits of the burst are flipped; the ones between may or may not be.
      for (let inner = 0; inner < 1 << (span - 2); inner++) {
        const flips = [start, start + span - 1];
        for (let k = 0; k < span - 2; k++) if ((inner >> k) & 1) flips.push(start + 1 + k);
        out.push(flips);
      }
    }
    return out;
  };
  const short: number[][] = [];
  for (let span = 1; span <= r; span++) short.push(...bursts(span));
  return { singles: tally(singles), doubles: tally(doubles), shortBursts: tally(short), nextBursts: tally(bursts(r + 1)) };
}
