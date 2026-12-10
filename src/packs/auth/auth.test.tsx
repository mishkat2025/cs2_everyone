// Tests for the authentication pack: the logic against the RFC test vectors
// and answers worked out independently with Python, every page drawn once, and
// every picture drawn at every step of every example.

import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { fromBase64, toHex, utf8 } from '../../lib/hash';
import { topics } from './index';
import { ISSUED_HEADER, ISSUED_PAYLOAD, JwtPicture, PRESETS as JWT_PRESETS } from './JwtPage';
import { PRESETS as REPLAY_PRESETS, SequenceDiagram } from './ReplayPage';
import { PRESETS as TIMING_PRESETS, TimingPicture } from './TimingPage';
import { PRESETS as TOTP_PRESETS, TotpPicture } from './TotpPage';
import { COMMON_KEYS, JWT_PSEUDOCODE, guessKey, makeToken, runJwt, verifyToken, type JwtInput } from './jwt';
import { challenge, checkPacket, macOf, runReplay, type ReplayInput } from './replay';
import { ALPHABET, constantTimeCheck, leakyCheck, runTiming } from './timing';
import { TOTP_PSEUDOCODE, counterBytes, decodeBase32, encodeBase32, hotp, runTotp, totpCode } from './totp';

const page = (id: string) => topics.find((topic) => topic.id === id)!;
const draws = (id: string) => {
  const html = renderToString(page(id).render());
  expect(html.length).toBeGreaterThan(200);
};

/* ---------- One-time codes ---------- */

