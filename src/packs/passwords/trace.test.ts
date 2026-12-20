// Trace adapters of the password pack: each trace says the same as the page's own steps (the shared contract),
// its result is the generator's own answer, and the hashes, counts and bits are checked against Node's crypto
// module, a published vector (RFC 7914) and independent computations written here.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { concat, fromHex, toHex, utf8 } from '../../lib/hash';
import { runBruteForce, type BruteTrace, type Defences, type Order } from './bruteForce';
import { pbkdf2 } from './fastHash';
import { LENGTH, SALT, STARTS, pinText, runRainbow, type RainbowTrace } from './rainbow';
import { EDITABLE, USERS, WORDS, hashesPerGuess, runAttack, type Scheme, type StorageTrace } from './storage';
import { SPEEDS, formatBits, runStrength, type StrengthTrace } from './strength';
import { bruteTrace, rainbowTrace, storageTrace, strengthTrace } from './trace';

type NodeBuffer = { toString: (encoding: string) => string };
const node = (await import('node:crypto' as string)) as {
  createHash: (name: string) => { update: (data: Uint8Array | string) => { digest: (encoding: string) => string } };
  pbkdf2Sync: (password: Uint8Array | string, salt: Uint8Array | string, rounds: number, length: number, digest: string) => NodeBuffer;
};
const nodeSha256 = (data: Uint8Array | string) => node.createHash('sha256').update(data).digest('hex');
/** The first three bytes of SHA-256, as a number: the rainbow page's short hash, worked out by Node. */
const nodeShort = (text: string) => parseInt(nodeSha256(utf8(text)).slice(0, 6), 16);

function must<T>(result: T | { error: string }): T {
  expect(result).not.toHaveProperty('error');
  return result as T;
}

// ---------------------------------------------------------------- Storing passwords

const FARAH = USERS[EDITABLE].password;
const storage = (scheme: Scheme, password = FARAH, rounds = 1000) => must<StorageTrace>(runAttack(scheme, password, rounds));

describe('password-storage trace', () => {
  it.each([
    ['fast hash (the page default)', 'hash', FARAH, 1000],
    ['plain text', 'plain', FARAH, 1000],
    ['salted hash', 'salted', FARAH, 1000],
    ['salted slow hash, 1,000 rounds', 'slow', FARAH, 1000],
    ['salted slow hash, farah picks dragon', 'slow', 'dragon', 10],
  ] as [string, Scheme, string, number][])('keeps the contract: %s', (_, scheme, password, rounds) => {
    const run = storage(scheme, password, rounds);
    expectTraceContract(storageTrace(run), 'password-storage', run.steps);
  });

  it('every stored value matches Node crypto (SHA-256, salted SHA-256, PBKDF2-HMAC-SHA-256)', () => {
    for (const rounds of [10, 1000]) {
      const rows = {
        hash: storage('hash', FARAH, rounds).rows,
        salted: storage('salted', FARAH, rounds).rows,
        slow: storage('slow', FARAH, rounds).rows,
      };
      USERS.forEach((user, i) => {
        expect(rows.hash[i].stored).toBe(nodeSha256(utf8(user.password)));
        expect(rows.salted[i].stored).toBe(nodeSha256(concat(fromHex(user.salt), utf8(user.password))));
        expect(rows.slow[i].stored).toBe(node.pbkdf2Sync(utf8(user.password), fromHex(user.salt), rounds, 32, 'sha256').toString('hex'));
      });
    }
  });

  it('PBKDF2-HMAC-SHA-256 matches RFC 7914 section 11 (P="passwd", S="salt", c=1, dkLen=64), confirmed with Node', () => {
    const rfc =
      '55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc49ca9cccf179b645991664b39d77ef317c71b845b1e30bd509112041d3a19783';
    expect(node.pbkdf2Sync('passwd', 'salt', 1, 64, 'sha256').toString('hex')).toBe(rfc);
    // The page's PBKDF2 gives 32 bytes: the first block of the 64-byte output.
    expect(toHex(pbkdf2(utf8('passwd'), utf8('salt'), 1))).toBe(rfc.slice(0, 64));
  });

  it('every hit of the attack is a real match of hashes, checked with Node', () => {
    for (const scheme of ['hash', 'salted'] as Scheme[]) {
      const run = storage(scheme);
      for (const step of run.steps) {
        if (step.word === null) continue;
        for (const row of step.rows) {
          const salt = USERS[row].salt;
          const guess = scheme === 'hash' ? nodeSha256(utf8(step.word)) : nodeSha256(concat(fromHex(salt), utf8(step.word)));
          expect(guess === run.rows[row].stored, `${step.word} against row ${row}`).toBe(step.hits.includes(row));
        }
      }
    }
  });

  it('counts guesses and hashes the way an independent tally does', () => {
    // No salt: one hash per word, tried until the list runs out (farah is not on it).
    const hash = storage('hash');
    expect(storageTrace(hash).result.stats).toEqual({ guesses: WORDS.length, hashes: WORDS.length, cracked: 5 });
    // Salted: each user is tried word by word until found or the list runs out.
    const perUser = USERS.map((user, i) => (i === EDITABLE ? WORDS.length : WORDS.indexOf(user.password) + 1));
    const guesses = perUser.reduce((a, b) => a + b, 0);
    for (const [scheme, rounds] of [['salted', 1000], ['slow', 10], ['slow', 1000]] as [Scheme, number][]) {
      const stats = storageTrace(storage(scheme, FARAH, rounds)).result.stats;
      expect(stats).toEqual({ guesses, hashes: guesses * (scheme === 'slow' ? rounds : 1), cracked: 5 });
      expect(hashesPerGuess(scheme, rounds)).toBe(scheme === 'slow' ? rounds : 1);
    }
    expect(storageTrace(storage('plain')).result.stats).toEqual({ guesses: 0, hashes: 0, cracked: 6 });
  });

  it("the result is the generator's own answer", () => {
    for (const [scheme, password] of [['hash', FARAH], ['slow', 'dragon'], ['plain', FARAH]] as [Scheme, string][]) {
      const run = storage(scheme, password, 10);
      const trace = storageTrace(run);
      const last = run.steps.at(-1)!;
      const found = last.cracked.filter((p) => p !== null).length;
      expect(last.note).toContain(`${found} of 6 passwords are known`);
      expect(trace.result.summary).toContain(`${found} of 6 passwords`);
      expect(trace.result.stats.cracked).toBe(found);
      expect(trace.steps.at(-1)!.change).toBe(last);
    }
    expect(storageTrace(storage('slow', 'dragon', 10)).result.stats.cracked).toBe(6);
  });

  it('empty or too long input gives a message and no steps', () => {
    expect(runAttack('hash', '')).toEqual({ error: expect.stringMatching(/Type a password/) });
    expect(runAttack('hash', 'x'.repeat(25))).toEqual({ error: expect.stringMatching(/too long/) });
    expect(runAttack('slow', FARAH, 7)).toHaveProperty('error');
  });
});

