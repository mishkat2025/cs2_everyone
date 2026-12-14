// Tests for the stream cipher pack: the logic against published vectors and
// answers worked out independently, and every page drawn once.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { asHex, asText, codesOf, parseHex, xorBytes } from './bytes';
import { topics } from './index';
import { ChachaSteps } from './ChachaPage';
import { Rc4Steps } from './Rc4Page';
import type { Player } from '../../hooks/usePlayer';
import { BEST_TAPS, attackNote, lfsrAttack, periodOf, runLfsr } from './lfsr';
import { padFor, padReuse, runOtp } from './otp';
import { rc4Keystream, runRc4, zeroBias } from './rc4';
import { avalanche, chachaBlock, chachaEncrypt, chachaKeystream, initialState, quarterRound, roundStates, runChacha } from './chacha';

const page = (id: string) => topics.find((topic) => topic.id === id)!;

describe('one-time pad', () => {
  it('XORs each message byte with its pad byte', () => {
    const { trace } = runOtp('HELLO', 'a7 3c f0 15 9e');
    // 48 45 4c 4c 4f XOR a7 3c f0 15 9e, worked out by hand and with Python.
    expect(asHex(trace!.cipher)).toBe('ef 79 bc 59 d1');
    // Eight bit steps and one byte step for each character, then the closing step.
    expect(trace!.steps).toHaveLength(5 * 9 + 1);
    expect(trace!.steps.filter((step) => step.kind === 'bit')).toHaveLength(40);
  });

  it('gets the message back by XORing with the pad again', () => {
    const { trace } = runOtp('Hi there', '01 23 45 67 89 ab cd ef');
    expect(asText(xorBytes(trace!.cipher, trace!.pad))).toBe('Hi there');
  });

  it('records the right bit in every step', () => {
    const { trace } = runOtp('A', 'ff');
    // 01000001 XOR 11111111 = 10111110
    expect(trace!.cipher).toEqual([0xbe]);
    expect(trace!.steps[1].note).toContain('message bit 1 XOR pad bit 1 = 0');
    expect(trace!.steps[0].note).toContain('message bit 0 XOR pad bit 1 = 1');
  });

  it('can reach the same ciphertext from another message', () => {
    const cipher = runOtp('HELLO', 'a7 3c f0 15 9e').trace!.cipher;
    const other = runOtp('WORLD', asHex(padFor('WORLD', cipher)));
    expect(other.trace!.cipher).toEqual(cipher);
  });

  it('explains bad input instead of throwing', () => {
    expect(runOtp('', 'a7').error).toMatch(/message/);
    expect(runOtp('HELLO', 'a7 3c').error).toMatch(/at least as long/);
    expect(runOtp('HELLO', 'zz').error).toMatch(/hex digit/);
    expect(runOtp('HELLO', 'a7 3').error).toMatch(/odd/);
    expect(runOtp('HELLO', '').error).toMatch(/hex/);
    expect(runOtp('x'.repeat(40), 'a7').error).toMatch(/10 characters/);
    expect(runOtp('café', '00 00 00 00').error).toMatch(/keyboard character/);
    expect(parseHex('0g', 'the pad').error).toBeDefined();
  });

  it('leaks M1 XOR M2 when a pad is used twice', () => {
    const { reuse } = padReuse('attack at dawn', 'defend at dusk', 'attack', false);
    expect(reuse!.mixed).toEqual(xorBytes(codesOf('attack at dawn'), codesOf('defend at dusk')));
    // The two messages share " at d" in the same place: five zero bytes.
    expect(reuse!.mixed.filter((byte) => byte === 0)).toHaveLength(5);
    expect(asText(reuse!.tries[0].bytes)).toBe('defend');
    expect(reuse!.tries[0].readable).toBe(true);
  });

  it('leaks nothing when the second message has a fresh pad', () => {
    const { reuse } = padReuse('attack at dawn', 'defend at dusk', 'attack', true);
    expect(reuse!.pad2).not.toEqual(reuse!.pad1);
    expect(asText(reuse!.tries[0].bytes)).not.toBe('defend');
    expect(reuse!.tries.some((entry) => entry.readable)).toBe(false);
    // Both messages still decrypt with their own pads.
    expect(asText(xorBytes(reuse!.c2, reuse!.pad2))).toBe('defend at dusk');
  });

  it('tells real pieces of the other message from letters that only look like text', () => {
    // Worked out with Python: every place the guess was tried, and what it uncovers.
    const reuse = padReuse('attack at dawn', 'defend at dusk', 'attack', false).reuse!;
    expect(reuse.tries.filter((entry) => entry.reveals).map((entry) => entry.at)).toEqual([0]);
    expect(reuse.tries[0].reveals).toBe(2);
    // Gibberish passes the letters-only filter but is not part of either message.
    expect(asText(reuse.tries[1].bytes)).toBe('pfpllk');
    expect(reuse.tries[1].readable).toBe(true);
    expect(reuse.tries[1].reveals).toBeUndefined();
    // A wrong guess still finds letters-only places ("money" where the messages agree, "boney"), but nothing real.
    const wrong = padReuse('attack at dawn', 'defend at dusk', 'money', false).reuse!;
    expect(wrong.tries.filter((entry) => entry.readable).map((entry) => asText(entry.bytes))).toEqual(['ibaey', 'boney', 'money', 'monem']);
    expect(wrong.tries.some((entry) => entry.reveals)).toBe(false);
    // " at " sits in different places in the two messages, so it uncovers a piece of each.
    const shifted = padReuse('attack at dawn', 'retreat at ten', ' at ', false).reuse!;
    expect(shifted.tries.filter((entry) => entry.reveals).map((entry) => [entry.at, entry.reveals, asText(entry.bytes)])).toEqual([
      [6, 2, 't at'],
      [7, 1, 'at d'],
    ]);
    expect(padReuse('attack at dawn', 'defend at dusk', 'attack', true).reuse!.tries.some((entry) => entry.reveals)).toBe(false);
  });

  it('refuses a guess longer than the messages', () => {
    expect(padReuse('abc', 'abcd', 'abcd', false).error).toMatch(/shorter/);
    expect(padReuse('', 'abcd', 'a', false).error).toBeDefined();
  });

  it('draws its page', () => {
    expect(renderToString(page('one-time-pad').render()).length).toBeGreaterThan(200);
  });
});

