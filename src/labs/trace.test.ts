// The three labs on the shared trace shape: RSA, Diffie-Hellman and SHA-256.
//
//   - characterization: the step titles and notes the pages show today, for a fixed input, so moving them into
//     labs/steps.ts cannot have changed a word;
//   - oracles (docs/spec/R8-oracles.md): the known-answer vectors, each also checked by an independent
//     calculation written here (BigInt powers) or by Node's own SHA-256;
//   - the trace contract (engine/contract.ts): the trace says the same as the steps the page plays.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../engine/contract';
import { diffieHellman, type DiffieHellman } from './numberTheory';
import { sha256 } from './sha256';
import { buildRsaBoard, dhBoardData, rsaStepData, runRsa, type RsaResult, type RsaStepData, type Slot } from './steps';
import { dhPicture, dhTrace, rsaPicture, rsaTrace, sha256StepTrace, type Sha256Picture } from './trace';
import type { Trace } from '../engine/trace';

const anyTrace = (trace: unknown) => trace as Trace<unknown, unknown, unknown>;

/** base^exponent mod modulus the slow way, with BigInt, one multiplication at a time. */
function slowPow(base: number, exponent: number, modulus: number) {
  let result = 1n;
  for (let i = 0; i < exponent; i++) result = (result * BigInt(base)) % BigInt(modulus);
  return Number(result);
}

