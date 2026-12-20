// Trace adapters of the authentication pack: each trace says the same as the page's own steps (the shared
// contract), its result is the generator's own answer, and the answers are checked against the RFC vectors and
// against independent computations made with Node's crypto module and Buffer.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { base64, toHex, utf8 } from '../../lib/hash';
import { ISSUED_HEADER, ISSUED_PAYLOAD, PRESETS as JWT_PRESETS } from './JwtPage';
import { encodePart, runJwt, type JwtInput } from './jwt';
import { runReplay, WINDOW, type Defences, type ReplayInput } from './replay';
import { ALPHABET, FILLER, runTiming } from './timing';
import { counterBytes, encodeBase32, runTotp, type TotpInput } from './totp';
import { jwtTrace, replayTrace, timingTrace, totpTrace } from './trace';

interface NodeCrypto {
  createHmac: (name: string, key: Uint8Array | string) => { update: (data: Uint8Array | string) => { digest: (encoding: string) => string } };
}
interface NodeBuffer {
  Buffer: { from: (data: Uint8Array | string, encoding?: string) => { toString: (encoding: string) => string } };
}
const nodeCrypto = async () => (await import('node:crypto' as string)) as NodeCrypto;
const nodeBuffer = async () => (await import('node:buffer' as string)) as NodeBuffer;

const ok = <T>(result: { trace: T } | { error: string }): T => {
  if ('error' in result) throw new Error(result.error);
  return result.trace;
};

// ---------------------------------------------------------------- One-time codes (TOTP)

// The page's first preset (TotpPage.tsx PRESETS[0]) and its fixed 30-second step.
const TOTP_DEFAULT: TotpInput = { secret: 'JBSWY3DPEHPK3PXP', time: 1700000000, digits: 6, period: 30 };
// The secret of RFC 4226 and RFC 6238: the 20 ASCII bytes "12345678901234567890", written in Base32.
const RFC_ASCII = '12345678901234567890';
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('totp trace', () => {
  it.each([
    ['default', TOTP_DEFAULT],
    ['RFC 6238, 8 digits', { ...TOTP_DEFAULT, secret: RFC_SECRET, time: 59, digits: 8 }],
  ])('keeps the contract: %s', (_, input) => {
    const run = ok(runTotp(input));
    expectTraceContract(totpTrace(run), 'totp', run.steps);
  });

  it('the Base32 secret of the RFCs is the ASCII text "12345678901234567890"', () => {
    expect(encodeBase32(utf8(RFC_ASCII))).toBe(RFC_SECRET);
    expect(toHex(ok(runTotp({ ...TOTP_DEFAULT, secret: RFC_SECRET })).key)).toBe(toHex(utf8(RFC_ASCII)));
  });

  it('RFC 6238 appendix B (SHA-1): 8 digits, and the last 6 of the same values', () => {
    const vectors: [number, string][] = [
      [59, '94287082'],
      [1111111109, '07081804'],
      [1234567890, '89005924'],
    ];
    for (const [time, code] of vectors) {
      const eight = totpTrace(ok(runTotp({ secret: RFC_SECRET, time, digits: 8, period: 30 })));
      expect(eight.result.summary).toContain(`code is ${code}`);
      const six = totpTrace(ok(runTotp({ secret: RFC_SECRET, time, digits: 6, period: 30 })));
      expect(six.result.summary).toContain(`code is ${code.slice(-6)}`);
    }
  });

  it('RFC 4226 appendix D (HOTP): counter 0 gives 755224 and counter 1 gives 287082', () => {
    // Times 0 and 30 put the 30-second counter at 0 and 1, so the page's own path computes HOTP.
    expect(ok(runTotp({ secret: RFC_SECRET, time: 0, digits: 6, period: 30 })).code).toBe('755224');
    expect(ok(runTotp({ secret: RFC_SECRET, time: 30, digits: 6, period: 30 })).code).toBe('287082');
  });

  it('the 20 bytes of HMAC-SHA1 match Node createHmac', async () => {
    const { createHmac } = await nodeCrypto();
    for (const input of [TOTP_DEFAULT, { ...TOTP_DEFAULT, secret: RFC_SECRET, time: 1234567890, digits: 8 }]) {
      const run = ok(runTotp(input));
      expect(toHex(run.mac)).toBe(createHmac('sha1', run.key).update(counterBytes(run.counter)).digest('hex'));
    }
  });

  it("the result is the generator's own answer", () => {
    const run = ok(runTotp(TOTP_DEFAULT));
    const trace = totpTrace(run);
    expect(trace.steps.at(-1)!.change!.stage).toBe('check');
    expect(trace.steps.at(-1)!.a11y).toContain(run.code);
    expect(trace.result.summary).toContain(run.code);
    expect(trace.result.stats).toEqual({ sha1Runs: 2 });
  });

  it('empty or bad input gives a message and no steps', () => {
    for (const bad of [{ ...TOTP_DEFAULT, secret: '' }, { ...TOTP_DEFAULT, secret: 'ABC1DEFGH' }, { ...TOTP_DEFAULT, time: NaN }]) {
      const result = runTotp(bad);
      expect('error' in result && result.error.length > 10).toBe(true);
      expect('trace' in result).toBe(false);
    }
  });
});