describe('one-time codes', () => {
  // The secret of both RFCs: the 20 ASCII bytes "12345678901234567890".
  const rfcKey = utf8('12345678901234567890');
  const rfcSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

  it('decodes and encodes Base32', () => {
    const decoded = decodeBase32(rfcSecret);
    expect('bytes' in decoded && toHex(decoded.bytes)).toBe(toHex(rfcKey));
    expect(encodeBase32(rfcKey)).toBe(rfcSecret);
    // RFC 4648 section 10: "foobar" is MZXW6YTBOI.
    expect(encodeBase32(utf8('foobar'))).toBe('MZXW6YTBOI');
    const spaced = decodeBase32('jbsw y3dp-ehpk 3pxp');
    expect('bytes' in spaced && toHex(spaced.bytes)).toBe('48656c6c6f21deadbeef');
  });

  it('matches the HOTP values of RFC 4226, appendix D', () => {
    const codes = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
    codes.forEach((code, counter) => expect(hotp(rfcKey, counter).code).toBe(code));
    // The intermediate values the RFC prints for counter 0 and counter 1.
    const zero = hotp(rfcKey, 0);
    expect(toHex(zero.mac)).toBe('cc93cf18508d94934c64b65d8ba7667fb7cde4b0');
    // The RFC prints the four bytes after the top bit is cleared: 4c93cf18.
    expect(zero.offset).toBe(0);
    expect(toHex(zero.four)).toBe('cc93cf18');
    expect(zero.number.toString(16)).toBe('4c93cf18');
    expect(zero.number).toBe(1284755224);
    // The decimal column of the RFC's table: the 31-bit number before the last six digits are cut off.
    const numbers = [1284755224, 1094287082, 137359152, 1726969429, 1640338314, 868254676, 1918287922, 82162583, 673399871, 645520489];
    numbers.forEach((number, counter) => expect(hotp(rfcKey, counter).number).toBe(number));
  });

  it('matches the TOTP values of RFC 6238, appendix B (SHA-1, 8 digits)', () => {
    const vectors: [number, string][] = [
      [59, '94287082'],
      [1111111109, '07081804'],
      [1111111111, '14050471'],
      [1234567890, '89005924'],
      [2000000000, '69279037'],
      [20000000000, '65353130'],
    ];
    for (const [time, code] of vectors) {
      expect(totpCode(rfcKey, time, 30, 8)).toBe(code);
      const result = runTotp({ secret: rfcSecret, time, digits: 8, period: 30 });
      expect('trace' in result && result.trace.code).toBe(code);
    }
    // The counter for the last vector does not fit in 32 bits: 0x27bc86aa.
    expect(toHex(counterBytes(Math.floor(20000000000 / 30)))).toBe('0000000027bc86aa');
    expect(toHex(counterBytes(2 ** 40 + 5))).toBe('0000010000000005');
  });

  it('agrees with Python on an ordinary authenticator secret', () => {
    // hmac.new(b32decode('JBSWY3DPEHPK3PXP'), pack('>Q', t // 30), sha1)
    const first = runTotp({ secret: 'JBSWY3DPEHPK3PXP', time: 59, digits: 6, period: 30 });
    if (!('trace' in first)) throw new Error(first.error);
    expect(toHex(first.trace.mac)).toBe('853f79b6650a9e3c5a81f179a209253bcbbe7402');
    expect(first.trace.offset).toBe(2);
    expect(first.trace.number).toBe(2041996554);
    expect(first.trace.code).toBe('996554');
    const second = runTotp({ secret: 'JBSWY3DPEHPK3PXP', time: 1700000000, digits: 6, period: 30 });
    expect('trace' in second && second.trace.code).toBe('324550');
  });

  it('keeps one code for a whole time step and changes it at the next', () => {
    const key = utf8('12345678901234567890');
    expect(totpCode(key, 30)).toBe(totpCode(key, 59));
    expect(totpCode(key, 60)).not.toBe(totpCode(key, 59));
    const result = runTotp({ secret: rfcSecret, time: 59, digits: 6, period: 30 });
    if (!('trace' in result)) throw new Error(result.error);
    expect(result.trace.counter).toBe(1);
    expect(result.trace.into).toBe(29);
    expect(result.trace.left).toBe(1);
  });

  it('gives one step per stage, each on a line of the pseudocode', () => {
    const result = runTotp({ secret: rfcSecret, time: 59, digits: 6, period: 30 });
    if (!('trace' in result)) throw new Error(result.error);
    expect(result.trace.steps).toHaveLength(10);
    for (const step of result.trace.steps) {
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeLessThan(TOTP_PSEUDOCODE.length);
    }
  });

  it('explains bad input instead of throwing', () => {
    const error = (secret: string, time = 59, digits = 6, period = 30) => {
      const result = runTotp({ secret, time, digits, period });
      return 'error' in result ? result.error : '';
    };
    expect(error('')).toMatch(/Base32/);
    expect(error('JBSW1')).toMatch(/"1" is not a Base32 character/);
    expect(error('JBSW')).toMatch(/too short/);
    expect(error('A'.repeat(200))).toMatch(/too long/);
    expect(error(rfcSecret, -1)).toMatch(/whole number/);
    expect(error(rfcSecret, 1.5)).toMatch(/whole number/);
    expect(error(rfcSecret, NaN)).toMatch(/whole number/);
    expect(error(rfcSecret, 1e15)).toMatch(/too large/);
    expect(error(rfcSecret, 59, 7)).toMatch(/6 or 8/);
    expect(error(rfcSecret, 59, 6, 0)).toMatch(/time step/);
  });

  it('draws the page', () => draws('totp'));
});

/* ---------- JSON Web Tokens ---------- */

