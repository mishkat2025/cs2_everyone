// Trace adapters of the integrity pack: each trace says the same as the page's own steps (the shared contract),
// its result is the generator's own answer, and the answers are checked against known vectors and against
// independent computations made with the platform's WebCrypto (Node's crypto module, via globalThis.crypto).

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { concat, toHex, utf8 } from '../../lib/hash';
import { runBirthday } from './birthday';
import { runHmac, type HmacInput } from './hmac';
import { runExtension, type ExtensionInput } from './lengthExtension';
import { runMerkle, type MerkleInput } from './merkle';
import { birthdayTrace, extensionTrace, hmacTrace, merkleTrace } from './trace';

const subtle = globalThis.crypto.subtle;
const nodeSha256 = async (data: Uint8Array) => new Uint8Array(await subtle.digest('SHA-256', data as BufferSource));
const nodeHmac = async (key: Uint8Array, data: Uint8Array) => {
  const k = await subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle.sign('HMAC', k, data as BufferSource));
};

const must = <T>(result: { run?: T; error?: string }): T => {
  expect(result.error).toBeUndefined();
  return result.run!;
};

// ---------------------------------------------------------------- HMAC

// The page's first preset (HmacPage.tsx PRESETS[0]) and its default tamper / other-key texts.
const HMAC_DEFAULT: HmacInput = { key: 'shared-key-42', message: 'Pay Bob 10 pounds', mishap: 'none', tampered: 'Pay Eve 90 pounds', otherKey: 'shared-key-43' };