describe('linear feedback shift register', () => {
  it('follows the textbook 4-bit register through all 15 states', () => {
    const { trace } = runLfsr(4, [3, 4], '1001', 'HI');
    expect(trace!.period).toBe(15);
    expect(trace!.isMax).toBe(true);
    // Worked by hand: 1001 -> 1100 -> 0110 -> 1011 -> 0101 -> 1010 -> 1101 ...
    expect(trace!.states.slice(0, 7).map((state) => state.join(''))).toEqual(['1001', '1100', '0110', '1011', '0101', '1010', '1101']);
    expect(new Set(trace!.states.slice(0, 15).map((state) => state.join(''))).size).toBe(15);
    expect(trace!.states[15].join('')).toBe('1001');
    // The ciphertext printed by the Python, Java, C++ and C samples.
    expect(asHex(trace!.cipher)).toBe('d2 b8');
    // 15 clocks, the period step, two characters and the closing step.
    expect(trace!.steps).toHaveLength(15 + 1 + 2 + 1);
  });

  it('agrees with the four code samples on other registers', () => {
    const cases: [number, number[], string, string, number, string][] = [
      [4, [2, 4], '1001', 'HI', 6, 'd6 30'],
      [8, [4, 5, 6, 8], '10000001', 'Stream', 255, 'd2 e6 1c 24 3a 34'],
      [5, [3, 5], '00001', 'abc', 31, 'e5 d1 80'],
      [4, [4], '1001', 'HI', 4, 'd1 d0'],
      [3, [2, 3], '111', 'Hello!!!', 7, 'ad ae fb 42 33 98 53 c4'],
    ];
    for (const [n, taps, seed, message, period, cipher] of cases) {
      const { trace } = runLfsr(n, taps, seed, message);
      expect(trace!.period).toBe(period);
      expect(asHex(trace!.cipher)).toBe(cipher);
    }
  });

  it('reaches the longest period with the suggested taps, from every seed', () => {
    for (let n = 3; n <= 8; n++) {
      for (let value = 1; value < 2 ** n; value++) {
        const seed = [...value.toString(2).padStart(n, '0')].map(Number);
        expect(periodOf(n, BEST_TAPS[n], seed)).toBe(2 ** n - 1);
      }
    }
  });

  it('finds as many longest-period tap sets as there are primitive polynomials', () => {
    // The number of primitive polynomials of degree n over GF(2) is phi(2^n - 1) / n.
    const known: Record<number, number> = { 3: 2, 4: 2, 5: 6, 6: 6, 7: 18, 8: 16 };
    for (let n = 3; n <= 8; n++) {
      let best = 0;
      const seed = [1, ...Array<number>(n - 1).fill(0)];
      for (let mask = 0; mask < 2 ** (n - 1); mask++) {
        const taps = Array.from({ length: n - 1 }, (_, i) => i + 1).filter((box) => (mask >> (box - 1)) & 1);
        if (periodOf(n, taps, seed) === 2 ** n - 1) best++;
      }
      expect(best).toBe(known[n]);
    }
  });

  it('decrypts with the same register', () => {
    const { trace } = runLfsr(8, [4, 5, 6, 8], '10110010', 'Hi there');
    expect(asText(xorBytes(trace!.cipher, trace!.streamBytes))).toBe('Hi there');
  });

  it('stays stuck on all zeros', () => {
    const { trace } = runLfsr(4, [3, 4], '0000', 'HI');
    expect(trace!.period).toBe(1);
    expect(trace!.cipher).toEqual(codesOf('HI'));
  });

  it('explains bad input instead of throwing', () => {
    expect(runLfsr(4, [3, 4], '10', 'HI').error).toMatch(/exactly 4/);
    expect(runLfsr(4, [3, 4], '10a1', 'HI').error).toMatch(/0s and 1s/);
    expect(runLfsr(4, [7], '1001', 'HI').error).toMatch(/no box 7/);
    expect(runLfsr(12, [3], '1001', 'HI').error).toMatch(/3 to 8/);
    expect(runLfsr(4, [3, 4], '1001', '').error).toMatch(/message/);
    expect(runLfsr(4, [3, 4], '1001', 'far too long a message').error).toMatch(/8 characters/);
    expect(lfsrAttack(4, [3, 4], '', 'HI', false).error).toBeDefined();
  });

  it('gives up its key to one known character', () => {
    for (const [n, seed] of [[4, '1001'], [8, '10110010'], [5, '01101']] as [number, string][]) {
      const { attack } = lfsrAttack(n, BEST_TAPS[n], seed, 'Secret', false);
      expect(attack!.guessedSeed.join('')).toBe(seed);
      expect(attack!.success).toBe(true);
      expect(asText(attack!.recovered)).toBe('Secret');
    }
  });

  it('resists that attack when the output is a non-linear mix', () => {
    const { attack } = lfsrAttack(8, BEST_TAPS[8], '10110010', 'Secret', true);
    expect(attack!.seedFound).toBe(false);
    expect(attack!.success).toBe(false);
    // The real receiver, who knows the key, still decrypts.
    expect(asText(xorBytes(attack!.cipher, attack!.realStream))).toBe('Secret');
  });

  it('says so when the non-linear mix loses by luck', () => {
    // Each case checked with an independent Python run of the attack.
    const linear = lfsrAttack(4, [3, 4], '1001', 'HI', false).attack!;
    expect(attackNote(linear)).toContain('are the key: 1001');
    const fails = lfsrAttack(4, [3, 4], '1001', 'HI', true).attack!;
    expect([fails.success, fails.guessedSeed.join('')]).toEqual([false, '1011']);
    expect(attackNote(fails)).toContain('the real key is 1001');
    // Taps that only rotate the bits: the wrong state still makes the right keystream.
    const rotate = lfsrAttack(4, [4], '1001', 'HI', true).attack!;
    expect([rotate.success, rotate.seedFound]).toEqual([true, false]);
    expect(attackNote(rotate)).toContain('which is not the key 1001');
    // A register of zeros: box 1 AND box 2 is always 0, so the mix changes nothing.
    const zeros = lfsrAttack(4, [3, 4], '0000', 'HI', true).attack!;
    expect([zeros.success, zeros.seedFound]).toEqual([true, true]);
    expect(attackNote(zeros)).toContain('by luck');
    // The first bits read back as the key, but the plain register still gives the wrong keystream.
    const half = lfsrAttack(4, [3, 4], '0001', 'HI', true).attack!;
    expect([half.success, half.seedFound]).toEqual([false, true]);
    expect(attackNote(half)).toContain('happen to read back as the real key');
  });

  it('draws its page', () => {
    expect(renderToString(page('lfsr').render()).length).toBeGreaterThan(200);
  });
});

