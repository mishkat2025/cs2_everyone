// Tests for the integrity pack: the logic against published test vectors and
// answers worked out independently with Python, and every page drawn once.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { fromHex, hmacSha256, sha256, toHex, utf8 } from '../../lib/hash';
import { parseCode, type Sources } from '../../dsa/code';
import { birthdayPseudocode, collisionChance, halfwayTries, nextState, runBirthday, shortHash as birthdayHash } from './birthday';
import { birthdaySources } from './birthdayCode';
import { hmacPseudocode, hmacWorking, runHmac } from './hmac';
import { hmacSources } from './hmacCode';
import { extensionPseudocode, extensionPseudocodeHmac, runExtension } from './lengthExtension';
import { extensionSources } from './lengthExtensionCode';
import { auditPath, buildTree, climb, merklePseudocode, runMerkle } from './merkle';
import { merkleSources } from './merkleCode';
import { topics } from './index';
import { START_STATE, absorb, compress, padding, wordsToBytes } from './sha';

const page = (id: string) => topics.find((topic) => topic.id === id)!;

describe('code samples', () => {
  // Every pseudocode line is marked in all four languages, and no marker points past the pseudocode.
  const sets: [string, Sources, string[]][] = [
    ['hmac', hmacSources, hmacPseudocode],
    ['merkle', merkleSources, merklePseudocode],
    ['birthday', birthdaySources, birthdayPseudocode],
    ['length extension', extensionSources, extensionPseudocode],
  ];
  it.each(sets)('%s: markers line up with the pseudocode', (_, sources, pseudocode) => {
    for (const code of Object.values(sources)) {
      const marked = new Set(parseCode(code).flatMap((line) => (line.step === undefined ? [] : [line.step])));
      expect([...marked].sort((a, b) => a - b)).toEqual(pseudocode.map((_, i) => i));
      expect(parseCode(code).some((line) => line.text.includes('@@'))).toBe(false);
    }
  });
});
const draws = (id: string) => {
  const html = renderToString(page(id).render());
  expect(html.length).toBeGreaterThan(200);
  return html;
};

