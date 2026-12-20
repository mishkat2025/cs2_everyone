// Trace adapters of the encoding pack: each trace says the same as the page's own steps (the shared contract),
// its result is the generator's own answer, and the answers are checked against published vectors (RFC 4648,
// the CRC catalogue, the usual Luhn example) and against independent computations written here or done by
// Node's Buffer.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { MAX_BYTES, bytesToText, decodeTrace, encodeBytes, encodeTrace, type B64Result } from './base64';
import { runLuhn, runParity, type LuhnResult, type ParityResult } from './checks';
import { GENERATORS, bitsOfBytes, crcOf, generatorOf, runCrc, type CrcResult } from './crc';
import { runHamming, type HammingResult } from './hamming';
import { PICTURES, runStego, type StegoResult } from './stego';
import { base64Trace, crcTrace, hammingTrace, luhnTrace, parityTrace, stegoTrace } from './trace';

type Result<T> = { ok: true; trace: T } | { ok: false; error: string };
const must = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(result.error);
  return result.trace;
};
const refused = (result: { ok: boolean; error?: string }) => {
  expect(result.ok).toBe(false);
  expect((result as { error: string }).error.length).toBeGreaterThan(10);
};

/** Node's Buffer, reached without Node type definitions. */
const NodeBuffer = (globalThis as unknown as { Buffer: { from(value: string, encoding?: string): { toString(encoding: string): string } } }).Buffer;

// ---------------------------------------------------------------- Base64

describe('base64 trace', () => {
  it.each([
    ['default (encode "Many hands")', encodeTrace('Many hands')],
    ['encode with two = signs', encodeTrace('M')],
    ['decode Zm9vYmFy', decodeTrace('Zm9vYmFy')],
    ['decode bytes that are not text', decodeTrace('/+8=')],
  ] as [string, B64Result][])('keeps the contract: %s', (_, result) => {
    const run = must(result);
    expectTraceContract(base64Trace(run), 'base64', run.steps);
  });

  // RFC 4648, section 10.
  const RFC: [string, string][] = [
    ['', ''],
    ['f', 'Zg=='],
    ['fo', 'Zm8='],
    ['foo', 'Zm9v'],
    ['foob', 'Zm9vYg=='],
    ['fooba', 'Zm9vYmE='],
    ['foobar', 'Zm9vYmFy'],
  ];

  it('matches the RFC 4648 section 10 vectors, confirmed with Node Buffer', () => {
    for (const [plain, vector] of RFC) {
      expect(NodeBuffer.from(plain).toString('base64'), plain).toBe(vector);
      expect(encodeBytes([...new TextEncoder().encode(plain)]), plain).toBe(vector);
      if (plain === '') continue; // The stepped page asks for some text instead; see the input test below.
      const encoded = must(encodeTrace(plain));
      expect(encoded.text).toBe(vector);
      expect(base64Trace(encoded).result.summary).toContain(vector);
      const decoded = must(decodeTrace(vector));
      expect(bytesToText(decoded.bytes)).toBe(plain);
      expect(base64Trace(decoded).result.summary).toContain(`"${plain}"`);
    }
  });

  it('the page default and a multi-byte text match Node Buffer', () => {
    for (const text of ['Many hands', 'café €5']) expect(must(encodeTrace(text)).text).toBe(NodeBuffer.from(text, 'utf8').toString('base64'));
  });

  it("the result is the generator's own answer", () => {
    const encoded = must(encodeTrace('Many hands'));
    const trace = base64Trace(encoded);
    expect(trace.steps.at(-1)!.change.kind).toBe('done');
    expect(trace.result.summary).toContain(encoded.text);
    expect(trace.result.stats).toEqual({ characters: encoded.text.length });

    const decoded = must(decodeTrace('/+8='));
    const back = base64Trace(decoded);
    expect(back.steps.at(-1)!.change.kind).toBe('done');
    expect(back.result.stats).toEqual({ bytes: decoded.bytes.length });
    expect(back.result.summary).toContain('not readable text');
  });

  it('empty and invalid input give a message and no steps', () => {
    refused(encodeTrace(''));
    refused(encodeTrace('x'.repeat(MAX_BYTES + 1)));
    refused(decodeTrace(''));
    refused(decodeTrace('   '));
    refused(decodeTrace('Zm9v!'));
    refused(decodeTrace('Zm9'));
    refused(decodeTrace('Zm=v'));
    refused(decodeTrace('Zm9v_w=='));
  });
});

