// Tests for the encoding pack: the logic against published vectors (RFC 4648,
// the CRC catalogue, textbook examples) and answers worked out independently
// with Python, and every page drawn once.

import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { base64 as libBase64 } from '../../lib/hash';
import { ALPHABET, MAX_BYTES, bytesToText, decodeTrace, encodeBytes, encodeTrace } from './base64';
import { checkDigit, luhnErrorMap, luhnValid, parseDigits, runLuhn, runParity } from './checks';
import { CheckDigitsPage } from './CheckDigitsPage';
import { bitsOfBytes, coverage, crcOf, generatorOf, remainderOf, runCrc } from './crc';
import { encode as hammingEncode, minimumDistance, runHamming, syndromeOf } from './hamming';
import { Ribbon } from './Base64Page';
import { LuhnTable, ParityWire } from './CheckDigitsPage';
import { Division } from './CrcPage';
import { PositionRow, Venn, viewOf } from './HammingPage';
import { ReadLens, WriteLens } from './StegoPage';
import { topics } from './index';
import { MAX_MESSAGE, VALUES, hide, makePicture, reveal, runStego } from './stego';

const page = (id: string) => topics.find((topic) => topic.id === id)!;
const draws = (id: string) => {
  const html = renderToString(page(id).render());
  expect(html.length).toBeGreaterThan(200);
};

describe('base64', () => {
  // RFC 4648, section 10.
  const RFC: [string, string][] = [
    ['f', 'Zg=='],
    ['fo', 'Zm8='],
    ['foo', 'Zm9v'],
    ['foob', 'Zm9vYg=='],
    ['fooba', 'Zm9vYmE='],
    ['foobar', 'Zm9vYmFy'],
  ];

  it('encodes the RFC 4648 test vectors', () => {
    expect(encodeBytes([])).toBe('');
    for (const [plain, encoded] of RFC) {
      const result = encodeTrace(plain);
      expect(result.ok && result.trace.text).toBe(encoded);
    }
  });

  it('decodes the RFC 4648 test vectors', () => {
    for (const [plain, encoded] of RFC) {
      const result = decodeTrace(encoded);
      expect(result.ok && bytesToText(result.trace.bytes)).toBe(plain);
    }
  });

  it('agrees with the shared helper on every byte value', () => {
    const all = Array.from({ length: 256 }, (_, i) => i);
    expect(encodeBytes(all)).toBe(libBase64(new Uint8Array(all)));
    expect(encodeBytes([0xfb, 0xff])).toBe('+/8=');
  });

  it('records one step for each thing the picture shows', () => {
    const result = encodeTrace('Ma');
    if (!result.ok) throw new Error(result.error);
    // take, fill, three lookups, the = sign, done.
    expect(result.trace.steps.map((step) => step.kind)).toEqual(['take', 'fill', 'lookup', 'lookup', 'lookup', 'equals', 'done']);
    expect(result.trace.steps[2].note).toContain('010011');
    expect(result.trace.steps[2].note).toContain(`"T"`);
    expect(result.trace.steps.at(-1)!.produced).toBe(4);
  });

  it('counts bytes, not letters, for text outside ASCII', () => {
    const result = encodeTrace('é€');
    // é is C3 A9 and € is E2 82 AC in UTF-8.
    expect(result.ok && result.trace.bytes).toEqual([0xc3, 0xa9, 0xe2, 0x82, 0xac]);
    expect(result.ok && result.trace.text).toBe('w6nigqw=');
  });

  it('notices filler bits that are not zero when decoding', () => {
    // TWE= is the proper spelling of "Ma"; TWF= has a 1 in the two bits that are thrown away.
    const proper = decodeTrace('TWE=');
    const sloppy = decodeTrace('TWF=');
    if (!proper.ok || !sloppy.ok) throw new Error('should decode');
    expect(bytesToText(sloppy.trace.bytes)).toBe('Ma');
    expect(proper.trace.steps.find((s) => s.kind === 'drop')!.note).not.toContain('strict decoder');
    expect(sloppy.trace.steps.find((s) => s.kind === 'drop')!.note).toContain('(01)');
    expect(sloppy.trace.steps.find((s) => s.kind === 'drop')!.note).toContain('strict decoder');
  });

  it('explains bad input instead of throwing', () => {
    expect(encodeTrace('').ok).toBe(false);
    expect(encodeTrace('x'.repeat(MAX_BYTES + 1)).ok).toBe(false);
    expect(decodeTrace('').ok).toBe(false);
    expect(decodeTrace('TWF').ok).toBe(false); // not a multiple of four
    expect(decodeTrace('TW=u').ok).toBe(false); // = in the middle
    expect(decodeTrace('T===').ok).toBe(false); // too many =
    expect(decodeTrace('TW_u').ok).toBe(false); // web-safe alphabet
    expect(decodeTrace('TW!u').ok).toBe(false);
    expect(ALPHABET).toHaveLength(64);
  });

  it('draws the page', () => draws('base64'));
});