describe('SHA-256 pieces', () => {
  it('padding plus block-by-block mixing gives the same hash as the plain function', () => {
    for (const text of ['', 'abc', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'a'.repeat(119), 'a'.repeat(200)]) {
      const data = utf8(text);
      const padded = new Uint8Array([...data, ...padding(data.length)]);
      expect(padded.length % 64).toBe(0);
      const states = absorb(START_STATE, padded);
      expect(toHex(wordsToBytes(states[states.length - 1]))).toBe(toHex(sha256(data)));
    }
  });

  it('matches the FIPS 180 example for "abc"', () => {
    const block = new Uint8Array([...utf8('abc'), ...padding(3)]);
    expect(toHex(wordsToBytes(compress(START_STATE, block)))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('HMAC', () => {
  // RFC 4231, the SHA-256 column of test cases 1, 2, 3, 4, 6 and 7.
  const vectors = [
    { key: fromHex('0b'.repeat(20)), data: utf8('Hi There'), tag: 'b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7' },
    { key: utf8('Jefe'), data: utf8('what do ya want for nothing?'), tag: '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843' },
    { key: fromHex('aa'.repeat(20)), data: fromHex('dd'.repeat(50)), tag: '773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe' },
    {
      key: fromHex('0102030405060708090a0b0c0d0e0f10111213141516171819'),
      data: fromHex('cd'.repeat(50)),
      tag: '82558a389a443c0ea4cc819899f2083a85f0faa3e578f8077a2e3ff46729665b',
    },
    {
      key: fromHex('aa'.repeat(131)),
      data: utf8('Test Using Larger Than Block-Size Key - Hash Key First'),
      tag: '60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54',
    },
    {
      key: fromHex('aa'.repeat(131)),
      data: utf8(
        'This is a test using a larger than block-size key and a larger than block-size data. The key needs to be hashed before being used by the HMAC algorithm.',
      ),
      tag: '9b09ffa71b942fcb27635fbcd5b0e944bfdc63644f0713938a7f51535c3a35e2',
    },
  ];

  it('matches RFC 4231 and the shared helper', () => {
    for (const { key, data, tag } of vectors) {
      const working = hmacWorking(key, data);
      expect(toHex(working.tag)).toBe(tag);
      expect(toHex(working.tag)).toBe(toHex(hmacSha256(key, data)));
    }
  });

  it('keeps the values on the way: block, pads and inner hash', () => {
    const working = hmacWorking(utf8('Jefe'), utf8('what do ya want for nothing?'));
    expect(working.keyHashed).toBe(false);
    expect(working.keyBytes).toBe(4);
    expect(toHex(working.block)).toBe('4a656665' + '00'.repeat(60));
    // 4a ^ 36 = 7c, 65 ^ 36 = 53, 66 ^ 36 = 50, 00 ^ 36 = 36.
    expect(toHex(working.innerPad)).toBe('7c535053' + '36'.repeat(60));
    // 4a ^ 5c = 16, 65 ^ 5c = 39, 66 ^ 5c = 3a.
    expect(toHex(working.outerPad)).toBe('16393a39' + '5c'.repeat(60));
    expect(toHex(working.innerHash)).toBe(toHex(sha256(new Uint8Array([...working.innerPad, ...working.message]))));
    const long = hmacWorking(fromHex('aa'.repeat(131)), utf8('x'));
    expect(long.keyHashed).toBe(true);
    expect(long.keyBytes).toBe(32);
  });

  it('accepts a genuine message and rejects a changed one or a wrong key', () => {
    const base = { key: 'shared-key-42', message: 'Pay Bob 10 pounds', tampered: 'Pay Eve 90 pounds', otherKey: 'shared-key-43' };
    const good = runHmac({ ...base, mishap: 'none' }).run!;
    expect(good.valid).toBe(true);
    expect(good.steps).toHaveLength(17);
    expect(good.steps[good.steps.length - 1].note).toContain('genuine');
    // Worked out with Python: hmac.new(b'shared-key-42', b'Pay Bob 10 pounds', 'sha256').
    expect(toHex(good.sender.tag)).toBe('98acf95074ba791aa9d9361ff86ccfa02994655f2c569b38bce2de0cbabb9bed');

    const changed = runHmac({ ...base, mishap: 'tamper' }).run!;
    expect(changed.valid).toBe(false);
    expect(changed.messageChanged).toBe(true);
    expect(toHex(changed.sender.tag)).toBe(toHex(good.sender.tag));
    expect(toHex(changed.receiver.tag)).toBe(toHex(hmacSha256(utf8(base.key), utf8(base.tampered))));

    const wrongKey = runHmac({ ...base, mishap: 'wrong-key' }).run!;
    expect(wrongKey.valid).toBe(false);
    expect(wrongKey.keysDiffer).toBe(true);
    expect(wrongKey.matches.filter(Boolean).length).toBeLessThan(8);
  });

  it('every step has a note and a pseudocode line', () => {
    const { run } = runHmac({ key: 'k'.repeat(70), message: 'm', mishap: 'none', tampered: '', otherKey: '' });
    for (const step of run!.steps) {
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeGreaterThanOrEqual(0);
      expect(step.line).toBeLessThan(7);
    }
  });

  it('turns bad input into a message instead of throwing', () => {
    const base = { key: 'k', message: 'm', mishap: 'none' as const, tampered: '', otherKey: '' };
    expect(runHmac({ ...base, key: '' }).error).toContain('key');
    expect(runHmac({ ...base, message: '' }).error).toContain('message');
    expect(runHmac({ ...base, message: 'x'.repeat(500) }).error).toContain('48');
    expect(runHmac({ ...base, mishap: 'tamper' }).error).toContain('changed message');
    expect(runHmac({ ...base, mishap: 'wrong-key' }).error).toContain('key');
  });

  it('draws', () => {
    expect(draws('hmac')).toContain('HMAC');
  });
});

describe('Merkle tree', () => {
  // The leaves of the Certificate Transparency reference tests (RFC 6962), and
  // the tree heads for the first n of them, also worked out with Python from
  // the recursive definition in the RFC.
  const ctLeaves = ['', '00', '10', '2021', '3031', '40414243', '5051525354555657', '606162636465666768696a6b6c6d6e6f'].map(fromHex);
  const ctRoots = [
    '6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d',
    'fac54203e7cc696cf0dfcb42c92a1d9dbaf70ad9e621f4bd8d98662f00e3c125',
    'aeb6bcfe274b70a14fb067a5e5578264db0fa9b51af5e0ba159158f329e06e77',
    'd37ee418976dd95753c1c73862b9398fa2a2cf9b4ff0fdfe8b30cd95209614b7',
    '4e3bbb1f7b478dcfe71fb631631519a3bca12c9aefca1612bfce4c13a86264d4',
    '76e67dadbcdf1e10e1b74ddc608abd2f98dfb16fbce75277b5232a127f2087ef',
    'ddb89be403809e325750d3d263cd78929c2942b7942a34b77e122c9594a74c8c',
    '5dc9da79a70659a9ad559cb701ded9a2ab9d823aad2f4960cfe370eff4604328',
  ];

  it('matches the RFC 6962 tree heads for 1 to 8 leaves', () => {
    ctRoots.forEach((root, i) => expect(toHex(buildTree(ctLeaves.slice(0, i + 1)).root.hash)).toBe(root));
  });

  it('gives the RFC 6962 audit paths, and they climb back to the root', () => {
    const cases: [number, number, string[]][] = [
      [8, 0, ['96a296d224f285c67bee93c30f8a309157f0daa35dc5b87e410b78630a09cfc7', '5f083f0a1a33ca076a95279832580db3e0ef4584bdff1f54c8a360f50de3031e', '6b47aaf29ee3c2af9af889bc1fb9254dabd31177f16232dd6aab035ca39bf6e4']],
      [8, 5, ['bc1a0643b12e4d2d7c77918f44e0f4f79a838b6cf9ec5b5c283e1f4d88599e6b', 'ca854ea128ed050b41b35ffc1b87b8eb2bde461e9e3b5596ece6b9d5975a0ae0', 'd37ee418976dd95753c1c73862b9398fa2a2cf9b4ff0fdfe8b30cd95209614b7']],
      [3, 2, ['fac54203e7cc696cf0dfcb42c92a1d9dbaf70ad9e621f4bd8d98662f00e3c125']],
      [5, 1, ['6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d', '5f083f0a1a33ca076a95279832580db3e0ef4584bdff1f54c8a360f50de3031e', 'bc1a0643b12e4d2d7c77918f44e0f4f79a838b6cf9ec5b5c283e1f4d88599e6b']],
    ];
    for (const [n, leaf, expected] of cases) {
      const tree = buildTree(ctLeaves.slice(0, n));
      const path = auditPath(tree, leaf);
      expect(path.map((item) => toHex(item.hash))).toEqual(expected);
      const hashes = climb(ctLeaves[leaf], path);
      expect(toHex(hashes[hashes.length - 1])).toBe(toHex(tree.root.hash));
    }
  });

  const payments = ['Amy pays Bob 5', 'Bob pays Cal 2', 'Cal pays Dee 9', 'Dee pays Eve 4', 'Eve pays Fay 7', 'Fay pays Gus 3'];

  it('builds, proves and accepts the real leaf', () => {
    const run = runMerkle({ leaves: payments, prove: 2, tamper: false, changed: '' }).run!;
    // 6 leaf hashes, 5 pair hashes, the root, the pick, 3 siblings, the leaf check, 3 pair checks, the verdict.
    expect(run.steps).toHaveLength(21);
    expect(run.accepted).toBe(true);
    expect(run.proof.map((item) => item.side)).toEqual(['right', 'left', 'right']);
    // Worked out with Python, by the recursive definition in RFC 6962.
    const five = runMerkle({ leaves: payments.slice(0, 5), prove: 4, tamper: false, changed: '' }).run!;
    expect(toHex(five.tree.root.hash)).toBe('1f9b11650a1039dcbb8b7fc07048abfae2e2700ddadc42037044a6dfe09bcb4b');
    expect(five.proof).toHaveLength(1);
    expect(five.proof[0].side).toBe('left');
    for (const step of run.steps) {
      expect(step.note.length).toBeGreaterThan(20);
      expect(step.line).toBeGreaterThanOrEqual(0);
      expect(step.line).toBeLessThan(7);
    }
  });

  it('names the right hash when one moves up a level without a partner', () => {
    // Six leaves: the pair hash of leaves 4 and 5 waits a level and then pairs with the hash of leaves 0 to 3.
    const six = runMerkle({ leaves: payments, prove: 0, tamper: false, changed: '' }).run!;
    const top = six.steps.find((step) => step.kind === 'pair' && step.node === six.tree.root.id)!;
    expect(top.note).toContain('The hash of leaves 4 and 5 had no partner');
    expect(top.note).toContain('stands for leaves 0 to 5');
    // Five leaves: leaf 4 waits two levels.
    const five = runMerkle({ leaves: payments.slice(0, 5), prove: 0, tamper: false, changed: '' }).run!;
    const root = five.steps.find((step) => step.kind === 'pair' && step.node === five.tree.root.id)!;
    expect(root.note).toContain('The hash of leaf 4 had no partner');
    // A full tree of eight never mentions it.
    const eight = runMerkle({ leaves: [...payments, 'Gus pays Hal 8', 'Hal pays Amy 1'], prove: 0, tamper: false, changed: '' }).run!;
    expect(eight.steps.some((step) => step.note.includes('no partner'))).toBe(false);
  });

  it('shows the verifier only what it has worked out, step by step', () => {
    const run = runMerkle({ leaves: payments, prove: 3, tamper: false, changed: '' }).run!;
    const verify = run.steps.filter((step) => step.kind === 'check-leaf' || step.kind === 'check-pair');
    expect(verify.map((step) => step.checked)).toEqual([1, 2, 3, 4]);
    expect(verify.map((step) => step.node)).toEqual(run.path);
    expect(run.steps.filter((step) => step.kind === 'sibling').map((step) => step.node)).toEqual(run.proof.map((item) => item.node));
    // The build steps work out the nodes in order, one per step.
    run.steps.filter((step) => step.kind === 'leaf' || step.kind === 'pair').forEach((step, i) => expect(step.built).toBe(i + 1));
  });

  it('rejects a changed leaf and carries the change up every level', () => {
    const run = runMerkle({ leaves: payments, prove: 2, tamper: true, changed: 'Cal pays Dee 90' }).run!;
    expect(run.tampered).toBe(true);
    expect(run.accepted).toBe(false);
    run.path.forEach((node, i) => expect(toHex(run.climbed[i])).not.toBe(toHex(run.tree.nodes[node].hash)));
    expect(run.steps[run.steps.length - 1].note).toContain('Rejected');
  });

  it('turns bad input into a message instead of throwing', () => {
    const base = { leaves: payments, prove: 0, tamper: false, changed: '' };
    expect(runMerkle({ ...base, leaves: payments.slice(0, 3) }).error).toContain('4 to 8');
    expect(runMerkle({ ...base, leaves: [...payments, 'a', 'b', 'c'] }).error).toContain('4 to 8');
    expect(runMerkle({ ...base, leaves: ['a', '', 'c', 'd'] }).error).toContain('Leaf 1 is empty');
    expect(runMerkle({ ...base, leaves: ['a', 'b', 'c', 'x'.repeat(40)] }).error).toContain('16 bytes');
    expect(runMerkle({ ...base, prove: 9 }).error).toContain('0 to 5');
    expect(runMerkle({ ...base, tamper: true }).error).toContain('changed leaf');
  });

  it('draws', () => {
    expect(draws('merkle-tree')).toContain('Merkle');
  });
});

describe('Birthday attack', () => {
  it('finds the same collisions as an independent Python hunt', () => {
    // Worked out with Python's hashlib and the same xorshift32 generator.
    const expected: [number, number, string, string, number][] = [
      [8, 1, 'm-00042021', 'm-b4b84b8a', 13],
      [12, 2026, 'm-77c64984', 'm-0c9cafbd', 22],
      [12, 22, 'm-0e7774ac', 'm-ddb0ae76', 80],
      [16, 42, 'm-8caf1066', 'm-da9e730a', 371],
      [24, 99, 'm-4fdc89df', 'm-8e40f510', 1767],
    ];
    for (const [bits, seed, a, b, tries] of expected) {
      const run = runBirthday(bits, seed).run!;
      expect(run.tries).toHaveLength(tries);
      expect(run.tries[run.first].message).toBe(a);
      expect(run.tries[run.second].message).toBe(b);
      expect(birthdayHash(a, bits)).toBe(birthdayHash(b, bits));
      expect(run.fullFirst).not.toBe(run.fullSecond);
      expect(run.fullFirst.slice(0, Math.floor(bits / 4))).toBe(run.fullSecond.slice(0, Math.floor(bits / 4)));
      // No earlier pair of tries shares a value: the first collision is the one reported.
      expect(new Set(run.tries.slice(0, -1).map((t) => t.value)).size).toBe(tries - 1);
    }
  });

  it('uses xorshift32 with shifts 13, 17 and 5', () => {
    // Worked out by hand from 1: 1 ^ 1<<13 = 8193, then 8193 ^ 8193>>17 = 8193, then 8193 ^ 8193<<5 = 270369.
    expect(nextState(1)).toBe(270369);
    expect(nextState(270369)).toBe(67634689);
    expect(nextState(67634689)).toBe(2647435461);
  });

  it('puts the 50% point near 1.18 x 2^(n/2), and at 23 for birthdays', () => {
    expect(halfwayTries(365)).toBe(23);
    expect(collisionChance(23, 365)).toBeCloseTo(0.5073, 3);
    expect(collisionChance(22, 365)).toBeLessThan(0.5);
    for (const [bits, half] of [[8, 20], [12, 76], [16, 302], [24, 4823]]) {
      expect(halfwayTries(2 ** bits)).toBe(half);
      expect(Math.abs(half - 1.1774 * 2 ** (bits / 2))).toBeLessThan(2);
    }
  });

  it('keeps the number of steps small for any size', () => {
    for (const [bits, seed] of [[8, 3], [12, 22], [24, 7]]) {
      const run = runBirthday(bits, seed).run!;
      expect(run.steps.length).toBeGreaterThan(5);
      expect(run.steps.length).toBeLessThan(45);
      expect(run.steps[run.steps.length - 2].kind).toBe('found');
      expect(run.steps[run.steps.length - 1].tries).toBe(run.tries.length);
      for (const step of run.steps) {
        expect(step.note.length).toBeGreaterThan(20);
        expect(step.line).toBeLessThan(6);
      }
    }
  });

  it('turns bad input into a message instead of throwing', () => {
    expect(runBirthday(7, 1).error).toContain('8 to 24');
    expect(runBirthday(25, 1).error).toContain('8 to 24');
    expect(runBirthday(12.5, 1).error).toContain('whole number');
    expect(runBirthday(Number.NaN, 1).error).toBeDefined();
    expect(runBirthday(12, 0).error).toContain('seed');
    expect(runBirthday(12, 10_000_000).error).toContain('seed');
  });

  it('draws', () => {
    expect(draws('birthday-attack')).toContain('Birthday');
  });
});

describe('Length extension attack', () => {
  // Worked out with Python: a separate SHA-256 compress function, checked with hashlib.
  const cases: [string, string, string, number, string, string, boolean][] = [
      ['k3y-0042-example', 'user=alice&role=reader', '&role=admin', 16, '757365723d616c69636526726f6c653d726561646572800000000000000000000000000000000000000000000000013026726f6c653d61646d696e', 'c2c789850a061d967914bc0298c5a79c893bb83c38e92f34a65a5c17fffdf99b', true],
      ['x', 'hello', '!', 1, '68656c6c6f8000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000003021', 'ee4fdf45c1ec9e73760042ea3d75e98431091c08b66e187cad004f391e6cb935', true],
      ['a-much-longer-secret-for-test-01', 'n'.repeat(40), 'e'.repeat(40), 32, '6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e6e800000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000024065656565656565656565656565656565656565656565656565656565656565656565656565656565', 'de35bb699934fc9733437ba0f795ca75fa4bdcc7a05f557bcf1464ac1649a2e3', true],
      ['k3y-0042-example', 'user=alice&role=reader', '&role=admin', 12, '757365723d616c69636526726f6c653d72656164657280000000000000000000000000000000000000000000000000000000011026726f6c653d61646d696e', 'c2c789850a061d967914bc0298c5a79c893bb83c38e92f34a65a5c17fffdf99b', false],
  ];

  it('forges the same message and tag as an independent Python attack', () => {
    for (const [secret, message, extra, guess, forged, forgedTag, accepted] of cases) {
      const run = runExtension({ mode: 'plain', secret, message, extra, guess }).run!;
      expect(toHex(run.forged)).toBe(forged);
      expect(toHex(run.forgedTag)).toBe(forgedTag);
      expect(run.accepted).toBe(accepted);
      // The tag really is SHA-256(secret + message), and the server's check really is SHA-256(secret + forged).
      expect(toHex(run.tag)).toBe(toHex(sha256(utf8(secret + message))));
      expect(toHex(run.serverTag)).toBe(toHex(sha256(new Uint8Array([...utf8(secret), ...run.forged]))));
      expect(run.steps[run.steps.length - 1].note).toContain(accepted ? 'accepted' : 'rejected');
    }
  });

  it('keeps the blocks and the states in step with SHA-256', () => {
    const run = runExtension({ mode: 'plain', secret: 'k3y-0042-example', message: 'user=alice&role=reader', extra: '&role=admin', guess: 16 }).run!;
    expect(run.blocks).toHaveLength(1);
    expect(run.blocks[0].kinds.filter((kind) => kind === 'secret')).toHaveLength(16);
    expect(run.blocks[0].bytes[38]).toBe(0x80);
    expect(run.states).toHaveLength(2);
    expect(toHex(wordsToBytes(run.states[1]))).toBe(toHex(run.tag));
    expect(run.tail.bytes.length % 64).toBe(0);
    // A secret and message that need two blocks.
    const two = runExtension({ mode: 'plain', secret: 's'.repeat(30), message: 'm'.repeat(60), extra: 'x', guess: 30 }).run!;
    expect(two.blocks).toHaveLength(2);
    expect(two.accepted).toBe(true);
  });

  it('fails against HMAC, whose tag is the end of the outer hash', () => {
    const input = { mode: 'hmac' as const, secret: 'k3y-0042-example', message: 'user=alice&role=reader', extra: '&role=admin', guess: 16 };
    const run = runExtension(input).run!;
    expect(toHex(run.tag)).toBe(toHex(hmacSha256(utf8(input.secret), utf8(input.message))));
    expect(run.blocks).toHaveLength(2);
    expect(toHex(run.serverTag)).toBe(toHex(hmacSha256(utf8(input.secret), run.forged)));
    expect(run.accepted).toBe(false);
    expect(run.matches.filter(Boolean).length).toBeLessThan(8);
    // Even trying every length of secret does not help.
    for (let guess = 1; guess <= 64; guess++) expect(runExtension({ ...input, guess }).run!.accepted).toBe(false);
    // The notes and the pseudocode describe HMAC, not the weak tag.
    expect(run.steps.find((step) => step.kind === 'guess-pad')!.note).toContain('96 other bytes');
    expect(run.steps.find((step) => step.kind === 'forge')!.note).toContain('nothing to line up with');
    expect(extensionPseudocodeHmac).toHaveLength(extensionPseudocode.length);
    expect(extensionPseudocodeHmac[0]).toContain('HMAC');
    expect(extensionPseudocodeHmac[8]).toContain('HMAC');
  });

  it('every step has a note and a pseudocode line', () => {
    for (const mode of ['plain', 'hmac'] as const) {
      const { run } = runExtension({ mode, secret: 'k', message: 'm', extra: 'e', guess: 1 });
      expect(run!.steps.length).toBeGreaterThanOrEqual(10);
      for (const step of run!.steps) {
        expect(step.note.length).toBeGreaterThan(20);
        expect(step.line).toBeGreaterThanOrEqual(0);
        expect(step.line).toBeLessThan(9);
      }
    }
  });

  it('turns bad input into a message instead of throwing', () => {
    const base = { mode: 'plain' as const, secret: 'k', message: 'm', extra: 'e', guess: 1 };
    expect(runExtension({ ...base, secret: '' }).error).toContain('secret');
    expect(runExtension({ ...base, message: 'x'.repeat(65) }).error).toContain('64 bytes');
    expect(runExtension({ ...base, extra: '' }).error).toContain('extra');
    expect(runExtension({ ...base, guess: 0 }).error).toContain('1 to 64');
    expect(runExtension({ ...base, guess: 2.5 }).error).toContain('whole number');
  });

  it('draws', () => {
    expect(draws('length-extension')).toContain('Length extension');
  });
});