// ---------------------------------------------------------------- Steganography

/** An independent reader: the lowest bit of each value, eight at a time, a length byte first. */
function extract(values: number[]): string {
  const byteAt = (start: number) => values.slice(start, start + 8).reduce((byte, value) => byte * 2 + (value % 2), 0);
  const length = byteAt(0);
  return Array.from({ length }, (_, k) => String.fromCharCode(byteAt(8 * (k + 1)))).join('');
}

describe('steganography trace', () => {
  it.each([
    ['default (Hi Bob, sunset)', runStego('Hi Bob', 'sunset')],
    ['Meet at 9 in the noisy photo', runStego('Meet at 9', 'noisy')],
    ['one letter on the checkerboard', runStego('A', 'checker')],
  ] as [string, StegoResult][])('keeps the contract: %s', (_, result) => {
    const run = must(result);
    expectTraceContract(stegoTrace(run), 'steganography', run.steps);
  });

  it('extracting gives the message back, and only the lowest bits change', () => {
    for (const { id } of PICTURES) {
      for (const message of ['Hi Bob', 'A', 'Meet at 9', '~!0 Zz?{}']) {
        const run = must(runStego(message, id));
        expect(run.recovered, `${message} in ${id}`).toBe(message);
        expect(extract(run.stego), `${message} in ${id}`).toBe(message);
        let changed = 0;
        run.cover.forEach((before, i) => {
          const after = run.stego[i];
          // Bits 1 to 7 are the same; only bit 0 may differ.
          expect(before >> 1, `value ${i}`).toBe(after >> 1);
          if (i >= run.bits.length) expect(after, `value ${i}`).toBe(before);
          if (after !== before) changed++;
        });
        expect(run.changed).toBe(changed);
      }
    }
  });

  it("the result is the generator's own answer", () => {
    const run = must(runStego('Hi Bob', 'sunset'));
    const trace = stegoTrace(run);
    expect(trace.steps.at(-1)!.change.kind).toBe('done');
    expect(trace.result.summary).toContain(`"${run.recovered}" back`);
    expect(trace.result.stats).toEqual({ bitsHidden: run.bits.length, valuesChanged: run.changed, bytesRead: run.bytes.length });
  });

  it('empty and invalid input give a message and no steps', () => {
    refused(runStego('', 'sunset'));
    refused(runStego('café', 'sunset'));
    refused(runStego('tab\there', 'sunset'));
    refused(runStego('eleven char', 'sunset'));
  });
});

// ---------------------------------------------------------------- Parity

