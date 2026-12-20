import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { solveCrt } from '../../packs/publickey/crt';
import { checkCurve, curvePoints, multiply } from '../../packs/publickey/curve';
import { decrypt, encrypt } from '../../packs/publickey/elgamal';
import { split, testWitness } from '../../packs/publickey/millerRabin';
import { combine, drawCoefficients, sharesFrom } from '../../packs/publickey/shamir';
import { sign, verify } from '../../packs/publickey/signature';
import { modPow, rsaKeys } from '../../labs/numberTheory';
import { MAX_FRAMES } from '../index';
import {
  CRT,
  CURVE,
  ELGAMAL,
  MILLER_RABIN,
  SHAMIR,
  SIGNATURE,
  ids,
  kit,
  type CrtFrame,
  type CurveFrame,
  type ElGamalFrame,
  type MillerRabinFrame,
  type ShamirFrame,
  type SignatureFrame,
} from './publickey';

const framesOf = <T,>(id: string) => kit.frames(id) as T[];
/** What a reader would see as text: the markup with every tag taken out. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the public-key previews', () => {
  it('draws the six topics of the pack', () => {
    expect(ids).toEqual(['elgamal', 'elliptic-curves', 'digital-signatures', 'miller-rabin', 'chinese-remainder', 'secret-sharing']);
  });

  it.each(ids)('%s: a short run that draws without an error, with very little text', (id) => {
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

  it('answers only for its own topics', () => {
    expect(kit.frames('no-such-topic')).toBeUndefined();
    expect(kit.frames('toString')).toBeUndefined();
  });

  it.each(ids)('%s: every frame draws something new', (id) => {
    const drawn = kit.frames(id)!.map((frame) => renderToString(<kit.Picture frame={frame} />));
    for (let i = 1; i < drawn.length; i++) expect(drawn[i]).not.toBe(drawn[i - 1]);
  });

  it('gives the same frames every time', () => {
    for (const id of ids) expect(kit.frames(id)).toEqual(kit.frames(id));
  });
});

describe('the previews come from the topics\' own steps', () => {
  it('elgamal: the pair on the picture is the real ciphertext, and Bob gets the message back', () => {
    const { p, g, x, m, k } = ELGAMAL;
    const frames = framesOf<ElGamalFrame>('elgamal');
    const h = modPow(g, x, p);
    const pair = encrypt(p, g, h, m, k);
    const first = frames[0];
    expect([first.m, first.h, first.c1, first.c2, first.out, first.arrived]).toEqual([m, undefined, undefined, undefined, undefined, false]);
    const last = frames[frames.length - 1];
    expect(last.h).toBe(h);
    expect([last.c1, last.c2]).toEqual([pair.c1, pair.c2]);
    expect(last.out).toBe(decrypt(p, x, pair.c1, pair.c2));
    expect(last.out).toBe(m);
    expect(last.arrived).toBe(true);
    // The ciphertext is complete before it crosses to Bob, and a number never changes once it is known.
    for (const frame of frames) {
      if (frame.arrived) expect([frame.c1, frame.c2]).toEqual([pair.c1, pair.c2]);
      if (frame.out !== undefined) expect(frame.arrived).toBe(true);
    }
    // A box is marked as being worked on only until its number is in it.
    for (const frame of frames) if (frame.look) expect(frame[frame.look]).toBeUndefined();
    // The four numbers are all different, so none is mistaken for another.
    expect(new Set([m, h, pair.c1, pair.c2]).size).toBe(4);
  });

  it('elliptic-curves: every frame shows the whole curve, and the last marks k × P', () => {
    const { a, b, p, k, P } = CURVE;
    const curve = checkCurve(a, b, p);
    const frames = framesOf<CurveFrame>('elliptic-curves');
    for (const frame of frames) expect(frame.points.map(({ x, y }) => ({ x, y }))).toEqual(curvePoints(curve));
    // The first frame has only P on the board: R starts at the point at infinity, which is not drawn.
    expect(frames[0].points.filter((point) => point.tone)).toEqual([{ ...P, tone: 'plain' }]);
    const last = frames[frames.length - 1];
    const answer = multiply(curve, k, P)!;
    expect(last.points.filter((point) => point.tone === 'done')).toEqual([{ x: answer.x, y: answer.y, tone: 'done' }]);
    expect(last.points.filter((point) => point.tone === 'plain')).toEqual([{ ...P, tone: 'plain' }]);
  });

  it('digital-signatures: the signature is Alice\'s own, and Bob\'s two numbers match', () => {
    const { p, q, e, message } = SIGNATURE;
    const { n, d } = rsaKeys(p, q, e);
    const frames = framesOf<SignatureFrame>('digital-signatures');
    const first = frames[0];
    expect([first.h, first.s, first.h2, first.v, first.sent, first.verdict]).toEqual([undefined, undefined, undefined, undefined, false, undefined]);
    const last = frames[frames.length - 1];
    const s = sign(message, d, n);
    expect(last.s).toBe(s);
    expect(verify(message, s, e, n)).toBe(true);
    expect(last.verdict).toBe('valid');
    expect(last.v).toBe(last.h2);
    expect(last.h2).toBe(last.h);
    expect(last.v).toBe(modPow(s, e, n));
    expect(last.sent).toBe(true);
    // Bob works only after the message and signature have been sent.
    for (const frame of frames) if (frame.h2 !== undefined || frame.look === 'h2' || frame.look === 'v') expect(frame.sent).toBe(true);
    expect(frames.filter((frame) => frame.verdict !== undefined)).toHaveLength(1);
  });

  it('miller-rabin: each witness ends as its own test says, and the chain is as long as the real one', () => {
    const { n, witnesses } = MILLER_RABIN;
    const frames = framesOf<MillerRabinFrame>('miller-rabin');
    const first = frames[0];
    expect(first.rows.map((row) => row.a)).toEqual(witnesses);
    for (const row of first.rows) expect(row.cells).toEqual(Array(split(n).s).fill('faint'));
    const last = frames[frames.length - 1];
    // The witnesses are tried in order until one proves n composite; the rest are never started.
    const proving = witnesses.findIndex((a) => testWitness(n, a).proves);
    expect(proving).toBeGreaterThan(0);
    last.rows.forEach((row, w) => {
      const run = testWitness(n, row.a);
      const shown = row.cells.filter((tone) => tone !== 'faint');
      if (w > proving) {
        expect(shown).toEqual([]);
        expect(row.tone).toBe('idle');
        return;
      }
      expect(shown).toHaveLength(run.chain.length);
      expect(row.tone).toBe(run.proves ? 'danger' : 'done');
      expect(shown[shown.length - 1]).toBe(run.proves ? 'danger' : 'done');
    });
    // Cells are only ever filled in, never taken away.
    const filled = (frame: MillerRabinFrame) => frame.rows.flatMap((row) => row.cells).filter((tone) => tone !== 'faint').length;
    for (let i = 1; i < frames.length; i++) expect(filled(frames[i])).toBeGreaterThanOrEqual(filled(frames[i - 1]));
  });

  it('chinese-remainder: the board narrows to the one number that solves the system', () => {
    const frames = framesOf<CrtFrame>('chinese-remainder');
    const x = solveCrt(CRT);
    const M = CRT[0].m * CRT[1].m;
    for (const frame of frames) expect(frame.cells.map((cell) => cell.n)).toEqual(Array.from({ length: M }, (_, n) => n));
    expect(frames[0].cells.every((cell) => cell.tone === 'idle')).toBe(true);
    const last = frames[frames.length - 1];
    expect(last.x).toBe(x);
    expect(last.cells.filter((cell) => cell.tone === 'done').map((cell) => cell.n)).toEqual([x]);
    expect(last.cells.filter((cell) => cell.tone !== 'done').every((cell) => cell.tone === 'faint')).toBe(true);
    // The answer is drawn where its two remainders say: row a1, column a2.
    expect([x % last.rows, x % last.columns]).toEqual([CRT[0].a, CRT[1].a]);
    // The answer is in play in every frame, and written only at the end.
    for (const frame of frames) expect(frame.cells[x].tone).not.toBe('faint');
    expect(frames.filter((frame) => frame.x !== undefined)).toEqual([last]);
    expect(renderToString(<kit.Picture frame={last} />)).toContain(`>${x}<`);
  });

  it('secret-sharing: the dealt points are the real shares, and three of them bring the secret back', () => {
    const { p, secret, k, n, seed, chosen } = SHAMIR;
    const frames = framesOf<ShamirFrame>('secret-sharing');
    const shares = sharesFrom(drawCoefficients(secret, k, p, seed), n, p);
    for (const frame of frames) expect(frame.shares.map(({ x, y }) => ({ x, y }))).toEqual(shares);
    const first = frames[0];
    expect(first.secret).toEqual({ y: secret, tone: 'key' });
    expect(first.shares.every((share) => !share.dealt)).toBe(true);
    // The shares are dealt one at a time.
    expect(frames.slice(0, n + 1).map((frame) => frame.shares.filter((share) => share.dealt).length)).toEqual(Array.from({ length: n + 1 }, (_, i) => i));
    const last = frames[frames.length - 1];
    const rebuilt = combine(p, shares.filter((share) => chosen.includes(share.x))).secret;
    expect(last.secret).toEqual({ y: rebuilt, tone: 'done' });
    expect(rebuilt).toBe(secret);
    expect(last.shares.filter((share) => share.joined).map((share) => share.x)).toEqual(chosen);
    expect(last.shares.filter((share) => share.tone === 'done').map((share) => share.x)).toEqual(chosen);
    // Until the end no share is joined to the secret.
    for (const frame of frames.slice(0, -1)) expect(frame.shares.some((share) => share.joined)).toBe(false);
  });
});