describe('RC4', () => {
  it('matches the published test vectors', () => {
    expect(asHex(runRc4(256, 'Key', 'Plaintext').trace!.cipher)).toBe('bb f3 16 e8 d9 40 af 0a d3');
    expect(asHex(runRc4(256, 'Wiki', 'pedia').trace!.cipher)).toBe('10 21 bf 04 20');
    expect(asHex(runRc4(256, 'Secret', 'Attack at dawn').trace!.cipher)).toBe('45 a0 1f 64 5f c3 5b 38 35 52 54 4b 9b f5');
  });

  it('agrees with the cryptography library on a 128-bit key', () => {
    // Python: Cipher(ARC4(b'0123456789abcdef'), None).encryptor().update(b'Stream cipher')
    expect(asHex(runRc4(256, '0123456789abcdef', 'Stream cipher').trace!.cipher)).toBe('d7 1c 32 3c 9c 23 80 fb 60 86 32 fb b2');
  });

  it('runs the small teaching sizes as the four code samples do', () => {
    expect(runRc4(8, '1 2 3 6', '1 2 2 2').trace!.cipher).toEqual([4, 3, 2, 3]);
    expect(runRc4(8, '1 2 3 6', '1 2 2 2').trace!.keystream).toEqual([5, 1, 0, 1]);
    expect(runRc4(16, '1 2 3 6', '1 2 2 2 9 9 9 9').trace!.cipher).toEqual([6, 2, 12, 5, 10, 13, 13, 8]);
  });

  it('records one step per swap of the key schedule and two per keystream value', () => {
    const { trace } = runRc4(256, 'Key', 'Plaintext');
    expect(trace!.steps).toHaveLength(256 + 1 + 2 * 9 + 1);
    expect(trace!.steps.filter((step) => step.phase === 'ksa')).toHaveLength(256);
    // The first pass: j = (0 + S[0] + 'K') mod 256 = 75.
    expect(trace!.steps[0].j).toBe(75);
    expect(trace!.steps[0].note).toContain('(0 + 0 + 75 ("K")) mod 256 = 75');
  });

  it('keeps S a shuffle of 0 to N-1 at every step', () => {
    for (const [size, key, message] of [
      [8, '1 2 3 6', '1 2 2 2'],
      [16, '0', '0 0 0 0'],
      [256, 'Wiki', 'pedia'],
    ] as const) {
      const { trace } = runRc4(size, key, message);
      for (const step of trace!.steps) expect([...step.s].sort((a, b) => a - b)).toEqual(Array.from({ length: size }, (_, v) => v));
    }
  });

  it('decrypts with the same key', () => {
    const { trace } = runRc4(256, 'Secret', 'Attack at dawn');
    expect(asText(xorBytes(trace!.cipher, trace!.keystream))).toBe('Attack at dawn');
    expect(rc4Keystream(codesOf('Secret'), 14)).toEqual(trace!.keystream);
  });

  it('explains bad input instead of throwing', () => {
    expect(runRc4(8, '', '1 2').error).toMatch(/numbers from 0 to 7/);
    expect(runRc4(8, '1 9', '1 2').error).toMatch(/9 is too big/);
    expect(runRc4(16, '1 x', '1 2').error).toMatch(/not a whole number/);
    expect(runRc4(16, '1 2', '1 2 3 4 5 6 7 8 9 10 11 12 13').error).toMatch(/12 numbers/);
    expect(runRc4(256, '', 'abc').error).toMatch(/key/);
    expect(runRc4(256, 'Key', 'x'.repeat(40)).error).toMatch(/16 characters/);
    expect(runRc4(256, 'Kéy', 'abc').error).toMatch(/keyboard character/);
  });

  it("shows RC4's second-byte bias and ChaCha20's lack of one", () => {
    const rc4 = zeroBias(4096, 16);
    expect(rc4.expected).toBe(16);
    // Mantin and Shamir: byte 2 is 0 with probability about 2/256.
    expect(rc4.zeros[1]).toBeGreaterThan(1.6 * rc4.expected);
    const others = rc4.zeros.filter((_, at) => at !== 1);
    expect(Math.max(...others)).toBeLessThan(1.6 * rc4.expected);
    const chacha = zeroBias(4096, 16, chachaKeystream);
    expect(Math.max(...chacha.zeros)).toBeLessThan(1.6 * chacha.expected);
  });

  it('shows the bias, and only at byte 2, for every number of keys the page offers', () => {
    // The counts come from an independent Python run with the same made-up keys.
    const counts: Record<number, number[]> = {
      4096: [20, 27, 15, 15, 14, 12, 18, 13, 14, 22, 15, 13, 10, 20, 14, 15],
      8192: [42, 53, 29, 28, 27, 23, 24, 33, 32, 38, 36, 29, 24, 35, 27, 35],
      16384: [78, 122, 61, 61, 62, 66, 58, 66, 62, 75, 66, 56, 62, 82, 70, 70],
    };
    for (const keys of [4096, 8192, 16384]) {
      const rc4 = zeroBias(keys, 16);
      expect(rc4.zeros).toEqual(counts[keys]);
      const high = rc4.zeros.map((count, at) => (count > 1.6 * rc4.expected ? at + 1 : 0)).filter(Boolean);
      expect(high).toEqual([2]);
    }
  });

  it('draws its page', () => {
    expect(renderToString(page('rc4').render()).length).toBeGreaterThan(200);
  });
});