describe('JSON Web Tokens', () => {
  const base: JwtInput = {
    issuedHeader: '{"alg":"HS256","typ":"JWT"}',
    issuedPayload: '{"sub":"alice","role":"user","exp":1700003600}',
    serverKey: 'f3Zk9-Qm2x-Lw7T-p0Ha',
    sentHeader: '{"alg":"HS256","typ":"JWT"}',
    sentPayload: '{"sub":"alice","role":"user","exp":1700003600}',
    signature: 'issued',
    guessKey: '',
    allowNone: false,
    checkExpiry: true,
    now: 1700000000,
  };
  const run = (changes: Partial<JwtInput> = {}) => {
    const result = runJwt({ ...base, ...changes });
    if (!('run' in result)) throw new Error(result.error);
    return result.run;
  };
  const options = { allowNone: false, checkExpiry: true, now: 1300000000 };

  it('signs the example of RFC 7515, appendix A.1', () => {
    const header = '{"typ":"JWT",\r\n "alg":"HS256"}';
    const payload = '{"iss":"joe",\r\n "exp":1300819380,\r\n "http://example.com/is_root":true}';
    const key = fromBase64('AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow');
    const token = makeToken(header, payload, key);
    expect(token).toBe(
      'eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
    );
    const checked = verifyToken(token, { ...options, key });
    expect(checked.accepted).toBe(true);
    expect(checked.payload?.iss).toBe('joe');
    // One second after it expires the same token is refused.
    expect(verifyToken(token, { ...options, key, now: 1300819380 }).accepted).toBe(false);
  });

  it('checks the well-known example token signed with "your-256-bit-secret"', () => {
    const token =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    expect(verifyToken(token, { ...options, key: utf8('your-256-bit-secret') }).accepted).toBe(true);
    const wrong = verifyToken(token, { ...options, key: utf8('another key') });
    expect(wrong.accepted).toBe(false);
    expect(wrong.reason).toBe('Signature does not match');
    // The key is in the list of common keys, so guessing finds it.
    const guesses = guessKey(token, COMMON_KEYS);
    expect(guesses.filter((guess) => guess.match).map((guess) => guess.word)).toEqual(['your-256-bit-secret']);
  });

  it('issues the token Python computes for the page defaults', () => {
    const story = run();
    expect(story.issuedToken).toBe(
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhbGljZSIsInJvbGUiOiJ1c2VyIiwiZXhwIjoxNzAwMDAzNjAwfQ.urmHpAZILU4xcHfPcQGDb_nyAt4vSSPBjjW-3JD4bkg',
    );
    expect(story.genuine).toBe(true);
    expect(story.check.accepted).toBe(true);
    expect(story.shouldAccept).toBe(true);
    expect(story.check.reason).toBe('alice, role user');
    // Three steps of issuing and eight of checking.
    expect(story.steps).toHaveLength(11);
    for (const step of story.steps) expect(step.line).toBeLessThan(JWT_PSEUDOCODE.length);
  });

  it('catches a payload changed after signing', () => {
    const story = run({ sentPayload: '{"sub":"alice","role":"admin","exp":1700003600}' });
    expect(story.changed).toEqual({ header: false, payload: true, signature: false });
    expect(story.check.accepted).toBe(false);
    expect(story.check.reason).toBe('Signature does not match');
    expect(story.check.differing).toBeGreaterThan(20);
    expect(story.steps[story.steps.length - 1].failed).toBe(true);
    expect(story.shouldAccept).toBe(false);
  });

  it('lets an unsigned token through only when the server accepts alg none', () => {
    const forged = { sentHeader: '{"alg":"none","typ":"JWT"}', sentPayload: '{"sub":"alice","role":"admin","exp":1700003600}', signature: 'none' as const };
    const careless = run({ ...forged, allowNone: true });
    expect(careless.check.accepted).toBe(true);
    expect(careless.check.skippedSignature).toBe(true);
    expect(careless.shouldAccept).toBe(false);
    expect(careless.sentToken.endsWith('.')).toBe(true);
    const careful = run({ ...forged, allowNone: false });
    expect(careful.check.accepted).toBe(false);
    expect(careful.check.reason).toBe('Algorithm none refused');
    // Spelling it "None" must not get round the check either.
    expect(run({ ...forged, sentHeader: '{"alg":"None"}' }).check.accepted).toBe(false);
    // An HS256 header with the signature cut off is a plain mismatch.
    expect(run({ signature: 'none' }).check.reason).toBe('Signature does not match');
  });

  it('accepts a token signed again with a guessed key only if the guess is right', () => {
    const forged = { sentPayload: '{"sub":"alice","role":"admin","exp":1700003600}', signature: 'resigned' as const };
    const weak = run({ ...forged, serverKey: 'secret', guessKey: 'secret' });
    expect(weak.check.accepted).toBe(true);
    expect(weak.shouldAccept).toBe(false);
    expect(weak.check.reason).toBe('alice, role admin');
    expect(run({ ...forged, guessKey: 'secret' }).check.accepted).toBe(false);
    expect(guessKey(run({ serverKey: 'secret' }).issuedToken, COMMON_KEYS).some((guess) => guess.match)).toBe(true);
    expect(guessKey(run().issuedToken, COMMON_KEYS).some((guess) => guess.match)).toBe(false);
  });

  it('refuses an expired token only when it looks at exp', () => {
    const late = { now: 1700090000 };
    const careless = run({ ...late, checkExpiry: false });
    expect(careless.check.accepted).toBe(true);
    expect(careless.check.expired).toBe(true);
    expect(careless.shouldAccept).toBe(false);
    const careful = run({ ...late, checkExpiry: true });
    expect(careful.check.accepted).toBe(false);
    expect(careful.check.reason).toBe('Expired');
  });

  it('rejects tokens that are not three readable parts', () => {
    const key = utf8('k');
    expect(verifyToken('abc', { ...options, key }).reason).toBe('Not three parts');
    expect(verifyToken('a.b.c.d', { ...options, key }).reason).toBe('Not three parts');
    expect(verifyToken('!!.e30.x', { ...options, key }).reason).toBe('Unreadable header');
    expect(verifyToken('W10.e30.x', { ...options, key }).reason).toBe('Unreadable header');
    expect(verifyToken('e30.e30.x', { ...options, key }).reason).toBe('Unknown algorithm');
    expect(verifyToken(makeToken('{"alg":"HS256"}', 'not json', key), { ...options, key }).reason).toBe('Unreadable payload');
  });

  it('explains bad input instead of throwing', () => {
    const error = (changes: Partial<JwtInput>) => {
      const result = runJwt({ ...base, ...changes });
      return 'error' in result ? result.error : '';
    };
    expect(error({ serverKey: '' })).toMatch(/key/);
    expect(error({ serverKey: 'x'.repeat(100) })).toMatch(/too long/);
    expect(error({ sentPayload: '{"sub":' })).toMatch(/payload is not a JSON object/);
    expect(error({ sentPayload: '[1,2]' })).toMatch(/payload is not a JSON object/);
    expect(error({ sentHeader: '' })).toMatch(/header is not a JSON object/);
    expect(error({ sentPayload: `{"a":"${'x'.repeat(400)}"}` })).toMatch(/characters long/);
    expect(error({ now: -5 })).toMatch(/clock/);
    expect(error({ now: NaN })).toMatch(/clock/);
    expect(error({ signature: 'resigned', guessKey: '' })).toMatch(/attacker signs with/);
  });

  it('draws the page', () => draws('jwt'));
});

