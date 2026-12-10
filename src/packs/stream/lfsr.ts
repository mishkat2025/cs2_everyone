// The linear feedback shift register: a row of bits that shifts one place on
// every clock, with the new bit made by XORing a few chosen boxes (the taps).
// This file runs the register until it repeats, uses its output to encrypt a
// short message, and shows the attack that works because everything is linear.

import { asText, bin8, bitsOf, codesOf, glyph, hex2, textProblem } from './bytes';

export const LFSR_MIN = 3;
export const LFSR_MAX = 8;
export const LFSR_MESSAGE_MAX = 8;

/** One set of taps for each size that gives the longest possible run. Boxes are numbered from 1 on the left. */
export const BEST_TAPS: Record<number, number[]> = {
  3: [2, 3],
  4: [3, 4],
  5: [3, 5],
  6: [5, 6],
  7: [6, 7],
  8: [4, 5, 6, 8],
};

export interface LfsrStep {
  /** clock: one shift. period: the state has come back. byte: one character encrypted. done: the end. */
  kind: 'clock' | 'period' | 'byte' | 'done';
  /** How many clocks have finished after this step. */
  clocks: number;
  /** The register as this step starts, box 1 first. */
  state: number[];
  /** The register after the step. For steps that do not clock it, the same as `state`. */
  next: number[];
  /** The XOR of the tapped boxes: the bit that enters box 1. Only for clock steps. */
  feedback?: number;
  /** The bit that leaves the last box. Only for clock steps. */
  out?: number;
  /** How many characters of the message are encrypted after this step. */
  bytesDone: number;
  line: number;
  note: string;
}

export interface LfsrTrace {
  n: number;
  /** The tapped boxes in rising order. The last box is always one of them. */
  taps: number[];
  seed: number[];
  /** Every state from the seed until it comes round again: states[period] equals the seed. */
  states: number[][];
  /** One output bit for each clock of the first cycle. */
  stream: number[];
  period: number;
  /** 2^n - 1: every state except all zeros. */
  maxPeriod: number;
  isMax: boolean;
  message: number[];
  /** The keystream packed into bytes, first bit out on the left, one byte for each character. */
  streamBytes: number[];
  cipher: number[];
  steps: LfsrStep[];
}

export type LfsrResult = { trace: LfsrTrace; error?: undefined } | { trace?: undefined; error: string };

/** The bit that enters box 1 on the next clock: the XOR of the tapped boxes. */
export const feedbackOf = (state: number[], taps: number[]): number => taps.reduce((bit, tap) => bit ^ state[tap - 1], 0);

/** One clock: every bit moves one box to the right and the feedback bit enters on the left. */
export const clock = (state: number[], taps: number[]): number[] => [feedbackOf(state, taps), ...state.slice(0, -1)];

/** A register as a number, box 1 as the highest bit: 1,0,0,1 -> 9. */
export const stateValue = (state: number[]): number => state.reduce((value, bit) => value * 2 + bit, 0);

