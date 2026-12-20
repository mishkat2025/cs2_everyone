// Trace adapters of the secure-channel pack: each trace says the same as the page's own steps (the shared
// contract), its result is the generator's own answer, and the arithmetic the steps show is checked again here
// with BigInt and a copy of the toy hash written out in this file, so the checks do not come from the code under
// test. The pack uses a toy hash on purpose (toy.ts), so there is no real hash to compare with Node's crypto.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { CHAINS, KEYS, TRUSTED, certificateBody, issue, runChain, type Certificate, type ChainId } from './certs';
import { SERVER_KEY as FS_KEY, runForward, type FsInput } from './forward';
import { ALICE_KEY, BOB_KEY, runMitm, type MitmInput } from './mitm';
import { CA_KEY, IMPOSTOR_KEY, SERVER_KEY as TLS_KEY, SITE, runTls, type TlsInput } from './tls';
import { certTrace, forwardTrace, mitmTrace, tlsTrace } from './trace';

/** Square-and-multiply with BigInt: an independent modPow. */
function powMod(base: number, exponent: number, modulus: number): number {
  let result = 1n;
  let b = BigInt(base) % BigInt(modulus);
  let e = BigInt(exponent);
  const m = BigInt(modulus);
  while (e > 0n) {
    if (e & 1n) result = (result * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return Number(result);
}

/** The toy hash as toy.ts describes it (start at 7; times 31, plus the character code, mod m), written again here. */
function hashAgain(text: string, modulus = 65521): number {
  let h = 7n;
  for (const ch of text) h = (h * 31n + BigInt(ch.charCodeAt(0))) % BigInt(modulus);
  return Number(h);
}

/** Every "x^y mod m = r" written in the notes must be true. Returns how many were checked. */
function checkPowersInNotes(notes: string[]): number {
  let checked = 0;
  for (const note of notes) {
    for (const [, x, y, m, r] of note.matchAll(/(\d+)\^(\d+) mod (\d+) = (\d+)/g)) {
      expect(powMod(Number(x), Number(y), Number(m)), `${x}^${y} mod ${m} in: ${note}`).toBe(Number(r));
      checked++;
    }
  }
  return checked;
}

/** A textbook RSA key pair is right when e × d = 1 mod φ(n). */
const keyPairHolds = (key: { p: number; q: number; n: number; e: number; d: number }) =>
  key.p * key.q === key.n && (BigInt(key.e) * BigInt(key.d)) % BigInt((key.p - 1) * (key.q - 1)) === 1n;

// ---------------------------------------------------------------- TLS handshake

// The page's first preset (TlsPage.tsx PRESETS[0]) and the larger one.
const TLS_DEFAULT: TlsInput = { p: 23, g: 5, a: 6, b: 15, request: 'GET /basket', fault: 'none' };
const TLS_BIG: TlsInput = { p: 7919, g: 7, a: 1234, b: 4321, request: 'GET /orders?page=2', fault: 'none' };

const runTlsOk = (input: TlsInput) => {
  const result = runTls(input);
  expect(result.error).toBeUndefined();
  return result.trace!;
};

describe('tls-handshake trace', () => {
  it.each([
    ['default', TLS_DEFAULT],
    ['impostor', { ...TLS_DEFAULT, fault: 'impostor' } as TlsInput],
    ['changed key share', { ...TLS_DEFAULT, fault: 'tamper' } as TlsInput],
    ['bigger numbers', TLS_BIG],
  ])('keeps the contract: %s', (_, input) => {
    const run = runTlsOk(input);
    expectTraceContract(tlsTrace(input, run), 'tls-handshake', run.steps);
  });

  it('the Diffie-Hellman numbers agree with BigInt', () => {
    for (const input of [TLS_DEFAULT, TLS_BIG, { ...TLS_DEFAULT, fault: 'tamper' } as TlsInput]) {
      const run = runTlsOk(input);
      expect(run.A).toBe(powMod(input.g, input.a, input.p));
      expect(run.B).toBe(powMod(input.g, input.b, input.p));
      expect(run.secretServer).toBe(powMod(run.A, input.b, input.p));
      expect(run.secretClient).toBe(powMod(run.receivedB, input.a, input.p));
      if (input.fault === 'none') expect(run.secretClient).toBe(run.secretServer);
      else expect(run.secretClient).not.toBe(run.secretServer);
    }
  });

  it('every power shown in the steps is right, and the key pairs are real textbook RSA pairs', () => {
    for (const fault of ['none', 'impostor', 'tamper'] as const) {
      const run = runTlsOk({ ...TLS_DEFAULT, fault });
      expect(checkPowersInNotes(run.steps.map((step) => step.note))).toBeGreaterThan(2);
    }
    for (const key of [TLS_KEY, CA_KEY, IMPOSTOR_KEY]) expect(keyPairHolds(key)).toBe(true);
  });

  it("the CA's signature on the certificate verifies with BigInt and the toy hash written again", () => {
    const body = `${SITE}|${TLS_KEY.n}|${TLS_KEY.e}`;
    const signature = powMod(hashAgain(body, CA_KEY.n), CA_KEY.d, CA_KEY.n);
    expect(powMod(signature, CA_KEY.e, CA_KEY.n)).toBe(hashAgain(body, CA_KEY.n));
    const step = runTlsOk(TLS_DEFAULT).steps.find((s) => s.note.includes("authority's signature verifies"))!;
    expect(step.note).toContain(`${signature}^${CA_KEY.e} mod ${CA_KEY.n} = ${hashAgain(body, CA_KEY.n)}`);
  });

  it("the result is the generator's own answer", () => {
    const open = runTlsOk(TLS_DEFAULT);
    const trace = tlsTrace(TLS_DEFAULT, open);
    expect(open.outcome).toBe('open');
    expect(trace.steps.at(-1)!.change).toBe(open.steps.at(-1));
    expect(trace.result.summary).toContain(`application key ${open.applicationKey}`);
    expect(trace.result.summary).toContain(`"${open.requestRead}"`);
    expect(open.requestRead).toBe(TLS_DEFAULT.request);
    for (const fault of ['impostor', 'tamper'] as const) {
      const input = { ...TLS_DEFAULT, fault };
      const run = runTlsOk(input);
      const aborted = tlsTrace(input, run);
      expect(run.outcome).toBe('aborted');
      expect(run.applicationKey).toBeUndefined();
      expect(aborted.result.summary).toContain(run.reason!);
      expect(aborted.steps.at(-1)!.change.row.kind).toBe('banner');
      expect(aborted.steps.some((step) => step.event.error)).toBe(true);
    }
  });

  it('"next" names the following row: a banner in the middle is not called the outcome, and no diagram braces', () => {
    const run = runTlsOk(TLS_DEFAULT);
    const trace = tlsTrace(TLS_DEFAULT, run);
    const keyBanner = run.steps.findIndex((step) => step.row.kind === 'banner');
    expect(keyBanner).toBeLessThan(run.steps.length - 1);
    expect(trace.steps[keyBanner - 1].explain.next).toBe(`Next: Both sides derive the application key ${run.applicationKey}.`);
    expect(trace.steps[0].explain.next).toBe(`Next, the client sends ClientHello: key share A = ${run.A} (in the clear).`);
    for (const step of trace.steps) expect(step.explain.next ?? '').not.toMatch(/[{}[\]]|the outcome/);
    expect(trace.steps.at(-1)!.explain.next).toBeUndefined();
  });

  it('empty or invalid input gives a message and no steps', () => {
    for (const bad of [
      { ...TLS_DEFAULT, request: '' },
      { ...TLS_DEFAULT, p: Number.NaN },
      { ...TLS_DEFAULT, p: 24 },
      { ...TLS_DEFAULT, p: 10007 },
      { ...TLS_DEFAULT, request: 'x'.repeat(40) },
    ]) {
      const result = runTls(bad);
      expect(result.error, JSON.stringify(bad)).toMatch(/\w/);
      expect(result.trace).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------- Man in the middle

// The page's first preset (MitmPage.tsx PRESETS[0]) and the larger one.
const MITM_DEFAULT: MitmInput = { p: 23, g: 5, a: 6, b: 15, m: 13, message: 'pay Bob 10 pounds', forged: 'pay Mal 90 pounds', signed: false };
const MITM_BIG: MitmInput = { p: 353, g: 3, a: 97, b: 233, m: 151, message: 'meet at noon', forged: 'meet at midnight', signed: false };

const runMitmOk = (input: MitmInput) => {
  const result = runMitm(input);
  expect(result.error).toBeUndefined();
  return result.trace!;
};

describe('man-in-the-middle trace', () => {
  it.each([
    ['default, no defence', MITM_DEFAULT],
    ['default, defence on', { ...MITM_DEFAULT, signed: true }],
    ['bigger numbers, no defence', MITM_BIG],
    ['bigger numbers, defence on', { ...MITM_BIG, signed: true }],
  ])('keeps the contract: %s', (_, input) => {
    const run = runMitmOk(input);
    expectTraceContract(mitmTrace(input, run), 'man-in-the-middle', run.steps);
  });

  it('the keys agree with BigInt: one with each side without the defence, one shared key with it', () => {
    for (const base of [MITM_DEFAULT, MITM_BIG]) {
      const { p, g, a, b, m } = base;
      const [A, B, M] = [powMod(g, a, p), powMod(g, b, p), powMod(g, m, p)];
      const open = runMitmOk(base);
      expect([open.A, open.B, open.M]).toEqual([A, B, M]);
      expect(open.keyAlice).toBe(powMod(M, a, p));
      expect(open.keyBob).toBe(powMod(M, b, p));
      expect(open.malloryKeys).toEqual({ withAlice: powMod(A, m, p), withBob: powMod(B, m, p) });
      expect(open.received).toBe(base.forged);

      const guarded = runMitmOk({ ...base, signed: true });
      expect(guarded.keyAlice).toBe(powMod(B, a, p));
      expect(guarded.keyBob).toBe(powMod(A, b, p));
      expect(guarded.keyAlice).toBe(guarded.keyBob);
      expect(guarded.malloryKeys).toBeNull();
      expect(guarded.received).toBe(base.message);
    }
  });

  it('every power and every hash shown in the steps is right', () => {
    for (const input of [MITM_DEFAULT, { ...MITM_DEFAULT, signed: true }, MITM_BIG, { ...MITM_BIG, signed: true }]) {
      const notes = runMitmOk(input).steps.map((step) => step.note);
      expect(checkPowersInNotes(notes)).toBeGreaterThan(5);
      for (const note of notes) {
        for (const [, text, , value] of note.matchAll(/the hash of "((alice|bob):\d+)" is (\d+)/g)) {
          const n = text.startsWith('alice') ? ALICE_KEY.n : BOB_KEY.n;
          expect(hashAgain(text, n), note).toBe(Number(value));
        }
      }
    }
    expect(keyPairHolds(ALICE_KEY) && keyPairHolds(BOB_KEY)).toBe(true);
  });

  it("the result is the generator's own answer", () => {
    for (const signed of [false, true]) {
      const input = { ...MITM_DEFAULT, signed };
      const run = runMitmOk(input);
      const trace = mitmTrace(input, run);
      expect(trace.steps.at(-1)!.change.row.kind).toBe('banner');
      expect(run.detected).toBe(signed);
      expect(trace.result.summary).toContain(`"${run.received}"`);
      expect(trace.result.stats.failedChecks).toBe(signed ? 1 : 0);
      if (run.malloryKeys) expect(trace.result.summary).toContain(`key ${run.malloryKeys.withBob} with Bob`);
      else expect(trace.result.summary).toContain(`share key ${run.keyAlice}`);
    }
  });

  it('"next" reads the mid-run banner of the defence as it is', () => {
    const input = { ...MITM_DEFAULT, signed: true };
    const trace = mitmTrace(input, runMitmOk(input));
    const banner = trace.steps.findIndex((step) => step.change.row.kind === 'banner');
    expect(banner).toBeLessThan(trace.steps.length - 1);
    expect(trace.steps[banner - 1].explain.next).toBe('Next: Swap detected: Bob refuses the value Mallory sent.');
    expect(trace.steps[0].explain.next).toMatch(/^Next, on Alice's side: signs A with her key d; sig = \d+\.$/);
  });

  it('empty or invalid input gives a message and no steps', () => {
    for (const bad of [
      { ...MITM_DEFAULT, message: '' },
      { ...MITM_DEFAULT, forged: '' },
      { ...MITM_DEFAULT, m: 0 },
      { ...MITM_DEFAULT, p: 21 },
      { ...MITM_DEFAULT, a: Number.NaN },
    ]) {
      const result = runMitm(bad);
      expect(result.error, JSON.stringify(bad)).toMatch(/\w/);
      expect(result.trace).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------- Certificate chains

const SITE_NAME = 'shop.example.com';
const TODAY = '2026-06-15';

/**
 * An independent chain check: the name must match, every certificate (and the root reached) must be within its
 * dates, and every signature must open, with BigInt, to the toy hash of the fields under the issuer's key. The
 * issuer is a trusted root of that name, or else the next certificate sent.
 */
function trustedAgain(chain: Certificate[], site: string, today: string): boolean {
  if (chain[0].subject !== site) return false;
  for (let i = 0; i < chain.length; i++) {
    const cert = chain[i];
    if (today < cert.from || today > cert.to) return false;
    const root = TRUSTED.find((r) => r.subject === cert.issuer);
    const issuer = root ?? (chain[i + 1]?.subject === cert.issuer ? chain[i + 1] : undefined);
    if (!issuer) return false;
    const body = `${cert.subject}|${cert.issuer}|${cert.from}|${cert.to}|${cert.n}|${cert.e}`;
    if (powMod(cert.signature, issuer.e, issuer.n) !== hashAgain(body, issuer.n)) return false;
    if (root) return today >= root.from && today <= root.to;
  }
  return false;
}

const visit = (chain: Certificate[], site = SITE_NAME, today = TODAY) => {
  const input = { chain, site, today, trusted: TRUSTED };
  const result = runChain(input);
  expect(result.error).toBeUndefined();
  return { input, run: result.trace! };
};

describe('certificate-chain trace', () => {
  it.each(Object.keys(CHAINS) as ChainId[])('keeps the contract: %s', (id) => {
    const { input, run } = visit(CHAINS[id].chain);
    expectTraceContract(certTrace(input, run), 'certificate-chain', run.steps);
  });

  it('keeps the contract on the not-valid-yet date', () => {
    const { input, run } = visit(CHAINS.valid.chain, SITE_NAME, '2025-12-31');
    expectTraceContract(certTrace(input, run), 'certificate-chain', run.steps);
  });

  it('the body that is signed is the six fields in order', () => {
    const leaf = CHAINS.valid.chain[0];
    expect(certificateBody(leaf)).toBe(`${leaf.subject}|${leaf.issuer}|${leaf.from}|${leaf.to}|${leaf.n}|${leaf.e}`);
  });

  it('every power shown in the steps is right, and every key pair is a real textbook RSA pair', () => {
    for (const id of Object.keys(CHAINS) as ChainId[]) checkPowersInNotes(visit(CHAINS[id].chain).run.steps.map((step) => step.note));
    expect(checkPowersInNotes(visit(CHAINS.valid.chain).run.steps.map((step) => step.note))).toBe(2);
    for (const key of Object.values(KEYS)) expect(keyPairHolds(key)).toBe(true);
  });

  it('fails exactly when a signature, a name or a date is broken, and passes otherwise', () => {
    const [leaf, mid] = CHAINS.valid.chain;
    const cases: { label: string; chain: Certificate[]; site?: string; today?: string; broken: boolean }[] = [
      { label: 'the proper chain', chain: [leaf, mid], broken: false },
      { label: 'first day of the site certificate', chain: [leaf, mid], today: leaf.from, broken: false },
      { label: 'last day of the site certificate', chain: [leaf, mid], today: leaf.to, broken: false },
      { label: 'a freshly issued site certificate', chain: [issue('c0', SITE_NAME, KEYS.site, mid.subject, KEYS.issuing, '2026-06-01', '2026-07-01'), mid], broken: false },
      { label: 'the site name differs', chain: [leaf, mid], site: 'shop.example.net', broken: true },
      { label: 'the site certificate has expired', chain: [leaf, mid], today: '2027-01-11', broken: true },
      { label: 'the site certificate is not valid yet', chain: [leaf, mid], today: '2026-01-09', broken: true },
      { label: 'the issuing certificate has expired', chain: [issue('c0', SITE_NAME, KEYS.site, mid.subject, KEYS.issuing, '2032-01-01', '2033-01-01'), mid], today: '2032-06-01', broken: true },
      { label: 'the root has expired', chain: [issue('c0', SITE_NAME, KEYS.site, mid.subject, KEYS.issuing, '2040-01-01', '2041-01-01'), issue('c1', mid.subject, KEYS.issuing, 'Example Root CA', KEYS.root, '2039-01-01', '2042-01-01')], today: '2040-06-01', broken: true },
      { label: 'the site signature is changed', chain: [{ ...leaf, signature: (leaf.signature + 1) % KEYS.issuing.n }, mid], broken: true },
      { label: 'the issuing signature is changed', chain: [leaf, { ...mid, signature: (mid.signature + 1) % KEYS.root.n }], broken: true },
      { label: 'the site key is swapped after signing', chain: [{ ...leaf, n: KEYS.attacker.n, e: KEYS.attacker.e }, mid], broken: true },
      { label: 'the site dates are stretched after signing', chain: [{ ...leaf, to: '2030-01-10' }, mid], broken: true },
      { label: 'the site name is changed after signing', chain: [{ ...leaf, subject: 'shop.example.net' }, mid], site: 'shop.example.net', broken: true },
      { label: 'signed by the wrong private key', chain: [issue('c0', SITE_NAME, KEYS.site, mid.subject, KEYS.attacker, leaf.from, leaf.to), mid], broken: true },
    ];
    for (const c of cases) {
      const site = c.site ?? SITE_NAME;
      const today = c.today ?? TODAY;
      const { run } = visit(c.chain, site, today);
      expect(trustedAgain(c.chain, site, today), c.label).toBe(!c.broken);
      expect(run.verdict === 'trusted', c.label).toBe(!c.broken);
    }
    // And every preset agrees with the independent check.
    for (const id of Object.keys(CHAINS) as ChainId[]) {
      expect(visit(CHAINS[id].chain).run.verdict === 'trusted', id).toBe(trustedAgain(CHAINS[id].chain, SITE_NAME, TODAY));
    }
  });

  it("the result is the generator's own answer", () => {
    for (const id of Object.keys(CHAINS) as ChainId[]) {
      const { input, run } = visit(CHAINS[id].chain);
      const trace = certTrace(input, run);
      expect(trace.steps.at(-1)!.change.verdict).toBe(run.verdict);
      expect(trace.steps.at(-1)!.event.verdict).toBe(run.verdict);
      expect(trace.result.summary).toContain(run.verdict === 'trusted' ? 'padlock' : run.verdict);
      expect(trace.result.stats.checksPassed).toBe(run.steps.at(-1)!.passed);
    }
  });

  it('empty or invalid input gives a message and no steps', () => {
    for (const [site, today] of [
      ['', TODAY],
      ['not a site', TODAY],
      [SITE_NAME, ''],
      [SITE_NAME, '2026-02-30'],
    ]) {
      const result = runChain({ chain: CHAINS.valid.chain, site, today, trusted: TRUSTED });
      expect(result.error).toMatch(/\w/);
      expect(result.trace).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------- Forward secrecy

// The page's first two presets (ForwardPage.tsx PRESETS): the same sessions, the two designs.
const MESSAGES = ['order 17: 2 books', 'address: 1 Elm St', 'reset code 4071'];
const FS_RSA: FsInput = { design: 'rsa', p: 2027, g: 2, seed: 42, messages: MESSAGES };
const FS_DHE: FsInput = { ...FS_RSA, design: 'dhe' };

const runFsOk = (input: FsInput) => {
  const result = runForward(input);
  expect(result.error).toBeUndefined();
  return result.trace!;
};

describe('forward-secrecy trace', () => {
  it.each([
    ['RSA transport (default)', FS_RSA],
    ['fresh Diffie-Hellman', FS_DHE],
    ['four sessions, p = 9973', { design: 'dhe', p: 9973, g: 11, seed: 7, messages: ['hi', 'yo', 'ok', 'no'] } as FsInput],
    ['two RSA sessions, another seed', { design: 'rsa', p: 23, g: 5, seed: 9999, messages: ['hi', 'there'] } as FsInput],
  ])('keeps the contract: %s', (_, input) => {
    const run = runFsOk(input);
    expectTraceContract(forwardTrace(input, run), 'forward-secrecy', run.steps);
  });

  it('the leaked long-term key rebuilds every past session key with RSA transport, checked with BigInt', () => {
    expect(keyPairHolds(FS_KEY)).toBe(true);
    const run = runFsOk(FS_RSA);
    for (const session of run.sessions) {
      const { K, c } = session.rsa!;
      expect(c).toBe(powMod(K, FS_KEY.e, FS_KEY.n));
      // From the recording (c) and the stolen d alone:
      expect(powMod(c, FS_KEY.d, FS_KEY.n)).toBe(K);
      expect(session.opened).toEqual({ key: K, text: session.message });
    }
    expect(run.openedCount).toBe(run.sessions.length);
  });

  it('with fresh Diffie-Hellman the same leak rebuilds nothing: the key needs a deleted private number', () => {
    const run = runFsOk(FS_DHE);
    const { p, g } = FS_DHE;
    for (const session of run.sessions) {
      const { a, b, A, B, signature, K } = session.dhe!;
      expect(A).toBe(powMod(g, a, p));
      expect(B).toBe(powMod(g, b, p));
      expect(K).toBe(powMod(B, a, p));
      expect(K).toBe(powMod(A, b, p));
      // The long-term key only signed B: the signature opens to the toy hash of "server:B" written again.
      expect(powMod(signature, FS_KEY.e, FS_KEY.n)).toBe(hashAgain(`server:${B}`, FS_KEY.n));
      expect(session.opened).toBeNull();
      // a, b and K are gone before the key is stolen, and none of them is in Eve's recording.
      for (const secret of session.secrets) expect(secret.gone).toBeLessThan(run.stolenAt);
      expect(session.recorded.map((item) => item.value)).not.toContain(String(K));
    }
    expect(run.openedCount).toBe(0);
  });

  it('every power shown in the steps is right', () => {
    for (const input of [FS_RSA, FS_DHE]) expect(checkPowersInNotes(runFsOk(input).steps.map((step) => step.note))).toBeGreaterThan(5);
  });

  it("the result is the generator's own answer", () => {
    for (const input of [FS_RSA, FS_DHE]) {
      const run = runFsOk(input);
      const trace = forwardTrace(input, run);
      expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1));
      expect(trace.result.summary).toContain(`opened ${run.openedCount} of the ${run.sessions.length}`);
      expect(trace.result.stats).toEqual({ sessionsRecorded: run.sessions.length, openedByEve: run.openedCount, keysStolen: 1 });
      expect(trace.steps[run.stolenAt - 1].event.type).toBe('theft');
      expect(trace.steps[run.stolenAt - 2].counters.keysStolen).toBe(0);
      // "next" says when a new session begins, and that the theft comes after the last session ends.
      const second = run.sessions[1].startAt;
      expect(trace.steps[second - 2].explain.next).toBe('Next, session 2 begins.');
      expect(trace.steps[run.stolenAt - 2].explain.next).toBe("Next, Eve steals the server's long-term private key.");
    }
  });

  it('empty or invalid input gives a message and no steps', () => {
    for (const bad of [
      { ...FS_RSA, messages: ['ok', ''] },
      { ...FS_RSA, messages: ['one'] },
      { ...FS_RSA, seed: 0 },
      { ...FS_RSA, p: 2026 },
      { ...FS_RSA, g: Number.NaN },
    ]) {
      const result = runForward(bad);
      expect(result.error, JSON.stringify(bad)).toMatch(/\w/);
      expect(result.trace).toBeUndefined();
    }
  });
});