describe('steganography', () => {
  it('makes the same picture every time, with every value a byte', () => {
    for (const id of ['sunset', 'noisy', 'checker'] as const) {
      const picture = makePicture(id);
      expect(picture).toHaveLength(VALUES);
      expect(picture.every((value) => Number.isInteger(value) && value >= 0 && value <= 255)).toBe(true);
      expect(makePicture(id)).toEqual(picture);
    }
    // The top left pixel of the sunset is the first sky colour.
    expect(makePicture('sunset').slice(0, 3)).toEqual([40, 44, 92]);
  });

  it('hides the bits Python gives for the same message', () => {
    const result = runStego('Hi Bob', 'sunset');
    if (!result.ok) throw new Error(result.error);
    // ''.join(f'{b:08b}' for b in bytes([6]) + b'Hi Bob')
    expect(result.trace.bits.join('')).toBe('00000110010010000110100100100000010000100110111101100010');
    // The first 56 values of the sunset are the flat sky colour 40 44 92, all even, so each 1 bit changes a value.
    expect(result.trace.changed).toBe(20);
    expect(result.trace.stego.slice(0, 8)).toEqual([40, 44, 92, 40, 44, 93, 41, 44]);
  });

  it('changes only the lowest bit, and only where the message is', () => {
    for (const id of ['sunset', 'noisy', 'checker'] as const) {
      const cover = makePicture(id);
      const stego = hide(cover, 'Meet at 9');
      stego.forEach((value, i) => {
        expect(value >> 1).toBe(cover[i] >> 1);
        if (i >= 80) expect(value).toBe(cover[i]);
      });
      expect(reveal(stego)).toBe('Meet at 9');
    }
  });

  it('reads back what it wrote, one step for each bit and each letter', () => {
    const result = runStego('Hi Bob', 'noisy');
    if (!result.ok) throw new Error(result.error);
    expect(result.trace.recovered).toBe('Hi Bob');
    const kinds = result.trace.steps.map((step) => step.kind);
    expect(kinds.filter((kind) => kind === 'write')).toHaveLength(56);
    expect(kinds.filter((kind) => kind === 'read')).toHaveLength(6);
    expect(kinds.at(-1)).toBe('done');
    expect(result.trace.steps.at(-2)!.note).toContain('"b"');
    // Nothing is written on the first step, so no colour value is marked as being worked on.
    expect(result.trace.steps[0]).toMatchObject({ kind: 'prepare', at: -1 });
    // Each write step points at the value it writes, in order.
    result.trace.steps.filter((step) => step.kind === 'write').forEach((step, i) => expect(step.at).toBe(i));
  });

  it('explains bad input instead of throwing', () => {
    expect(runStego('', 'sunset').ok).toBe(false);
    expect(runStego('x'.repeat(MAX_MESSAGE + 1), 'sunset').ok).toBe(false);
    expect(runStego('café', 'sunset').ok).toBe(false);
  });

  it('draws the page', () => draws('steganography'));
});