describe('check-digits trace: parity', () => {
  it.each([
    ['default (K, even, bit 3 flipped)', runParity('K', 'even', [2])],
    ['nothing flipped', runParity('K', 'even', [])],
    ['two flips missed', runParity('K', 'even', [1, 6])],
    ['odd parity on 00000000', runParity('00000000', 'odd', [])],
  ] as [string, ParityResult][])('keeps the contract: %s', (_, result) => {
    const run = must(result);
    expectTraceContract(parityTrace(run), 'check-digits', run.steps);
  });

  it('the parity bit and the verdict agree with an independent count, for every byte', () => {
    const flipSets = [[], [0], [8], [1, 6], [0, 3, 5], [0, 1, 2, 3]];
    for (let value = 0; value < 256; value++) {
      const bits = value.toString(2).padStart(8, '0');
      const ones = [...bits].filter((bit) => bit === '1').length;
      for (const kind of ['even', 'odd'] as const) {
        for (const flips of flipSets) {
          const run = must(runParity(bits, kind, flips));
          // Even parity: the parity bit makes the total of 1s even. Odd parity: odd.
          expect(run.parity).toBe(kind === 'even' ? ones % 2 : (ones + 1) % 2);
          expect(run.detected).toBe(flips.length % 2 === 1);
        }
      }
    }
  });

  it("the result is the generator's own answer", () => {
    for (const flips of [[], [2], [1, 6]]) {
      const run = must(runParity('K', 'even', flips));
      const trace = parityTrace(run);
      expect(trace.steps.at(-1)!.change.kind).toBe('verdict');
      expect(trace.result.summary).toContain(run.received.join(''));
      expect(trace.result.summary.includes('refuses')).toBe(run.detected);
      expect(trace.result.stats).toEqual({ bitsRead: 17 });
    }
  });

  it('empty and invalid input give a message and no steps', () => {
    for (const bad of ['', 'KK', '0101', '0101010101', 'é']) refused(runParity(bad, 'even', []));
  });
});

// ---------------------------------------------------------------- Luhn

/** An independent Luhn check: from the right, double every second digit and add the digits of each product. */
function luhnSumOf(number: string): number {
  return [...number]
    .reverse()
    .map(Number)
    .reduce((sum, digit, i) => {
      const product = i % 2 === 1 ? digit * 2 : digit;
      return sum + Math.floor(product / 10) + (product % 10);
    }, 0);
}

const TEST_NUMBER = '4539 1488 0343 6467';
/** What the page sends to runLuhn for its default: digit 6 mistyped as 7. */
const arrivedWith = (number: string, position: number, digit: number) => {
  const digits = [...number.replace(/\s/g, '')].map(Number);
  digits[position] = digit;
  return digits;
};

describe('check-digits trace: Luhn', () => {
  it.each([
    ['default (one digit wrong)', runLuhn(TEST_NUMBER, arrivedWith(TEST_NUMBER, 5, 7))],
    ['typed correctly', runLuhn(TEST_NUMBER)],
    ['a number that fails', runLuhn('4539 1488 0343 6468')],
  ] as [string, LuhnResult][])('keeps the contract: %s', (_, result) => {
    const run = must(result);
    expectTraceContract(luhnTrace(run), 'check-digits', run.steps);
  });

  it('79927398713 is valid, as is the test number, and every sum matches an independent Luhn', () => {
    const known = must(runLuhn('79927398713'));
    expect(luhnSumOf('79927398713') % 10).toBe(0);
    expect(known.valid).toBe(true);
    expect(known.sum).toBe(luhnSumOf('79927398713'));
    expect(must(runLuhn(TEST_NUMBER)).valid).toBe(true);
    for (const number of ['79927398710', '79927398713', '4539148803436467', '4539148803436468', '12345678', '1234560901234566', '0000000000000000']) {
      const run = must(runLuhn(number));
      expect(run.sum, number).toBe(luhnSumOf(number));
      expect(run.valid, number).toBe(luhnSumOf(number) % 10 === 0);
    }
  });

  it("the result is the generator's own answer", () => {
    const run = must(runLuhn(TEST_NUMBER, arrivedWith(TEST_NUMBER, 5, 7)));
    const trace = luhnTrace(run);
    expect(trace.steps.at(-1)!.change.kind).toBe('verdict');
    expect(trace.result.summary).toContain(`is ${run.sum}, so it ${run.valid ? 'passes' : 'fails'}`);
    expect(trace.result.stats).toEqual({ digitsDone: 16, sum: run.sum });
  });

  it('empty and invalid input give a message and no steps', () => {
    for (const bad of ['', '   ', '4539 1488 0343 646x', '1234567', '12345678901234567']) refused(runLuhn(bad));
  });
});

// ---------------------------------------------------------------- CRC