/** Node's own SHA-256, loaded at run time so the browser build never sees it. */
async function nodeSha256(text: string): Promise<string> {
  const crypto = (await import('node:crypto' as string)) as {
    createHash: (name: string) => { update: (data: string, encoding: string) => { digest: (encoding: string) => string } };
  };
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/* ---------- RSA ---------- */

const rsaRun = (p: number, q: number, e: number, m: number) => {
  const result = runRsa(p, q, e, m);
  const data = rsaStepData(result);
  return { result, data, trace: rsaTrace(result, data) };
};

/**
 * What the RSA board shows after each step, read here straight from the page's board data (buildRsaBoard) with
 * the page's own rule (a box is filled once step ≥ slot.from), not through the adapter's rsaPicture.
 */
const rsaBoardPictures = (result: RsaResult, data: RsaStepData[]) => {
  const board = buildRsaBoard(result);
  const show = (slots: Slot[], step: number) => slots.filter((s) => step >= s.from).map((s) => `${s.name} = ${s.value}`);
  return data.map((step, i) => ({
    stage: step.stage,
    alice: show(board.alice.flatMap((g) => g.slots), i + 1),
    bob: show(board.bob.flatMap((g) => g.slots), i + 1),
    eve: show(board.eve, i + 1),
  }));
};

describe('RSA', () => {
  it('characterization: the classic example keeps its eight step titles and notes', () => {
    const { data } = rsaRun(61, 53, 17, 65);
    expect(data.map((step) => [step.stage, step.title, step.note])).toEqual([
      [0, 'Pick two prime numbers', 'Bob picks two different primes, p = 61 and q = 53, and tells nobody.'],
      [0, 'Multiply them to get the modulus n', 'Bob multiplies the primes to get n = 3233, which he will publish. Multiplying is easy, but splitting a large n back into its two primes is not.'],
      [0, 'Compute φ(n)', 'Bob computes φ(n) = 3120 from the two primes, and keeps it secret as well.'],
      [0, 'Choose the public exponent e', 'Bob chooses the public exponent e = 17. It must share no factor with φ(n), or no private exponent would exist.'],
      [0, 'Find the private exponent d', 'Bob finds the private exponent d = 2753: the number that makes e × d leave a remainder of 1 when divided by φ(n).'],
      [0, 'Publish the public key, keep the private key', 'Bob publishes the pair (e, n) = (17, 3233) and keeps d = 2753 to himself. Alice can now see the public key, and so can Eve.'],
      [1, "Encrypt with Bob's public key", 'Alice raises her message M = 65 to the power e and keeps the remainder mod n. She sends the result, C = 2790, over the public line.'],
      [2, 'Decrypt with the private key', 'Bob raises C = 2790 to his private power d and keeps the remainder mod n. He gets 65, the message Alice started with.'],
    ]);
  });

  it('oracle: the textbook example p = 61, q = 53, e = 17 gives n = 3233, d = 2753, and 65 → 2790 → 65', () => {
    const { result } = rsaRun(61, 53, 17, 65);
    expect(result.keys).toMatchObject({ n: 3233, phi: 3120, e: 17, d: 2753 });
    expect(result.encryption.result).toBe(2790);
    expect(result.decryption.result).toBe(65);
    // Independently: e × d leaves 1 over φ(n), and the slow power loop gives the same numbers.
    expect((17 * 2753) % 3120).toBe(1);
    expect(slowPow(65, 17, 3233)).toBe(2790);
    expect(slowPow(2790, 2753, 3233)).toBe(65);
  });

  it.each([
    ['the page default', 7, 11, 13, 5],
    ['the classic example', 61, 53, 17, 65],
    ['the larger example', 397, 401, 343, 1314],
  ])('keeps the trace contract on %s', (_name, p, q, e, m) => {
    const { result, data, trace } = rsaRun(p, q, e, m);
    expectTraceContract(anyTrace(trace), 'rsa', rsaBoardPictures(result, data));
    expect(trace.steps).toHaveLength(8);
    // The adapter's own projection agrees with the board read above, before the first step too.
    expect(rsaPicture(result, data, 0)).toEqual({ stage: 0, alice: [`M = ${m}`], bob: [], eve: [] });
  });

  it("says in each step's sentence exactly the page's title and note for that step", () => {
    const { data, trace } = rsaRun(61, 53, 17, 65);
    trace.steps.forEach((step, i) => {
      expect(step.a11y).toBe(`Step ${i + 1} of 8: ${data[i].title}. ${data[i].note}`);
      expect(step.explain.why).toBe(data[i].note);
    });
    // The numbers each step's picture adds are named in that step's sentence.
    expect(trace.steps[0].a11y).toContain('p = 61 and q = 53');
    expect(trace.steps[4].a11y).toContain('d = 2753');
    expect(trace.steps[6].a11y).toContain('C = 2790');
    expect(trace.steps[7].a11y).toContain('He gets 65');
  });

  it('ends on the answer the steps worked out: Bob reads the message Alice sent', () => {
    const { result, trace } = rsaRun(61, 53, 17, 65);
    const last = trace.steps.at(-1)!;
    expect(last.change.bob).toContain('M = 65');
    expect(last.change.eve).toEqual(['e = 17', 'n = 3233', 'C = 2790']);
    expect(trace.result.summary).toContain(`C = ${result.encryption.result}`);
    expect(trace.result.summary).toContain(`get back ${result.decryption.result}`);
    // Eve never holds p, q, φ(n) or d at any step.
    for (const step of trace.steps) expect(step.change.eve.some((value) => /^(p|q|φ\(n\)|d) =/.test(value))).toBe(false);
    // The counters: three values crossed the line, and the rows are those of the two powers.
    expect(trace.result.stats).toEqual({
      publicValues: 3,
      powerRows: result.encryption.rows.length + result.decryption.rows.length,
    });
  });
});

/* ---------- Diffie-Hellman ---------- */

const dhRun = (x: DiffieHellman) => {
  const board = dhBoardData(x);
  return { board, trace: dhTrace(x, board) };
};

describe('Diffie-Hellman', () => {
  it('characterization: the default exchange keeps its eight step titles and notes', () => {
    const { board } = dhRun(diffieHellman(23, 7, 3, 6));
    expect(board.steps.map((step) => step.note)).toEqual([
      'These two numbers are not secret. Alice and Bob can send them over the same channel Eve is listening to.',
      'She never sends it to anyone, not even Bob.',
      'He keeps it to himself in the same way.',
      'She raises g to her private a and gets A = 21. A crosses the public line, so Eve sees it too, but a stays with Alice.',
      'He raises g to his private b and gets B = 4. Eve sees B on the line as well, but not b.',
      'She raises the B she received to her private a and gets K = 18.',
      'He raises the A he received to his private b and gets K = 18, the same number as Alice.',
      'Eve saw p, g, A and B. To get K she needs a or b, which were never sent. Recovering a from A = gᵃ mod p is the discrete logarithm problem.',
    ]);
    expect(board.steps[0].title).toBe('Agree on a prime p and a generator g, in the open');
    expect(board.steps[7].title).toBe('Both hold the same key, and Eve does not');
  });

  it('oracle: p = 23, g = 5, a = 6, b = 15 gives A = 8, B = 19 and the shared key 2 on both sides', () => {
    const x = diffieHellman(23, 5, 6, 15);
    expect(x.publicA.result).toBe(8);
    expect(x.publicB.result).toBe(19);
    expect(x.keyAlice.result).toBe(2);
    expect(x.keyBob.result).toBe(2);
    // Independently, with the slow power loop.
    expect([slowPow(5, 6, 23), slowPow(5, 15, 23), slowPow(19, 6, 23), slowPow(8, 15, 23)]).toEqual([8, 19, 2, 2]);
  });

  it.each([
    ['the page default', 23, 7, 3, 6],
    ['the R8 example', 23, 5, 6, 15],
    ['the larger example', 7919, 7, 1234, 4321],
  ])('keeps the trace contract on %s', (_name, p, g, a, b) => {
    const { board, trace } = dhRun(diffieHellman(p, g, a, b));
    // Read straight from the page's board data with the page's rule (a value shows once fromStep ≤ step).
    const show = (side: string, step: number) =>
      board.known.filter((k) => k.party === side && k.fromStep <= step).map((k) => `${k.label} = ${k.value}`);
    const pictures = board.steps.map((_, i) => ({
      alice: show('alice', i + 1),
      public: show('public', i + 1),
      bob: show('bob', i + 1),
      finished: i + 1 === board.steps.length,
    }));
    expectTraceContract(anyTrace(trace), 'diffie-hellman', pictures);
    expect(dhPicture(board, 0)).toEqual({ alice: [], public: [], bob: [], finished: false });
  });

  it("says in each step's sentence exactly the page's title and note for that step", () => {
    const { board, trace } = dhRun(diffieHellman(23, 5, 6, 15));
    trace.steps.forEach((step, i) => {
      expect(step.a11y).toBe(`Step ${i + 1} of 8: ${board.steps[i].title}. ${board.steps[i].note}`);
    });
    expect(trace.steps[3].a11y).toContain('A = 8');
    expect(trace.steps[4].a11y).toContain('B = 19');
    expect(trace.steps[5].a11y).toContain('K = 2');
    expect(trace.steps[6].a11y).toContain('K = 2, the same number as Alice');
  });

  it('ends on the answer the steps worked out: both sides hold the same key, the line never carries it', () => {
    const x = diffieHellman(23, 5, 6, 15);
    const { trace } = dhRun(x);
    const last = trace.steps.at(-1)!.change;
    expect(last.alice).toContain('Key K = Bᵃ mod p = 2');
    expect(last.bob).toContain('Key K = Aᵇ mod p = 2');
    expect(last.public).toEqual(['Prime p = 23', 'Generator g = 5', 'A, sent by Alice = 8', 'B, sent by Bob = 19']);
    expect(last.finished).toBe(true);
    expect(trace.result.summary).toContain('K = 2');
    for (const step of trace.steps) expect(step.change.public.some((value) => /Private|Key K/.test(value))).toBe(false);
    expect(trace.result.stats.publicValues).toBe(4);
  });
});

/* ---------- SHA-256 ---------- */

/** What the rounds card shows at each step, read straight from sha256()'s own record. */
const shaPictures = (message: string): Sha256Picture[] =>
  sha256(message).blocks.flatMap((block, b) =>
    block.rounds.map((round, r) => ({
      block: b + 1,
      round: r + 1,
      words: round.after,
      ...(r === 63 ? { hash: block.hashAfter } : {}),
    })),
  );

const TWO_BLOCKS = 'The quick brown fox jumps over the lazy dog, then takes a long nap.';

describe('SHA-256', () => {
  it('oracle: the R8 vectors for "" and "abc"', () => {
    expect(sha256('').digest).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256('abc').digest).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it("oracle: a two-block message and a multi-byte one match Node's createHash('sha256')", async () => {
    expect(sha256(TWO_BLOCKS).blocks).toHaveLength(2);
    expect(sha256(TWO_BLOCKS).digest).toBe(await nodeSha256(TWO_BLOCKS));
    for (const text of ['', 'abc', 'hello', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(200), 'café ünïcode ✓']) {
      expect(sha256(text).digest, JSON.stringify(text)).toBe(await nodeSha256(text));
    }
  });

  it.each([
    ['the page default', 'hello'],
    ['the empty message', ''],
    ['a two-block message', TWO_BLOCKS],
  ])('keeps the trace contract on %s', (_name, message) => {
    const trace = sha256StepTrace(message, sha256(message));
    expectTraceContract(anyTrace(trace), 'sha-256', shaPictures(message));
  });

  it('ends on the digest the rounds worked out', async () => {
    const hashed = sha256(TWO_BLOCKS);
    const trace = sha256StepTrace(TWO_BLOCKS, hashed);
    expect(trace.steps).toHaveLength(128);
    const last = trace.steps.at(-1)!;
    expect(last.change.hash).toEqual(hashed.words);
    expect(last.change.hash!.map((word) => word.toString(16).padStart(8, '0')).join('')).toBe(await nodeSha256(TWO_BLOCKS));
    expect(trace.result.summary).toContain(hashed.digest);
    expect(trace.result.stats).toEqual({ rounds: 128, blocks: 2 });
    // The first block's last round hands its hash to the second block, which starts from it.
    expect(trace.steps[63].change.hash).toEqual(hashed.blocks[1].hashBefore);
    expect(trace.steps[63].a11y).toContain('Block done.');
    expect(last.a11y).toContain('Last round done.');
  });

  it("names in each round's sentence the new a and e that round's picture shows, and the W and K it mixes in", () => {
    const hashed = sha256('abc');
    const trace = sha256StepTrace('abc', hashed);
    const toHex = (word: number) => word.toString(16).padStart(8, '0');
    hashed.blocks[0].rounds.forEach((round, r) => {
      const step = trace.steps[r];
      expect(step.a11y).toContain(`Block 1, round ${r + 1} of 64:`);
      expect(step.a11y).toContain(`T1 + T2 = ${toHex(round.after[0])}`);
      expect(step.a11y).toContain(`d + T1 = ${toHex(round.after[4])}`);
      expect(step.explain.why).toContain(`W${r} = ${toHex(round.w)}`);
      expect(step.explain.why).toContain(`K${r} = ${toHex(round.k)}`);
    });
    // FIPS 180-4 round constants K0 and K63, written here from the standard.
    expect(toHex(hashed.blocks[0].rounds[0].k)).toBe('428a2f98');
    expect(toHex(hashed.blocks[0].rounds[63].k)).toBe('c67178f2');
    expect(trace.result.summary).toBe(
      'After 64 rounds, the SHA-256 digest of the 3-byte message is ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad.',
    );
  });
});
