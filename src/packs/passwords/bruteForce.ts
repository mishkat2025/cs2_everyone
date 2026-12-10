// Brute force and lockouts: an attacker guessing a PIN at the pretend login
// of locker.example, one PIN after another, while the site's defences (a
// lockout, a growing delay, a rate limit) slow the attacker down. No React.
//
// The attacker's clock: every guess takes one second to send. The site
// refuses a guess that comes too early, and the attacker, who reads the
// refusal, sends it again the moment it would be accepted.

import { formatClock, formatDuration } from './units';

export type Order = 'counting' | 'common';

export interface Defences {
  /** Lock the account for good after LOCK_AFTER wrong tries in a row. */
  lockout: boolean;
  /** After the n-th wrong try in a row, refuse the next one for 2^n seconds, at most DELAY_CAP. */
  delay: boolean;
  /** Accept at most RATE_TRIES tries in any RATE_WINDOW seconds. */
  rateLimit: boolean;
}

export const LOCK_AFTER = 5;
export const DELAY_CAP = 3600;
export const RATE_TRIES = 5;
export const RATE_WINDOW = 60;
/** Seconds it takes the attacker to send one guess. */
export const SEND_SECONDS = 1;

/** The made-up account under attack. */
export const ACCOUNT = { site: 'locker.example', user: 'sam' };

/** PINs people pick often, tried first by a smarter attacker. A made-up list in the spirit of the published ones. */
const POPULAR: Record<number, string[]> = {
  2: ['12', '11', '00', '22', '99', '69', '77', '10', '21', '13', '33', '01', '23', '55', '88', '44', '66', '07'],
  3: ['123', '111', '000', '999', '777', '555', '222', '333', '444', '666', '888', '321', '789', '987', '456', '654', '007', '101', '911', '147', '258', '369', '100', '200', '420'],
};

/** The order the attacker tries PINs in. */
export function guessOrder(digits: number, order: Order): string[] {
  const all = Array.from({ length: 10 ** digits }, (_, i) => String(i).padStart(digits, '0'));
  if (order === 'counting') return all;
  const first = POPULAR[digits] ?? [];
  const seen = new Set(first);
  return [...first, ...all.filter((pin) => !seen.has(pin))];
}

/** The login check in plain words. Steps point at these lines by number. */
export const PSEUDOCODE = [
  'try_pin(account, guess, now):',
  '  if the account is locked: refuse',
  '  if now < not_before: refuse, say how long to wait',
  '  if 5 tries came in the last minute: refuse, say wait',
  '  if guess = PIN: failures ← 0, let them in',
  '  failures ← failures + 1',
  '  if failures = 5: lock the account',
  '  not_before ← now + min(2^failures, 3600) seconds',
  '  answer "wrong PIN"',
];

export type Reply = 'ok' | 'wrong' | 'locked';

export interface BruteStep {
  note: string;
  line: number;
  /** Guesses made so far: the first `tried` PINs of the order. */
  tried: number;
  /** Guesses made in this step: PINs tried − batch to tried − 1 of the order. */
  batch: number;
  /** The attacker's clock, in seconds since the first guess. */
  clock: number;
  /** Seconds spent waiting for the site, so far. */
  waited: number;
  /** The site's last answer, as the attacker sees it. */
  reply: { kind: Reply; text: string } | null;
  found: boolean;
  locked: boolean;
}

export interface BruteTrace {
  digits: number;
  space: number;
  secret: string;
  order: string[];
  /** Where the secret sits in the order, counting from 1: the tries needed with no defence. */
  position: number;
  steps: BruteStep[];
}

/** Checks the PIN typed for sam. Returns a message, or null when it is fine. */
export function pinProblem(text: string, digits: number): string | null {
  const trimmed = text.trim();
  const example = digits === 2 ? '47' : '472';
  if (trimmed === '') return `Type sam's PIN: ${digits} digits, for example ${example}.`;
  if (!new RegExp(`^\\d{${digits}}$`).test(trimmed)) return `"${trimmed.slice(0, 12)}" is not a PIN here. Type exactly ${digits} digits, for example ${example}.`;
  return null;
}

/** The rules of the site, kept as state between guesses: the same as the code samples. */
class Site {
  failures = 0;
  locked = false;
  notBefore = 0;
  recent: number[] = [];
  defences: Defences;
  constructor(defences: Defences) {
    this.defences = defences;
  }

  /** The earliest time at or after `now` when a guess would not be refused for waiting. */
  earliest(now: number): number {
    let t = Math.max(now, this.notBefore);
    if (this.defences.rateLimit) {
      const inWindow = this.recent.filter((time) => time > t - RATE_WINDOW);
      if (inWindow.length >= RATE_TRIES) t = Math.max(t, inWindow[inWindow.length - RATE_TRIES] + RATE_WINDOW);
    }
    return t;
  }

  /** One guess, sent at a time when it is accepted. */
  check(correct: boolean, now: number): Reply {
    if (this.defences.rateLimit) {
      this.recent = this.recent.filter((time) => time > now - RATE_WINDOW);
      this.recent.push(now);
    }
    if (correct) {
      this.failures = 0;
      return 'ok';
    }
    this.failures += 1;
    if (this.defences.lockout && this.failures >= LOCK_AFTER) this.locked = true;
    if (this.defences.delay) this.notBefore = now + Math.min(2 ** this.failures, DELAY_CAP);
    return this.locked ? 'locked' : 'wrong';
  }
}