/**
 * An independent CRC, done the way hardware does it: a shift register of r bits, starting at zero, that takes
 * one message bit at a time and XORs in the generator (without its top bit) whenever a 1 falls out of the top.
 */
function shiftRegisterCrc(message: number[], generator: number[]): number[] {
  const r = generator.length - 1;
  const low = generator.slice(1);
  let register = new Array<number>(r).fill(0);
  for (const bit of message) {
    const out = register[0] ^ bit;
    register = [...register.slice(1), 0];
    if (out) register = register.map((b, i) => b ^ low[i]);
  }
  return register;
}

const TEXTBOOK = '11010011101100';
const bitsOf = (text: string) => [...text].map(Number);

describe('crc trace', () => {
  it.each([
    ['default (textbook, CRC-3, bit 7 flipped)', runCrc(TEXTBOOK, 'crc3', [6])],
    ['nothing flipped', runCrc(TEXTBOOK, 'crc3', [])],
    ['flips shaped like the generator', runCrc(TEXTBOOK, 'crc3', [0, 2, 3])],
    ['CRC-8 burst', runCrc('1100101011110000', 'crc8', [4, 5, 7, 8, 10, 11])],
  ] as [string, CrcResult][])('keeps the contract: %s', (_, result) => {
    const run = must(result);
    expectTraceContract(crcTrace(run), 'crc', run.steps);
  });

  it('the page default matches an independent shift-register CRC (the textbook remainder 100)', () => {
    const run = must(runCrc(TEXTBOOK, 'crc3', []));
    expect(shiftRegisterCrc(bitsOf(TEXTBOOK), [1, 0, 1, 1]).join('')).toBe('100');
    expect(run.check.join('')).toBe('100');
  });

  it('every generator agrees with the shift register on several messages', () => {
    for (const generator of GENERATORS) {
      for (const message of [TEXTBOOK, '1', '1000000000000000', '1100101011110000', '1011001110001111', '0000']) {
        const run = must(runCrc(message, generator.id, []));
        expect(run.check, `${generator.name} on ${message}`).toEqual(shiftRegisterCrc(bitsOf(message), generator.bits));
      }
    }
  });

  it('CRC-8 of "123456789" is F4, the CRC catalogue check value for CRC-8/SMBUS', () => {
    const bits = bitsOfBytes(new TextEncoder().encode('123456789'));
    const g = generatorOf('crc8').bits;
    const hex = (b: number[]) => parseInt(b.join(''), 2).toString(16).toUpperCase();
    expect(hex(shiftRegisterCrc(bits, g))).toBe('F4');
    expect(hex(crcOf(bits, g))).toBe('F4');
  });

  it("the result is the generator's own answer", () => {
    for (const flips of [[], [6], [0, 2, 3]]) {
      const run = must(runCrc(TEXTBOOK, 'crc3', flips));
      const trace = crcTrace(run);
      expect(trace.steps.at(-1)!.change.kind).toBe('verdict');
      expect(trace.result.summary).toContain(`check value is ${run.check.join('')}`);
      expect(trace.result.summary).toContain(`remainder is ${run.syndrome.join('')}`);
      expect(run.detected).toBe(run.syndrome.includes(1));
      expect(trace.result.stats.xors).toBe(run.steps.filter((step) => step.kind === 'xor').length);
    }
  });

  it('empty and invalid input give a message and no steps', () => {
    for (const bad of ['', '  ', '10201', '1'.repeat(17)]) refused(runCrc(bad, 'crc3', []));
  });
});

// ---------------------------------------------------------------- Hamming code

/** An independent Hamming(7,4) encoder: d1 to d4 at positions 3, 5, 6, 7, and p1, p2, p4 from the usual sums. */
function hamming74([d1, d2, d3, d4]: number[]): number[] {
  return [d1 ^ d2 ^ d4, d1 ^ d3 ^ d4, d1, d2 ^ d3 ^ d4, d2, d3, d4];
}
const dataOf = (v: number) => [(v >> 3) & 1, (v >> 2) & 1, (v >> 1) & 1, v & 1];

