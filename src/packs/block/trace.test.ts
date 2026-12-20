// The block cipher traces: each one must say exactly what the page's own steps say (the shared contract), and
// the answers they report are checked against Node's crypto module (its WebCrypto interface, crypto.subtle) and
// against small independent versions of
// S-DES and AES written here from the textbook and FIPS 197 descriptions, not from this pack's code.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import * as aes from './aes';
import { bytesOfText, hexOf, parseHex, type Bytes } from './bytes';
import * as modes from './modes';
import * as sdes from './sdes';
import { aesTrace, chainTrace, sdesTrace } from './trace';

const hex = (value: string) => parseHex(value, 'test').bytes!;
// Node's own AES through WebCrypto. WebCrypto has no ECB, so ECB is done one block at a time as CBC with a zero
// IV and only the first output block kept (CBC of a single block with a zero IV is exactly AES of that block).
const subtle = globalThis.crypto.subtle;
const importKey = (key: Bytes, name: string) => subtle.importKey('raw', new Uint8Array(key), name, false, ['encrypt']);
async function node(mode: 'ecb' | 'cbc' | 'ctr', key: Bytes, iv: Bytes | null, data: Bytes): Promise<string> {
  if (mode === 'ctr') {
    const k = await importKey(key, 'AES-CTR');
    return hexOf([...new Uint8Array(await subtle.encrypt({ name: 'AES-CTR', counter: new Uint8Array(iv!), length: 64 }, k, new Uint8Array(data)))]);
  }
  const k = await importKey(key, 'AES-CBC');
  if (mode === 'cbc') {
    // PKCS#7 padding is always added by WebCrypto's AES-CBC.
    return hexOf([...new Uint8Array(await subtle.encrypt({ name: 'AES-CBC', iv: new Uint8Array(iv!) }, k, new Uint8Array(data)))]);
  }
  // ECB with PKCS#7: pad first, then each block on its own.
  const n = 16 - (data.length % 16);
  const padded = [...data, ...Array<number>(n).fill(n)];
  let out = '';
  for (let i = 0; i < padded.length; i += 16) {
    const c = new Uint8Array(await subtle.encrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, k, new Uint8Array(padded.slice(i, i + 16))));
    out += hexOf([...c.slice(0, 16)]);
  }
  return out;
}
/** One raw AES block from Node, for the FIPS 197 checks. */
const nodeBlock = async (key: Bytes, block: Bytes) => (await node('ecb', key, null, block)).slice(0, 32);

/* ---------- An independent S-DES, written from the textbook description ---------- */

function sdesIndependent(key: string, block: string, decrypt = false) {
  // Tables as printed in Stallings, appendix G.
  const perm = (bits: string, table: number[]) => table.map((p) => bits[p - 1]).join('');
  const rot = (half: string, n: number) => half.slice(n) + half.slice(0, n);
  const p10 = perm(key, [3, 5, 2, 7, 4, 10, 1, 9, 8, 6]);
  const a = rot(p10.slice(0, 5), 1) + rot(p10.slice(5), 1);
  const b = rot(a.slice(0, 5), 2) + rot(a.slice(5), 2);
  const P8 = [6, 3, 7, 4, 8, 5, 10, 9];
  const k1 = perm(a, P8);
  const k2 = perm(b, P8);
  const s0 = ['1032', '3210', '0213', '3132'];
  const s1 = ['0123', '2013', '3010', '2103'];
  const box = (s: string[], x: string) => Number(s[parseInt(x[0] + x[3], 2)][parseInt(x[1] + x[2], 2)]).toString(2).padStart(2, '0');
  const xor = (x: string, y: string) => [...x].map((c, i) => String(Number(c) ^ Number(y[i]))).join('');
  const fk = (bits: string, k: string) => {
    const l = bits.slice(0, 4);
    const r = bits.slice(4);
    const m = xor(perm(r, [4, 1, 2, 3, 2, 3, 4, 1]), k);
    return xor(l, perm(box(s0, m.slice(0, 4)) + box(s1, m.slice(4)), [2, 4, 3, 1])) + r;
  };
  const [first, second] = decrypt ? [k2, k1] : [k1, k2];
  const x = fk(perm(block, [2, 6, 3, 1, 4, 8, 5, 7]), first);
  const y = fk(x.slice(4) + x.slice(0, 4), second);
  return { k1, k2, out: perm(y, [4, 1, 3, 5, 7, 2, 8, 6]) };
}