// ---------------------------------------------------------------- Rainbow tables

const rainbow = (pin: string, salted = false) => must<RainbowTrace>(runRainbow(pin, salted));

describe('rainbow-tables trace', () => {
  it.each([
    ['8734 (the page default)', '8734', false],
    ['8734 salted', '8734', true],
    ['a false alarm, 2333', '2333', false],
    ['not in the table, 0000', '0000', false],
    ['two PINs, one short hash, 0988', '0988', false],
    ['at the start of a chain, 1234', '1234', false],
  ])('keeps the contract: %s', (_, pin, salted) => {
    const run = rainbow(pin, salted);
    expectTraceContract(rainbowTrace(run), 'rainbow-tables', run.steps);
  });

  it('"next" says a chain is rebuilt only when links are rebuilt, and names the start otherwise', () => {
    // 1234 is the start of chain 1: its hash sits in hash column 1, so nothing is rebuilt.
    const start = rainbowTrace(rainbow('1234'));
    const check = start.steps.findIndex((step) => step.change.rebuilt !== null);
    expect(start.steps[check].change.rebuilt).toMatchObject({ chain: 0, upTo: 1, verdict: 'found' });
    expect(start.steps[check - 1].explain.next).toBe('Next, the start of chain 1 is hashed and checked.');
    // 8734 sits further along a chain, which is rebuilt from its start.
    const middle = rainbowTrace(rainbow('8734'));
    const rebuilt = middle.steps.findIndex((step) => step.change.rebuilt !== null);
    expect(middle.steps[rebuilt].change.rebuilt!.upTo).toBeGreaterThan(1);
    expect(middle.steps[rebuilt - 1].explain.next).toMatch(/^Next, chain \d is rebuilt from its start and checked\.$/);
  });

  it('the chains and the stolen hash match an independent build with Node SHA-256', () => {
    const chains = STARTS.map((start) => {
      const cells = [start];
      let pin = start;
      for (let i = 1; i <= LENGTH; i++) {
        const h = nodeShort(pinText(pin));
        pin = (h + i) % 10_000;
        cells.push(h, pin);
      }
      return cells;
    });
    expect(rainbow('8734').chains).toEqual(chains);
    expect(rainbow('8734').target).toBe(nodeShort('8734'));
    expect(rainbow('8734', true).target).toBe(nodeShort(`${SALT}8734`));
  });

  it('finds a PIN exactly when the stolen hash sits in a hash column of a chain, and what it finds hashes to it', () => {
    const run = rainbow('8734');
    const hashCells = new Set(run.chains.flatMap((cells) => cells.filter((_, c) => c % 2 === 1)));
    for (let pin = 0; pin < 10_000; pin += 37) {
      const text = pinText(pin);
      const last = rainbow(text).steps.at(-1)!;
      const target = nodeShort(text);
      expect(last.found !== null, text).toBe(hashCells.has(target));
      if (last.found !== null) expect(nodeShort(pinText(last.found))).toBe(target);
    }
  });

  it("the result is the generator's own answer", () => {
    const cases: [string, boolean, RegExp][] = [
      ['8734', false, /belongs to the PIN 8734/],
      ['2333', false, /No chain holds the stolen hash .* and 1 false alarm\./],
      ['0000', false, /No chain holds/],
      ['0988', false, /shares the three-byte hash/],
      ['8734', true, /salted/],
    ];
    for (const [pin, salted, says] of cases) {
      const run = rainbow(pin, salted);
      const trace = rainbowTrace(run);
      const last = run.steps.at(-1)!;
      expect(trace.result.summary).toMatch(says);
      if (last.found !== null) expect(trace.result.summary).toContain(pinText(last.found));
      expect(trace.result.stats).toEqual({ buildHashes: last.buildHashes, lookupHashes: last.lookupHashes, falseAlarms: last.falseAlarms });
      // Building eight chains of four links costs 32 hashes.
      expect(last.buildHashes).toBe(STARTS.length * LENGTH);
    }
    expect(rainbowTrace(rainbow('2333')).result.stats.falseAlarms).toBeGreaterThan(0);
    // The collision is real: a different PIN with the same three bytes of SHA-256, worked out by Node.
    const collision = rainbow('0988').steps.at(-1)!.found!;
    expect(collision).not.toBe(988);
    expect(nodeShort(pinText(collision))).toBe(nodeShort('0988'));
  });

  it('empty or invalid input gives a message and no steps', () => {
    expect(runRainbow('', false)).toEqual({ error: expect.stringMatching(/four digits/) });
    expect(runRainbow('12a4', false)).toEqual({ error: expect.stringMatching(/not a PIN/) });
    expect(runRainbow('12345', false)).toHaveProperty('error');
  });
});