/**
 * How long the attacker needs to send `guesses` wrong guesses: no lockout,
 * just the waiting. Used for the "real size" picture.
 */
export function timeForGuesses(guesses: number, defences: Defences): number {
  const site = new Site({ ...defences, lockout: false });
  let now = 0;
  for (let k = 0; k < guesses; k++) {
    now = site.earliest(now);
    site.check(false, now);
    now += SEND_SECONDS;
  }
  return now;
}

/** How many guesses one step shows: one at a time to begin with, then more as the run gets long. */
const batchSize = (done: number) => (done < 10 ? 1 : done < 100 ? 10 : 50);

const count = (value: number) => value.toLocaleString('en-GB');

/** Runs the attack until the PIN is found or the account locks. */
export function runBruteForce(digits: number, secretText: string, order: Order, defences: Defences): BruteTrace | { error: string } {
  if (digits !== 2 && digits !== 3) return { error: 'Pick PINs of 2 or 3 digits.' };
  const problem = pinProblem(secretText, digits);
  if (problem) return { error: problem };
  const secret = secretText.trim();
  const pins = guessOrder(digits, order);
  const space = pins.length;
  const position = pins.indexOf(secret) + 1;
  const site = new Site(defences);

  const steps: BruteStep[] = [];
  let now = 0;
  let waited = 0;
  let tried = 0;
  let found = false;
  let reply: BruteStep['reply'] = null;

  while (!found && !site.locked && tried < space) {
    const size = batchSize(tried);
    const startTried = tried;
    let delayWait = 0;
    let rateWait = 0;
    // The pause the site announced after the guess before this one.
    const announced = Math.min(2 ** site.failures, DELAY_CAP);
    for (let k = 0; k < size && !found && !site.locked && tried < space; k++) {
      const at = site.earliest(now);
      // The wait is the delay's doing if the delay alone asks for this long, otherwise the rate limit's.
      if (at > now) {
        if (at === site.notBefore) delayWait += at - now;
        else rateWait += at - now;
      }
      now = at;
      const result = site.check(pins[tried] === secret, now);
      tried += 1;
      now += SEND_SECONDS;
      if (result === 'ok') {
        found = true;
        reply = { kind: 'ok', text: `Welcome back, ${ACCOUNT.user}.` };
      } else if (result === 'locked') {
        reply = { kind: 'locked', text: 'Too many wrong tries. This account is locked. Contact support to unlock it.' };
      } else {
        const left = LOCK_AFTER - site.failures;
        const tries = defences.lockout ? ` ${left} ${left === 1 ? 'try' : 'tries'} left.` : '';
        const wait = defences.delay ? ` Wait ${formatDuration(Math.min(2 ** site.failures, DELAY_CAP))} before trying again.` : '';
        reply = { kind: 'wrong', text: `Wrong PIN.${tries}${wait}` };
      }
    }
    waited += delayWait + rateWait;
    const line = found ? 4 : site.locked ? 6 : rateWait > 0 ? 3 : defences.delay ? 7 : 8;

    const first = pins[startTried];
    const last = pins[tried - 1];
    const many = tried - startTried > 1;
    const what = many ? `Guesses ${count(startTried + 1)} to ${count(tried)}, PINs ${first} to ${last}` : `Guess ${count(tried)}: PIN ${last}`;
    let pause = '';
    if (!many && delayWait > 0) pause = ` The site refused any guess for ${formatDuration(announced)} after the last wrong one.`;
    else if (delayWait > 0) pause = ` Waiting out the growing delay took ${formatDuration(delayWait)} on top of the guessing.`;
    if (rateWait > 0)
      pause += ` The rate limit of ${RATE_TRIES} tries a minute held the attacker back for ${formatDuration(rateWait)}${many ? ' in all' : ''}.`;
    let outcome: string;
    if (found) {
      outcome = many ? ` The last one, ${last}, is right: the attacker is in.` : ' Right: the attacker is in.';
    } else if (site.locked) {
      outcome = ` Wrong, and that makes ${LOCK_AFTER} in a row: the site locks the account.`;
    } else {
      outcome = many ? ' All wrong.' : ' Wrong.';
    }
    steps.push({
      note: `${what}.${outcome}${pause} Clock: ${formatClock(now)}.`,
      line,
      tried,
      batch: tried - startTried,
      clock: now,
      waited,
      reply,
      found,
      locked: site.locked,
    });
  }

  const share = ((tried / space) * 100).toFixed(tried / space < 0.01 ? 1 : 0);
  const expected = (space + 1) / 2;
  steps.push({
    note: found
      ? `Found after ${count(tried)} of ${count(space)} possible PINs in ${formatDuration(now)}${waited > 0 ? `, ${formatDuration(waited)} of it spent waiting` : ''}. Against a PIN picked at random the attacker needs ${count(expected)} tries on average.`
      : `The attack has stopped after ${count(tried)} tries: ${share}% of the ${count(space)} PINs. But ${ACCOUNT.user}, the real owner, is now locked out too, and anyone who knows a username can do this to them on purpose.`,
    line: -1,
    tried,
    batch: 0,
    clock: now,
    waited,
    reply,
    found,
    locked: site.locked,
  });

  return { digits, space, secret, order: pins, position, steps };
}