const list = (items: (number | string)[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/** Checks the size, the taps and the seed. Returns clean values or a sentence saying what to fix. */
function readRegister(n: number, taps: number[], seedText: string): { taps: number[]; seed: number[] } | { error: string } {
  if (!Number.isInteger(n) || n < LFSR_MIN || n > LFSR_MAX) {
    return { error: `Choose a register of ${LFSR_MIN} to ${LFSR_MAX} boxes.` };
  }
  const bad = taps.find((tap) => !Number.isInteger(tap) || tap < 1 || tap > n);
  if (bad !== undefined) return { error: `There is no box ${bad}. Taps must be boxes 1 to ${n}.` };
  const seedClean = seedText.replace(/\s+/g, '');
  if (!/^[01]*$/.test(seedClean)) return { error: 'The starting bits may only be 0s and 1s.' };
  if (seedClean.length !== n) {
    return { error: `The register has ${n} boxes, so it needs exactly ${n} starting bits. You typed ${seedClean.length}.` };
  }
  // The last box is always tapped: without it the bit that leaves is forgotten and states can never be revisited.
  const all = [...new Set([...taps, n])].sort((a, b) => a - b);
  return { taps: all, seed: [...seedClean].map(Number) };
}

/** Follows the register from the seed until the seed comes back. */
function cycleFrom(seed: number[], taps: number[]): number[][] {
  const states = [seed];
  // With the last box tapped every state has exactly one state before it, so the seed must return.
  const limit = 2 ** seed.length;
  do states.push(clock(states[states.length - 1], taps));
  while (states.length <= limit && stateValue(states[states.length - 1]) !== stateValue(seed));
  return states;
}

/** Packs keystream bits into bytes, first bit out on the left. The stream repeats when it runs out. */
function packBytes(stream: number[], count: number): number[] {
  return Array.from({ length: count }, (_, i) => {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | stream[(8 * i + b) % stream.length];
    return byte;
  });
}

/**
 * Runs a register of `n` boxes with the given taps from `seedText` (a string
 * of n bits, box 1 first) until it repeats, then encrypts `message` with the
 * bits that came out.
 */
export function runLfsr(n: number, taps: number[], seedText: string, message: string): LfsrResult {
  const register = readRegister(n, taps, seedText);
  if ('error' in register) return { error: register.error };
  const problem = textProblem(message, 'a message', LFSR_MESSAGE_MAX);
  if (problem) return { error: problem };

  const { seed } = register;
  const allTaps = register.taps;
  const states = cycleFrom(seed, allTaps);
  const period = states.length - 1;
  const maxPeriod = 2 ** n - 1;
  const stream = states.slice(0, period).map((state) => state[n - 1]);
  const m = codesOf(message);
  const streamBytes = packBytes(stream, m.length);
  const cipher = m.map((byte, i) => byte ^ streamBytes[i]);
  const stuck = seed.every((bit) => bit === 0);

  const steps: LfsrStep[] = [];
  for (let t = 0; t < period; t++) {
    const state = states[t];
    const next = states[t + 1];
    const tapped = allTaps.map((tap) => state[tap - 1]);
    const feedback = next[0];
    const out = state[n - 1];
    const sum =
      allTaps.length === 1
        ? `Box ${n} is the only tap, so the new bit is a copy of it: ${feedback}.`
        : `The taps, boxes ${list(allTaps)}, hold ${list(tapped)}: ${tapped.join(' XOR ')} = ${feedback}.`;
    steps.push({
      kind: 'clock',
      clocks: t + 1,
      state,
      next,
      feedback,
      out,
      bytesDone: 0,
      line: 1,
      note: `Clock ${t + 1}. ${sum} The ${out} in box ${n} leaves as a keystream bit, every other bit moves one box right, and the new ${feedback} enters box 1. The register is now ${next.join('')}.`,
    });
  }

  const wasted = maxPeriod - period;
  steps.push({
    kind: 'period',
    clocks: period,
    state: seed,
    next: seed,
    bytesDone: 0,
    line: 2,
    note: stuck
      ? 'All zeros XOR to zero, so a register of zeros stays zeros for ever. Its keystream is all 0s and hides nothing. This is the one starting state that must be avoided.'
      : `After ${period} ${period === 1 ? 'clock' : 'clocks'} the register holds ${seed.join('')} again, so from here everything repeats. The period is ${period}. ${
          wasted === 0
            ? `That is the most ${n} boxes can give: 2^${n} − 1 = ${maxPeriod}, every state except all zeros.`
            : `The most ${n} boxes can give is 2^${n} − 1 = ${maxPeriod}, so these taps never reach ${wasted} of the states.`
        }`,
  });

  m.forEach((byte, i) => {
    const repeats = 8 * (i + 1) > period && 8 * i < period;
    const repeating = 8 * i >= period;
    steps.push({
      kind: 'byte',
      clocks: period,
      state: seed,
      next: seed,
      bytesDone: i + 1,
      line: 4,
      note: `"${glyph(byte)}" is ${bin8(byte)}. Keystream bits ${8 * i + 1} to ${8 * i + 8} are ${bin8(streamBytes[i])}. XOR gives ${bin8(cipher[i])}, which is ${hex2(cipher[i])} in hex.${
        repeats && !stuck ? ` The keystream ran out after bit ${period} and started again from its first bit.` : ''
      }${repeating && !stuck ? ' These are bits the keystream has already used once.' : ''}`,
    });
  });

  steps.push({
    kind: 'done',
    clocks: period,
    state: seed,
    next: seed,
    bytesDone: m.length,
    line: 5,
    note: `The ciphertext is ${cipher.map(hex2).join(' ')}. The receiver starts an identical register from ${seed.join('')}, gets the same keystream and XORs it away.`,
  });

  return {
    trace: { n, taps: allTaps, seed, states, stream, period, maxPeriod, isMax: period === maxPeriod, message: m, streamBytes, cipher, steps },
  };
}

/** The period every non-zero seed would give is the same only for the best taps, so this follows one seed. */
export function periodOf(n: number, taps: number[], seed: number[]): number {
  return cycleFrom(seed, [...new Set([...taps, n])].sort((a, b) => a - b)).length - 1;
}

/* ---------- Why a linear register alone is weak ---------- */

export interface LfsrAttack {
  n: number;
  /** True when the keystream came from the non-linear mix instead of the last box. */
  mixed: boolean;
  message: number[];
  cipher: number[];
  /** The keystream the sender really used, one byte for each character. */
  realStream: number[];
  /** The first eight keystream bits, which the attacker gets from one known character. */
  knownBits: number[];
  /** The starting state the attacker reads off those bits. */
  guessedSeed: number[];
  realSeed: number[];
  /** The keystream the attacker makes from the guessed state. */
  guessedStream: number[];
  /** The ciphertext with the attacker's keystream XORed away. */
  recovered: number[];
  seedFound: boolean;
  success: boolean;
}

export type LfsrAttackResult = { attack: LfsrAttack; error?: undefined } | { attack?: undefined; error: string };

/** The non-linear output used as the defence: box 1 AND box 2, XORed with the last box. */
export const mixedOutput = (state: number[]): number => (state[0] & state[1]) ^ state[state.length - 1];

/**
 * The known-plaintext attack. The attacker knows the taps, sees the
 * ciphertext and knows the first character of the message. With `mixed` off
 * the keystream comes straight from the last box, as in the register above.
 * With it on each output bit is a non-linear mix of three boxes.
 */
export function lfsrAttack(n: number, taps: number[], seedText: string, message: string, mixed: boolean): LfsrAttackResult {
  const register = readRegister(n, taps, seedText);
  if ('error' in register) return { error: register.error };
  const problem = textProblem(message, 'a message', LFSR_MESSAGE_MAX);
  if (problem) return { error: problem };
  const { seed } = register;
  const allTaps = register.taps;
  const m = codesOf(message);

  // The sender's keystream, clocked once for every bit that is needed.
  const bits: number[] = [];
  let state = seed;
  for (let t = 0; t < 8 * m.length; t++) {
    bits.push(mixed ? mixedOutput(state) : state[n - 1]);
    state = clock(state, allTaps);
  }
  const realStream = packBytes(bits, m.length);
  const cipher = m.map((byte, i) => byte ^ realStream[i]);

  // Known character XOR its ciphertext byte = eight keystream bits.
  const knownBits = bitsOf(cipher[0] ^ m[0]);
  // If the output is the last box, bit t of the keystream is the seed bit that started t boxes from the right.
  const guessedSeed = Array.from({ length: n }, (_, box) => knownBits[n - 1 - box]);
  const guessedBits: number[] = [];
  let guess = guessedSeed;
  for (let t = 0; t < 8 * m.length; t++) {
    guessedBits.push(guess[n - 1]);
    guess = clock(guess, allTaps);
  }
  const guessedStream = packBytes(guessedBits, m.length);
  const recovered = cipher.map((byte, i) => byte ^ guessedStream[i]);

  return {
    attack: {
      n,
      mixed,
      message: m,
      cipher,
      realStream,
      knownBits,
      guessedSeed,
      realSeed: seed,
      guessedStream,
      recovered,
      seedFound: guessedSeed.join('') === seed.join(''),
      success: recovered.every((byte, i) => byte === m[i]),
    },
  };
}

/**
 * What the attack achieved, in words. Against the non-linear mix the trick
 * usually fails, but on a tiny register it can still win by luck (a register
 * of zeros, or taps that only rotate the bits), so those cases are spelled out.
 */
export function attackNote(attack: LfsrAttack): string {
  const { n } = attack;
  const guessed = attack.guessedSeed.join('');
  const real = attack.realSeed.join('');
  const recovered = asText(attack.recovered);
  if (!attack.mixed) {
    return `The attacker XORs the known "${glyph(attack.message[0])}" with the first ciphertext byte and gets eight keystream bits. Each bit that leaves was sitting in the register at the start, so the first ${n} bits read backwards are the key: ${guessed}. Running the register from there gives the whole keystream, and the message "${recovered}".`;
  }
  if (!attack.success && attack.seedFound) {
    return `The first ${n} bits happen to read back as the real key, ${real}, but the output is no longer a bit of the register: a plain register run from ${real} gives the wrong keystream, and the message comes out as "${recovered}".`;
  }
  if (!attack.success) {
    return `The attacker reads ${guessed} off the first ${n} keystream bits, but the real key is ${real}. The output is no longer a bit of the register, so the trick gives the wrong state and the message comes out as "${recovered}".`;
  }
  if (attack.seedFound) {
    return `The trick still works here, by luck. With the starting bits ${real}, box 1 AND box 2 is 0 on every clock this message needs, so the mix gives out exactly the bits a plain register would and the attacker reads off the real key. Try other starting bits and the attack fails.`;
  }
  return `The attacker reads ${guessed}, which is not the key ${real}, yet with these taps it happens to make the same keystream for these ${attack.message.length} characters, so "${recovered}" still comes out. This register is too small and regular for the mix to hide much: try other taps or starting bits.`;
}