/* ---------- Timing attack ---------- */

describe('timing attack', () => {
  const run = (secret: string, constantTime: boolean) => {
    const result = runTiming(secret, constantTime);
    if (!('trace' in result)) throw new Error(result.error);
    return result.trace;
  };

  it('counts the comparisons of the leaky check', () => {
    expect(leakyCheck('c0de', 'c0de')).toMatchObject({ equal: true, compared: 4 });
    expect(leakyCheck('c0de', 'x---')).toMatchObject({ equal: false, compared: 1 });
    expect(leakyCheck('c0de', 'c0--')).toMatchObject({ equal: false, compared: 3 });
    expect(leakyCheck('c0de', 'c0d0').marks).toEqual(['same', 'same', 'same', 'different']);
    expect(leakyCheck('c0de', 'c1de').marks).toEqual(['same', 'different', 'skipped', 'skipped']);
  });

  it('always looks at every byte in the constant-time check', () => {
    for (const guess of ['c0de', 'x---', 'c0--', 'c0d0', '----']) {
      const check = constantTimeCheck('c0de', guess);
      expect(check.compared).toBe(4);
      expect(check.equal).toBe(guess === 'c0de');
      expect(check.marks).not.toContain('skipped');
    }
  });

  it('recovers the secret one byte at a time from the leaky check', () => {
    for (const secret of ['c0de', '00', 'ffffffff', '7a31', 'beef42']) {
      const trace = run(secret, false);
      expect(trace.recovered).toBe(secret);
      // At most sixteen guesses for each position, far fewer than 16 to the power of the length.
      expect(trace.guesses).toBeLessThanOrEqual(16 * secret.length);
      expect(trace.bruteForce).toBe(16 ** secret.length);
      const last = trace.steps[trace.steps.length - 1];
      expect(last.kind).toBe('found');
      expect(last.known).toBe(secret);
    }
    // c0de: 16 + 16 + 16 guesses, then 15 at the last position (0 to e).
    expect(run('c0de', false).guesses).toBe(63);
    expect(run('c0de', false).steps).toHaveLength(63 + 3 + 1);
  });

  it('gives the tallest bar to the right digit, and only to it', () => {
    const trace = run('c0de', false);
    const picks = trace.steps.filter((step) => step.kind === 'pick');
    expect(picks.map((step) => step.candidate)).toEqual(['c', '0', 'd']);
    const first = picks[0];
    expect(first.costs[ALPHABET.indexOf('c')]).toBe(2);
    expect(first.costs.filter((cost) => cost === 1)).toHaveLength(15);
    // Simulated time adds up: 15 misses of 1 and one hit of 2 at the first position.
    expect(first.comparisons).toBe(17);
  });

  it('learns nothing from the constant-time check', () => {
    const trace = run('c0de', true);
    expect(trace.recovered).toBeNull();
    expect(trace.guesses).toBe(16);
    const last = trace.steps[trace.steps.length - 1];
    expect(last.kind).toBe('stuck');
    expect(new Set(last.costs).size).toBe(1);
    expect(last.costs[0]).toBe(4);
  });

  it('explains bad input instead of throwing', () => {
    const error = (secret: string) => {
      const result = runTiming(secret, false);
      return 'error' in result ? result.error : '';
    };
    expect(error('')).toMatch(/hex digits/);
    expect(error('xyz')).toMatch(/not a hex digit/);
    expect(error('a')).toMatch(/too short/);
    expect(error('0123456789abcdef')).toMatch(/too long/);
    expect(run(' C0DE ', false).secret).toBe('c0de');
  });

  it('draws the page', () => draws('timing-attack'));
});

