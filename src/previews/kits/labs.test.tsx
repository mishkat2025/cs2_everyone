import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { modPow, powTrace, rsaKeys } from '../../labs/numberTheory';
import { sha256 } from '../../labs/sha256';
import { MAX_FRAMES } from '../index';
import { DH, MESSAGE, RSA, ids, kit, topBits, type DhFrame, type RsaFrame, type ShaFrame } from './labs';

/** What a picture says in characters, with the tags taken out. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the lab previews', () => {
  it('draws the three labs', () => {
    expect(ids).toEqual(['rsa', 'diffie-hellman', 'sha-256']);
  });

  it.each(ids)('%s: a short run that draws without an error', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(textOf(html).length).toBeLessThanOrEqual(16);
    }
  });

  it.each(ids)('%s: every frame draws something new', (id) => {
    const pictures = kit.frames(id)!.map((frame) => renderToString(<kit.Picture frame={frame} />));
    for (let i = 1; i < pictures.length; i++) expect(pictures[i]).not.toBe(pictures[i - 1]);
  });

  it('answers only for its own topics', () => {
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });
});

describe('the lab previews come from the labs\' own functions', () => {
  it('rsa: the ciphertext that crosses is M^e mod n, and Bob reads the message Alice started with', () => {
    const frames = kit.frames('rsa') as RsaFrame[];
    const keys = rsaKeys(RSA.p, RSA.q, RSA.e);
    const c = modPow(RSA.m, keys.e, keys.n);
    const first = frames[0];
    expect(first).toMatchObject({ m: RSA.m, published: false, sent: false });
    expect([first.d, first.e, first.c, first.read]).toEqual([undefined, undefined, undefined, undefined]);
    const last = frames[frames.length - 1];
    expect(last).toMatchObject({ d: keys.d, e: keys.e, published: true, c, working: false, sent: true });
    expect(last.read).toBe(modPow(c, keys.d, keys.n));
    expect(last.read).toBe(RSA.m);
    // The known answers for the page's first example.
    expect([keys.d, c]).toEqual([37, 26]);
    // The ciphertext never crosses before the public key has, and Bob never reads before it arrives.
    for (const frame of frames) {
      if (frame.c !== undefined) expect(frame.published).toBe(true);
      if (frame.read !== undefined) expect(frame.sent).toBe(true);
      if (frame.sent) expect(frame.c).toBe(c);
    }
    expect(renderToString(<kit.Picture frame={last} />)).toContain(`>${c}<`);
    // While Alice works, the box shows results the square-and-multiply working really passes through, in order.
    const results = powTrace(RSA.m, keys.e, keys.n).rows.map((row) => row.y);
    let from = 0;
    for (const frame of frames.filter((one) => one.working)) {
      const at = results.indexOf(frame.c!, from);
      expect(at).toBeGreaterThanOrEqual(from);
      from = at + 1;
    }
  });

  it('diffie-hellman: both sides end with the same key, g^(ab) mod p', () => {
    const frames = kit.frames('diffie-hellman') as DhFrame[];
    const publicA = modPow(DH.g, DH.a, DH.p);
    const publicB = modPow(DH.g, DH.b, DH.p);
    const key = modPow(DH.g, DH.a * DH.b, DH.p);
    expect(frames[0]).toEqual({ kind: 'dh', sentA: false, sentB: false });
    const last = frames[frames.length - 1];
    expect(last).toEqual({ kind: 'dh', a: DH.a, b: DH.b, publicA, sentA: true, publicB, sentB: true, keyAlice: key, keyBob: key });
    expect(key).toBe(modPow(publicB, DH.a, DH.p));
    expect(key).toBe(modPow(publicA, DH.b, DH.p));
    // The known answers for the page's first example.
    expect([publicA, publicB, key]).toEqual([21, 4, 18]);
    // Nobody has a key before both public values have crossed.
    for (const frame of frames) {
      if (frame.keyAlice !== undefined || frame.keyBob !== undefined) expect(frame.sentA && frame.sentB).toBe(true);
    }
    expect(renderToString(<kit.Picture frame={last} />).split(`>${key}<`).length - 1).toBe(2);
  });

  it('sha-256: the last frame is the digest, and the first is the starting hash', () => {
    const frames = kit.frames('sha-256') as ShaFrame[];
    const trace = sha256(MESSAGE);
    // The official test vector for "abc".
    const digest = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
    expect(trace.digest).toBe(digest);
    const last = frames[frames.length - 1];
    expect(last.stage).toBe('digest');
    expect(last.words).toEqual(trace.words);
    // Each column shows the first hex digit of one of the digest's eight words.
    const shown = last.words.map((word) => parseInt(topBits(word).map((on) => (on ? 1 : 0)).join(''), 2).toString(16));
    expect(shown).toEqual([0, 8, 16, 24, 32, 40, 48, 56].map((at) => digest[at]));
    expect(frames[0]).toMatchObject({ stage: 'start', words: trace.blocks[0].hashBefore });
    // The frames between are states the rounds really pass through, in order.
    const rounds = trace.blocks[0].rounds;
    let from = 0;
    for (const frame of frames.slice(1, -1)) {
      expect(frame.stage).toBe('round');
      const at = rounds.findIndex((round, i) => i >= from && round.after.join() === frame.words.join());
      expect(at).toBeGreaterThanOrEqual(from);
      from = at + 1;
    }
    expect(frames[frames.length - 2].words).toEqual(rounds[63].after);
    // Only the message is written out.
    expect(textOf(renderToString(<kit.Picture frame={last} />))).toBe(MESSAGE);
  });
});