describe('parity and check digits', () => {
  const digits = (text: string) => [...text.replace(/\s/g, '')].map(Number);

  it('adds the right parity bit and catches odd numbers of flips', () => {
    // K is 75 = 01001011, four 1s.
    const clean = runParity('K', 'even', []);
    if (!clean.ok) throw new Error(clean.error);
    expect(clean.trace.data.join('')).toBe('01001011');
    expect(clean.trace.parity).toBe(0);
    expect(clean.trace.detected).toBe(false);
    const odd = runParity('K', 'odd', []);
    expect(odd.ok && odd.trace.parity).toBe(1);
    for (let count = 1; count <= 9; count++) {
      const flips = Array.from({ length: count }, (_, i) => i);
      const result = runParity('K', 'even', flips);
      expect(result.ok && result.trace.detected).toBe(count % 2 === 1);
    }
    // count 8 data bits, append, transit, check 9 bits, verdict.
    expect(clean.trace.steps).toHaveLength(20);
    expect(runParity('10110001', 'even', []).ok && runParity('10110001', 'even', []).ok).toBe(true);
  });

  it('agrees with published Luhn examples', () => {
    expect(luhnValid(digits('4539 1488 0343 6467'))).toBe(true);
    // The worked example on Wikipedia: 7992739871 has check digit 3.
    expect(checkDigit(digits('7992739871'))).toBe(3);
    expect(luhnValid(digits('79927398713'))).toBe(true);
    expect(luhnValid(digits('79927398710'))).toBe(false);
    expect(luhnValid(digits('4539 1488 0343 6468'))).toBe(false);
  });

  it('records the doubling and summing digit by digit', () => {
    const result = runLuhn('4539 1488 0343 6467');
    if (!result.ok) throw new Error(result.error);
    expect(result.trace.sum).toBe(80);
    expect(result.trace.steps).toHaveLength(17);
    // The second digit from the right is 6: doubled to 12, less 9 is 3.
    expect(result.trace.steps[1].note).toContain('6 × 2 = 12');
    expect(result.trace.columns[14]).toMatchObject({ digit: 6, doubled: true, product: 12, add: 3 });
    expect(result.trace.steps.at(-1)!.note).toContain('passes');
  });

  it('catches every single wrong digit and misses only 09 swaps', () => {
    const map = luhnErrorMap(digits('1234 5609 0123 4566'));
    expect(map.singles.every((count) => count === 9)).toBe(true);
    expect(map.swaps[6]).toBe('missed');
    expect(map.swaps[7]).toBe('missed');
    expect(map.swaps.filter((fate) => fate === 'missed')).toHaveLength(2);
    const swapped = runLuhn('1234 5609 0123 4566', digits('1234 5690 0123 4566'));
    expect(swapped.ok && swapped.trace.valid).toBe(true);
    expect(swapped.ok && swapped.trace.changed).toEqual([6, 7]);
    const typo = runLuhn('4539 1488 0343 6467', digits('4539 1788 0343 6467'));
    expect(typo.ok && typo.trace.valid).toBe(false);
  });

  it('explains bad input instead of throwing', () => {
    expect(runParity('', 'even', []).ok).toBe(false);
    expect(runParity('0101', 'even', []).ok).toBe(false);
    expect(runParity('KK', 'even', []).ok).toBe(false);
    expect(runLuhn('').ok).toBe(false);
    expect(runLuhn('1234 abcd').ok).toBe(false);
    expect(runLuhn('1'.repeat(30)).ok).toBe(false);
    expect('error' in (parseDigits('123') as object)).toBe(true);
  });

  it('draws the page, with either check showing', () => {
    draws('check-digits');
    const html = renderToString(<CheckDigitsPage start="luhn" />);
    expect(html).toContain('Every mistake, tried at once');
  });
});