/* ---------- An independent AES-128, written from FIPS 197 ---------- */

function aesIndependent(key: Bytes, input: Bytes) {
  const mul = (a: number, b: number) => {
    let p = 0;
    for (let i = 0; i < 8; i++) {
      if (b & (1 << i)) p ^= a;
      a = (a << 1) ^ (a & 0x80 ? 0x11b : 0);
    }
    return p;
  };
  // S-box: inverse by exponentiation (x^254), then the affine map from FIPS 197 section 5.1.1.
  const sbox = Array.from({ length: 256 }, (_, x) => {
    let inv = 1;
    for (let i = 0; i < 254; i++) inv = mul(inv, x);
    if (x === 0) inv = 0;
    let s = 0x63;
    for (let i = 0; i < 8; i++) {
      const bit = ((inv >> i) ^ (inv >> ((i + 4) % 8)) ^ (inv >> ((i + 5) % 8)) ^ (inv >> ((i + 6) % 8)) ^ (inv >> ((i + 7) % 8))) & 1;
      s ^= bit << i;
    }
    return s;
  });
  const w: Bytes[] = [0, 1, 2, 3].map((i) => key.slice(4 * i, 4 * i + 4));
  let rcon = 1;
  for (let i = 4; i < 44; i++) {
    let t = [...w[i - 1]];
    if (i % 4 === 0) {
      t = [t[1], t[2], t[3], t[0]].map((b) => sbox[b]);
      t[0] ^= rcon;
      rcon = mul(rcon, 2);
    }
    w.push(t.map((b, j) => b ^ w[i - 4][j]));
  }
  const rk = (r: number) => w.slice(4 * r, 4 * r + 4).flat();
  const states: { sub: Bytes; shift: Bytes; mix?: Bytes; start: Bytes }[] = [];
  let s = input.map((b, i) => b ^ rk(0)[i]);
  for (let r = 1; r <= 10; r++) {
    const start = s;
    const sub = s.map((b) => sbox[b]);
    // state[row][col] = s[row + 4 col]; row r turns left by r.
    const shift = sub.map((_, i) => {
      const row = i % 4;
      const col = Math.floor(i / 4);
      return sub[row + 4 * ((col + row) % 4)];
    });
    let mix: Bytes | undefined;
    let t = shift;
    if (r < 10) {
      mix = shift.map((_, i) => {
        const c = Math.floor(i / 4) * 4;
        const row = i % 4;
        const col = shift.slice(c, c + 4);
        return mul(2, col[row]) ^ mul(3, col[(row + 1) % 4]) ^ col[(row + 2) % 4] ^ col[(row + 3) % 4];
      });
      t = mix;
    }
    s = t.map((b, i) => b ^ rk(r)[i]);
    states.push({ start, sub, shift, mix });
  }
  return { words: w, roundKeys: Array.from({ length: 11 }, (_, r) => rk(r)), states, output: s };
}

/* ---------- Simplified DES ---------- */

