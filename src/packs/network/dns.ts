// DNS: a normal lookup stepped through the resolver, a root server, the .com
// server and the domain's own server, and then cache poisoning, where forged
// answers race the real one by guessing the query's transaction ID. Two
// defences: random source ports (more to guess) and DNSSEC (a forged answer
// fails the signature check). No React here, and nothing is sent anywhere.
//
// The IDs here are 4 bits (16 values) so that a race can be won while you
// watch. Real DNS IDs are 16 bits (65,536 values).

import { sha256, utf8 } from '../../lib/hash';

export type DnsNode = 'victim' | 'resolver' | 'root' | 'com' | 'ns' | 'attacker' | 'real' | 'fake';

export const NAME = 'bank.example.com';
export const ADDRESSES = {
  victim: '198.51.100.20',
  resolver: '198.51.100.53',
  root: '192.0.2.4',
  com: '192.0.2.30',
  ns: '192.0.2.53',
  real: '192.0.2.80',
  attacker: '203.0.113.66',
};

/** How many transaction IDs there are on this page. Real DNS has 65,536. */
export const ID_SPACE = 16;
/** How many source ports the resolver picks from when ports are random. Real resolvers use about 64,000. */
export const PORT_SPACE = 16;
export const PORT_BASE = 40000;
/** The one source port an old resolver sends every question from. */
export const FIXED_PORT = 33333;
export const REAL_TTL = 300;
export const FORGED_TTL = 86400;

export const MAX_FORGED = 16;
export const MAX_RACES = 5;
export const MAX_SEED = 999_999;

/* ---------- DNSSEC, with a textbook-sized RSA key ---------- */

/** example.com's signing key: p = 61, q = 53. The public half (n, e) is vouched for by .com. */
export const ZONE_KEY = { n: 3233, e: 17, d: 2753 };

function modPow(base: number, exponent: number, modulus: number): number {
  let result = 1;
  let b = base % modulus;
  for (let e = exponent; e > 0; e = Math.floor(e / 2)) {
    if (e % 2 === 1) result = (result * b) % modulus;
    b = (b * b) % modulus;
  }
  return result;
}

/** The record's fingerprint: the first four bytes of its SHA-256, reduced below n. */
export function recordHash(record: string): number {
  const digest = sha256(utf8(record));
  return (((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0) % ZONE_KEY.n;
}

/** Only the holder of d can make this. */
export const signRecord = (record: string) => modPow(recordHash(record), ZONE_KEY.d, ZONE_KEY.n);

export interface SigCheck {
  record: string;
  hash: number;
  /** The signature that came with the answer, or undefined if there was none. */
  signature?: number;
  /** signature^e mod n: equal to the hash only if the signature is genuine. */
  opened?: number;
  ok: boolean;
}

export function checkSignature(record: string, signature: number | undefined): SigCheck {
  const hash = recordHash(record);
  if (signature === undefined) return { record, hash, ok: false };
  const opened = modPow(signature, ZONE_KEY.e, ZONE_KEY.n);
  return { record, hash, signature, opened, ok: opened === hash };
}

/* ---------- A repeatable source of luck ---------- */

/** mulberry32: a small generator that gives the same numbers for the same seed. */
function generator(seed: number) {
  let state = seed >>> 0;
  return (below: number) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * below);
  };
}

/* ---------- The trace ---------- */

export interface DnsInput {
  /** Forged answers the attacker fits in before the real answer arrives. */
  forged: number;
  /** How many times the attacker tries. */
  races: number;
  seed: number;
  randomPorts: boolean;
  dnssec: boolean;
}

export interface CacheEntry {
  name: string;
  value: string;
  ttl: number;
  poisoned: boolean;
  /** Checked against a DNSSEC signature. */
  signed: boolean;
}

export interface DnsMessage {
  kind: 'question' | 'referral' | 'answer';
  /** The sender written in the packet. For a forged answer it is a lie. */
  from: string;
  to: string;
  id: number;
  /** The resolver's port the message is addressed to, or comes from. */
  port: number;
  text: string;
  ttl?: number;
  signature?: number;
  forged?: boolean;
}

export interface Hop {
  from: DnsNode;
  to: DnsNode;
  label: string;
  kind: 'normal' | 'bad';
  blocked?: boolean;
}

export interface Guess {
  id: number;
  port: number;
  hit: boolean;
}

export interface Race {
  round: number;
  realId: number;
  realPort: number;
  guesses: Guess[];
}

export type DnsPhase = 'lookup' | 'attack' | 'result';

export interface DnsStep {
  note: string;
  phase: DnsPhase;
  hops: Hop[];
  message?: DnsMessage;
  cache: CacheEntry[];
  /** The cache entry this step wrote or read. */
  touched?: string;
  /** The answer the resolver is waiting for, if any. */
  waiting?: { id: number; port: number };
  race?: Race;
  sig?: SigCheck;
  /** Where the victim's browser ends up, on the last step. */
  ending?: 'real' | 'fake';
}