describe('cyclic redundancy check', () => {
  const bits = (text: string) => [...text].map(Number);
  const g = (id: 'crc3' | 'crc4' | 'crc8') => generatorOf(id).bits;

  it('matches the textbook example and answers worked out with Python integers', () => {
    // 11010011101100 divided by 1011 leaves 100 (the worked example on Wikipedia).
    expect(crcOf(bits('11010011101100'), g('crc3')).join('')).toBe('100');
    expect(crcOf(bits('1011001110001111'), g('crc4')).join('')).toBe('1011');
    expect(crcOf(bits('1100101011110000'), g('crc8')).join('')).toBe('10110001');
    expect(crcOf(bits('0110'), g('crc3')).join('')).toBe('001');
  });

  it('gives the published CRC-8/SMBUS check value F4 for "123456789"', () => {
    const value = crcOf(bitsOfBytes(new TextEncoder().encode('123456789')), g('crc8'));
    expect(parseInt(value.join(''), 2)).toBe(0xf4);
  });

  it('records the division step by step and the receiver finds nothing left', () => {
    const result = runCrc('11010011101100', 'crc3', []);
    if (!result.ok) throw new Error(result.error);
    const { trace } = result;
    expect(trace.codeword.join('')).toBe('11010011101100100');
    expect(trace.syndrome.join('')).toBe('000');
    expect(trace.detected).toBe(false);
    // start, 14 places, remainder, append, transit, 14 places, verdict.
    expect(trace.steps).toHaveLength(33);
    const firstXor = trace.steps.find((step) => step.kind === 'xor')!;
    expect(firstXor.note).toContain('1101 XOR 1011 = 0110');
    expect(trace.steps.filter((step) => step.kind === 'skip').length).toBeGreaterThan(0);
  });

  it('catches single flips and short bursts, and misses patterns the generator divides', () => {
    for (const id of ['crc3', 'crc4', 'crc8'] as const) {
      const message = '1011001110001111';
      const length = message.length + g(id).length - 1;
      for (let i = 0; i < length; i++) {
        const result = runCrc(message, id, [i]);
        expect(result.ok && result.trace.detected).toBe(true);
      }
      const counts = coverage(length, g(id));
      expect(counts.singles[0]).toBe(counts.singles[1]);
      expect(counts.shortBursts[0]).toBe(counts.shortBursts[1]);
    }
    const shaped = runCrc('11010011101100', 'crc3', [0, 2, 3]);
    expect(shaped.ok && shaped.trace.detected).toBe(false);
    expect(shaped.ok && shaped.trace.damaged).toBe(true);
    // x^4 + x + 1 divides x^15 + 1, so two flips 15 apart slip through.
    const apart = runCrc('1011001110001111', 'crc4', [1, 16]);
    expect(apart.ok && apart.trace.detected).toBe(false);
    expect(remainderOf(bits('1000000000000001'), g('crc4')).join('')).toBe('0000');
    // CRC-8 has an even number of 1s, so every burst of 9 bits is caught but one in 128.
    const c8 = coverage(24, g('crc8'));
    expect(c8.nextBursts[1] - c8.nextBursts[0]).toBe(16);
  });

  it('explains bad input instead of throwing', () => {
    expect(runCrc('', 'crc3', []).ok).toBe(false);
    expect(runCrc('10201', 'crc3', []).ok).toBe(false);
    expect(runCrc('1'.repeat(17), 'crc3', []).ok).toBe(false);
    expect(runCrc('1011', 'crc8', [99, -1, 2.5]).ok).toBe(true);
  });

  it('draws the page', () => draws('crc'));
});

