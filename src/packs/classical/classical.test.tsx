// Tests for the classical cipher pack: the logic against textbook examples
// and published vectors, and every page drawn once.

import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { englishScore } from '../../attacks/attacks';
import { buildMachine, cribPositions, enigma, permutationAt, runEnigma, type EnigmaSettings, type RotorName } from './enigma';
import { parseHillKey, runHill } from './hill';
import { topics } from './index';
import { applyMirror, doubleShift, mirrorOf, runMirror } from './mirror';
import { SAMPLE_CIPHER_HISTORY, SAMPLE_FERRY, SAMPLE_SHORT } from './samples';
import { breakVigenere, commonPairShare, findRepeats, indexOfCoincidence, vigenereEncrypt } from './vigenereAttack';

// Lets a test draw a page as it looks at a chosen step. Left undefined, the player works as normal.
const forced = vi.hoisted(() => ({ step: undefined as number | undefined }));
vi.mock('../../hooks/usePlayer', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../hooks/usePlayer')>();
  return {
    ...real,
    usePlayer: (total: number, resetKey: unknown) => {
      const player = real.usePlayer(total, resetKey);
      return forced.step === undefined ? player : { ...player, step: Math.min(forced.step, total) };
    },
  };
});

const page = (id: string) => topics.find((topic) => topic.id === id)!;

/** Text as renderToString writes it. */
const escaped = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

/** Draws the page at every step of its default run and checks each step's note is on it. */
function drawEveryStep(id: string, steps: { note: string }[]) {
  try {
    for (let step = 0; step <= steps.length; step++) {
      forced.step = step;
      const html = renderToString(page(id).render());
      if (step > 0) expect(html).toContain(escaped(steps[step - 1].note));
      else expect(html).toContain('Press play, or step forward.');
    }
  } finally {
    forced.step = undefined;
  }
}

describe('Hill cipher', () => {
  // Stallings, "Cryptography and Network Security", section 2.2.
  const STALLINGS = '17 17 5 21 18 21 2 2 19';

  it('encrypts the textbook example', () => {
    const { trace } = runHill('pay more money', STALLINGS, 3, 'encrypt');
    expect(trace!.output).toBe('LNSHDLEWMTRW');
    expect(trace!.det).toBe(-939);
    expect(trace!.detMod).toBe(23);
    expect(trace!.detInverse).toBe(17);
    // The first block: 17×15 + 17×0 + 5×24 = 375, and 375 mod 26 = 11 (L).
    expect(trace!.blocks[0].sums).toEqual([375, 819, 486]);
    expect(trace!.blocks[0].output).toEqual([11, 13, 18]);
  });

  it('finds the inverse key the textbook gives and decrypts with it', () => {
    const { trace } = runHill('LNSHDLEWMTRW', STALLINGS, 3, 'decrypt');
    expect(trace!.inverse).toEqual([
      [4, 9, 15],
      [15, 17, 6],
      [24, 0, 17],
    ]);
    expect(trace!.output).toBe('paymoremoney');
    // One step for each of the nine cofactors.
    expect(trace!.steps.filter((step) => step.kind === 'cofactor')).toHaveLength(9);
  });

  it('matches the worked examples with the key GYBNQKURP and the 2 by 2 key 3 3 2 5', () => {
    expect(runHill('act', 'GYBNQKURP', 3, 'encrypt').trace!.output).toBe('POH');
    expect(runHill('cat', 'GYBNQKURP', 3, 'encrypt').trace!.output).toBe('FIN');
    expect(runHill('POH', 'GYBNQKURP', 3, 'decrypt').trace!.inverse).toEqual([
      [8, 5, 10],
      [21, 8, 21],
      [21, 12, 8],
    ]);
    const two = runHill('help', '3 3 2 5', 2, 'encrypt').trace!;
    expect(two.output).toBe('HIAT');
    expect(runHill('HIAT', '3 3 2 5', 2, 'decrypt').trace!.inverse).toEqual([
      [15, 17],
      [20, 9],
    ]);
    expect(runHill('HIAT', '3 3 2 5', 2, 'decrypt').trace!.output).toBe('help');
  });

  it('pads a short last block with x and gets the padded message back', () => {
    const { trace } = runHill('hello', '3 3 2 5', 2, 'encrypt');
    expect(trace!.input).toBe('hellox');
    expect(trace!.padded).toBe(1);
    expect(runHill(trace!.output, '3 3 2 5', 2, 'decrypt').trace!.output).toBe('hellox');
  });

  it('explains a key that cannot be undone instead of failing', () => {
    for (const [key, size] of [['1 2 3 4', 2], ['2 4 6 8', 2], ['0 0 0 0', 2], ['13 0 0 1', 2], ['1 2 3 4 5 6 7 8 9', 3]] as const) {
      const { trace, error } = runHill('help me', key, size, 'encrypt');
      expect(error).toBeUndefined();
      expect(trace!.inverse).toBeNull();
      expect(trace!.steps.at(-1)!.error).toBe(true);
      // The two blocks it names really do collide.
      const hit = trace!.collision!;
      expect(hit.first).not.toBe(hit.second);
      const pad = (block: string) => runHill(block, key, size, 'encrypt').trace!;
      expect(word(pad(hit.first))).toBe(hit.result);
      expect(word(pad(hit.second))).toBe(hit.result);
    }
  });

  it('says what is wrong with bad input', () => {
    expect(runHill('', STALLINGS, 3, 'encrypt').error).toMatch(/at least one letter/);
    expect(runHill('hello', '1 2 3', 2, 'encrypt').error).toMatch(/exactly 4/);
    expect(runHill('hello', '1 2 3 99', 2, 'encrypt').error).toMatch(/0 to 25/);
    expect(runHill('HIA', '3 3 2 5', 2, 'decrypt').error).toMatch(/multiple of 2/);
    expect(runHill('a'.repeat(40), '3 3 2 5', 2, 'encrypt').error).toMatch(/at most/);
    expect(parseHillKey('hill', 2).key).toEqual([
      [7, 8],
      [11, 11],
    ]);
  });

  it('draws its page', () => {
    expect(renderToString(page('hill-cipher').render()).length).toBeGreaterThan(200);
  });

  it('draws every step of the default run', () => {
    const { trace } = runHill('pay more money', STALLINGS, 3, 'encrypt');
    expect(trace!.steps.length).toBe(20);
    drawEveryStep('hill-cipher', trace!.steps);
  });
});