describe('hmac trace', () => {
  it.each([
    ['default', HMAC_DEFAULT],
    ['tampered', { ...HMAC_DEFAULT, mishap: 'tamper' } as HmacInput],
    ['long key', { ...HMAC_DEFAULT, key: 'a-very-long-key-'.repeat(5) }],
  ])('keeps the contract: %s', (_, input) => {
    const run = must(runHmac(input));
    expectTraceContract(hmacTrace(run), 'hmac', run.steps);
  });

  it('RFC 4231 test case 2, confirmed with WebCrypto HMAC', async () => {
    const vector = '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843';
    const run = must(runHmac({ ...HMAC_DEFAULT, key: 'Jefe', message: 'what do ya want for nothing?' }));
    expect(toHex(run.sender.tag)).toBe(vector);
    expect(toHex(await nodeHmac(utf8('Jefe'), utf8('what do ya want for nothing?')))).toBe(vector);
    expect(hmacTrace(run).result.summary).toContain(vector);
  });

  it('the default tag and the long-key tag match WebCrypto HMAC', async () => {
    for (const key of [HMAC_DEFAULT.key, 'a-very-long-key-'.repeat(5)]) {
      const run = must(runHmac({ ...HMAC_DEFAULT, key }));
      expect(toHex(run.sender.tag)).toBe(toHex(await nodeHmac(utf8(key), utf8(HMAC_DEFAULT.message))));
    }
  });

  it("the result is the generator's own answer", () => {
    for (const mishap of ['none', 'tamper', 'wrong-key'] as const) {
      const run = must(runHmac({ ...HMAC_DEFAULT, mishap }));
      const trace = hmacTrace(run);
      expect(trace.steps.at(-1)!.change.kind).toBe('compare');
      expect(trace.result.summary).toContain(toHex(run.sender.tag));
      expect(trace.result.summary).toContain(run.valid ? 'accepted' : 'rejected');
      expect(run.valid).toBe(mishap === 'none');
      expect(trace.result.stats).toEqual({ rowsXored: 8, senderHashes: 2 });
    }
  });

  it('empty input gives a message and no steps', () => {
    for (const bad of [{ ...HMAC_DEFAULT, key: '' }, { ...HMAC_DEFAULT, message: '' }]) {
      const result = runHmac(bad);
      expect(result.error).toMatch(/empty/);
      expect(result.run).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------- Merkle tree

// The page's first preset (MerklePage.tsx PRESETS[0]): six payments, prove leaf 2.
const PAYMENTS = ['Amy pays Bob 5', 'Bob pays Cal 2', 'Cal pays Dee 9', 'Dee pays Eve 4', 'Eve pays Fay 7', 'Fay pays Gus 3', 'Gus pays Hal 8', 'Hal pays Amy 1'];
const MERKLE_DEFAULT: MerkleInput = { leaves: PAYMENTS.slice(0, 6), prove: 2, tamper: false, changed: 'Cal pays Dee 90' };

/**
 * An independent Merkle tree hash, written the way RFC 6962 section 2.1 defines it: split the list at the
 * largest power of two smaller than its length, with a 00 byte before a leaf and 01 before a pair. The page
 * builds bottom up and moves an odd hash up unchanged instead, so agreeing here checks both the hashing and
 * that the two ways give the same tree.
 */
async function rfc6962Root(leaves: Uint8Array[]): Promise<Uint8Array> {
  if (leaves.length === 1) return nodeSha256(concat(new Uint8Array([0]), leaves[0]));
  let k = 1;
  while (k * 2 < leaves.length) k *= 2;
  const left = await rfc6962Root(leaves.slice(0, k));
  const right = await rfc6962Root(leaves.slice(k));
  return nodeSha256(concat(new Uint8Array([1]), left, right));
}

describe('merkle-tree trace', () => {
  it.each([
    ['default', MERKLE_DEFAULT],
    ['changed leaf', { ...MERKLE_DEFAULT, tamper: true }],
    ['five leaves', { leaves: PAYMENTS.slice(0, 5), prove: 4, tamper: false, changed: 'x' }],
  ])('keeps the contract: %s', (_, input) => {
    const run = must(runMerkle(input));
    expectTraceContract(merkleTrace(run), 'merkle-tree', run.steps);
  });

  it('the root of the page default matches an independent RFC 6962 computation with WebCrypto SHA-256', async () => {
    const run = must(runMerkle(MERKLE_DEFAULT));
    expect(toHex(run.tree.root.hash)).toBe(toHex(await rfc6962Root(MERKLE_DEFAULT.leaves.map(utf8))));
  });

  it('the root matches the independent computation for 4 to 8 leaves', async () => {
    for (let n = 4; n <= 8; n++) {
      const run = must(runMerkle({ ...MERKLE_DEFAULT, leaves: PAYMENTS.slice(0, n) }));
      expect(toHex(run.tree.root.hash), `${n} leaves`).toBe(toHex(await rfc6962Root(PAYMENTS.slice(0, n).map(utf8))));
    }
  });

  it("the result is the generator's own answer", () => {
    for (const tamper of [false, true]) {
      const run = must(runMerkle({ ...MERKLE_DEFAULT, tamper }));
      const trace = merkleTrace(run);
      expect(trace.steps.at(-1)!.change.kind).toBe('compare');
      expect(run.accepted).toBe(!tamper);
      expect(trace.result.summary).toContain(toHex(run.tree.root.hash));
      expect(trace.result.summary).toContain(run.accepted ? 'accepted' : 'rejected');
      expect(trace.result.stats).toEqual({ built: run.tree.nodes.length, gathered: run.proof.length, checked: run.proof.length + 1 });
    }
  });

  it('empty input gives a message and no steps', () => {
    const empty = runMerkle({ ...MERKLE_DEFAULT, leaves: ['a', '', 'c', 'd'] });
    expect(empty.error).toMatch(/empty/);
    expect(empty.run).toBeUndefined();
    const few = runMerkle({ ...MERKLE_DEFAULT, leaves: ['a', 'b'] });
    expect(few.error).toMatch(/4 to 8/);
    expect(few.run).toBeUndefined();
  });
});

// ---------------------------------------------------------------- Birthday attack

describe('birthday-attack trace', () => {
  // [bits, seed]: the page default (12 bits, seed 22) and two other presets.
  const cases: [number, number][] = [
    [12, 22],
    [8, 3],
    [16, 10],
  ];

  it.each(cases)('keeps the contract: %i bits, seed %i', (bits, seed) => {
    const run = must(runBirthday(bits, seed));
    expectTraceContract(birthdayTrace(run), 'birthday-attack', run.steps);
  });

  it.each(cases)('the collision is real: %i bits, seed %i, checked with WebCrypto SHA-256', async (bits, seed) => {
    const run = must(runBirthday(bits, seed));
    const a = run.tries[run.first].message;
    const b = run.tries[run.second].message;
    expect(a).not.toBe(b);
    const top = (digest: Uint8Array) => (((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0) >>> (32 - bits);
    const ha = await nodeSha256(utf8(a));
    const hb = await nodeSha256(utf8(b));
    expect(top(ha)).toBe(top(hb));
    expect(toHex(ha)).toBe(run.fullFirst);
    expect(toHex(hb)).toBe(run.fullSecond);
  });

  it("the result is the generator's own answer", () => {
    const run = must(runBirthday(12, 22));
    const trace = birthdayTrace(run);
    expect(trace.steps.at(-1)!.change.kind).toBe('check');
    expect(trace.result.stats).toEqual({ tries: run.tries.length });
    expect(trace.result.summary).toContain(run.tries[run.first].message);
    expect(trace.result.summary).toContain(run.tries[run.second].message);
    expect(trace.result.summary).toContain(`After ${run.tries.length} tries`);
  });

  it('invalid input gives a message and no steps', () => {
    expect(runBirthday(4, 1).error).toMatch(/8 to 24/);
    expect(runBirthday(12, 0).error).toMatch(/seed/);
    expect(runBirthday(12.5, 22).run).toBeUndefined();
    expect(runBirthday(Number.NaN, 22).run).toBeUndefined();
  });
});

// ---------------------------------------------------------------- Length extension attack

// The page's first preset (LengthExtensionPage.tsx PRESETS[0]), with the guess at the real secret length.
const EXT_DEFAULT: ExtensionInput = { mode: 'plain', secret: 'k3y-0042-example', message: 'user=alice&role=reader', extra: '&role=admin', guess: 16 };

/** SHA-256's padding for an input of `length` bytes, written out again here from FIPS 180-4 section 5.1.1. */
function fipsPadding(length: number): Uint8Array {
  let zeros = 0;
  while ((length + 1 + zeros + 8) % 64 !== 0) zeros++;
  const out = new Uint8Array(1 + zeros + 8);
  out[0] = 0x80;
  let bits = BigInt(length) * 8n;
  for (let i = out.length - 1; i >= out.length - 8; i--) {
    out[i] = Number(bits & 0xffn);
    bits >>= 8n;
  }
  return out;
}

describe('length-extension trace', () => {
  it.each([
    ['default', EXT_DEFAULT],
    ['HMAC', { ...EXT_DEFAULT, mode: 'hmac' } as ExtensionInput],
    ['wrong guess', { ...EXT_DEFAULT, guess: 12 }],
  ])('keeps the contract: %s', (_, input) => {
    const run = must(runExtension(input));
    expectTraceContract(extensionTrace(run), 'length-extension', run.steps);
  });

  it('the forged tag equals the real SHA-256 of secret + message + padding + extra (WebCrypto)', async () => {
    for (const input of [EXT_DEFAULT, { ...EXT_DEFAULT, secret: 'another-made-up-secret', message: 'file=report-2026.pdf&owner=bob&expires=never', extra: '&owner=eve', guess: 22 }]) {
      const run = must(runExtension(input));
      const secret = utf8(input.secret);
      const message = utf8(input.message);
      const forged = concat(message, fipsPadding(secret.length + message.length), utf8(input.extra));
      expect(toHex(run.forged)).toBe(toHex(forged));
      expect(toHex(run.forgedTag)).toBe(toHex(await nodeSha256(concat(secret, forged))));
      expect(run.accepted).toBe(true);
    }
  });

  it('the tag the attacker starts from is the real SHA-256 of secret + message (WebCrypto)', async () => {
    const run = must(runExtension(EXT_DEFAULT));
    expect(toHex(run.tag)).toBe(toHex(await nodeSha256(utf8(EXT_DEFAULT.secret + EXT_DEFAULT.message))));
  });

  it('against HMAC the forged tag is not the real HMAC of the forged message (WebCrypto)', async () => {
    const run = must(runExtension({ ...EXT_DEFAULT, mode: 'hmac' }));
    const real = await nodeHmac(utf8(EXT_DEFAULT.secret), run.forged);
    expect(toHex(run.serverTag)).toBe(toHex(real));
    expect(toHex(run.forgedTag)).not.toBe(toHex(real));
    expect(toHex(run.tag)).toBe(toHex(await nodeHmac(utf8(EXT_DEFAULT.secret), utf8(EXT_DEFAULT.message))));
    expect(run.accepted).toBe(false);
  });

  it("the result is the generator's own answer", () => {
    for (const input of [EXT_DEFAULT, { ...EXT_DEFAULT, mode: 'hmac' } as ExtensionInput, { ...EXT_DEFAULT, guess: 12 }]) {
      const run = must(runExtension(input));
      const trace = extensionTrace(run);
      expect(trace.steps.at(-1)!.change.kind).toBe('check');
      expect(trace.result.summary).toContain(toHex(run.forgedTag));
      expect(trace.result.summary).toContain(run.accepted ? 'accepts' : 'rejects');
      expect(trace.result.stats).toEqual({ serverBlocks: run.blocks.length });
    }
  });

  it('empty and invalid input give a message and no steps', () => {
    expect(runExtension({ ...EXT_DEFAULT, secret: '' }).error).toMatch(/empty/);
    expect(runExtension({ ...EXT_DEFAULT, extra: '' }).error).toMatch(/empty/);
    expect(runExtension({ ...EXT_DEFAULT, guess: 0 }).error).toMatch(/1 to 64/);
    expect(runExtension({ ...EXT_DEFAULT, guess: Number.NaN }).run).toBeUndefined();
    expect(runExtension({ ...EXT_DEFAULT, message: '' }).run).toBeUndefined();
  });
});
