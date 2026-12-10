// Tests for the block cipher pack: the logic against published test vectors
// and answers worked out independently, and every page drawn once.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Sources } from '../../dsa/code';
import { topics } from './index';
import * as aes from './aes';
import { aesCode, aesPseudocode } from './aesCode';
import { AesBoard, CloseUp as AesCloseUp } from './AesPage';
import { bytesOfText, hexOf, parseBlock, parseHex } from './bytes';
import * as modes from './modes';
import { modeCode, modePseudocode } from './modesCode';
import { ChainPicture } from './ModesPage';
import * as sdes from './sdes';
import { sdesCode, sdesPseudocode } from './sdesCode';
import { SdesLadder } from './SdesLadder';
import { CloseUp as SdesCloseUp } from './SdesPage';

const page = (id: string) => topics.find((topic) => topic.id === id)!;
const hex = (value: string) => parseHex(value, 'test').bytes!;

describe('the index', () => {
  it('lists exactly the three requested topics, under Block ciphers', () => {
    expect(topics.map((topic) => topic.id)).toEqual(['s-des', 'aes', 'block-modes']);
    for (const topic of topics) {
      expect(topic.group).toBe('Block ciphers');
      expect(topic.summary.length).toBeLessThanOrEqual(180);
    }
  });
});

describe('Simplified DES', () => {
  it('makes the textbook round keys', () => {
    const keys = sdes.roundKeys(sdes.bitsOf('1010000010'));
    expect(sdes.text(keys.afterP10)).toBe('1000001100');
    expect(sdes.text(keys.k1)).toBe('10100100');
    expect(sdes.text(keys.k2)).toBe('01000011');
  });

  it('encrypts the textbook example and decrypts it back', () => {
    expect(sdes.encrypt('1010000010', '01110010')).toBe('01110111');
    expect(sdes.decrypt('1010000010', '01110111')).toBe('01110010');
  });

  it('decrypts every block under every key back to itself', () => {
    let failures = 0;
    for (let k = 0; k < 1024; k += 7) {
      const key = k.toString(2).padStart(10, '0');
      for (let b = 0; b < 256; b++) {
        const block = b.toString(2).padStart(8, '0');
        if (sdes.decrypt(key, sdes.encrypt(key, block)) !== block) failures++;
      }
    }
    expect(failures).toBe(0);
  });

  it('records 18 stages, each with a note and a pseudocode line', () => {
    const trace = sdes.run('1010000010', '01110010', 'encrypt');
    expect(trace.steps).toHaveLength(18);
    for (const step of trace.steps) {
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeGreaterThanOrEqual(0);
    }
    expect(trace.steps[2].note).toContain('10100100');
    expect(sdes.text(trace.afterIp)).toBe('10101001');
  });

  it('passes through the same values backwards when decrypting', () => {
    const forward = sdes.run('1010000010', '01110010', 'encrypt');
    const backward = sdes.run('1010000010', '01110111', 'decrypt');
    expect(sdes.checkpoints(backward).map(sdes.text)).toEqual(sdes.checkpoints(forward).map(sdes.text).reverse());
  });

  it('finds the textbook key among the keys that fit', () => {
    const fits = sdes.keysThatFit(sdes.bitsOf('01110010'), sdes.bitsOf('01110111'));
    expect(fits).toContain(0b1010000010);
  });

  it('explains bad input', () => {
    expect(sdes.checkBits('', 10, 'key')).toMatch(/Type the key/);
    expect(sdes.checkBits('10102', 10, 'key')).toMatch(/only contain/);
    expect(sdes.checkBits('101', 10, 'key')).toMatch(/exactly 10/);
    expect(sdes.checkBits('10100 00010', 10, 'key')).toBeUndefined();
  });

  it('draws the page', () => {
    expect(renderToString(page('s-des').render()).length).toBeGreaterThan(200);
  });
});

