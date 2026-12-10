// Tests for the password pack: the hashes against published test vectors,
// the attacks against answers worked out independently (with Python in a
// scratch folder), and every page drawn once.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { concat, fromHex, sha256, toHex, utf8 } from '../../lib/hash';
import { LOCK_AFTER, guessOrder, runBruteForce, timeForGuesses, type Defences, type Order } from './bruteForce';
import { fastSha256, pbkdf2, shortHash } from './fastHash';
import { topics } from './index';
import { EDITABLE, ROUND_CHOICES, USERS, WORDS, runAttack, scaleCost, storedValue, type Scheme } from './storage';
import { LENGTH, SPACE, STARTS, chainCells, hashText, lookup, pinHash, runRainbow, tradeOff } from './rainbow';
import { measure, runStrength } from './strength';
import { formatCount, formatDuration, logPosition } from './units';

const page = (id: string) => topics.find((topic) => topic.id === id)!;
const draws = (id: string) => {
  const html = renderToString(page(id).render());
  expect(html.length).toBeGreaterThan(200);
};

/* ---------- Shared pieces ---------- */

describe('the quick hash functions', () => {
  it('give the same SHA-256 as the shared library, for every length', () => {
    for (let n = 0; n <= 70; n++) {
      const bytes = utf8('x'.repeat(n));
      expect(toHex(fastSha256(bytes))).toBe(toHex(sha256(bytes)));
    }
    // FIPS 180-2, appendix B.1.
    expect(toHex(fastSha256(utf8('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('cut SHA-256 down to its first three bytes', () => {
    expect(shortHash('abc')).toBe(0xba7816);
    expect(shortHash('')).toBe(0xe3b0c4);
    // Text outside ASCII and long text take the careful path and agree with it.
    for (const text of ['café', 'x'.repeat(60), 'pässwörd']) {
      const digest = sha256(utf8(text));
      expect(shortHash(text)).toBe((digest[0] << 16) | (digest[1] << 8) | digest[2]);
    }
  });

  it('matches the published PBKDF2-HMAC-SHA-256 vectors', () => {
    // The RFC 6070 inputs run with SHA-256, as published on Stack Overflow and checked with Python's hashlib.
    expect(toHex(pbkdf2(utf8('password'), utf8('salt'), 1))).toBe('120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b');
    expect(toHex(pbkdf2(utf8('password'), utf8('salt'), 2))).toBe('ae4d0c95af6b46d32d0adff928f06dd02a303f8ef3c251dfd6e2d85a95474c43');
    expect(toHex(pbkdf2(utf8('password'), utf8('salt'), 4096))).toBe('c5e478d59288c841aa530db6845c4c8d962893a001ce4e11a4963873aa98134a');
    // Long passwords and salts take the slower paths. Values from hashlib.pbkdf2_hmac.
    expect(toHex(pbkdf2(utf8('p'.repeat(80)), utf8('s'.repeat(60)), 3))).toBe('f9d284bf4b29cc76ce3fcfd71dcbe5ce7087d934d9c42f7d533030c87cce6468');
    expect(toHex(pbkdf2(utf8('p'.repeat(80)), utf8('s'.repeat(40)), 3))).toBe('cbc3989bc2408d26ee2ebcb6c5f09fb631da3b62ab517b9a2d7fa2e5e37d3c01');
  });

  it('puts large numbers and long times into words', () => {
    expect(formatCount(950)).toBe('950');
    expect(formatCount(3_500_000)).toBe('3.5 million');
    expect(formatCount(1e16)).toBe('10^16');
    expect(formatDuration(0.5)).toBe('500 milliseconds');
    expect(formatDuration(1)).toBe('1 second');
    expect(formatDuration(7200)).toBe('2 hours');
    expect(formatDuration(31_557_600 * 190)).toBe('190 years');
    expect(logPosition(1, 1, 100)).toBe(0);
    expect(logPosition(10, 1, 100)).toBeCloseTo(0.5);
    expect(logPosition(1e9, 1, 100)).toBe(1);
  });
});

/* ---------- Storing passwords ---------- */

describe('storing passwords', () => {
  const farah = USERS[EDITABLE].password;

  it('stores what each scheme says it stores', () => {
    expect(storedValue('plain', 'sunshine', '', 1000)).toBe('sunshine');
    expect(storedValue('hash', 'abc', 'ignored', 1000)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(storedValue('salted', 'sunshine', '9f3a71c2', 1000)).toBe(toHex(sha256(concat(fromHex('9f3a71c2'), utf8('sunshine')))));
    expect(storedValue('slow', 'password', toHex(utf8('salt')), 1)).toBe('120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b');
  });

  it('gives equal passwords equal hashes only when there is no salt', () => {
    const t = runAttack('hash', farah);
    const s = runAttack('salted', farah);
    if ('error' in t || 'error' in s) throw new Error('unexpected error');
    // amira and chidi both picked "sunshine".
    expect(t.rows[0].stored).toBe(t.rows[2].stored);
    expect(s.rows[0].stored).not.toBe(s.rows[2].stored);
  });

  it('decides every guess the way a real comparison of hashes would', () => {
    for (const scheme of ['hash', 'salted', 'slow'] as Scheme[]) {
      const trace = runAttack(scheme, 'dragon', 10);
      if ('error' in trace) throw new Error(trace.error);
      for (const step of trace.steps) {
        if (step.word === null) continue;
        const matching = step.rows.filter(
          (row) => storedValue(scheme, step.word!, trace.rows[row].salt, trace.rounds) === trace.rows[row].stored,
        );
        expect(step.hits).toEqual(matching);
      }
    }
  });

  it('cracks shared passwords with one hash when there is no salt', () => {
    const trace = runAttack('hash', farah);
    if ('error' in trace) throw new Error(trace.error);
    const sunshine = trace.steps.find((step) => step.word === 'sunshine')!;
    expect(sunshine.hits).toEqual([0, 2]);
    const last = trace.steps[trace.steps.length - 1];
    expect(last.cracked).toEqual(['sunshine', '123456', 'sunshine', 'letmein', 'iloveyou', null]);
    expect(last.guesses).toBe(WORDS.length);
    expect(last.hashes).toBe(WORDS.length);
  });

  it('repeats the work for every user once there is a salt, and multiplies it with rounds', () => {
    const salted = runAttack('salted', farah);
    const slow = runAttack('slow', farah, 100);
    if ('error' in salted || 'error' in slow) throw new Error('unexpected error');
    // amira 6 guesses, ben 1, chidi 6, dana 4, eli 9, farah the whole list of 12.
    const guesses = 6 + 1 + 6 + 4 + 9 + 12;
    expect(salted.steps[salted.steps.length - 1].guesses).toBe(guesses);
    expect(salted.steps[salted.steps.length - 1].hashes).toBe(guesses);
    expect(slow.steps[slow.steps.length - 1].hashes).toBe(guesses * 100);
    expect(slow.steps[slow.steps.length - 1].gaveUp[EDITABLE]).toBe(true);
  });

  it('reads plain text without any work', () => {
    const trace = runAttack('plain', farah);
    if ('error' in trace) throw new Error(trace.error);
    const last = trace.steps[trace.steps.length - 1];
    expect(last.cracked[EDITABLE]).toBe(farah);
    expect(last.hashes).toBe(0);
  });

  it('turns bad input into a message instead of throwing', () => {
    expect(runAttack('hash', '')).toHaveProperty('error');
    expect(runAttack('hash', 'x'.repeat(40))).toHaveProperty('error');
    expect(runAttack('slow', 'abc', 7)).toHaveProperty('error');
    for (const rounds of ROUND_CHOICES) expect(runAttack('slow', 'abc', rounds)).not.toHaveProperty('error');
  });

  it('works out the real-scale costs', () => {
    expect(scaleCost('plain').hashes).toBe(0);
    expect(scaleCost('hash').hashes).toBe(1e8);
    expect(scaleCost('salted').hashes).toBe(1e14);
    expect(scaleCost('slow').hashes).toBe(1e14 * 600_000);
  });

  it('draws the page', () => draws('password-storage'));
});

/* ---------- Rainbow tables ---------- */

describe('rainbow tables', () => {
  // The chain ends, the lookups and the hashes below were worked out
  // independently with Python's hashlib in the scratch folder.
  it('builds the chains a thief would build', () => {
    const ends = STARTS.map((start) => chainCells(start, LENGTH, pinHash)[2 * LENGTH]);
    expect(ends).toEqual([559, 3960, 8287, 2925, 529, 2376, 7930, 442]);
    expect(hashText(pinHash('8734'))).toBe('31cff3');
    expect(hashText(pinHash('qz8734'))).toBe('c78913');
  });

  const finish = (pin: string, salted = false) => {
    const trace = runRainbow(pin, salted);
    if ('error' in trace) throw new Error(trace.error);
    return trace.steps[trace.steps.length - 1];
  };

  it('finds a PIN in the middle of a chain and one at the start', () => {
    expect(finish('8734').found).toBe(8734);
    expect(finish('8734').lookupHashes).toBe(4);
    expect(finish('1234').found).toBe(1234);
  });

  it('shows a false alarm, a miss and a collision of short hashes', () => {
    expect(finish('2333')).toMatchObject({ found: null, falseAlarms: 1 });
    expect(finish('0000')).toMatchObject({ found: null, falseAlarms: 0 });
    // 0988 and 7916 share the three-byte hash b20cfc.
    expect(finish('0988').found).toBe(7916);
    expect(hashText(pinHash('7916'))).toBe(hashText(pinHash('0988')));
  });

  it('counts the lookup hashes and names the chain of the false alarm', () => {
    // Worked out again by the reviewer with an independent Python version (hashlib).
    expect(finish('1234').lookupHashes).toBe(7);
    expect(finish('2333').lookupHashes).toBe(9);
    expect(finish('0000').lookupHashes).toBe(6);
    expect(finish('0988').lookupHashes).toBe(5);
    expect(finish('8734', true).lookupHashes).toBe(6);
    const trace = runRainbow('2333', false);
    if ('error' in trace) throw new Error(trace.error);
    const alarm = trace.steps.find((step) => step.rebuilt?.verdict === 'false')!;
    expect(alarm.rebuilt).toEqual({ chain: 7, upTo: 5, verdict: 'false' });
    expect(alarm.walks[alarm.walks.length - 1]).toMatchObject({ k: 2, matches: [7] });
    // Steps only ever add walks, and the counters never go down.
    for (let i = 1; i < trace.steps.length; i++) {
      expect(trace.steps[i].walks.length).toBeGreaterThanOrEqual(trace.steps[i - 1].walks.length);
      expect(trace.steps[i].lookupHashes).toBeGreaterThanOrEqual(trace.steps[i - 1].lookupHashes);
    }
  });

  it('is useless against a salted hash', () => {
    expect(finish('8734', true).found).toBeNull();
  });

  it('agrees with the plain lookup for every PIN', () => {
    const ends = STARTS.map((start) => chainCells(start, LENGTH, pinHash)[2 * LENGTH]);
    for (let pin = 0; pin < SPACE; pin += 7) {
      const text = String(pin).padStart(4, '0');
      expect(finish(text).found).toBe(lookup(pinHash(text), STARTS, ends, LENGTH, pinHash).found);
    }
  });

  it('turns bad input into a message', () => {
    expect(runRainbow('', false)).toHaveProperty('error');
    expect(runRainbow('12a4', false)).toHaveProperty('error');
    expect(runRainbow('123', false)).toHaveProperty('error');
  });

  it('measures the trade on real tables', () => {
    const rows = tradeOff();
    expect(rows[0]).toMatchObject({ length: 1, chains: 10_000, covered: 10_000, walkHashes: 0 });
    expect(rows.map((row) => row.buildHashes)).toEqual([10_000, 20_000, 20_000, 20_000]);
    expect(rows[3].walkHashes).toBe(499_500);
    for (const row of rows.slice(1)) expect(row.covered).toBeLessThan(SPACE);
  });

  it('draws the page', () => draws('rainbow-tables'));
});

/* ---------- Password strength ---------- */

describe('password strength', () => {
  // Expected values computed independently with Python's math.log2.
  const get = (password: string) => {
    const result = measure(password);
    if ('error' in result) throw new Error(result.error);
    return result;
  };

  it('counts the alphabet and the naive bits', () => {
    expect(get('Summer2024!').alphabet).toBe(95);
    expect(get('Summer2024!').naive).toBeCloseTo(72.268412, 5);
    expect(get('abcd1234').alphabet).toBe(36);
    expect(get('correct horse battery staple').alphabet).toBe(59);
    expect(get('café').classes).toEqual(['lower', 'other']);
  });

  it('finds words, years, sequences, repeats, keyboard runs and disguised leaked passwords', () => {
    const kinds = (password: string) => get(password).matches.map((m) => [m.kind, m.text]);
    expect(kinds('Summer2024!')).toEqual([
      ['word', 'Summer'],
      ['year', '2024'],
    ]);
    expect(kinds('abcd1234')).toEqual([
      ['sequence', 'abcd'],
      ['sequence', '1234'],
    ]);
    expect(kinds('xaaaay')).toEqual([['repeat', 'aaaa']]);
    expect(kinds('zxcvb')).toEqual([['keyboard', 'zxcvb']]);
    expect(kinds('P@ssw0rd1')).toEqual([['common', 'P@ssw0rd1']]);
    expect(get('P@ssw0rd1').matches[0].guesses).toBe(12 * 2 * 4);
    expect(kinds('Xk#9vQ2!')).toEqual([]);
  });

  it('picks the cheapest split', () => {
    expect(get('Summer2024!').bits).toBeCloseTo(28.501424, 5);
    expect(get('correct horse battery staple').bits).toBeCloseTo(70.798779, 5);
    expect(get('abcd1234').bits).toBeCloseTo(14.022368, 5);
    expect(get('P@ssw0rd1').bits).toBeCloseTo(6.584963, 5);
    // No pattern: the estimate is the naive count.
    expect(get('Xk#9vQ2!').bits).toBeCloseTo(52.558845, 5);
    expect(get('Summer2024!').segments.map((s) => s.match?.kind ?? 'random')).toEqual(['word', 'year', 'random']);
  });

  it('turns bits into time', () => {
    expect(get('Summer2024!').seconds[1]).toBeCloseTo(0.038, 6);
    expect(get('Summer2024!').seconds[0]).toBeCloseTo(0.038 * 1e9, -3);
  });

  it('tells the story in steps that end at the estimate', () => {
    const trace = runStrength('Summer2024!');
    if ('error' in trace) throw new Error(trace.error);
    expect(trace.steps.length).toBe(24);
    const last = trace.steps[trace.steps.length - 1];
    expect(last.timesShown).toBe(3);
    expect(last.bits).toBeCloseTo(trace.bits, 9);
    expect(last.best).toEqual(trace.best);
  });

  it('turns bad input into a message', () => {
    expect(runStrength('')).toHaveProperty('error');
    expect(runStrength('x'.repeat(41))).toHaveProperty('error');
    expect(runStrength('😀'.repeat(40))).not.toHaveProperty('error');
  });

  it('draws the page', () => draws('password-strength'));
});

/* ---------- Brute force and lockouts ---------- */

describe('brute force and lockouts', () => {
  const off: Defences = { lockout: false, delay: false, rateLimit: false };
  const finish = (digits: number, pin: string, order: Order, defences: Partial<Defences> = {}) => {
    const trace = runBruteForce(digits, pin, order, { ...off, ...defences });
    if ('error' in trace) throw new Error(trace.error);
    return { trace, last: trace.steps[trace.steps.length - 1] };
  };

  it('tries every PIN once, in the chosen order', () => {
    const counting = guessOrder(3, 'counting');
    const common = guessOrder(3, 'common');
    expect(counting.length).toBe(1000);
    expect(new Set(common).size).toBe(1000);
    expect(common.slice(0, 3)).toEqual(['123', '111', '000']);
    expect(guessOrder(2, 'counting')[47]).toBe('47');
  });

  it('finds the PIN after as many guesses as its place in the order, one second each', () => {
    const { trace, last } = finish(3, '472', 'counting');
    expect(trace.position).toBe(473);
    expect(last).toMatchObject({ tried: 473, clock: 473, waited: 0, found: true, locked: false });
    expect(trace.steps.length).toBe(28);
    expect(finish(3, '123', 'common').last.tried).toBe(1);
  });

  it('stops for good after five wrong tries when the lockout is on', () => {
    const { last } = finish(3, '472', 'counting', { lockout: true });
    expect(last).toMatchObject({ tried: LOCK_AFTER, found: false, locked: true });
    // A PIN among the first five still falls.
    expect(finish(3, '003', 'counting', { lockout: true }).last).toMatchObject({ tried: 4, found: true, locked: false });
  });

  // The clocks below were worked out in closed form with Python, and the code
  // samples in all four languages give the same numbers.
  it('stretches the search with a growing delay and a rate limit', () => {
    expect(finish(3, '472', 'counting', { delay: true }).last.clock).toBe(1_663_695);
    expect(finish(3, '472', 'counting', { rateLimit: true }).last.clock).toBe(5_643);
    expect(timeForGuesses(10_000, { ...off, rateLimit: true })).toBe(119_945);
    expect(timeForGuesses(10_000, { ...off, delay: true })).toBe(35_960_895);
    expect(timeForGuesses(10_000, off)).toBe(10_000);
  });

  it('says how long the rate limit held the attacker back, and crosses PINs off in order', () => {
    const { trace } = finish(3, '472', 'counting', { rateLimit: true });
    // Guesses go out at 0 to 4 seconds; the sixth must wait until the first leaves the minute, at 60.
    expect(trace.steps[5]).toMatchObject({ tried: 6, clock: 61, waited: 55, line: 3 });
    expect(trace.steps[5].note).toContain('55 seconds');
    for (let i = 1; i < trace.steps.length; i++) {
      const [before, after] = [trace.steps[i - 1], trace.steps[i]];
      expect(after.tried - after.batch).toBe(before.tried);
      expect(after.clock).toBeGreaterThanOrEqual(before.clock);
    }
    // With the delay on, the note after the second wrong guess names the 2-second pause the first one earned.
    const delayed = finish(3, '472', 'counting', { delay: true }).trace;
    expect(delayed.steps[1].note).toContain('2 seconds');
    // Sent at 0, refused until 2, sent at 2 and finished at 3.
    expect(delayed.steps[1]).toMatchObject({ clock: 3, waited: 1 });
  });

  it('turns bad input into a message', () => {
    expect(runBruteForce(3, '', 'counting', off)).toHaveProperty('error');
    expect(runBruteForce(3, '47', 'counting', off)).toHaveProperty('error');
    expect(runBruteForce(2, 'ab', 'counting', off)).toHaveProperty('error');
    expect(runBruteForce(5, '12345', 'counting', off)).toHaveProperty('error');
  });

  it('draws the page', () => draws('brute-force'));
});