describe('hamming code', () => {
  it('encodes 1011 as 0110011, the textbook example', () => {
    expect(hammingEncode([1, 0, 1, 1]).slice(1).join('')).toBe('0110011');
    // With the overall parity bit in front: 0110011 has four 1s, so p0 is 0.
    expect(hammingEncode([1, 0, 1, 1]).join('')).toBe('00110011');
    expect(hammingEncode([0, 0, 0, 0]).join('')).toBe('00000000');
    expect(hammingEncode([1, 1, 1, 1]).join('')).toBe('11111111');
  });

  it('names and fixes every single flip of every data word', () => {
    for (let v = 0; v < 16; v++) {
      const data = v.toString(2).padStart(4, '0');
      for (let pos = 1; pos <= 7; pos++) {
        const result = runHamming(data, [pos], false);
        if (!result.ok) throw new Error(result.error);
        expect(result.trace.syndrome).toBe(pos);
        expect(result.trace.outcome).toBe('corrected');
        expect(result.trace.decoded.join('')).toBe(data);
      }
      const word = hammingEncode([...data].map(Number));
      expect(syndromeOf(word)).toBe(0);
    }
  });

  it('is fooled by two flips, and the (8,4) form catches them', () => {
    const fooled = runHamming('1011', [3, 6], false);
    if (!fooled.ok) throw new Error(fooled.error);
    // 3 XOR 6 = 5, so the decoder flips an innocent bit.
    expect(fooled.trace.syndrome).toBe(5);
    expect(fooled.trace.outcome).toBe('miscorrected');
    expect(fooled.trace.decoded.join('')).not.toBe('1011');
    for (let a = 0; a <= 7; a++)
      for (let b = a + 1; b <= 7; b++) {
        const result = runHamming('0110', [a, b], true);
        expect(result.ok && result.trace.outcome).toBe('double');
      }
    const p0 = runHamming('1100', [0], true);
    expect(p0.ok && p0.trace.outcome).toBe('corrected');
    expect(p0.ok && p0.trace.fixed).toBe(0);
    expect(minimumDistance(false)).toBe(3);
    expect(minimumDistance(true)).toBe(4);
  });

  it('says only true things about three or four flips', () => {
    // Three flips in (7,4): 1 XOR 2 XOR 4 = 7, an innocent bit. (8,4) would not have saved it, so the note must not say so.
    const three = runHamming('1011', [1, 2, 4], false);
    if (!three.ok) throw new Error(three.error);
    expect(three.trace.outcome).toBe('miscorrected');
    expect(three.trace.steps.at(-1)!.note).not.toContain('(8,4) would have caught');
    // Four flips in (8,4) look like a double error: the note must count four. Here 1 XOR 2 XOR 3 XOR 5 = 5,
    // one of the flipped bits, so the plain decoder would have undone one flip and left the other three.
    const four = runHamming('1011', [1, 2, 3, 5], true);
    if (!four.ok) throw new Error(four.error);
    expect(four.trace.outcome).toBe('double');
    expect(four.trace.steps.at(-1)!.note).toContain('4 flips');
    expect(four.trace.steps.at(-1)!.note).toContain('left 3 wrong bits');
    // Every double error: the note's claim about the plain (7,4) decoder matches what that decoder really does.
    for (let a = 0; a <= 7; a++)
      for (let b = a + 1; b <= 7; b++) {
        const result = runHamming('0110', [a, b], true);
        if (!result.ok) throw new Error(result.error);
        const plain = [...result.trace.received];
        plain[result.trace.syndrome] ^= 1;
        const plainRight = [1, 2, 3, 4, 5, 6, 7].every((i) => plain[i] === result.trace.sent[i]);
        expect(result.trace.steps.at(-1)!.note.includes('correctly')).toBe(plainRight);
      }
    // p0 and one other: the plain decoder would have been right, and the note says so.
    const withP0 = runHamming('1011', [0, 6], true);
    expect(withP0.ok && withP0.trace.steps.at(-1)!.note).toContain('correctly');
    // The notes name the circles the way the picture labels them.
    expect(runHamming('1011', [5], false).ok && runHamming('1011', [5], false)).toMatchObject({ trace: { steps: expect.arrayContaining([expect.objectContaining({ note: expect.stringContaining('The p4 circle') })]) } });
  });

  it('records one step for each thing the picture shows', () => {
    const result = runHamming('1011', [5], false);
    if (!result.ok) throw new Error(result.error);
    expect(result.trace.steps.map((step) => step.kind)).toEqual([
      'place', 'parity', 'parity', 'parity', 'transit', 'check', 'check', 'check', 'syndrome', 'correct', 'verdict',
    ]);
    expect(result.trace.steps[8].note).toContain('101');
    const extended = runHamming('1011', [5], true);
    expect(extended.ok && extended.trace.steps).toHaveLength(13);
  });

  it('explains bad input instead of throwing', () => {
    expect(runHamming('', [], false).ok).toBe(false);
    expect(runHamming('101', [], false).ok).toBe(false);
    expect(runHamming('10112', [], false).ok).toBe(false);
    expect(runHamming('1011', [0, 9, -2], false).ok && runHamming('1011', [0, 9, -2], false)).toMatchObject({ trace: { flips: [] } });
  });

  it('draws the page', () => draws('hamming-code'));
});