describe('Atbash and ROT13', () => {
  it('matches the known examples', () => {
    expect(applyMirror('atbash', 'hello world')).toBe('svooldliow');
    expect(applyMirror('atbash', 'wizard')).toBe('draziw');
    expect(applyMirror('atbash', 'hold')).toBe('slow');
    expect(applyMirror('rot13', 'hello world')).toBe('uryybjbeyq');
    expect(applyMirror('rot13', 'green')).toBe('terra');
    // The two ends of each alphabet.
    expect(applyMirror('atbash', 'az')).toBe('za');
    expect(applyMirror('rot13', 'anmz')).toBe('nazm');
  });

  it('undoes itself for every letter', () => {
    for (const cipher of ['atbash', 'rot13'] as const) {
      for (let p = 0; p < 26; p++) {
        expect(mirrorOf(cipher, p)).not.toBe(p);
        expect(mirrorOf(cipher, mirrorOf(cipher, p))).toBe(p);
      }
    }
  });

  it('records both passes, letter by letter', () => {
    const trace = runMirror('Hello, world!', 'atbash').trace!;
    expect(trace.input).toBe('helloworld');
    expect(trace.output).toBe('SVOOLDLIOW');
    expect(trace.back).toBe('helloworld');
    // Ten letters, a step between the passes, ten letters back and a last step.
    expect(trace.steps).toHaveLength(22);
    expect(trace.steps[0]).toMatchObject({ pass: 1, from: 7, to: 18, line: 2 });
    expect(trace.steps.at(-1)!.done2).toBe(10);
    expect(runMirror('green', 'rot13').trace!.steps[0].line).toBe(3);
  });

  it('only a shift of 0 or 13 brings the message back after two goes', () => {
    const back = Array.from({ length: 26 }, (_, k) => k).filter((k) => doubleShift(k) === 0);
    expect(back).toEqual([0, 13]);
  });

  it('says what is wrong with bad input', () => {
    expect(runMirror('', 'atbash').error).toMatch(/at least one letter/);
    expect(runMirror('123 !!', 'rot13').error).toMatch(/at least one letter/);
    expect(runMirror('a'.repeat(40), 'rot13').error).toMatch(/at most/);
  });

  it('draws its page', () => {
    expect(renderToString(page('atbash').render()).length).toBeGreaterThan(200);
  });

  it('draws every step of the default run', () => {
    drawEveryStep('atbash', runMirror('hello world', 'atbash').trace!.steps);
  });
});