// ---------------------------------------------------------------- JSON Web Tokens

const settingsOf = (label: string) => JWT_PRESETS.find((preset) => preset.label === label)!.settings;
const jwtInput = (label: string): JwtInput => {
  const s = settingsOf(label);
  return {
    issuedHeader: ISSUED_HEADER,
    issuedPayload: ISSUED_PAYLOAD,
    serverKey: s.serverKey,
    sentHeader: s.sentHeader,
    sentPayload: s.sentPayload,
    signature: s.signature,
    guessKey: s.guess,
    allowNone: s.allowNone,
    checkExpiry: s.checkExpiry,
    now: Number(s.now),
  };
};
const jwtRun = (input: JwtInput) => {
  const result = runJwt(input);
  if ('error' in result) throw new Error(result.error);
  return result.run;
};
const UNTOUCHED = jwtInput('An untouched token');
const ALG_NONE = jwtInput('Mistake: the server accepts alg none');

describe('jwt trace', () => {
  it.each([
    ['default', UNTOUCHED],
    ['role changed to admin', jwtInput('Change the role to admin')],
    ['alg none, mistake on', ALG_NONE],
    ['alg none, defence on (HS256 only)', { ...ALG_NONE, allowNone: false }],
    ['no expiry check', jwtInput('Mistake: no expiry check')],
    ['expiry checked', { ...jwtInput('Mistake: no expiry check'), checkExpiry: true }],
    ['guessed weak key', jwtInput('Mistake: a key that is easy to guess')],
    ['strong key', jwtInput('A strong key defeats the guess')],
  ])('keeps the contract: %s', (_, input) => {
    const run = jwtRun(input);
    expectTraceContract(jwtTrace(run), 'jwt', run.steps);
  });

  it('base64url follows RFC 4648 section 5 and agrees with Node Buffer', async () => {
    const { Buffer } = await nodeBuffer();
    // 0xfb 0xff is "+/8=" in plain Base64: the two characters base64url replaces, and the padding it drops.
    const bytes = new Uint8Array([0xfb, 0xff]);
    expect(Buffer.from(bytes).toString('base64')).toBe('+/8=');
    expect(base64(bytes, true)).toBe('-_8');
    expect(Buffer.from(bytes).toString('base64url')).toBe('-_8');
    for (const text of [ISSUED_HEADER, ISSUED_PAYLOAD, '{"sub":"ä?>"}']) expect(encodePart(text)).toBe(Buffer.from(text, 'utf8').toString('base64url'));
  });

  it('the HS256 signatures match Node createHmac over base64url(header).base64url(payload)', async () => {
    const { createHmac } = await nodeCrypto();
    const { Buffer } = await nodeBuffer();
    const b64 = (text: string) => Buffer.from(text, 'utf8').toString('base64url');
    // The token the server issues, under its own key.
    const run = jwtRun(UNTOUCHED);
    const input = `${b64(ISSUED_HEADER)}.${b64(ISSUED_PAYLOAD)}`;
    expect(run.issuedToken).toBe(`${input}.${createHmac('sha256', UNTOUCHED.serverKey).update(input).digest('base64url')}`);
    // The admin token Eve signs again with the guessed key "secret".
    const weak = jwtInput('Mistake: a key that is easy to guess');
    const forged = jwtRun(weak);
    const forgedInput = `${b64(weak.sentHeader)}.${b64(weak.sentPayload)}`;
    expect(forged.sentToken).toBe(`${forgedInput}.${createHmac('sha256', 'secret').update(forgedInput).digest('base64url')}`);
    expect(forged.check.accepted).toBe(true);
    expect(toHex(forged.check.expected!)).toBe(createHmac('sha256', 'secret').update(forgedInput).digest('hex'));
  });

  it('alg none gets in only with the mistake on; the defence rejects it', () => {
    expect(jwtTrace(jwtRun(ALG_NONE)).result.summary).toMatch(/^The server accepts the token.*turned this token away\.$/);
    const defended = jwtTrace(jwtRun({ ...ALG_NONE, allowNone: false }));
    expect(defended.result.summary).toBe('The server rejects the token: algorithm none refused.');
    expect(defended.steps.at(-1)!.event).toEqual({ type: 'algorithm', failed: true });
  });

  it("the result is the generator's own answer", () => {
    for (const preset of JWT_PRESETS) {
      const run = jwtRun(jwtInput(preset.label));
      const trace = jwtTrace(run);
      const last = trace.steps.at(-1)!;
      expect(last.change).toBe(run.steps.at(-1));
      expect(last.change!.phase === 'verdict').toBe(run.check.accepted);
      expect(trace.result.summary).toContain(run.check.accepted ? run.check.reason : run.check.reason.toLowerCase());
      expect(trace.result.stats.issueSteps).toBe(3);
      expect(trace.result.stats.checkSteps).toBe(run.check.steps.length);
    }
  });

  it('empty or bad input gives a message and no steps', () => {
    for (const bad of [{ ...UNTOUCHED, serverKey: '' }, { ...UNTOUCHED, sentHeader: '' }, { ...UNTOUCHED, sentPayload: '{"sub":' }, { ...UNTOUCHED, now: NaN }]) {
      const result = runJwt(bad);
      expect('error' in result && result.error.length > 10).toBe(true);
      expect('run' in result).toBe(false);
    }
  });
});