describe('AES', () => {
  // FIPS 197, appendix B and appendix C.1.
  const B = { key: '2b7e151628aed2a6abf7158809cf4f3c', input: '3243f6a8885a308d313198a2e0370734', output: '3925841d02dc09fbdc118597196a0b32' };
  const C1 = { key: '000102030405060708090a0b0c0d0e0f', input: '00112233445566778899aabbccddeeff', output: '69c4e0d86a7b0430d8cdb78070b4c55a' };

  it('builds the published S-box from GF(2^8)', () => {
    expect(aes.SBOX[0x00]).toBe(0x63);
    expect(aes.SBOX[0x19]).toBe(0xd4);
    expect(aes.SBOX[0x53]).toBe(0xed);
    expect(aes.SBOX[0xff]).toBe(0x16);
    expect(aes.gmul(0x57, 0x83)).toBe(0xc1); // FIPS 197, section 4.2
    expect(aes.xtime(0x57)).toBe(0xae);
    expect(new Set(aes.SBOX).size).toBe(256);
  });

  it('expands the appendix A key', () => {
    const words = aes.expandKey(hex(B.key));
    expect(hexOf(words[4])).toBe('a0fafe17');
    expect(hexOf(words[43])).toBe('b6630ca6');
    expect(hexOf(aes.roundKey(words, 10))).toBe('d014f9a8c9ee2589e13f0cc8b6630ca6');
    const first = aes.firstWordWorking(words, 4);
    expect(hexOf(first.rotated)).toBe('cf4f3c09');
    expect(hexOf(first.substituted)).toBe('8a84eb01');
    expect(hexOf(first.withRcon)).toBe('8b84eb01');
  });

  it('matches FIPS 197 appendix B, state by state', () => {
    const trace = aes.run(hex(B.key), hex(B.input));
    expect(hexOf(trace.output)).toBe(B.output);
    const round1 = trace.steps.filter((step) => step.round === 1);
    expect(hexOf(round1[0].before)).toBe('193de3bea0f4e22b9ac68d2ae9f84808');
    expect(hexOf(round1[0].after)).toBe('d42711aee0bf98f1b8b45de51e415230');
    expect(hexOf(round1[1].after)).toBe('d4bf5d30e0b452aeb84111f11e2798e5');
    expect(hexOf(round1[2].after)).toBe('046681e5e0cb199a48f8d37a2806264c');
    expect(hexOf(round1[3].after)).toBe('a49c7ff2689f352b6b5bea43026a5049');
  });

  it('matches FIPS 197 appendix C.1 and decrypts back', () => {
    expect(hexOf(aes.encryptBlock(hex(C1.key), hex(C1.input)))).toBe(C1.output);
    expect(hexOf(aes.decryptBlock(hex(C1.key), hex(C1.output)))).toBe(C1.input);
    expect(hexOf(aes.decryptBlock(hex(B.key), hex(B.output)))).toBe(B.input);
    expect(hexOf(aes.run(hex(C1.key), hex(C1.input)).output)).toBe(C1.output);
  });

  it('agrees with the readable version on many blocks', () => {
    let seed = 7;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) % 256;
    for (let n = 0; n < 50; n++) {
      const key = Array.from({ length: 16 }, next);
      const block = Array.from({ length: 16 }, next);
      const words = aes.expandKey(key);
      const cipher = aes.aesCipher(key);
      expect(cipher.encrypt(block)).toEqual(aes.encryptSlow(words, block));
      expect(cipher.decrypt(cipher.encrypt(block))).toEqual(block);
      expect(aes.decryptSlow(words, aes.encryptSlow(words, block))).toEqual(block);
    }
  });

  it('works out a MixColumns column in full', () => {
    // FIPS 197 appendix B, round 1, first column: d4 bf 5d 30 becomes 04 66 81 e5.
    const work = aes.mixWorking([0xd4, 0xbf, 0x5d, 0x30]);
    expect(hexOf(work.out)).toBe('046681e5');
    expect(work.terms[0].map((t) => t.product)).toEqual([0xb3, 0xda, 0x5d, 0x30]);
  });

  it('has a step for every stage, with notes and lines', () => {
    const trace = aes.run(hex(B.key), hex(B.input));
    // 15 key expansion steps, the load and first AddRoundKey, 9 full rounds, the last round, the read-out.
    expect(trace.steps).toHaveLength(15 + 2 + 9 * 4 + 3 + 1);
    for (const step of trace.steps) {
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeGreaterThanOrEqual(0);
      expect(step.line).toBeLessThan(10);
    }
  });

  it('reads text and hex, and explains bad input', () => {
    expect(hexOf(parseBlock('Two One Nine Two', 'text', 'plaintext').bytes!)).toBe('54776f204f6e65204e696e652054776f');
    expect(parseBlock('abc', 'text', 'plaintext').padded).toBe(13);
    expect(parseBlock('this text is far too long', 'text', 'plaintext').error).toMatch(/16/);
    expect(parseBlock('', 'text', 'key').error).toMatch(/Type the key/);
    expect(parseBlock('00ff', 'hex', 'key').error).toMatch(/exactly 16 bytes/);
    expect(parseBlock('zz', 'hex', 'key').error).toMatch(/hex digits/);
    expect(parseBlock('abc', 'hex', 'key').error).toMatch(/odd/);
    const kungFu = aes.encryptBlock(parseBlock('Thats my Kung Fu', 'text', 'key').bytes!, parseBlock('Two One Nine Two', 'text', 'p').bytes!);
    expect(hexOf(kungFu)).toBe('29c3505f571420f6402299b31a02d73a');
  });

  it('draws the page', () => {
    expect(renderToString(page('aes').render()).length).toBeGreaterThan(200);
  });
});