describe('Enigma machine', () => {
  const settings = (rotors: RotorName[], rings: string, start: string, plugs = ''): EnigmaSettings => ({
    rotors: rotors as [RotorName, RotorName, RotorName],
    rings,
    start,
    plugs,
  });
  const I_II_III = ['I', 'II', 'III'] as RotorName[];

  it('matches the published test vectors', () => {
    expect(enigma('AAAAA', settings(I_II_III, 'AAA', 'AAA'))).toBe('BDZGO');
    expect(enigma('AAAAA', settings(I_II_III, 'BBB', 'AAA'))).toBe('EWTYX');
    expect(enigma('HELLO WORLD', settings(I_II_III, 'AAA', 'AAA'))).toBe('ILBDAAMTAZ');
  });

  it('decrypts a real 1941 army message (rotors II IV V, rings BUL, start BLA, ten cables)', () => {
    const plugs = 'AV BS CG DL FU HZ IN KM OW RX';
    const army = settings(['II', 'IV', 'V'], 'BUL', 'BLA', plugs);
    expect(enigma('EDPUDNRGYSZRCXNUYTPOMRMBOFKTBZREZKMLXLVEFGUEYSIOZVEQMIKUBPMM', army)).toBe(
      'AUFKLXABTEILUNGXVONXKURTINOWAXKURTINOWAXNORDWESTLXSEBEZXSEBE',
    );
    // The message key itself was sent encrypted at the day's ground setting WXC.
    expect(enigma('KCH', settings(['II', 'IV', 'V'], 'BUL', 'WXC', plugs))).toBe('BLA');
  });

  it('turns the rotors with the double step', () => {
    const trace = runEnigma('AAAA', settings(I_II_III, 'AAA', 'ADU')).trace!;
    const windows = trace.presses.map((press) => press.after.map((n) => String.fromCharCode(65 + n)).join(''));
    expect(windows).toEqual(['ADV', 'AEW', 'BFX', 'BFY']);
    expect(trace.presses.map((press) => press.doubleStep)).toEqual([false, false, true, false]);
    expect(trace.output).toBe('EQIB');
    // Four steps for each key press, with the pseudocode line for each kind of turn.
    expect(trace.steps).toHaveLength(16);
    expect(trace.steps.filter((step) => step.kind === 'turn').map((step) => step.line)).toEqual([3, 2, 1, 3]);
    expect(trace.steps[8].note).toMatch(/double step/);
    expect(trace.steps.at(-1)!.lit).toBe(4);
  });

  it('gives the message back when the result is typed in with the same settings', () => {
    const machine = settings(['V', 'III', 'I'], 'CQX', 'ZEV', 'QW ER TY');
    const secret = enigma('ATTACK AT DAWN', machine);
    // Worked out by an independent implementation, written separately in Python.
    expect(secret).toBe('VXARFEODBTTE');
    expect(enigma(secret, machine)).toBe('ATTACKATDAWN');
    const defaults = settings(I_II_III, 'AAA', 'ADU', 'AV BS CG DL');
    expect(enigma('HELLOWORLD', defaults)).toBe('ISENXNALTL');
    expect(enigma('ISENXNALTL', defaults)).toBe('HELLOWORLD');
  });

  it('is thirteen swaps with no letter left alone, at any rotor position', () => {
    const machine = buildMachine(settings(['IV', 'I', 'V'], 'FQZ', 'AAA', 'AB CD XY')).machine!;
    for (let n = 0; n < 200; n++) {
      const pos = [n % 26, Math.floor(n / 7) % 26, (n * 11) % 26];
      const lamps = permutationAt(machine, pos);
      lamps.forEach((lamp, key) => {
        expect(lamp).not.toBe(key);
        expect(lamps[lamp]).toBe(key);
      });
    }
  });

  it('rules out crib places where a letter would meet itself', () => {
    const places = cribPositions('EDPUDNRGYSZRCXNUYTPOMRMBOFKTBZ', 'ABTEILUNG');
    expect(places).toHaveLength(22);
    const ruledOut = places.filter((place) => place.clashes.length > 0).map((place) => place.offset);
    expect(ruledOut).toEqual([7, 9, 15]);
    // The word really is at letter 7 (offset 6), and that place survives.
    expect(places[6].clashes).toEqual([]);
  });

  it('says what is wrong with bad settings', () => {
    expect(runEnigma('HELLO', settings(['I', 'I', 'III'], 'AAA', 'AAA')).error).toMatch(/three different rotors/);
    expect(runEnigma('HELLO', settings(I_II_III, 'AA', 'AAA')).error).toMatch(/ring settings/);
    expect(runEnigma('HELLO', settings(I_II_III, 'AAA', 'A1')).error).toMatch(/start positions/);
    expect(runEnigma('HELLO', settings(I_II_III, 'AAA', 'AAA', 'ABC')).error).toMatch(/pairs/);
    expect(runEnigma('HELLO', settings(I_II_III, 'AAA', 'AAA', 'AB AC')).error).toMatch(/plugged twice/);
    expect(runEnigma('HELLO', settings(I_II_III, 'AAA', 'AAA', 'AA')).error).toMatch(/itself/);
    expect(runEnigma('', settings(I_II_III, 'AAA', 'AAA')).error).toMatch(/at least one letter/);
    expect(runEnigma('A'.repeat(31), settings(I_II_III, 'AAA', 'AAA')).error).toMatch(/at most/);
  });

  it('draws its page', () => {
    expect(renderToString(page('enigma').render()).length).toBeGreaterThan(200);
  });

  it('draws every step of the default run', () => {
    const trace = runEnigma('HELLO WORLD', settings(I_II_III, 'AAA', 'ADU', 'AV BS CG DL')).trace!;
    expect(trace.steps).toHaveLength(40);
    drawEveryStep('enigma', trace.steps);
  });
});

