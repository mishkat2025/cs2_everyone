import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { utf8 } from '../../lib/hash';
import { encodePart, makeToken, signatureBytes, verifyToken } from '../../packs/auth/jwt';
import { runReplay } from '../../packs/auth/replay';
import { leakyCheck, runTiming } from '../../packs/auth/timing';
import { decodeBase32, hotp, totpCode } from '../../packs/auth/totp';
import { MAX_FRAMES } from '../index';
import { JWT_BYTES, JWT_INPUT, REPLAY_INPUT, TIMING_SECRET, TOTP_INPUT, ids, kit, type JwtFrame, type ReplayFrame, type TimingFrame, type TotpFrame } from './auth';

const framesOf = <T,>(id: string) => kit.frames(id) as T[];
/** The characters a learner would read in the picture: everything between the tags. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the authentication previews', () => {
  it('answers for its four topics and no others', () => {
    expect(ids).toEqual(['totp', 'jwt', 'timing-attack', 'replay-attack']);
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with little text', (id) => {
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

  it.each(ids)('%s: every frame changes the picture', (id) => {
    const pictures = kit.frames(id)!.map((frame) => renderToString(<kit.Picture frame={frame} />));
    for (let i = 1; i < pictures.length; i++) expect(pictures[i], `frame ${i}`).not.toBe(pictures[i - 1]);
  });

  it.each(ids)('%s: every shape is inside the picture and wide enough to see', (id) => {
    for (const frame of kit.frames(id)!) {
      const html = renderToString(<kit.Picture frame={frame} />);
      for (const [, x, y, w, h] of html.matchAll(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g)) {
        expect(Number(w)).toBeGreaterThanOrEqual(2);
        expect(Number(h)).toBeGreaterThanOrEqual(2);
        // A box that glides is drawn around its own middle and moved into place, so only its size is checked.
        if (Number(x) < 0) continue;
        expect(Number(x)).toBeGreaterThanOrEqual(6);
        expect(Number(y)).toBeGreaterThanOrEqual(6);
        expect(Number(x) + Number(w)).toBeLessThanOrEqual(74.001);
        expect(Number(y) + Number(h)).toBeLessThanOrEqual(50.001);
      }
    }
  });

  it.each(ids)('%s: the same frames every time', (id) => {
    expect(kit.frames(id)).toEqual(kit.frames(id));
  });
});

describe('the previews come from the topics\' own steps', () => {
  it('totp ends on the code HOTP gives for that key and that time, cut from the same offset', () => {
    const frames = framesOf<TotpFrame>('totp');
    const decoded = decodeBase32(TOTP_INPUT.secret);
    if ('error' in decoded) throw new Error(decoded.error);
    const working = hotp(decoded.bytes, Math.floor(TOTP_INPUT.time / TOTP_INPUT.period), TOTP_INPUT.digits);
    const last = frames[frames.length - 1];
    expect(last.code).toBe(working.code);
    expect(last.code).toBe(totpCode(decoded.bytes, TOTP_INPUT.time, TOTP_INPUT.period, TOTP_INPUT.digits));
    expect(last.offset).toBe(working.mac[19] & 0x0f);
    expect(frames[0].stage).toBe('key');
    expect(last.stage).toBe('check');
    // The six digits are only drawn once the run has reached them.
    expect(textOf(renderToString(<kit.Picture frame={frames[0]} />))).not.toContain(working.code[0] + working.code[1]);
    expect(textOf(renderToString(<kit.Picture frame={last} />))).toContain([...working.code].join(''));
  });

  it('jwt ends with the server refusing the edited token, on the bytes where the two signatures differ', () => {
    const frames = framesOf<JwtFrame>('jwt');
    const key = utf8(JWT_INPUT.serverKey);
    // Worked out here, without the run: the signature that was issued, and the one the edited token needs.
    const issued = signatureBytes(key, `${encodePart(JWT_INPUT.issuedHeader)}.${encodePart(JWT_INPUT.issuedPayload)}`);
    const needed = signatureBytes(key, `${encodePart(JWT_INPUT.sentHeader)}.${encodePart(JWT_INPUT.sentPayload)}`);
    const last = frames[frames.length - 1];
    expect(last.same).toEqual(Array.from({ length: JWT_BYTES }, (_, i) => issued[i] === needed[i]));
    expect(last.changed).toEqual({ header: false, payload: true, signature: false });
    const issuedSignature = makeToken(JWT_INPUT.issuedHeader, JWT_INPUT.issuedPayload, key).split('.')[2];
    const sentToken = `${encodePart(JWT_INPUT.sentHeader)}.${encodePart(JWT_INPUT.sentPayload)}.${issuedSignature}`;
    const check = verifyToken(sentToken, { key, allowNone: JWT_INPUT.allowNone, checkExpiry: JWT_INPUT.checkExpiry, now: JWT_INPUT.now });
    expect(last.accepted).toBe(check.accepted);
    expect(last.accepted).toBe(false);
    expect(last.failed).toBe(true);
    expect(last.phase).toBe(check.steps[check.steps.length - 1].phase);
    expect(frames[0].phase).toBe('encode');
  });

  it('timing-attack ends with the whole secret, won one digit at a time by the tallest bar', () => {
    const frames = framesOf<TimingFrame>('timing-attack');
    const result = runTiming(TIMING_SECRET, false);
    if ('error' in result) throw new Error(result.error);
    const last = frames[frames.length - 1];
    expect(last.known).toBe(result.trace.recovered);
    expect(last.known).toBe(TIMING_SECRET);
    expect(leakyCheck(TIMING_SECRET, last.known).equal).toBe(true);
    expect(last.step).toBe('found');
    expect(frames[0].known).toBe('');
    // The known part only grows, and every step that settles a digit is shown.
    for (let i = 1; i < frames.length; i++) expect(frames[i].known.startsWith(frames[i - 1].known)).toBe(true);
    expect(frames.filter((frame) => frame.step === 'pick').map((frame) => frame.known)).toEqual(['c', 'c0', 'c0d']);
    // On a pick the chosen digit's bar is the one tall bar, and it is as tall as the leaky check says.
    for (const frame of frames.filter((one) => one.step === 'pick')) {
      const tallest = Math.max(...(frame.costs as number[]));
      expect(frame.costs.filter((cost) => cost === tallest)).toHaveLength(1);
      const guess = frame.known + '-'.repeat(TIMING_SECRET.length - frame.known.length);
      expect(tallest).toBe(leakyCheck(TIMING_SECRET, guess).compared);
    }
  });

  it('replay-attack shows the real message accepted and the replay and the edited copy refused', () => {
    const frames = framesOf<ReplayFrame>('replay-attack');
    const result = runReplay(REPLAY_INPUT);
    if ('error' in result) throw new Error(result.error);
    const verdicts = result.trace.rows.flatMap((row) => (row.kind === 'work' && row.verdict ? [row.verdict.accepted] : []));
    expect(frames.flatMap((frame) => (frame.verdict ? [frame.verdict.accepted] : []))).toEqual(verdicts);
    expect(verdicts).toEqual([true, false, false]);
    // The frame after the replayed message is the server's answer to it.
    const replay = frames.findIndex((frame) => frame.packet.tone === 'replay' && !frame.verdict);
    expect(replay).toBeGreaterThan(0);
    expect(frames[replay].packet.at).toBe('server');
    expect(frames[replay + 1].verdict).toEqual({ accepted: result.trace.replayAccepted, from: 'attacker' });
    expect(result.trace.replayAccepted).toBe(false);
    const last = frames[frames.length - 1];
    expect(last.verdict).toEqual({ accepted: false, from: 'attacker' });
    expect(last.packet.thrown).toBe(true);
    // The listener has her copy from the moment the real message is sent, not before.
    const genuine = frames.findIndex((frame) => frame.packet.tone === 'genuine');
    expect(frames.map((frame) => frame.recorded)).toEqual(frames.map((_, i) => i >= genuine));
    // The messages are the trace's own, in order, less the listener's hello.
    const messages = result.trace.rows.flatMap((row) => (row.kind === 'message' && row.id !== 'hello-2' ? [row.tone] : []));
    expect(frames.filter((frame) => !frame.verdict).map((frame) => frame.packet.tone)).toEqual(messages);
  });
});