describe('the S-DES trace', () => {
  const pictures = (t: sdes.SdesTrace) => t.steps.map((step) => ({ id: step.id, detail: step.detail }));

  it('keeps the contract on the page default and on a decryption', () => {
    for (const [key, block, mode] of [
      ['1010000010', '01110010', 'encrypt'],
      ['1010000010', '01110111', 'decrypt'],
      ['0000000000', '00000000', 'encrypt'],
    ] as const) {
      const run = sdes.run(key, block, mode);
      expectTraceContract(sdesTrace(run), 's-des', pictures(run));
    }
  });

  it('ends on the answer the cipher itself gives', () => {
    const run = sdes.run('1010000010', '01110010', 'encrypt');
    const trace = sdesTrace(run);
    expect(trace.result.summary).toContain(sdes.text(run.output));
    expect(trace.steps.at(-1)!.change).toEqual({ id: 'ip-inverse', detail: run.steps.at(-1)!.detail });
    expect((trace.steps.at(-1)!.change as { detail: { output: number[] } }).detail.output).toEqual(run.output);
    expect(trace.result.stats).toEqual({ roundKeys: 2, rounds: 2 });
  });

  it('reads out the bits of every step, without pointing at the picture', () => {
    const run = sdes.run('1010000010', '01110010', 'encrypt');
    const trace = sdesTrace(run);
    // The step note's 'Follow a wire' sentence needs the picture, so the text version leaves it out.
    expect(trace.steps[0].a11y).toBe('Shuffle the key with P10. P10 puts the 10 key bits in a fixed new order: 1010000010 becomes 1000001100.');
    expect(trace.steps[0].explain.why).toBe(run.steps[0].note);
    expect(trace.steps.at(-1)!.a11y).toContain(sdes.text(run.output));
  });

  it('matches an independent S-DES on the textbook vectors', () => {
    // Subkeys for key 1010000010 (Stallings): K1 = 10100100, K2 = 01000011.
    const mine = sdesIndependent('1010000010', '10010111');
    expect(mine.k1).toBe('10100100');
    expect(mine.k2).toBe('01000011');
    const run = sdes.run('1010000010', '10010111', 'encrypt');
    expect(sdes.text(run.k1)).toBe(mine.k1);
    expect(sdes.text(run.k2)).toBe(mine.k2);
    // The classic textbook pair: 10010111 -> 00111000. Checked by the independent version as well.
    expect(mine.out).toBe('00111000');
    expect(sdes.text(run.output)).toBe('00111000');
    // The page's own default example.
    expect(sdesIndependent('1010000010', '01110010').out).toBe(sdes.encrypt('1010000010', '01110010'));
  });

  it('agrees with the independent S-DES, and decrypts back, for many keys and blocks', () => {
    for (let k = 0; k < 1024; k += 37) {
      const key = k.toString(2).padStart(10, '0');
      for (let b = 0; b < 256; b += 29) {
        const block = b.toString(2).padStart(8, '0');
        const out = sdes.encrypt(key, block);
        expect(out).toBe(sdesIndependent(key, block).out);
        expect(sdes.decrypt(key, out)).toBe(block);
        expect(sdesIndependent(key, out, true).out).toBe(block);
      }
    }
  });
});

/* ---------- AES ---------- */

const B = { key: '2b7e151628aed2a6abf7158809cf4f3c', input: '3243f6a8885a308d313198a2e0370734', output: '3925841d02dc09fbdc118597196a0b32' };
const C1 = { key: '000102030405060708090a0b0c0d0e0f', input: '00112233445566778899aabbccddeeff', output: '69c4e0d86a7b0430d8cdb78070b4c55a' };