describe('the pack', () => {
  it('lists every topic with the right id and group', () => {
    expect(topics.map((topic) => [topic.id, topic.group])).toEqual([
      ['base64', 'Encoding and hiding'],
      ['steganography', 'Encoding and hiding'],
      ['check-digits', 'Error detection'],
      ['crc', 'Error detection'],
      ['hamming-code', 'Error detection'],
    ]);
    for (const topic of topics) expect(topic.summary.length).toBeLessThan(190);
  });
});

describe('every picture at every step', () => {
  // Draws each step's picture once, so a step that would crash the page is caught here.
  const drawAll = (count: number, draw: (step: number) => ReactElement) => {
    for (let i = 0; i <= count; i++) expect(renderToString(draw(i)).length).toBeGreaterThan(200);
  };
  const stepAt = <T,>(steps: T[], i: number) => (i > 0 ? steps[i - 1] : undefined);

  it('base64 and steganography', () => {
    for (const result of [encodeTrace('Many hands'), encodeTrace('M'), decodeTrace('TWE='), decodeTrace('/+8=')]) {
      if (!result.ok) throw new Error(result.error);
      const { trace } = result;
      drawAll(trace.steps.length, (i) => <Ribbon trace={trace} step={stepAt(trace.steps, i)} />);
    }
    const stego = runStego('Hi', 'checker');
    if (!stego.ok) throw new Error(stego.error);
    const { trace } = stego;
    drawAll(trace.steps.length, (i) => <WriteLens trace={trace} step={stepAt(trace.steps, i)} />);
    drawAll(trace.bytes.length - 1, (i) => <ReadLens trace={trace} start={8 * i} />);
  });

  it('parity, Luhn, CRC and Hamming', () => {
    const parity = runParity('K', 'odd', [0, 8]);
    if (!parity.ok) throw new Error(parity.error);
    drawAll(parity.trace.steps.length, (i) => <ParityWire trace={parity.trace} step={stepAt(parity.trace.steps, i)} />);

    const luhn = runLuhn('4539 1488 0343 6467', [...'4539148803436476'].map(Number));
    if (!luhn.ok) throw new Error(luhn.error);
    const { steps } = luhn.trace;
    drawAll(steps.length, (i) => {
      const step = stepAt(steps, i);
      const doneFrom = !step ? 16 : step.kind === 'verdict' ? 0 : step.index;
      return <LuhnTable trace={luhn.trace} doneFrom={doneFrom} step={step} />;
    });

    for (const [message, id, flips] of [['11010011101100', 'crc3', [6]], ['1', 'crc8', [0, 8]]] as const) {
      const crc = runCrc(message, id, [...flips]);
      if (!crc.ok) throw new Error(crc.error);
      drawAll(crc.trace.steps.length, (i) => <Division trace={crc.trace} step={stepAt(crc.trace.steps, i)} />);
    }

    for (const [flips, extended] of [[[5], false], [[3, 6], false], [[3, 6], true], [[0], true]] as const) {
      const hamming = runHamming('1011', [...flips], extended);
      if (!hamming.ok) throw new Error(hamming.error);
      const { trace } = hamming;
      const positions = extended ? [0, 1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6, 7];
      drawAll(trace.steps.length, (i) => {
        const step = stepAt(trace.steps, i);
        const view = viewOf(trace, step);
        return (
          <svg>
            <Venn view={view} extended={extended} />
            <PositionRow view={view} positions={positions} trace={trace} step={step} />
          </svg>
        );
      });
    }
  });
});