/** What the cipher made of the first block, read from the blocks rather than the output string. */
function word(trace: { size: number; key: number[][]; input: string }): string {
  const nums = trace.input.slice(0, trace.size).split('').map((ch) => ch.charCodeAt(0) - 97);
  return trace.key
    .map((row) => String.fromCharCode(65 + (row.reduce((sum, value, c) => sum + value * nums[c], 0) % 26)))
    .join('');
}

describe('Breaking Vigenère', () => {
  const letters = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '');
  // The numbers below were worked out separately in Python from the same texts.
  const history = breakVigenere(vigenereEncrypt(SAMPLE_CIPHER_HISTORY, 'LEMON')).trace!;

  it('uses the site’s Vigenère cipher, which matches the textbook example', () => {
    expect(vigenereEncrypt('attack at dawn', 'LEMON')).toBe('LXFOPVEFRNHR');
  });

  it('measures the index of coincidence', () => {
    expect(indexOfCoincidence('AABB')).toBeCloseTo(1 / 3, 10);
    expect(indexOfCoincidence('ABCD')).toBe(0);
    expect(indexOfCoincidence('hello world')).toBeCloseTo(8 / 90, 10);
  });

  it('finds repeats at their full length, with the key lengths that divide the distance', () => {
    expect(findRepeats('ABCXYZABC')).toEqual([{ sequence: 'ABC', first: 0, second: 6, distance: 6, factors: [2, 3, 6] }]);
    expect(findRepeats('ABCDEFGH')).toEqual([]);
    expect(history.shown[0]).toMatchObject({ sequence: 'PGUDUPV', first: 10, second: 230, distance: 220 });
  });

  it('breaks a 5-letter key on a few hundred letters', () => {
    expect(history.text).toHaveLength(383);
    expect(history.repeats).toHaveLength(30);
    expect(history.votes.slice(2)).toEqual([17, 9, 11, 26, 6, 5, 3, 6, 15, 1, 4]);
    expect(history.kasiski).toBe(5);
    expect(history.ic.slice(1).map((value) => Number(value.toFixed(4)))).toEqual([
      0.0422, 0.0428, 0.0409, 0.0436, 0.0744, 0.0416, 0.041, 0.0419, 0.0442, 0.0768, 0.0416, 0.0423,
    ]);
    expect(history.length).toBe(5);
    expect(history.confident).toBe(true);
    expect(history.columns[0].letters).toHaveLength(77);
    expect(history.columns[0].shift).toBe(11);
    expect(history.columns[0].chi[11]).toBeCloseTo(17.16, 2);
    expect(history.key).toBe('LEMON');
    expect(history.plaintext).toBe(letters(SAMPLE_CIPHER_HISTORY));
    expect(history.looksEnglish).toBe(true);
    // Six repeats, the vote, twelve lengths, the choice, five columns and the end.
    expect(history.steps).toHaveLength(26);
    expect(history.steps.map((step) => step.line)).toEqual([0, 0, 0, 0, 0, 0, 1, ...Array(12).fill(2), 3, 4, 4, 4, 4, 4, 5]);
    expect(history.steps.some((step) => step.error)).toBe(false);
  });

  it('breaks keys of other lengths, including a Caesar shift', () => {
    const six = breakVigenere(vigenereEncrypt(SAMPLE_FERRY, 'WALRUS')).trace!;
    expect(six.votes.slice(2)).toEqual([32, 32, 21, 5, 32, 4, 10, 11, 5, 1, 21]);
    expect(six.kasiski).toBe(6);
    expect(six.length).toBe(6);
    expect(six.key).toBe('WALRUS');
    expect(breakVigenere(vigenereEncrypt(SAMPLE_FERRY, 'NOVEMBERRAIN')).trace!.key).toBe('NOVEMBERRAIN');
    for (const key of ['CIPHER', 'BRIDGE', 'ORANGE', 'KASISKI', 'HARBOUR', 'AB']) {
      expect(breakVigenere(vigenereEncrypt(SAMPLE_CIPHER_HISTORY, key)).trace!.key).toBe(key);
    }
    const caesar = breakVigenere(vigenereEncrypt(SAMPLE_CIPHER_HISTORY, 'K')).trace!;
    expect(caesar.length).toBe(1);
    expect(caesar.key).toBe('K');
  });

  it('says so when the attack fails', () => {
    const short = breakVigenere(vigenereEncrypt(SAMPLE_SHORT, 'HARBOUR')).trace!;
    expect(short.key).not.toBe('HARBOUR');
    expect(short.looksEnglish).toBe(false);
    expect(short.steps.at(-1)!.error).toBe(true);
    // Letters with no pattern at all: nothing looks like English.
    let seed = 7;
    const noise = Array.from({ length: 400 }, () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return String.fromCharCode(65 + (Math.floor(seed / 65536) % 26));
    }).join('');
    const random = breakVigenere(noise).trace!;
    expect(random.confident).toBe(false);
    expect(random.looksEnglish).toBe(false);
  });

  it('only tries key lengths that leave at least 10 letters per column, and says so', () => {
    const short = breakVigenere(vigenereEncrypt(SAMPLE_SHORT, 'HARBOUR')).trace!;
    expect(short.text).toHaveLength(68);
    expect(short.maxKey).toBe(6);
    expect(short.steps.find((step) => step.kind === 'ic')!.note).toMatch(/only lengths up to 6 are tried/);
  });

  it('checks letter pairs, because a wrong key can still give English letter counts', () => {
    expect(commonPairShare('the')).toBe(1);
    expect(commonPairShare('xqzj')).toBe(0);
    expect(commonPairShare(letters(SAMPLE_CIPHER_HISTORY))).toBeGreaterThan(0.4);
    // 60 letters under a 5-letter key: the attack picks a wrong length and fits each column to English on its own.
    const wrong = breakVigenere(vigenereEncrypt(letters(SAMPLE_CIPHER_HISTORY).slice(0, 60), 'IPKBO')).trace!;
    expect(wrong.key).toBe('OUHE');
    expect(indexOfCoincidence(wrong.plaintext)).toBeGreaterThan(0.055);
    expect(englishScore(wrong.plaintext) / wrong.plaintext.length).toBeLessThan(0.5);
    // The letter counts pass, but the pairs give it away.
    expect(wrong.pairShare).toBeLessThan(0.3);
    expect(wrong.looksEnglish).toBe(false);
    expect(wrong.steps.at(-1)!.note).toMatch(/best guess for the key is OUHE/);
    expect(history.pairShare).toBeGreaterThan(0.4);
  });

  it('says what is wrong with bad input, and cuts long input', () => {
    expect(breakVigenere('').error).toMatch(/at least 60 letters/);
    expect(breakVigenere('ABC DEF 123').error).toMatch(/this has 6/);
    const long = breakVigenere(vigenereEncrypt(SAMPLE_FERRY + SAMPLE_CIPHER_HISTORY, 'LEMON')).trace!;
    expect(long.truncated).toBe(true);
    expect(long.text).toHaveLength(600);
    expect(long.key).toBe('LEMON');
  });

  it('draws its page', () => {
    expect(renderToString(page('vigenere-attack').render()).length).toBeGreaterThan(200);
  });

  it('draws every step of the default run', () => {
    // The page opens on the LEMON ciphertext, written in groups of five; the attack ignores the spaces.
    drawEveryStep('vigenere-attack', history.steps);
  });
});

describe('the pack', () => {
  it('lists every topic with the id and group it was given', () => {
    expect(topics.map((topic) => [topic.id, topic.group])).toEqual([
      ['hill-cipher', 'Polyalphabetic substitution'],
      ['atbash', 'Monoalphabetic substitution'],
      ['enigma', 'Rotor machines'],
      ['vigenere-attack', 'Breaking ciphers'],
    ]);
    for (const topic of topics) expect(topic.summary.length).toBeLessThan(190);
  });
});