describe('the AES trace', () => {
  const pictures = (t: aes.AesTrace) => t.steps.map((step) => ({ kind: step.kind, words: step.words, state: step.after }));

  it('keeps the contract on the page default and on the C.1 example', () => {
    for (const v of [B, C1]) {
      const run = aes.run(hex(v.key), hex(v.input));
      expectTraceContract(aesTrace(run), 'aes', pictures(run));
    }
  });

  it('ends on the ciphertext the cipher itself gives', () => {
    const run = aes.run(hex(B.key), hex(B.input));
    const trace = aesTrace(run);
    expect((trace.steps.at(-1)!.change as { state: Bytes }).state).toEqual(run.output);
    expect(hexOf(run.output)).toBe(hexOf(aes.encryptBlock(hex(B.key), hex(B.input))));
    expect(trace.result.summary).toContain(B.output);
    expect(trace.result.stats).toEqual({ keyWords: 44, rounds: 10 });
  });

  it('tells every step apart and puts each one in the right part', () => {
    const trace = aesTrace(aes.run(hex(B.key), hex(B.input)));
    const seen = new Set(trace.steps.map((step) => JSON.stringify(step.change)));
    expect(seen.size).toBe(trace.steps.length);
    // The 15 key expansion steps (the last makes round key 10) are the key part; the rest are rounds 0 to 10.
    expect(trace.steps.filter((step) => step.phase === 'key')).toHaveLength(15);
    expect(trace.steps[14].phase).toBe('key');
    expect(trace.steps[15].phase).toBe('round 0');
    // The text version gives the whole state: after AddRoundKey with round key 0 it is round 1's start in FIPS 197 B.
    const added = trace.steps.find((step) => step.event.type === 'add' && step.event.round === 0)!;
    expect(added.a11y).toContain('The state is now 193de3bea0f4e22b9ac68d2ae9f84808.');
  });

  it('gives the FIPS 197 answers, confirmed by Node', async () => {
    for (const v of [B, C1]) {
      expect(await nodeBlock(hex(v.key), hex(v.input))).toBe(v.output);
      expect(aesIndependent(hex(v.key), hex(v.input)).output).toEqual(hex(v.output));
      expect(hexOf(aes.run(hex(v.key), hex(v.input)).output)).toBe(v.output);
    }
  });

  it('passes through the same state after every stage as an independent AES', () => {
    for (const v of [B, C1]) {
      const run = aes.run(hex(v.key), hex(v.input));
      const mine = aesIndependent(hex(v.key), hex(v.input));
      for (let r = 1; r <= 10; r++) {
        const steps = run.steps.filter((step) => step.round === r && step.words === 44 && step.kind !== 'output');
        const want = mine.states[r - 1];
        expect(steps[0].before, `round ${r} start`).toEqual(want.start);
        expect(steps[0].after, `round ${r} SubBytes`).toEqual(want.sub);
        expect(steps[1].after, `round ${r} ShiftRows`).toEqual(want.shift);
        if (want.mix) expect(steps[2].after, `round ${r} MixColumns`).toEqual(want.mix);
      }
      // Each round key the key expansion steps report matches.
      for (let r = 0; r <= 10; r++) expect(aes.roundKey(run.words, r)).toEqual(mine.roundKeys[r]);
    }
  });

  it('shows the FIPS 197 appendix B states, as worked out independently', () => {
    // Values printed in FIPS 197 appendix B; the independent AES (whose answer Node confirms) gives the same.
    const mine = aesIndependent(hex(B.key), hex(B.input));
    expect(hexOf(mine.states[0].start)).toBe('193de3bea0f4e22b9ac68d2ae9f84808');
    expect(hexOf(mine.states[0].sub)).toBe('d42711aee0bf98f1b8b45de51e415230');
    expect(hexOf(mine.states[0].shift)).toBe('d4bf5d30e0b452aeb84111f11e2798e5');
    expect(hexOf(mine.states[0].mix!)).toBe('046681e5e0cb199a48f8d37a2806264c');
    expect(hexOf(mine.roundKeys[1])).toBe('a0fafe1788542cb123a339392a6c7605');
    expect(hexOf(mine.states[1].start)).toBe('a49c7ff2689f352b6b5bea43026a5049');
    expect(hexOf(mine.roundKeys[10])).toBe('d014f9a8c9ee2589e13f0cc8b6630ca6');
    // The trace shows the same state after round 1's AddRoundKey.
    const trace = aesTrace(aes.run(hex(B.key), hex(B.input)));
    const afterRound1 = trace.steps.find((step) => step.event.type === 'add' && step.event.round === 1)!;
    expect(hexOf((afterRound1.change as { state: Bytes }).state)).toBe('a49c7ff2689f352b6b5bea43026a5049');
  });
});