// ---------------------------------------------------------------- Password strength

const strength = (password: string) => must<StrengthTrace>(runStrength(password));

/** An independent alphabet size: 26 lowercase, 26 capitals, 10 digits, 33 other printable ASCII, 100 for anything else. */
function alphabetOf(password: string): number {
  const chars = [...password];
  const printable = Array.from({ length: 0x7f - 0x20 }, (_, i) => String.fromCharCode(0x20 + i));
  const symbols = printable.filter((ch) => !/[a-zA-Z0-9]/.test(ch));
  expect(printable.length).toBe(95);
  expect(symbols.length).toBe(33);
  let size = 0;
  if (chars.some((ch) => /[a-z]/.test(ch))) size += 26;
  if (chars.some((ch) => /[A-Z]/.test(ch))) size += 26;
  if (chars.some((ch) => /[0-9]/.test(ch))) size += 10;
  if (chars.some((ch) => symbols.includes(ch))) size += 33;
  if (chars.some((ch) => !printable.includes(ch))) size += 100;
  return size;
}

describe('password-strength trace', () => {
  it.each([['Summer2024! (the page default)', 'Summer2024!'], ['Xk#9vQ2!', 'Xk#9vQ2!'], ['a passphrase', 'correct horse battery staple'], ['no pattern', 'zq']])(
    'keeps the contract: %s',
    (_, password) => {
      const run = strength(password);
      expectTraceContract(strengthTrace(run), 'password-strength', run.steps);
    },
  );

  it('the alphabet and the naive bits match an independent count', () => {
    for (const password of ['Summer2024!', 'P@ssw0rd1', 'Xk#9vQ2!', 'abc', 'correct horse battery staple', 'café9']) {
      const run = strength(password);
      const size = alphabetOf(password);
      const length = [...password].length;
      expect(run.alphabet, password).toBe(size);
      expect(run.naive).toBeCloseTo(length * Math.log2(size), 10);
      // n × log2(A) is log2 of A^n, the count of all passwords of that length and alphabet.
      expect(run.naive).toBeCloseTo(Math.log2(size ** length), 8);
    }
    expect(strength('Xk#9vQ2!').alphabet).toBe(95);
    expect(formatBits(strength('Xk#9vQ2!').naive)).toBe('52.6');
  });

  it('"next" before each time step names the speed that step shows', () => {
    const trace = strengthTrace(strength('Summer2024!'));
    const times = trace.steps.filter((step) => step.change.line === 10);
    expect(times.length).toBe(SPEEDS.length);
    times.forEach((step, k) => {
      const before = trace.steps[step.index - 2];
      expect(before.explain.next).toBe(`Next, the time to try every possibility is worked out for ${SPEEDS[k].label.toLowerCase()}.`);
      expect(step.change.note.startsWith(SPEEDS[k].label)).toBe(true);
    });
  });

  it('the times are 2^bits divided by each guessing speed', () => {
    const run = strength('Summer2024!');
    SPEEDS.forEach((speed, k) => expect(run.seconds[k]).toBeCloseTo(2 ** run.bits / speed.perSecond, 6));
  });

  it("the result is the generator's own answer", () => {
    for (const password of ['Summer2024!', 'qwertyuiop', 'Xk#9vQ2!']) {
      const run = strength(password);
      const trace = strengthTrace(run);
      const estimate = run.steps.find((step) => step.line === 9)!;
      expect(estimate.bits).toBe(run.bits);
      expect(trace.result.summary).toContain(`The estimate is ${formatBits(run.bits)} bits`);
      expect(trace.result.stats).toEqual({ patterns: run.matches.length, bestFilled: run.chars.length + 1, speedsShown: SPEEDS.length });
    }
  });

  it('empty or too long input gives a message and no steps', () => {
    expect(runStrength('')).toEqual({ error: expect.stringMatching(/Type a password/) });
    expect(runStrength('x'.repeat(41))).toEqual({ error: expect.stringMatching(/longer than/) });
  });
});

