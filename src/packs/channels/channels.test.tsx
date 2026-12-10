// Tests for the secure-channel pack. The expected numbers were computed
// separately in Python (built-in pow, its own copy of the toy hash and
// keystream), so they do not come from the code under test.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CHAINS, KEYS, TRUSTED, pseudocode, runChain, verify, type ChainId, type Verdict } from './certs';
import { pseudocode as fsPseudocode, runForward, type FsInput } from './forward';
import { topics } from './index';
import { runMitm, type MitmInput } from './mitm';
import { rowLimits, type SeqRow } from './seq';
import { openRecord, runTls, sealRecord, type TlsInput } from './tls';
import { bytesText, checkSignature, hex2, keystream, sign, textBytes, toyHash, xorCipher } from './toy';

const hex = (bytes: number[]) => bytes.map(hex2).join('');

/** Every row must fit in its box in the diagram. */
function expectRowsToFit(rows: SeqRow[], lanes: number) {
  const limit = rowLimits(lanes);
  for (const row of rows) {
    if (row.kind === 'message') expect(row.label.length, row.label).toBeLessThanOrEqual(limit.message);
    else {
      expect(row.lines.length).toBeLessThanOrEqual(2);
      for (const line of row.lines) expect(line.length, line).toBeLessThanOrEqual(row.kind === 'note' ? limit.note : limit.banner);
    }
  }
}

describe('toy building blocks', () => {
  it('hashes text to the values computed by hand in Python', () => {
    expect(toyHash('abc')).toBe(42807);
    expect(toyHash('abc', 3233)).toBe(989);
    expect(toyHash('')).toBe(7);
    expect(toyHash('alice:8', 3233)).toBe(3136);
  });

  it('produces the expected keystream, and a different one for each counter', () => {
    expect(keystream(2, 6)).toEqual([224, 234, 197, 234, 189, 109]);
    expect(keystream(2, 4, 1)).toEqual([220, 186, 130, 57]);
    // 65536 would be a stuck state of the generator: the key is folded below it first.
    expect(keystream(65536, 3)).toEqual([74, 248, 236]);
  });

  it('decrypts what it encrypts, and not with another key', () => {
    const bytes = textBytes('pay Bob 10 pounds');
    expect(bytesText(xorCipher(xorCipher(bytes, 18), 18))).toBe('pay Bob 10 pounds');
    expect(bytesText(xorCipher(xorCipher(bytes, 18), 19))).not.toBe('pay Bob 10 pounds');
  });

  it('signs and checks with textbook RSA', () => {
    expect(sign('alice:8', 2753, 3233)).toBe(1276);
    expect(sign('bob:19', 2011, 3127)).toBe(1818);
    expect(checkSignature('alice:8', 1276, 17, 3233)).toEqual({ hash: 3136, opened: 3136, ok: true });
    expect(checkSignature('alice:21', 1276, 17, 3233)).toEqual({ hash: 89, opened: 3136, ok: false });
  });
});