/* ---------- Block cipher modes ---------- */

const KEY = hex('2b7e151628aed2a6abf7158809cf4f3c');
const IV = hex('000102030405060708090a0b0c0d0e0f');
const REPEATS = 'ATTACK AT DAWN!!ATTACK AT DAWN!!Bring the maps and the lamps.';

describe('the block modes trace', () => {
  const pictures = (t: modes.ChainTrace) => t.steps.map((step) => ({ kind: step.kind, block: step.block }));
  const all: modes.ModeId[] = ['ecb', 'cbc', 'ctr'];

  it('keeps the contract in every mode, on the page default and on a short message', () => {
    for (const mode of all) {
      for (const message of [REPEATS, 'Hello']) {
        const run = modes.runChain(mode, KEY, IV, bytesOfText(message));
        expectTraceContract(chainTrace(run), 'block-modes', pictures(run));
      }
    }
  });

  it('ends on the ciphertext the mode itself gives, with every block counted', () => {
    for (const mode of all) {
      const run = modes.runChain(mode, KEY, IV, bytesOfText(REPEATS));
      const trace = chainTrace(run);
      expect(trace.result.summary).toContain(hexOf(run.cipher.flat()));
      expect(trace.result.stats.blocks).toBe(run.plain.length);
      expect(trace.steps.at(-1)!.change).toEqual({ kind: 'done', block: -1 });
    }
  });

  it('gives the same ciphertext as Node for the page default in every mode', async () => {
    const message = bytesOfText(REPEATS);
    const flat = (mode: modes.ModeId) => hexOf(modes.runChain(mode, KEY, IV, message).cipher.flat());
    // ECB and CBC with PKCS#7 padding, which Node adds by default.
    expect(flat('ecb')).toBe(await node('ecb', KEY, null, message));
    expect(flat('cbc')).toBe(await node('cbc', KEY, IV, message));
    // CTR: the 8-byte nonce (the IV's first half) followed by a 64-bit counter that starts at 1.
    const counter = [...IV.slice(0, 8), 0, 0, 0, 0, 0, 0, 0, 1];
    expect(flat('ctr')).toBe(await node('ctr', KEY, counter, message));
    // The same three answers as fixed values, from Node's crypto.createCipheriv (aes-128-ecb, aes-128-cbc with
    // PKCS#7, aes-128-ctr with the counter block 0001020304050607 0000000000000001), worked out outside this file.
    expect(flat('ecb')).toBe('541ff0c92b9251ae06c624c4a8ab2a85541ff0c92b9251ae06c624c4a8ab2a851eaa87fed2e5b8cd96a0798369ae116bcd47b6a86bce14473bb1b75f3cd6598a');
    expect(flat('cbc')).toBe('d4d884b41d73a43210dd016d64d82e52b0117a218182ee3bc8e39d9093fb3b275a3d1316b7b381b9cbf5bf4cdebfe6a52a9163597b77ca78c2f5340704a4aa05');
    expect(flat('ctr')).toBe('e56547624045e064ad17c811e4d007fd9a5de2390b223a234f8df59a398621818cd71543610c7e5974bdc0557824841aa094e445ec57d3050ebcd9fe08');
    // A short message and one that fills its block exactly.
    for (const text of ['Hello', 'YELLOW SUBMARINE']) {
      const m = bytesOfText(text);
      expect(hexOf(modes.runChain('cbc', KEY, IV, m).cipher.flat())).toBe(await node('cbc', KEY, IV, m));
      expect(hexOf(modes.runChain('ecb', KEY, IV, m).cipher.flat())).toBe(await node('ecb', KEY, null, m));
    }
  });
});