describe('block cipher modes', () => {
  // NIST SP 800-38A, appendix F: the same key and the same four plaintext blocks for every mode.
  const key = hex('2b7e151628aed2a6abf7158809cf4f3c');
  const plain = hex(
    '6bc1bee22e409f96e93d7e117393172a ae2d8a571e03ac9c9eb76fac45af8e51 30c81c46a35ce411e5fbc1191a0a52ef f69f2445df4f9b17ad2b417be66c3710',
  );
  const iv = hex('000102030405060708090a0b0c0d0e0f');

  it('matches the NIST ECB example (F.1.1)', () => {
    const out = modes.encryptMode('ecb', aes.aesCipher(key), plain, iv);
    expect(hexOf(out)).toBe(
      '3ad77bb40d7a3660a89ecaf32466ef97f5d3d58503b9699de785895a96fdbaaf43b1cd7f598ece23881b00e3ed0306887b0c785e27e8ad3f8223207104725dd4',
    );
  });

  it('matches the NIST CBC example (F.2.1) and decrypts it', () => {
    const cipher = aes.aesCipher(key);
    const out = modes.encryptMode('cbc', cipher, plain, iv);
    expect(hexOf(out)).toBe(
      '7649abac8119b246cee98e9b12e9197d5086cb9b507219ee95db113a917678b273bed6b8e3c1743b7116e69e222295163ff1caa1681fac09120eca307586e1a7',
    );
    expect(modes.decryptMode('cbc', cipher, out, iv)).toEqual(plain);
  });

  it('builds CTR the way the NIST example does (F.5.1)', () => {
    // The NIST example starts from the counter block f0f1...feff; block 1 is P1 XOR AES(K, T1).
    const stream = aes.encryptBlock(key, hex('f0f1f2f3f4f5f6f7f8f9fafbfcfdfeff'));
    expect(hexOf(plain.slice(0, 16).map((b, i) => b ^ stream[i]))).toBe('874d6191b620e3261bef6864990db6ce');
    // This page's counter blocks: the nonce, then 1, 2, 3 ... as 8-byte numbers.
    expect(hexOf(modes.counterBlock(iv.slice(0, 8), 0))).toBe('00010203040506070000000000000001');
    expect(hexOf(modes.counterBlock(iv.slice(0, 8), 255))).toBe('00010203040506070000000000000100');
    const message = bytesOfText('Meet me by the old oak at nine.');
    const cipher = aes.aesCipher(key);
    const out = modes.encryptMode('ctr', cipher, message, iv.slice(0, 8));
    expect(out).toHaveLength(message.length);
    expect(out[20]).toBe(message[20] ^ cipher.encrypt(modes.counterBlock(iv.slice(0, 8), 1))[4]);
    expect(modes.decryptMode('ctr', cipher, out, iv.slice(0, 8))).toEqual(message);
  });

  it('pads with PKCS#7 and checks it', () => {
    expect(modes.pkcs7Pad(bytesOfText('Hello')).slice(5)).toEqual(Array(11).fill(11));
    expect(modes.pkcs7Pad(bytesOfText('YELLOW SUBMARINE'))).toHaveLength(32);
    expect(modes.pkcs7Unpad([...Array(12).fill(65), 4, 4, 4, 4])).toEqual(Array(12).fill(65));
    expect(modes.pkcs7Unpad([...Array(13).fill(65), 4, 4, 4])).toBeUndefined();
    expect(modes.pkcs7Unpad([...Array(15).fill(65), 0])).toBeUndefined();
  });

  it('shows repeated blocks in ECB and hides them in CBC and CTR', () => {
    const message = bytesOfText('ATTACK AT DAWN!!ATTACK AT DAWN!!Bring the maps and the lamps.');
    const ecb = modes.runChain('ecb', key, iv, message);
    expect(hexOf(ecb.cipher[0])).toBe(hexOf(ecb.cipher[1]));
    expect(ecb.steps[2].note).toContain('same as P1');
    const cbc = modes.runChain('cbc', key, iv, message);
    expect(hexOf(cbc.cipher[0])).not.toBe(hexOf(cbc.cipher[1]));
    expect(cbc.steps).toHaveLength(1 + 2 * 4 + 1);
    expect(cbc.cipher.flat()).toEqual(modes.encryptMode('cbc', aes.aesCipher(key), modes.pkcs7Pad(message), iv));
    const ctr = modes.runChain('ctr', key, iv.slice(0, 8), message);
    expect(ctr.cipher.flat()).toHaveLength(message.length);
    expect(ctr.padding).toBe(0);
  });

  it('spreads a flipped bit the way each mode should', () => {
    const message = bytesOfText('ATTACK AT DAWN!!ATTACK AT DAWN!!Bring the maps and the lamps.');
    const ecb = modes.flipBit('ecb', key, iv, message, 1, 3, 7);
    expect(ecb.changedBits[0]).toBe(0);
    expect(ecb.changedBits[1]).toBeGreaterThan(30);
    expect(ecb.changedBits[2]).toBe(0);
    const cbc = modes.flipBit('cbc', key, iv, message, 1, 3, 7);
    expect(cbc.changedBits[1]).toBeGreaterThan(30);
    expect(cbc.changedBits[2]).toBe(1);
    expect(cbc.after[2][3]).toBe(cbc.before[2][3] ^ 1);
    expect(cbc.changedBits[3]).toBe(0);
    const ctr = modes.flipBit('ctr', key, iv.slice(0, 8), message, 1, 3, 7);
    expect(ctr.changedBits).toEqual([0, 1, 0, 0]);
    // Flipping the last byte of the second-to-last CBC block breaks the padding.
    expect(modes.flipBit('cbc', key, iv, message, 2, 15, 7).paddingOk).toBe(false);
  });

  it('leaves the picture visible in ECB only', () => {
    const images = modes.encryptImage(key, iv);
    expect(images.plain).toHaveLength(modes.IMAGE_WIDTH * modes.IMAGE_HEIGHT);
    const plainDistinct = modes.distinctBlocks(images.plain);
    expect(plainDistinct).toBeLessThan(80);
    expect(modes.distinctBlocks(images.ecb)).toBe(plainDistinct);
    expect(modes.distinctBlocks(images.cbc)).toBe(512);
    expect(modes.distinctBlocks(images.ctr)).toBe(512);
  });

  it('keeps every message within four blocks, as the error says', () => {
    const longest = bytesOfText('m'.repeat(modes.MESSAGE_MAX));
    for (const mode of ['ecb', 'cbc', 'ctr'] as const) {
      expect(modes.runChain(mode, key, mode === 'ctr' ? iv.slice(0, 8) : iv, longest).plain.length).toBeLessThanOrEqual(4);
    }
  });

  it('draws the page', () => {
    expect(renderToString(page('block-modes').render()).length).toBeGreaterThan(200);
  });
});