describe('man in the middle', () => {
  const base: MitmInput = { p: 23, g: 5, a: 6, b: 15, m: 13, message: 'pay Bob 10 pounds', forged: 'pay Mal 90 pounds', signed: false };

  it('gives Mallory one key with each side when nobody checks', () => {
    const trace = runMitm(base).trace!;
    expect([trace.A, trace.B, trace.M]).toEqual([8, 19, 21]);
    expect(trace.keyAlice).toBe(18);
    expect(trace.keyBob).toBe(7);
    expect(trace.malloryKeys).toEqual({ withAlice: 18, withBob: 7 });
    expect(hex(trace.wireToMallory)).toBe('e018f7ed1a656eb07443fb33c6cd69494c');
    expect(hex(trace.wireToBob)).toBe('27a61d5100af12263b879ac0dcf6e70730');
    expect(trace.received).toBe('pay Mal 90 pounds');
    expect(trace.detected).toBe(false);
    expect(trace.steps.some((step) => step.error)).toBe(false);
  });

  it('detects the swap when key shares are signed, and the message then arrives untouched', () => {
    const trace = runMitm({ ...base, signed: true }).trace!;
    expect(trace.detected).toBe(true);
    expect(trace.steps.filter((step) => step.error)).toHaveLength(1);
    expect(trace.malloryKeys).toBeNull();
    expect(trace.keyAlice).toBe(2);
    expect(trace.keyBob).toBe(2);
    expect(hex(trace.wireToBob)).toBe('908bbccaff026da2713446922cc49d01ca');
    expect(trace.received).toBe('pay Bob 10 pounds');
    // Mallory never gains a key in this run.
    expect(trace.holdings.filter((item) => item.party === 1).map((item) => item.label)).not.toContain('key with Alice');
  });

  it('works for larger numbers and a replacement of a different length', () => {
    const trace = runMitm({ p: 353, g: 3, a: 97, b: 233, m: 151, message: 'meet at noon', forged: 'meet at midnight', signed: false }).trace!;
    expect([trace.A, trace.B, trace.M]).toEqual([40, 248, 234]);
    expect([trace.keyAlice, trace.keyBob]).toEqual([224, 276]);
    expect(trace.received).toBe('meet at midnight');
    expect(runMitm({ p: 353, g: 3, a: 97, b: 233, m: 151, message: 'meet at noon', forged: 'x', signed: true }).trace!.keyBob).toBe(160);
  });

  it('keeps every row short enough for the picture, with a note on every step', () => {
    for (const signed of [false, true]) {
      for (const input of [base, { ...base, p: 9973, g: 9971, a: 9970, b: 9969, m: 9968 }]) {
        const { trace, error } = runMitm({ ...input, signed });
        expect(error).toBeUndefined();
        expectRowsToFit(trace!.steps.map((step) => step.row), 3);
        for (const step of trace!.steps) expect(step.note.length).toBeGreaterThan(20);
        expect(trace!.steps.length).toBeGreaterThanOrEqual(10);
        expect(trace!.steps.length).toBeLessThanOrEqual(120);
      }
    }
  });

  it('explains bad input instead of throwing', () => {
    expect(runMitm({ ...base, p: 24 }).error).toMatch(/prime/);
    expect(runMitm({ ...base, p: NaN }).error).toMatch(/whole number/);
    expect(runMitm({ ...base, p: 10007 }).error).toMatch(/9973/);
    expect(runMitm({ ...base, m: 0 }).error).toMatch(/Mallory/);
    expect(runMitm({ ...base, m: 6 }).error).toMatch(/nothing to swap/);
    expect(runMitm({ ...base, message: '' }).error).toMatch(/empty/);
    expect(runMitm({ ...base, forged: 'x'.repeat(40) }).error).toMatch(/20/);
    expect(runMitm({ ...base, message: 'café' }).error).toMatch(/plain keyboard/);
  });
});