// ---------------------------------------------------------------- Timing attack

/** How many leading characters two strings share: worked out here, not by the page. */
const sharedPrefix = (a: string, b: string) => {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return i;
};

describe('timing attack trace', () => {
  it.each([
    ['default, leaky', 'c0de', false],
    ['default, constant time', 'c0de', true],
    ['beef42, leaky', 'beef42', false],
    ['7a, constant time', '7a', true],
  ])('keeps the contract: %s', (_, secret, constantTime) => {
    const run = ok(runTiming(secret, constantTime));
    expectTraceContract(timingTrace(run), 'timing-attack', run.steps);
  });

  it('the leaky check makes matching prefix + 1 comparisons, and the fix always makes n', () => {
    for (const secret of ['c0de', 'beef42', 'ffff', '7a']) {
      const n = secret.length;
      const leaky = ok(runTiming(secret, false));
      let total = 0;
      for (const step of leaky.steps.filter((s) => s.kind === 'try')) {
        const prefix = sharedPrefix(secret, step.guess);
        expect(step.check.compared).toBe(prefix === n ? n : prefix + 1);
        total += step.check.compared;
        expect(step.comparisons).toBe(total);
      }
      const fixed = ok(runTiming(secret, true));
      for (const step of fixed.steps.filter((s) => s.kind === 'try')) expect(step.check.compared).toBe(n);
    }
  });

  it('the text version says in words what the chart shows, with the same numbers', () => {
    for (const constantTime of [false, true]) {
      const run = ok(runTiming('c0de', constantTime));
      const trace = timingTrace(run);
      for (const step of trace.steps) {
        expect(step.a11y).not.toMatch(/\bbars?\b/);
        expect(step.explain.what).not.toMatch(/\bbars?\b/);
      }
      if (!constantTime) {
        // Byte 0 of c0de: the right digit costs 2 comparisons, every wrong one 1 (worked out by hand).
        const pick = trace.steps.find((step) => step.change!.kind === 'pick')!;
        expect(pick.a11y).toContain('The guess with c took the longest: 2 comparisons against 1 for every other digit.');
        expect(pick.a11y).toContain('Known so far: c.');
      } else {
        expect(trace.steps.at(-1)!.a11y).toContain('All sixteen guesses took 4 comparisons each.');
      }
    }
  });

  it('every guess is the known digits, one candidate and filler', () => {
    const run = ok(runTiming('c0de', false));
    for (const step of run.steps.filter((s) => s.kind === 'try')) {
      expect(step.guess).toBe(step.known + step.candidate + FILLER.repeat(4 - step.known.length - 1));
      expect(ALPHABET).toContain(step.candidate);
    }
  });

  it("the result is the generator's own answer, with and without the defence", () => {
    const leaky = ok(runTiming('c0de', false));
    const trace = timingTrace(leaky);
    expect(leaky.recovered).toBe('c0de');
    expect(trace.steps.at(-1)!.change!.kind).toBe('found');
    expect(trace.result.summary).toBe(`The secret c0de fell in ${leaky.guesses} guesses. Blind guessing could take 65,536 tries.`);
    expect(trace.result.stats).toEqual({ guesses: leaky.guesses, comparisons: leaky.steps.at(-1)!.comparisons, bytesKnown: 4 });

    const fixed = ok(runTiming('c0de', true));
    const defended = timingTrace(fixed);
    expect(fixed.recovered).toBeNull();
    expect(defended.steps.at(-1)!.change!.kind).toBe('stuck');
    expect(defended.result.summary).toContain('The attack learns nothing');
    // Sixteen guesses at byte 0, each looking at all 4 bytes, and nothing learned.
    expect(defended.result.stats).toEqual({ guesses: 16, comparisons: 64, bytesKnown: 0 });
  });

  it('empty or bad input gives a message and no steps', () => {
    for (const bad of ['', 'xyz', 'a', 'abcdef012']) {
      const result = runTiming(bad, false);
      expect('error' in result && result.error.length > 10).toBe(true);
    }
  });
});