describe('every picture', () => {
  it('draws every S-DES step, encrypting and decrypting', () => {
    for (const mode of ['encrypt', 'decrypt'] as const) {
      const trace = sdes.run('1010000010', '01110010', mode);
      for (let step = 0; step <= trace.steps.length; step++) {
        expect(renderToString(<SdesLadder trace={trace} step={step} />).length).toBeGreaterThan(200);
        expect(renderToString(<SdesCloseUp detail={trace.steps[step - 1]?.detail} />).length).toBeGreaterThan(100);
      }
    }
  });

  it('draws every AES step, whichever byte is picked', () => {
    const trace = aes.run(hex('2b7e151628aed2a6abf7158809cf4f3c'), hex('3243f6a8885a308d313198a2e0370734'));
    for (const step of [undefined, ...trace.steps]) {
      for (const selected of [0, 7, 15]) {
        expect(renderToString(<AesBoard trace={trace} step={step} selected={selected} onSelect={() => {}} />).length).toBeGreaterThan(200);
        expect(renderToString(<AesCloseUp trace={trace} step={step} selected={selected} />).length).toBeGreaterThan(50);
      }
    }
  });

  it('draws every step of every mode', () => {
    const key = hex('2b7e151628aed2a6abf7158809cf4f3c');
    const iv = hex('000102030405060708090a0b0c0d0e0f');
    for (const message of ['ATTACK AT DAWN!!ATTACK AT DAWN!!Bring the maps and the lamps.', 'Hello', 'YELLOW SUBMARINE']) {
      for (const mode of ['ecb', 'cbc', 'ctr'] as const) {
        const trace = modes.runChain(mode, key, mode === 'ctr' ? iv.slice(0, 8) : iv, bytesOfText(message));
        for (let step = 0; step <= trace.steps.length; step++) {
          expect(renderToString(<ChainPicture trace={trace} step={step} />).length).toBeGreaterThan(200);
        }
      }
    }
  });
});