describe('TLS handshake', () => {
  const base: TlsInput = { p: 23, g: 5, a: 6, b: 15, request: 'GET /basket', fault: 'none' };

  it('opens a channel: both sides derive the same keys without sending them', () => {
    const trace = runTls(base).trace!;
    expect(trace.outcome).toBe('open');
    expect([trace.A, trace.B]).toEqual([8, 19]);
    expect([trace.secretClient, trace.secretServer]).toEqual([2, 2]);
    expect([trace.handshakeKeyClient, trace.handshakeKeyServer]).toEqual([63580, 63580]);
    expect(trace.applicationKey).toBe(39382);
    expect(trace.requestRead).toBe('GET /basket');
    expect(trace.replyRead).toBe('200 OK: 2 items');
    expect(trace.steps.some((step) => step.error)).toBe(false);
    expect(trace.steps).toHaveLength(20);

    // The certificate record and the two data records, byte for byte.
    const certificate = trace.wire.find((record) => record.name === 'Certificate')!.bytes!;
    expect(certificate).toHaveLength(60);
    expect(hex(certificate.slice(0, 8))).toBe('b546f1194f2ca311');
    expect(hex(certificate.slice(-2))).toBe('9b84');
    const data = trace.wire.filter((record) => record.name === 'Application data').map((record) => hex(record.bytes!));
    expect(data).toEqual(['88af9ce63336a1142e142367a8', 'f98ab5357115eb4dc874af6a6152ca6a7b']);
    // The signature and the two Finished values appear in the diagram.
    const labels = trace.steps.map((step) => (step.row.kind === 'message' ? step.row.label : '')).join(' ');
    expect(labels).toContain('signature 2130');
    expect(labels).toContain('check value 51093');
    expect(labels).toContain('check value 64549');
  });

  it('lets an eavesdropper read the two hellos and nothing else', () => {
    const trace = runTls(base).trace!;
    expect(trace.wire.filter((record) => record.readable).map((record) => record.name)).toEqual(['ClientHello', 'ServerHello']);
    const eve = trace.holdings.filter((item) => item.party === 1).map((item) => item.label);
    expect(eve).toEqual(['public p, g', 'key share A', 'key share B']);
    // Nothing readable on the wire contains the request.
    for (const record of trace.wire) {
      if (!record.readable) expect(bytesText(record.bytes!)).not.toContain('GET /basket');
    }
  });

  it('stops an impostor at CertificateVerify', () => {
    const trace = runTls({ ...base, fault: 'impostor' }).trace!;
    expect(trace.outcome).toBe('aborted');
    expect(trace.applicationKey).toBeUndefined();
    const failed = trace.steps.find((step) => step.error)!;
    expect(failed.note).toContain('1144^17 mod 3233 = 1788');
    expect(failed.note).toContain('hashes to 513');
    expect(trace.wire.some((record) => record.name === 'Application data')).toBe(false);
  });

  it('stops a changed key share at the first encrypted record', () => {
    const trace = runTls({ ...base, fault: 'tamper' }).trace!;
    expect(trace.outcome).toBe('aborted');
    expect(trace.receivedB).toBe(3);
    expect([trace.secretServer, trace.secretClient]).toEqual([2, 16]);
    expect([trace.handshakeKeyServer, trace.handshakeKeyClient]).toEqual([63580, 47697]);
    expect(trace.wire.map((record) => record.name)).toEqual(['ClientHello', 'ServerHello', 'Certificate', 'Alert']);
  });

  it('matches the reference for larger numbers', () => {
    const trace = runTls({ p: 7919, g: 7, a: 1234, b: 4321, request: 'GET /orders?page=2', fault: 'none' }).trace!;
    expect([trace.A, trace.B, trace.secretClient]).toEqual([7138, 7542, 3078]);
    expect(trace.handshakeKeyClient).toBe(17156);
    expect(trace.applicationKey).toBe(57085);
    expect(hex(trace.wire.find((record) => record.name === 'Application data')!.bytes!)).toBe('6faff3090bbde856cd0be01227ce3df2bd898910');
  });

  it('seals records so that only the right key and record number open them', () => {
    const record = sealRecord('hello', 1234, 3);
    expect(openRecord(record, 1234, 3)).toBe('hello');
    expect(openRecord(record, 1235, 3)).toBeNull();
    expect(openRecord([...record.slice(0, 2), record[2] ^ 1, ...record.slice(3)], 1234, 3)).toBeNull();
  });

  it('keeps every row short enough for the picture', () => {
    for (const fault of ['none', 'impostor', 'tamper'] as const) {
      for (const input of [base, { ...base, p: 9973, g: 9971, a: 9970, b: 9969, request: 'x'.repeat(24) }]) {
        const { trace, error } = runTls({ ...input, fault });
        expect(error).toBeUndefined();
        expectRowsToFit(trace!.steps.map((step) => step.row), 2);
        for (const step of trace!.steps) expect(step.note.length).toBeGreaterThan(20);
      }
    }
  });

  it('explains bad input instead of throwing', () => {
    expect(runTls({ ...base, p: 21 }).error).toMatch(/prime/);
    expect(runTls({ ...base, a: NaN }).error).toMatch(/whole number/);
    expect(runTls({ ...base, a: 0 }).error).toMatch(/client/);
    expect(runTls({ ...base, b: 99 }).error).toMatch(/server/);
    expect(runTls({ ...base, p: 1000003 }).error).toMatch(/9973/);
    expect(runTls({ ...base, request: '' }).error).toMatch(/empty/);
  });

  it('says so when the tiny toy numbers collide, instead of showing a failure for the wrong reason', () => {
    // Found by trying every small input: here the impostor's signature passes by accident ...
    expect(runTls({ p: 89, g: 3, a: 56, b: 21, request: 'GET /', fault: 'impostor' }).error).toMatch(/happens to pass/);
    // ... and here a changed key share still gives both sides the same handshake key.
    expect(runTls({ p: 19, g: 4, a: 6, b: 2, request: 'GET /', fault: 'tamper' }).error).toMatch(/same handshake key/);
    // The honest handshake with the same numbers is unaffected.
    expect(runTls({ p: 89, g: 3, a: 56, b: 21, request: 'GET /', fault: 'none' }).trace!.outcome).toBe('open');
    expect(runTls({ p: 19, g: 4, a: 6, b: 2, request: 'GET /', fault: 'none' }).trace!.outcome).toBe('open');
  });

  it('stops every impostor and every changed key share at the right check, for many small inputs', () => {
    for (const p of [5, 23, 47, 101]) {
      for (let a = 1; a <= p - 2; a += 3) {
        for (let b = 1; b <= p - 2; b += 5) {
          const impostor = runTls({ p, g: 2, a, b, request: 'GET /', fault: 'impostor' });
          if (impostor.trace) {
            expect(impostor.trace.outcome).toBe('aborted');
            expect(impostor.trace.wire.map((record) => record.name)).toEqual(['ClientHello', 'ServerHello', 'Certificate', 'CertificateVerify', 'Alert']);
          }
          const tamper = runTls({ p, g: 2, a, b, request: 'GET /', fault: 'tamper' });
          if (tamper.trace) expect(tamper.trace.wire.map((record) => record.name)).toEqual(['ClientHello', 'ServerHello', 'Certificate', 'Alert']);
        }
      }
    }
  });
});