// ---------------------------------------------------------------- Replay attacks

const NONE: Defences = { nonce: false, timestamp: false, counter: false };
// The page's defaults (ReplayPage.tsx DEFAULTS) and seed.
const REPLAY_DEFAULT: ReplayInput = { scenario: 'door', key: 'fob-key-2291', defences: NONE, delay: 60, seed: 7 };

describe('replay attack trace', () => {
  it.each([
    ['default, no defence', REPLAY_DEFAULT],
    ['nonce', { ...REPLAY_DEFAULT, defences: { ...NONE, nonce: true } }],
    ['timestamp, late', { ...REPLAY_DEFAULT, defences: { ...NONE, timestamp: true } }],
    ['timestamp, quick', { ...REPLAY_DEFAULT, defences: { ...NONE, timestamp: true }, delay: 20 }],
    ['counter, payment', { ...REPLAY_DEFAULT, scenario: 'payment', defences: { ...NONE, counter: true } } as ReplayInput],
    ['all three', { ...REPLAY_DEFAULT, defences: { nonce: true, timestamp: true, counter: true } }],
  ])('keeps the contract: %s', (_, input) => {
    const run = ok(runReplay(input));
    expectTraceContract(replayTrace(run), 'replay-attack', run.steps);
  });

  it('a replayed message is accepted with no defence and rejected with a nonce, a late timestamp or a counter', () => {
    const accepted = (defences: Defences, delay = 60) => ok(runReplay({ ...REPLAY_DEFAULT, defences, delay })).replayAccepted;
    expect(accepted(NONE)).toBe(true);
    expect(accepted({ ...NONE, nonce: true })).toBe(false);
    expect(accepted({ ...NONE, counter: true })).toBe(false);
    expect(accepted({ ...NONE, timestamp: true }, WINDOW + 30)).toBe(false);
    // A timestamp alone leaves a gap: a replay inside the window still works.
    expect(accepted({ ...NONE, timestamp: true }, WINDOW - 10)).toBe(true);
  });

  it("the result is the generator's own answer, with and without the defence", () => {
    const open = ok(runReplay(REPLAY_DEFAULT));
    const openTrace = replayTrace(open);
    const openLast = openTrace.steps.at(-1)!;
    expect(openLast.change!.phase).toBe('replay');
    expect(openTrace.result.summary).toBe('The replay worked: the door opens for Eve. The lock accepted 2 messages although only one was real.');
    expect(openTrace.result.stats).toEqual({ accepted: 2, eveMessages: 1 });

    const guarded = ok(runReplay({ ...REPLAY_DEFAULT, defences: { ...NONE, nonce: true } }));
    const guardedTrace = replayTrace(guarded);
    const last = guardedTrace.steps.at(-1)!;
    expect(last.change!.phase).toBe('forgery');
    const verdictRow = last.change!.rows.find((row) => row.id === 'check-3');
    expect(verdictRow?.kind === 'work' && verdictRow.verdict?.accepted).toBe(false);
    expect(guardedTrace.result.summary).toContain('The replay failed');
    // Eve sends a request, the replay and the edited message; only the real message was accepted.
    expect(guardedTrace.result.stats).toEqual({ accepted: 1, eveMessages: 3 });
  });

  it('empty or bad input gives a message and no steps', () => {
    for (const bad of [{ ...REPLAY_DEFAULT, key: '' }, { ...REPLAY_DEFAULT, delay: NaN }, { ...REPLAY_DEFAULT, delay: 0 }]) {
      const result = runReplay(bad);
      expect('error' in result && result.error.length > 10).toBe(true);
    }
  });
});