describe('ChaCha20', () => {
  const words = (text: string) => text.split(/\s+/).map((word) => parseInt(word, 16));
  const RFC_KEY = Array.from({ length: 32 }, (_, i) => i);
  const KEY_HEX = asHex(RFC_KEY);
  const SUNSCREEN = "Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.";

  it('passes the quarter round test of RFC 8439 section 2.1.1', () => {
    expect(quarterRound(0x11111111, 0x01020304, 0x9b8d6f43, 0x01234567)).toEqual([0xea2a92f4, 0xcb1cf8ce, 0x4581472e, 0x5881c4bb]);
  });

  it('builds the state and runs the block function of RFC 8439 section 2.3.2', () => {
    const nonce = [0, 0, 0, 9, 0, 0, 0, 0x4a, 0, 0, 0, 0];
    const start = initialState(RFC_KEY, 1, nonce);
    expect(start).toEqual(
      words('61707865 3320646e 79622d32 6b206574 03020100 07060504 0b0a0908 0f0e0d0c 13121110 17161514 1b1a1918 1f1e1d1c 00000001 09000000 4a000000 00000000'),
    );
    expect(roundStates(start)[20]).toEqual(
      words('837778ab e238d763 a67ae21e 5950bb2f c4f2d0c7 fc62bb2f 8fa018fc 3f5ec7b7 335271c2 f29489f3 eabda8fc 82e46ebd d19c12b4 b04e16de 9e83d0cb 4e3c50a2'),
    );
    expect(asHex(chachaBlock(RFC_KEY, 1, nonce))).toBe(
      '10 f1 e7 e4 d1 3b 59 15 50 0f dd 1f a3 20 71 c4 c7 d1 f4 c7 33 c0 68 03 04 22 aa 9a c3 d4 6c 4e d2 82 64 46 07 9f aa 09 14 c2 d7 05 d9 8b 02 a2 b5 12 9c d1 de 16 4e b9 cb d0 83 e8 a2 50 3c 4e',
    );
  });

  it('encrypts the sunscreen message of RFC 8439 section 2.4.2', () => {
    const nonce = [0, 0, 0, 0, 0, 0, 0, 0x4a, 0, 0, 0, 0];
    const cipher = chachaEncrypt(RFC_KEY, 1, nonce, codesOf(SUNSCREEN));
    expect(asHex(cipher)).toBe(
      '6e 2e 35 9a 25 68 f9 80 41 ba 07 28 dd 0d 69 81 e9 7e 7a ec 1d 43 60 c2 0a 27 af cc fd 9f ae 0b f9 1b 65 c5 52 47 33 ab 8f 59 3d ab cd 62 b3 57 16 39 d6 24 e6 51 52 ab 8f 53 0c 35 9f 08 61 d8 07 ca 0d bf 50 0d 6a 61 56 a3 8e 08 8a 22 b6 5e 52 bc 51 4d 16 cc f8 06 81 8c e9 1a b7 79 37 36 5a f9 0b bf 74 a3 5b e6 b4 0b 8e ed f2 78 5e 42 87 4d',
    );
    expect(asText(chachaEncrypt(RFC_KEY, 1, nonce, cipher))).toBe(SUNSCREEN);
    // The page's recorded run gives the same answer.
    const { trace } = runChacha(KEY_HEX, asHex(nonce), '1', SUNSCREEN);
    expect(trace!.cipher).toEqual(cipher);
  });

  it('passes test vector 1 of RFC 8439 appendix A.1, and the fast keystream agrees', () => {
    const zeros = Array<number>(32).fill(0);
    const block = chachaBlock(zeros, 0, Array<number>(12).fill(0));
    expect(asHex(block.slice(0, 16))).toBe('76 b8 e0 ad a0 f1 3d 90 40 5d 6a e5 53 86 bd 28');
    expect(chachaKeystream(zeros, 64)).toEqual(block);
    expect(chachaKeystream(RFC_KEY, 100)).toEqual(chachaEncrypt(RFC_KEY, 0, Array<number>(12).fill(0), Array<number>(100).fill(0)));
  });

  it('records round 1 line by line, round 2 by quarter rounds, then whole rounds', () => {
    const { trace } = runChacha(KEY_HEX, '00 00 00 09 00 00 00 4a 00 00 00 00', '1', 'Attack at dawn');
    const kinds = trace!.steps.map((step) => step.kind);
    expect(kinds.filter((kind) => kind === 'line')).toHaveLength(16);
    expect(kinds.filter((kind) => kind === 'quarter')).toHaveLength(4);
    expect(kinds.filter((kind) => kind === 'round')).toHaveLength(18);
    expect(kinds.slice(-3)).toEqual(['add', 'bytes', 'xor']);
    // The first line, worked by hand: a = 61707865 + 03020100, d = 00000001 XOR a, then d <<< 16.
    const first = trace!.steps[0].detail!;
    expect([first.xAfter, first.zXor, first.zAfter]).toEqual([0x64727965, 0x64727964, 0x79646472]);
    // After round 1 the state matches an independent Python run.
    expect(trace!.steps[15].state).toEqual(
      words('abbaa25c 1efa51ea 7354fbdf 83d2dc69 3a465196 1c7e64f6 b12fb628 f05b6976 6b3ca454 08eb14b1 bf8a9ac9 e444df3b dec62ed2 8862cc77 6e35b345 52a647f1'),
    );
    expect(trace!.final).toEqual(
      words('e4e7f110 15593bd1 1fdd0f50 c47120a3 c7f4d1c7 0368c033 9aaa2204 4e6cd4c3 466482d2 09aa9f07 05d7c214 a2028bd9 d19c12b5 b94e16de e883d0cb 4e3c50a2'),
    );
    // Without a message there is no XOR step.
    expect(runChacha(KEY_HEX, '00'.repeat(12), '0', '').trace!.steps.at(-1)!.kind).toBe('bytes');
  });

  it('spreads one flipped key bit to about half the state', () => {
    // Counted with an independent Python implementation.
    const { counts } = avalanche(RFC_KEY, 1, [0, 0, 0, 9, 0, 0, 0, 0x4a, 0, 0, 0, 0], 0);
    expect(counts.slice(0, 5)).toEqual([1, 35, 219, 267, 243]);
    expect(counts[20]).toBe(257);
  });

  it('explains bad input instead of throwing', () => {
    const nonce = '00'.repeat(12);
    expect(runChacha('00 01', nonce, '1', '').error).toMatch(/32 bytes/);
    expect(runChacha('zz'.repeat(32), nonce, '1', '').error).toMatch(/hex digit/);
    expect(runChacha(KEY_HEX, '00 00', '1', '').error).toMatch(/12 bytes/);
    expect(runChacha(KEY_HEX, nonce, '-1', '').error).toMatch(/whole number/);
    expect(runChacha(KEY_HEX, nonce, '4294967296', '').error).toMatch(/whole number/);
    expect(runChacha(KEY_HEX, nonce, '4294967295', 'x'.repeat(70)).error).toMatch(/counter would pass/);
    expect(runChacha(KEY_HEX, nonce, '1', 'x'.repeat(200)).error).toMatch(/128 characters/);
    expect(runChacha(KEY_HEX, nonce, '1', 'naïve').error).toMatch(/keyboard character/);
  });

  it('draws its page', () => {
    expect(renderToString(page('chacha20').render()).length).toBeGreaterThan(200);
  });
});