describe('certificate chains', () => {
  const visit = (id: ChainId, today = '2026-06-15', site = 'shop.example.com') =>
    runChain({ chain: CHAINS[id].chain, site, today, trusted: TRUSTED });

  it('builds the key pairs and signatures the Python reference computed', () => {
    expect([KEYS.root.d, KEYS.issuing.d, KEYS.site.d, KEYS.shadyRoot.d, KEYS.shadyIssuing.d]).toEqual([2753, 2011, 1019, 1949, 2263]);
    expect(CHAINS.valid.chain.map((cert) => cert.signature)).toEqual([1659, 1295]);
    expect(CHAINS.expired.chain[0].signature).toBe(1230);
    expect(CHAINS['other-name'].chain[0].signature).toBe(2297);
    expect(CHAINS['self-signed'].chain[0].signature).toBe(2525);
    expect(CHAINS['unknown-issuer'].chain.map((cert) => cert.signature)).toEqual([2555, 1612, 2268]);
    expect(TRUSTED.map((cert) => cert.signature)).toEqual([1157, 4387]);
  });

  it('gives every preset the verdict of the reference, and the stepped run agrees with the plain check', () => {
    const expected: Record<ChainId, Verdict> = {
      valid: 'trusted',
      expired: 'out of date',
      'other-name': 'wrong name',
      'self-signed': 'unknown issuer',
      tampered: 'bad signature',
      'unknown-issuer': 'unknown issuer',
    };
    for (const id of Object.keys(expected) as ChainId[]) {
      const { trace, error } = visit(id);
      expect(error).toBeUndefined();
      expect(trace!.verdict, id).toBe(expected[id]);
      expect(verify(CHAINS[id].chain, 'shop.example.com', '2026-06-15', TRUSTED)).toBe(expected[id]);
      const last = trace!.steps[trace!.steps.length - 1];
      expect(last.verdict).toBe(expected[id]);
      // Exactly one step fails, and only when the verdict is not "trusted".
      expect(trace!.steps.filter((step) => step.error)).toHaveLength(expected[id] === 'trusted' ? 0 : 1);
      for (const step of trace!.steps) {
        expect(step.note.length).toBeGreaterThan(20);
        expect(step.line).toBeGreaterThanOrEqual(0);
        expect(step.line).toBeLessThan(pseudocode.length);
      }
    }
  });

  it('checks both signatures of the proper chain with the numbers of the reference', () => {
    const trace = visit('valid').trace!;
    expect(trace.steps).toHaveLength(12);
    expect(trace.anchor).toBe('r0');
    const opened = trace.steps.filter((step) => step.line === 8).map((step) => step.maths!);
    expect(opened.map((m) => [m.n, m.hash, m.opened])).toEqual([
      [3127, 1287, 1287],
      [3233, 1878, 1878],
    ]);
    expect(trace.steps[trace.steps.length - 1].links).toEqual({ c0: 'pass', c1: 'pass' });
  });

  it('catches the tampered key: the old signature opens to the hash of the old fields', () => {
    const failed = visit('tampered').trace!.steps.find((step) => step.error)!;
    expect(failed.maths).toMatchObject({ hash: 83, opened: 1287, n: 3127 });
    expect(failed.note).toContain('1659^3 mod 3127 = 1287');
  });

  it('checks the dates of every certificate', () => {
    expect(visit('valid', '2027-02-01').trace!.verdict).toBe('out of date');
    expect(visit('valid', '2025-12-31').trace!.steps.find((step) => step.error)!.note).toContain('not valid yet');
    expect(visit('valid', '2026-01-10').trace!.verdict).toBe('trusted');
    expect(visit('valid', '2027-01-10').trace!.verdict).toBe('trusted');
    expect(visit('valid', '2026-06-15', 'www.example.org').trace!.verdict).toBe('wrong name');
  });

  it('explains bad input instead of throwing', () => {
    expect(visit('valid', '2026-02-30').error).toMatch(/year-month-day/);
    expect(visit('valid', 'tomorrow').error).toMatch(/year-month-day/);
    expect(visit('valid', '2026-06-15', '').error).toMatch(/Type the name/);
    expect(visit('valid', '2026-06-15', 'not a site').error).toMatch(/letters, digits/);
    expect(runChain({ chain: [], site: 'shop.example.com', today: '2026-06-15', trusted: TRUSTED }).error).toMatch(/between one and four/);
  });
});