/* ---------- Replay attacks ---------- */

describe('replay attacks', () => {
  const base: ReplayInput = { scenario: 'door', key: 'fob-key-2291', defences: { nonce: false, timestamp: false, counter: false }, delay: 60, seed: 7 };
  const run = (changes: Partial<ReplayInput> = {}) => {
    const result = runReplay({ ...base, ...changes });
    if (!('trace' in result)) throw new Error(result.error);
    return result.trace;
  };
  const only = (name: 'nonce' | 'timestamp' | 'counter') => ({ nonce: false, timestamp: false, counter: false, [name]: true });

  it('computes the MAC and the challenge Python computes', () => {
    // hmac.new(b'fob-key-2291', msg, sha256).hexdigest()[:16]
    expect(macOf('fob-key-2291', { command: 'open' })).toBe('d81401d15b376627');
    expect(macOf('fob-key-2291', { command: 'open', nonce: 'aabbccdd', time: 1000, counter: 42 })).toBe('adaaeb99fccbca4b');
    // sha256(b'challenge 7 1').hexdigest()[:8]
    expect(challenge(7, 1)).toBe('ee58c390');
    expect(challenge(7, 2)).not.toBe(challenge(7, 1));
  });

  it('accepts a replay when there is no defence', () => {
    const trace = run();
    expect(trace.replayAccepted).toBe(true);
    const last = trace.steps[trace.steps.length - 1];
    expect(last.server.accepted).toBe(2);
    expect(last.phase).toBe('replay');
  });

  it('stops the replay with a nonce', () => {
    const trace = run({ defences: only('nonce') });
    expect(trace.replayAccepted).toBe(false);
    const last = trace.steps[trace.steps.length - 1];
    expect(last.server.accepted).toBe(1);
    // The edited recording fails as well: its MAC no longer fits.
    expect(last.phase).toBe('forgery');
    expect(trace.rows.some((row) => row.kind === 'message' && row.tone === 'forged')).toBe(true);
  });

  it('stops the replay with a counter', () => {
    const trace = run({ defences: only('counter') });
    expect(trace.replayAccepted).toBe(false);
    expect(trace.steps[trace.steps.length - 1].server.lastCounter).toBe(42);
  });

  it('stops a late replay with a timestamp, but not a quick one', () => {
    expect(run({ defences: only('timestamp'), delay: 60 }).replayAccepted).toBe(false);
    expect(run({ defences: only('timestamp'), delay: 30 }).replayAccepted).toBe(true);
    expect(run({ defences: only('timestamp'), delay: 31 }).replayAccepted).toBe(false);
    // A counter closes the gap the timestamp leaves.
    expect(run({ defences: { nonce: false, timestamp: true, counter: true }, delay: 5 }).replayAccepted).toBe(false);
  });

  it('never accepts more than the one real message when any strong defence is on', () => {
    for (const scenario of ['door', 'payment'] as const) {
      for (const nonce of [false, true]) {
        for (const timestamp of [false, true]) {
          for (const counter of [false, true]) {
            const trace = run({ scenario, defences: { nonce, timestamp, counter }, delay: 600 });
            const accepted = trace.steps[trace.steps.length - 1].server.accepted;
            expect(accepted).toBe(nonce || timestamp || counter ? 1 : 2);
            expect(trace.steps.length).toBeGreaterThan(5);
            expect(trace.steps[trace.steps.length - 1].rows).toHaveLength(trace.rows.length);
          }
        }
      }
    }
  });

  it('rejects a packet whose fields were edited', () => {
    const state = { clock: 1000, lastCounter: 41, pending: null, accepted: 0 };
    const defences = only('counter');
    const good = { command: 'open', counter: 42, mac: macOf('k', { command: 'open', counter: 42 }) };
    expect(checkPacket(good, 'k', defences, state).accepted).toBe(true);
    expect(checkPacket({ ...good, counter: 43 }, 'k', defences, state).accepted).toBe(false);
    expect(checkPacket(good, 'other key', defences, state).accepted).toBe(false);
  });

  it('explains bad input instead of throwing', () => {
    const error = (changes: Partial<ReplayInput>) => {
      const result = runReplay({ ...base, ...changes });
      return 'error' in result ? result.error : '';
    };
    expect(error({ key: '' })).toMatch(/shared key/);
    expect(error({ key: 'k'.repeat(100) })).toMatch(/too long/);
    expect(error({ delay: 0 })).toMatch(/1 or more/);
    expect(error({ delay: NaN })).toMatch(/whole number/);
    expect(error({ delay: 1e9 })).toMatch(/one day/);
  });

  it('draws the page', () => draws('replay-attack'));
});