describe('the pack', () => {
  it('lists every topic once, in the stream cipher group', () => {
    expect(topics.map((topic) => topic.id)).toEqual(['one-time-pad', 'lfsr', 'rc4', 'chacha20']);
    for (const topic of topics) {
      expect(topic.group).toBe('Stream ciphers');
      expect(topic.summary.length).toBeLessThan(190);
    }
  });
});

describe('every step draws', () => {
  // A stand-in for the player, parked on one step.
  const at = (step: number, total: number): Player => ({
    step,
    total,
    playing: false,
    status: 'paused',
    reset: () => {},
    changeSpeed: () => {},
    speed: 1,
    setSpeed: () => {},
    goTo: () => {},
    next: () => {},
    previous: () => {},
    toggle: () => {},
  });

  it('RC4 at the real size and a teaching size', () => {
    for (const trace of [runRc4(256, 'Key', 'Plaintext').trace!, runRc4(8, '1 2 3 6', '1 2 2 2').trace!]) {
      const total = trace.steps.length;
      for (let step = 0; step <= total; step++) {
        const html = renderToString(<Rc4Steps trace={trace} player={at(step, total)} current={step > 0 ? trace.steps[step - 1] : undefined} />);
        expect(html.length).toBeGreaterThan(200);
      }
    }
  });

  it('ChaCha20 with a two-block message and with none', () => {
    const SUNSCREEN = "Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.";
    const key = asHex(Array.from({ length: 32 }, (_, i) => i));
    for (const trace of [runChacha(key, '00 00 00 00 00 00 00 4a 00 00 00 00', '1', SUNSCREEN).trace!, runChacha(key, '00'.repeat(12), '0', '').trace!]) {
      const total = trace.steps.length;
      for (let step = 0; step <= total; step++) {
        const html = renderToString(<ChachaSteps trace={trace} player={at(step, total)} current={step > 0 ? trace.steps[step - 1] : undefined} />);
        expect(html.length).toBeGreaterThan(200);
      }
    }
    // At the end the page says it reproduced the RFC.
    const done = runChacha(key, '00 00 00 00 00 00 00 4a 00 00 00 00', '1', SUNSCREEN).trace!;
    const html = renderToString(<ChachaSteps trace={done} player={at(done.steps.length, done.steps.length)} current={done.steps.at(-1)} />);
    expect(html).toContain('section 2.4.2');
    expect(html).toContain('matches');
  });

  it('ChaCha20 lights only the word a line reads, besides the two it changes', () => {
    const key = asHex(Array.from({ length: 32 }, (_, i) => i));
    const trace = runChacha(key, '00 00 00 09 00 00 00 4a 00 00 00 00', '1', '').trace!;
    const total = trace.steps.length;
    // Line 1 of QR(0, 4, 8, 12) is a = a + b, d = (d XOR a) <<< 16: words 0 and 12 change, word 4 is read, word 8 waits.
    const html = renderToString(<ChachaSteps trace={trace} player={at(1, total)} current={trace.steps[0]} />);
    expect(html.split('border-swap bg-swap/20').length - 1).toBe(2);
    expect(html.split('border-compare bg-compare/15').length - 1).toBe(1);
  });
});