export interface DnsTrace {
  error?: string;
  steps: DnsStep[];
  ending?: 'real' | 'fake';
  /** The race the attacker won, counting from 1. */
  poisonedIn?: number;
  /** How many different (ID, port) pairs a guess has to hit. */
  space: number;
}

const portOf = (index: number) => PORT_BASE + index;

export function run(input: DnsInput): DnsTrace {
  const { forged, races, seed, randomPorts, dnssec } = input;
  const space = ID_SPACE * (randomPorts ? PORT_SPACE : 1);
  const bad = (error: string): DnsTrace => ({ error, steps: [], space });
  if (!Number.isInteger(forged) || forged < 1 || forged > MAX_FORGED)
    return bad(`The attacker can send from 1 to ${MAX_FORGED} forged answers per race here. Try 8.`);
  if (!Number.isInteger(races) || races < 1 || races > MAX_RACES) return bad(`Give the attacker from 1 to ${MAX_RACES} races. Try 3.`);
  if (!Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) return bad(`The luck number must be a whole number from 0 to ${MAX_SEED.toLocaleString('en-GB')}. Try 7.`);

  const random = generator(seed);
  const steps: DnsStep[] = [];
  const cache: CacheEntry[] = [];
  let phase: DnsPhase = 'lookup';
  let waiting: { id: number; port: number } | undefined;

  const step = (note: string, extra: Partial<DnsStep> = {}) =>
    steps.push({ note, phase, hops: [], cache: cache.map((entry) => ({ ...entry })), waiting: waiting && { ...waiting }, ...extra });
  const store = (entry: CacheEntry) => {
    const at = cache.findIndex((other) => other.name === entry.name);
    if (at >= 0) cache[at] = entry;
    else cache.push(entry);
  };
  const newQuery = () => ({ id: random(ID_SPACE), port: randomPorts ? portOf(random(PORT_SPACE)) : FIXED_PORT });
  const realRecord = `${NAME} A ${ADDRESSES.real}`;
  const fakeRecord = `${NAME} A ${ADDRESSES.attacker}`;
  const portWords = randomPorts ? ', from a port picked at random,' : '';

  /* ---------- 1. A normal lookup ---------- */

  step(
    `The victim types ${NAME}. Computers connect by number, so it asks its resolver, the DNS server its network provides: "what is the IP address of ${NAME}?"`,
    { hops: [{ from: 'victim', to: 'resolver', label: `${NAME}?`, kind: 'normal' }] },
  );

  let query = newQuery();
  waiting = query;
  step(
    `The resolver's cache is empty, so it starts at the top of the tree and asks a root server. The question carries a transaction ID, ${query.id}${portWords}, and only an answer with the same ID will be accepted.`,
    {
      hops: [{ from: 'resolver', to: 'root', label: `id ${query.id}: ${NAME}?`, kind: 'normal' }],
      message: { kind: 'question', from: ADDRESSES.resolver, to: ADDRESSES.root, id: query.id, port: query.port, text: `${NAME} A?` },
    },
  );
  store({ name: 'com servers', value: ADDRESSES.com, ttl: 172800, poisoned: false, signed: dnssec });
  waiting = undefined;
  step(
    `The root server does not know the answer, but it knows who runs com: "ask ${ADDRESSES.com}". The resolver keeps that referral in its cache for two days.`,
    {
      hops: [{ from: 'root', to: 'resolver', label: `id ${query.id}: ask ${ADDRESSES.com}`, kind: 'normal' }],
      message: { kind: 'referral', from: ADDRESSES.root, to: ADDRESSES.resolver, id: query.id, port: query.port, text: `com servers: ${ADDRESSES.com}` },
      touched: 'com servers',
    },
  );

  query = newQuery();
  waiting = query;
  step(`The resolver asks the com server the same question, with a new ID, ${query.id}.`, {
    hops: [{ from: 'resolver', to: 'com', label: `id ${query.id}: ${NAME}?`, kind: 'normal' }],
    message: { kind: 'question', from: ADDRESSES.resolver, to: ADDRESSES.com, id: query.id, port: query.port, text: `${NAME} A?` },
  });
  store({ name: 'example.com servers', value: ADDRESSES.ns, ttl: 86400, poisoned: false, signed: dnssec });
  waiting = undefined;
  step(
    `The com server knows who runs example.com: "ask ns.example.com at ${ADDRESSES.ns}".${dnssec ? ` It also vouches for example.com's public signing key (n = ${ZONE_KEY.n}, e = ${ZONE_KEY.e}).` : ''}`,
    {
      hops: [{ from: 'com', to: 'resolver', label: `id ${query.id}: ask ${ADDRESSES.ns}`, kind: 'normal' }],
      message: { kind: 'referral', from: ADDRESSES.com, to: ADDRESSES.resolver, id: query.id, port: query.port, text: `example.com servers: ${ADDRESSES.ns}` },
      touched: 'example.com servers',
    },
  );

  query = newQuery();
  waiting = query;
  step(`The resolver asks ns.example.com, the server that holds example.com's own records, with ID ${query.id}.`, {
    hops: [{ from: 'resolver', to: 'ns', label: `id ${query.id}: ${NAME}?`, kind: 'normal' }],
    message: { kind: 'question', from: ADDRESSES.resolver, to: ADDRESSES.ns, id: query.id, port: query.port, text: `${NAME} A?` },
  });

  const realAnswer = (id: number, port: number): DnsMessage => ({
    kind: 'answer',
    from: ADDRESSES.ns,
    to: ADDRESSES.resolver,
    id,
    port,
    text: realRecord,
    ttl: REAL_TTL,
    signature: dnssec ? signRecord(realRecord) : undefined,
  });
  let sig = dnssec ? checkSignature(realRecord, signRecord(realRecord)) : undefined;
  store({ name: NAME, value: ADDRESSES.real, ttl: REAL_TTL, poisoned: false, signed: dnssec });
  waiting = undefined;
  step(
    `ns.example.com answers with ID ${query.id}: ${NAME} is at ${ADDRESSES.real}, keep it for ${REAL_TTL} seconds.${sig ? ` The resolver checks the signature: ${sig.signature}^${ZONE_KEY.e} mod ${ZONE_KEY.n} = ${sig.opened}, the same as the record's fingerprint, so the answer is genuine.` : ''} The resolver caches it.`,
    {
      hops: [{ from: 'ns', to: 'resolver', label: `id ${query.id}: ${ADDRESSES.real}`, kind: 'normal' }],
      message: realAnswer(query.id, query.port),
      touched: NAME,
      sig,
    },
  );
  step(`The resolver passes the answer to the victim, whose browser connects to ${ADDRESSES.real}: the real bank.`, {
    hops: [
      { from: 'resolver', to: 'victim', label: ADDRESSES.real, kind: 'normal' },
      { from: 'victim', to: 'real', label: 'connect', kind: 'normal' },
    ],
    touched: NAME,
  });

  /* ---------- 2. The attack: forged answers race the real one ---------- */

  phase = 'attack';
  let poisonedIn: number | undefined;

  for (let round = 1; round <= races && poisonedIn === undefined; round++) {
    // The cached answer has run out, so the next question goes out again.
    const expired = cache.findIndex((entry) => entry.name === NAME);
    if (expired >= 0) cache.splice(expired, 1);
    query = newQuery();
    waiting = query;
    const race: Race = { round, realId: query.id, realPort: query.port, guesses: [] };
    const snapshot = () => ({ ...race, guesses: race.guesses.map((guess) => ({ ...guess })) });
    step(
      `${round === 1 ? 'Five minutes later' : 'Five minutes on'} the cached answer has expired. The attacker asks the resolver for ${NAME} itself, so the resolver has to ask ns.example.com again: ID ${query.id}${randomPorts ? `, from port ${query.port}` : ''}. The attacker cannot see this question, so it must guess ${randomPorts ? `the ID and the port: one of ${space} pairs` : `the ID: one of ${ID_SPACE}`}.`,
      {
        hops: [
          { from: 'attacker', to: 'resolver', label: `${NAME}?`, kind: 'bad' },
          { from: 'resolver', to: 'ns', label: `id ${query.id}: ${NAME}?`, kind: 'normal' },
        ],
        message: { kind: 'question', from: ADDRESSES.resolver, to: ADDRESSES.ns, id: query.id, port: query.port, text: `${NAME} A?` },
        race: snapshot(),
      },
    );

    // The attacker's guesses: different (ID, port) pairs, drawn without repeats.
    const pool = Array.from({ length: space }, (_, i) => i);
    for (let i = 0; i < forged && poisonedIn === undefined; i++) {
      const j = i + random(space - i);
      [pool[i], pool[j]] = [pool[j], pool[i]];
      const id = pool[i] % ID_SPACE;
      const port = randomPorts ? portOf(Math.floor(pool[i] / ID_SPACE)) : FIXED_PORT;
      const hit = id === query.id && port === query.port;
      race.guesses.push({ id, port, hit });

      // A made-up signature: the attacker does not have the zone's private key.
      let fakeSignature = 1 + random(ZONE_KEY.n - 1);
      if (checkSignature(fakeRecord, fakeSignature).ok) fakeSignature = (fakeSignature % (ZONE_KEY.n - 1)) + 1;
      const message: DnsMessage = {
        kind: 'answer',
        from: ADDRESSES.ns,
        to: ADDRESSES.resolver,
        id,
        port,
        text: fakeRecord,
        ttl: FORGED_TTL,
        signature: dnssec ? fakeSignature : undefined,
        forged: true,
      };
      const hops: Hop[] = [{ from: 'attacker', to: 'resolver', label: `forged, id ${id}`, kind: 'bad', blocked: !hit }];
      const guessText = randomPorts ? `ID ${id} to port ${port}` : `ID ${id}`;

      if (!hit) {
        const why = id !== query.id ? `${id} is not ${query.id}` : `the ID is right but port ${port} is not ${query.port}`;
        step(
          `Forged answer ${i + 1}, written to look as if it came from ${ADDRESSES.ns}: "${NAME} is at ${ADDRESSES.attacker}", ${guessText}. Wrong guess (${why}), so the resolver throws it away.`,
          { hops, message, race: snapshot() },
        );
        continue;
      }

      if (dnssec) {
        sig = checkSignature(fakeRecord, fakeSignature);
        step(
          `Forged answer ${i + 1} guesses right: ${guessText}. But example.com is signed. ${sig.signature}^${ZONE_KEY.e} mod ${ZONE_KEY.n} = ${sig.opened}, not the fingerprint ${sig.hash}. Without example.com's private key the attacker cannot make a valid signature, so the resolver rejects it and keeps waiting.`,
          { hops: [{ ...hops[0], blocked: true }], message, race: snapshot(), sig },
        );
        continue;
      }

      store({ name: NAME, value: ADDRESSES.attacker, ttl: FORGED_TTL, poisoned: true, signed: false });
      waiting = undefined;
      poisonedIn = round;
      step(
        `Forged answer ${i + 1} guesses right: ${guessText}, from the right address, to the right port. The resolver has no way to tell it from the real thing. It caches ${NAME} at ${ADDRESSES.attacker}, and the attacker asked for a whole day: ${FORGED_TTL} seconds.`,
        { hops, message, race: snapshot(), touched: NAME },
      );
    }

    if (poisonedIn !== undefined) {
      step(
        `The real answer from ns.example.com arrives a moment later, but the resolver is no longer waiting for ID ${query.id}. It is thrown away. The cache is poisoned.`,
        {
          hops: [{ from: 'ns', to: 'resolver', label: `id ${query.id}: too late`, kind: 'normal', blocked: true }],
          message: realAnswer(query.id, query.port),
          race: snapshot(),
          touched: NAME,
        },
      );
    } else {
      sig = dnssec ? checkSignature(realRecord, signRecord(realRecord)) : undefined;
      store({ name: NAME, value: ADDRESSES.real, ttl: REAL_TTL, poisoned: false, signed: dnssec });
      waiting = undefined;
      const missed = race.guesses.some((guess) => guess.hit)
        ? 'The one forged answer that guessed right failed the signature check.'
        : `None of the ${race.guesses.length} guesses hit.`;
      step(
        `The real answer arrives with ID ${query.id}${sig ? ' and a valid signature' : ''}, and is cached. ${missed} The real answer wins race ${round}${round < races ? `, and the attacker must wait ${REAL_TTL} seconds for it to expire before trying again` : ''}.`,
        {
          hops: [{ from: 'ns', to: 'resolver', label: `id ${query.id}: ${ADDRESSES.real}`, kind: 'normal' }],
          message: realAnswer(query.id, query.port),
          race: snapshot(),
          touched: NAME,
          sig,
        },
      );
    }
  }

  /* ---------- 3. Where the victim ends up ---------- */

  phase = 'result';
  const entry = cache.find((other) => other.name === NAME)!;
  const ending = entry.poisoned ? 'fake' : 'real';
  step(`Later the victim looks up ${NAME} again. The resolver answers at once from its cache: ${entry.value}.`, {
    hops: [
      { from: 'victim', to: 'resolver', label: `${NAME}?`, kind: 'normal' },
      { from: 'resolver', to: 'victim', label: entry.value, kind: entry.poisoned ? 'bad' : 'normal' },
    ],
    touched: NAME,
  });
  step(
    ending === 'fake'
      ? `The browser connects to ${ADDRESSES.attacker}, the attacker's copy of the bank, with ${NAME} still in the address bar. Every customer of this resolver is sent there for the next day.`
      : `The browser connects to ${ADDRESSES.real}, the real bank. ${dnssec ? 'DNSSEC made every forged answer worthless, however lucky the guess.' : `The attacker sent ${races * forged} forged answers and none was accepted.`}`,
    {
      hops: [ending === 'fake' ? { from: 'victim', to: 'fake', label: 'connect', kind: 'bad' } : { from: 'victim', to: 'real', label: 'connect', kind: 'normal' }],
      touched: NAME,
      ending,
    },
  );

  return { steps, ending, poisonedIn, space };
}