/* ---------- Every picture at every step of every example ---------- */

describe('pictures', () => {
  const big = (element: ReactElement) => expect(renderToString(element).length).toBeGreaterThan(200);

  it('draws the one-time code picture at every step', () => {
    for (const preset of TOTP_PRESETS) {
      const result = runTotp({ secret: preset.secret, time: Number(preset.time), digits: Number(preset.digits), period: 30 });
      if (!('trace' in result)) throw new Error(result.error);
      for (let step = 0; step <= result.trace.steps.length; step++) big(<TotpPicture trace={result.trace} step={step} />);
    }
  });

  it('draws the token picture at every step', () => {
    for (const { settings } of JWT_PRESETS) {
      const result = runJwt({
        issuedHeader: ISSUED_HEADER,
        issuedPayload: ISSUED_PAYLOAD,
        serverKey: settings.serverKey,
        sentHeader: settings.sentHeader,
        sentPayload: settings.sentPayload,
        signature: settings.signature,
        guessKey: settings.guess,
        allowNone: settings.allowNone,
        checkExpiry: settings.checkExpiry,
        now: Number(settings.now),
      });
      if (!('run' in result)) throw new Error(result.error);
      const { run } = result;
      for (let step = 0; step <= run.steps.length; step++) {
        big(<JwtPicture run={run} step={step} checkExpiry={settings.checkExpiry} sentHeader={settings.sentHeader} sentPayload={settings.sentPayload} />);
      }
    }
  });

  it('gives each token example the outcome its label promises', () => {
    const outcomes = JWT_PRESETS.map(({ settings }) => {
      const result = runJwt({ issuedHeader: ISSUED_HEADER, issuedPayload: ISSUED_PAYLOAD, ...settings, guessKey: settings.guess, now: Number(settings.now) });
      if (!('run' in result)) throw new Error(result.error);
      return [result.run.check.accepted, result.run.shouldAccept];
    });
    // Untouched: in. Edited role: out. The three mistakes: in, wrongly. Strong key: out.
    expect(outcomes).toEqual([[true, true], [false, false], [true, false], [true, false], [true, false], [false, false]]);
  });

  it('says "no signature" for an alg none token, and why an untouched old token is refused', () => {
    const settingsOf = (label: string) => JWT_PRESETS.find((preset) => preset.label.includes(label))!.settings;
    const runOf = (settings: (typeof JWT_PRESETS)[number]['settings']) => {
      const result = runJwt({ issuedHeader: ISSUED_HEADER, issuedPayload: ISSUED_PAYLOAD, ...settings, guessKey: settings.guess, now: Number(settings.now) });
      if (!('run' in result)) throw new Error(result.error);
      return result.run;
    };
    const none = settingsOf('alg none');
    const noneRun = runOf(none);
    const html = renderToString(
      <JwtPicture run={noneRun} step={noneRun.steps.length} checkExpiry={none.checkExpiry} sentHeader={none.sentHeader} sentPayload={none.sentPayload} />,
    );
    expect(html).toContain('No signature at all.');
    // The same token, untouched, but checked after its exp time by a careful server.
    const late = { ...settingsOf('untouched'), now: '1700090000' };
    const lateRun = runOf(late);
    expect(lateRun.genuine).toBe(true);
    expect(lateRun.check.reason).toBe('Expired');
    const lateHtml = renderToString(
      <JwtPicture run={lateRun} step={lateRun.steps.length} checkExpiry={late.checkExpiry} sentHeader={late.sentHeader} sentPayload={late.sentPayload} />,
    );
    expect(lateHtml).toContain('exp time has passed');
  });

  it('puts the actual values in the timing notes', () => {
    const result = runTiming('c0de', false);
    if (!('trace' in result)) throw new Error(result.error);
    const hit = result.trace.steps.find((step) => step.kind === 'try' && step.guess === 'c---')!;
    expect(hit.note).toContain('Time taken: 2');
    expect(hit.line).toBe(2);
    const pick = result.trace.steps.find((step) => step.kind === 'pick')!;
    expect(pick.note).toContain('Known so far: c.');
  });

  it('draws the timing picture at every step', () => {
    for (const preset of TIMING_PRESETS) {
      const result = runTiming(preset.secret, preset.constantTime);
      if (!('trace' in result)) throw new Error(result.error);
      const { trace } = result;
      expect(trace.steps.length).toBeLessThanOrEqual(140);
      big(<TimingPicture trace={trace} step={undefined} />);
      for (const step of trace.steps) big(<TimingPicture trace={trace} step={step} />);
    }
  });

  it('draws the sequence diagram at every step', () => {
    for (const { settings } of REPLAY_PRESETS) {
      const result = runReplay({ scenario: settings.scenario, key: settings.key, defences: settings.defences, delay: Number(settings.delay), seed: 7 });
      if (!('trace' in result)) throw new Error(result.error);
      const { trace } = result;
      big(<SequenceDiagram trace={trace} step={undefined} />);
      for (const step of trace.steps) big(<SequenceDiagram trace={trace} step={step} />);
    }
  });
});