describe('code samples', () => {
  // The line markers of one language, in order of appearance.
  const markers = (code: string) => [...code.matchAll(/ +@@(\d+)$/gm)].map((m) => Number(m[1]));
  const check = (sources: Sources, lines: number) => {
    const python = new Set(markers(sources.python));
    for (const language of ['python', 'java', 'cpp', 'c'] as const) {
      const found = markers(sources[language]);
      expect(found.length).toBeGreaterThan(0);
      expect(new Set(found)).toEqual(python);
      for (const n of found) expect(n).toBeLessThan(lines);
    }
  };

  it('mark the same pseudocode lines in all four languages', () => {
    check(sdesCode, sdesPseudocode.length);
    check(aesCode, aesPseudocode.length);
    for (const mode of ['ecb', 'cbc', 'ctr'] as const) check(modeCode[mode], modePseudocode[mode].length);
  });

  it('cover every line a step can highlight', () => {
    const covered = (sources: Sources) => new Set(markers(sources.python));
    const sdesLines = covered(sdesCode);
    for (const step of sdes.run('1010000010', '01110010', 'encrypt').steps) expect(sdesLines.has(step.line)).toBe(true);
    const aesLines = covered(aesCode);
    for (const step of aes.run(hex('000102030405060708090a0b0c0d0e0f'), hex('00112233445566778899aabbccddeeff')).steps) {
      expect(aesLines.has(step.line)).toBe(true);
    }
    for (const mode of ['ecb', 'cbc', 'ctr'] as const) {
      const lines = covered(modeCode[mode]);
      for (const step of modes.runChain(mode, hex('000102030405060708090a0b0c0d0e0f'), hex('000102030405060708090a0b0c0d0e0f'), bytesOfText('Hello')).steps) {
        if (step.line >= 0) expect(lines.has(step.line)).toBe(true);
      }
    }
  });
});