describe('forward secrecy', () => {
  const messages = ['order 17: 2 books', 'address: 1 Elm St', 'reset code 4071'];
  const base: FsInput = { design: 'rsa', p: 2027, g: 2, seed: 42, messages };

  it('opens every recorded session when the session key travels under the long-term RSA key', () => {
    const trace = runForward(base).trace!;
    expect(trace.sessions.map((s) => [s.rsa!.K, s.rsa!.c])).toEqual([
      [3226, 864],
      [31, 1629],
      [718, 1965],
    ]);
    expect(trace.sessions.map((s) => hex(s.cipher))).toEqual([
      '0adc98bb3b5a35792099718f0daa94ca2a',
      '3e79f6b4524a8a2129ecca84a06307dc78',
      'd67c1bcd003ddd877f470920dd9917',
    ]);
    expect(trace.openedCount).toBe(3);
    expect(trace.sessions.map((s) => s.opened)).toEqual([
      { key: 3226, text: messages[0] },
      { key: 31, text: messages[1] },
      { key: 718, text: messages[2] },
    ]);
    expect(trace.steps).toHaveLength(3 * 4 + 1 + 3 + 1);
  });

  it('opens none of them with ephemeral Diffie-Hellman, though the same key is stolen', () => {
    const trace = runForward({ ...base, design: 'dhe' }).trace!;
    expect(trace.sessions.map((s) => s.dhe)).toEqual([
      { a: 1202, b: 737, A: 692, B: 1330, signature: 43, signatureHash: toyHash('server:1330', 3233), K: 1440 },
      { a: 1814, b: 1549, A: 411, B: 1698, signature: 2685, signatureHash: toyHash('server:1698', 3233), K: 574 },
      { a: 1268, b: 1239, A: 1132, B: 1997, signature: 2131, signatureHash: toyHash('server:1997', 3233), K: 1827 },
    ]);
    expect(hex(trace.sessions[0].cipher)).toBe('466ff259d489bc64426a8a2a7c612f6c66');
    expect(trace.openedCount).toBe(0);
    expect(trace.sessions.every((s) => s.opened === null)).toBe(true);
    // Eve's recordings hold only public values: none of a, b or K.
    for (const s of trace.sessions) {
      const values = s.recorded.map((item) => item.value);
      expect(values).not.toContain(String(s.dhe!.a));
      expect(values).not.toContain(String(s.dhe!.K));
      // Every secret is deleted when its session ends, before the theft.
      for (const secret of s.secrets) expect(secret.gone).toBe(s.endAt);
      expect(s.endAt).toBeLessThan(trace.stolenAt);
    }
  });

  it('matches the reference for other numbers and four sessions', () => {
    const dhe = runForward({ design: 'dhe', p: 9973, g: 11, seed: 7, messages: ['hi', 'yo', 'ok', 'no'] }).trace!;
    expect(dhe.sessions.map((s) => s.dhe!.K)).toEqual([6028, 1870, 2277, 3879]);
    expect(dhe.sessions.map((s) => hex(s.cipher))).toEqual(['2076', '5b59', '3099', 'ddf5']);
    const rsa = runForward({ design: 'rsa', p: 23, g: 5, seed: 9999, messages: ['hi', 'there'] }).trace!;
    expect(rsa.sessions.map((s) => s.rsa!.c)).toEqual([3031, 1148]);
    expect(rsa.sessions.map((s) => s.opened!.text)).toEqual(['hi', 'there']);
  });

  it('never sends an RSA-locked key that is the same number as the key', () => {
    // Textbook RSA leaves a few numbers unchanged (K^17 mod 3233 = K for 23 keys from 2 up). Seed 2 used to pick one.
    for (let seed = 1; seed <= 3000; seed++) {
      const trace = runForward({ ...base, seed, messages: ['a', 'b', 'c', 'd'] }).trace!;
      for (const s of trace.sessions) expect(s.rsa!.c, `seed ${seed}`).not.toBe(s.rsa!.K);
    }
  });

  it('gives every step a note and a pseudocode line that exists', () => {
    for (const design of ['rsa', 'dhe'] as const) {
      const trace = runForward({ ...base, design }).trace!;
      expect(trace.steps.length).toBeGreaterThanOrEqual(10);
      expect(trace.steps.length).toBeLessThanOrEqual(120);
      for (const step of trace.steps) {
        expect(step.note.length).toBeGreaterThan(20);
        expect(step.line).toBeLessThan(fsPseudocode.length);
      }
    }
  });

  it('explains bad input instead of throwing', () => {
    expect(runForward({ ...base, p: 2026 }).error).toMatch(/prime/);
    expect(runForward({ ...base, g: 1 }).error).toMatch(/g must be/);
    expect(runForward({ ...base, p: NaN }).error).toMatch(/whole number/);
    expect(runForward({ ...base, p: 10007 }).error).toMatch(/9973/);
    expect(runForward({ ...base, seed: 0 }).error).toMatch(/seed/);
    expect(runForward({ ...base, messages: ['one'] }).error).toMatch(/between 2/);
    expect(runForward({ ...base, messages: ['ok', ''] }).error).toMatch(/session 2 is empty/);
    expect(runForward({ ...base, messages: ['ok', 'x'.repeat(30)] }).error).toMatch(/20/);
  });
});

describe('every topic of the pack draws', () => {
  for (const topic of topics) {
    it(topic.id, () => {
      const html = renderToString(topic.render());
      expect(html.length).toBeGreaterThan(200);
      expect(topic.group).toBe('Secure channels');
    });
  }
});