describe('hamming-code trace', () => {
  it.each([
    ['default (1011, position 5 flipped)', runHamming('1011', [5], false)],
    ['two flips fool (7,4)', runHamming('1011', [3, 6], false)],
    ['two flips caught by (8,4)', runHamming('1011', [3, 6], true)],
    ['only p0 flipped, (8,4)', runHamming('1100', [0], true)],
  ] as [string, HammingResult][])('keeps the contract: %s', (_, result) => {
    const run = must(result);
    expectTraceContract(hammingTrace(run), 'hamming-code', run.steps);
  });

  it('the code words match an independent encoder for all 16 data words', () => {
    for (let v = 0; v < 16; v++) {
      const run = must(runHamming(dataOf(v).join(''), [], false));
      expect(run.sent.slice(1), dataOf(v).join('')).toEqual(hamming74(dataOf(v)));
      expect(run.outcome).toBe('clean');
    }
  });

  it('every single-bit error is corrected, for all 16 data words, in both forms', () => {
    for (let v = 0; v < 16; v++) {
      const data = dataOf(v);
      for (const extended of [false, true]) {
        for (let position = extended ? 0 : 1; position <= 7; position++) {
          const run = must(runHamming(data.join(''), [position], extended));
          const label = `${data.join('')}, position ${position}, ${extended ? '(8,4)' : '(7,4)'}`;
          expect(run.outcome, label).toBe('corrected');
          expect(run.fixed, label).toBe(position);
          expect(run.decoded, label).toEqual(data);
          expect(run.corrected, label).toEqual(run.sent);
          // Independently: the circles that fail name the position in binary.
          if (position > 0) {
            const word = hamming74(data);
            word[position - 1] ^= 1;
            const at = (p: number) => word[p - 1];
            const s1 = at(1) ^ at(3) ^ at(5) ^ at(7);
            const s2 = at(2) ^ at(3) ^ at(6) ^ at(7);
            const s4 = at(4) ^ at(5) ^ at(6) ^ at(7);
            expect(s1 + 2 * s2 + 4 * s4, label).toBe(position);
          }
        }
      }
    }
  });

  it("the result is the generator's own answer", () => {
    const fixed = must(runHamming('1011', [5], false));
    const trace = hammingTrace(fixed);
    expect(trace.steps.at(-1)!.change.kind).toBe('verdict');
    expect(trace.result.summary).toContain(`read as ${fixed.decoded.join('')}`);
    expect(trace.result.stats).toEqual({ circlesChecked: 3 });

    const double = hammingTrace(must(runHamming('1011', [3, 6], true)));
    expect(double.result.summary).toContain('asked for the word again');
    const fooled = must(runHamming('1011', [3, 6], false));
    expect(fooled.outcome).toBe('miscorrected');
    expect(hammingTrace(fooled).result.summary).toContain(`flipped position ${fooled.fixed}`);
  });

  it('the (8,4) extra bit p0 makes all eight bits even, checked independently for all 16 data words', () => {
    for (let v = 0; v < 16; v++) {
      const word = hamming74(dataOf(v));
      const p0 = word.reduce((a, b) => a ^ b, 0);
      expect(must(runHamming(dataOf(v).join(''), [], true)).sent, dataOf(v).join('')).toEqual([p0, ...word]);
    }
  });

  it('when only p0 flips, the result says p0 was found by the whole-word count, not named by the syndrome', () => {
    const run = must(runHamming('1100', [0], true));
    expect(run.outcome).toBe('corrected');
    expect(run.syndrome).toBe(0);
    const summary = hammingTrace(run).result.summary;
    expect(summary).toContain('p0 itself had flipped');
    expect(summary).not.toContain('syndrome 0 named');
  });

  it('empty and invalid input give a message and no steps', () => {
    for (const bad of ['', '  ', '101', '10110', '10a1']) refused(runHamming(bad, [], false));
  });
});