// ---------------------------------------------------------------- Brute force and lockouts

const NONE: Defences = { lockout: false, delay: false, rateLimit: false };
const brute = (digits: number, pin: string, order: Order = 'counting', defences: Defences = NONE) => {
  const run = must<BruteTrace>(runBruteForce(digits, pin, order, defences));
  return { run, trace: bruteTrace(run, order, defences) };
};

describe('brute-force trace', () => {
  it.each([
    ['no defence (the page default)', 3, '472', 'counting', NONE],
    ['lockout', 3, '472', 'counting', { ...NONE, lockout: true }],
    ['growing delay', 3, '472', 'counting', { ...NONE, delay: true }],
    ['rate limit', 3, '472', 'counting', { ...NONE, rateLimit: true }],
    ['two digits, popular first, all defences but lockout', 2, '47', 'common', { lockout: false, delay: true, rateLimit: true }],
  ] as [string, number, string, Order, Defences][])('keeps the contract: %s', (_, digits, pin, order, defences) => {
    const { run, trace } = brute(digits, pin, order, defences);
    expectTraceContract(trace, 'brute-force', run.steps);
  });

  it('an exhaustive search tries 10^digits PINs, and finds a PIN at its place in the order', () => {
    for (const digits of [2, 3]) {
      const last = '9'.repeat(digits);
      const { run, trace } = brute(digits, last);
      expect(run.space).toBe(10 ** digits);
      expect(trace.result.stats.guesses).toBe(10 ** digits);
      // One second per guess and nothing in the way.
      expect(trace.result.stats.clockSeconds).toBe(10 ** digits);
    }
    expect(brute(3, '472').trace.result.stats).toEqual({ guesses: 473, clockSeconds: 473, waitedSeconds: 0 });
    expect(brute(3, '123', 'common').trace.result.stats.guesses).toBe(1);
  });

  it('with the defence on: the lockout stops at 5 tries, the delay and rate limit add waiting', () => {
    const locked = brute(3, '472', 'counting', { ...NONE, lockout: true });
    expect(locked.trace.result.stats.guesses).toBe(5);
    expect(locked.trace.result.summary).toMatch(/locks after 5 of 1,000/);
    for (const defences of [{ ...NONE, delay: true }, { ...NONE, rateLimit: true }]) {
      const { trace } = brute(3, '472', 'counting', defences);
      expect(trace.result.stats.guesses).toBe(473);
      expect(trace.result.stats.waitedSeconds).toBeGreaterThan(0);
      expect(trace.result.stats.clockSeconds).toBe(473 + trace.result.stats.waitedSeconds);
    }
  });

  it("the result is the generator's own answer", () => {
    for (const defences of [NONE, { ...NONE, lockout: true }]) {
      const { run, trace } = brute(3, '472', 'counting', defences);
      const last = run.steps.at(-1)!;
      expect(trace.steps.at(-1)!.change).toBe(last);
      expect(trace.result.stats.guesses).toBe(last.tried);
      if (last.found) expect(trace.result.summary).toContain(`The PIN ${run.secret} is found after ${last.tried}`);
      else expect(last.locked).toBe(true);
    }
  });

  it('empty or invalid input gives a message and no steps', () => {
    expect(runBruteForce(3, '', 'counting', NONE)).toEqual({ error: expect.stringMatching(/Type sam's PIN/) });
    expect(runBruteForce(3, '47', 'counting', NONE)).toEqual({ error: expect.stringMatching(/not a PIN/) });
    expect(runBruteForce(4, '4721', 'counting', NONE)).toHaveProperty('error');
  });
});
