import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { concat, hmacSha256, sha256, toHex, utf8 } from '../../lib/hash';
import { nextState, shortHash } from '../../packs/integrity/birthday';
import { extend } from '../../packs/integrity/lengthExtension';
import { auditPath, buildTree, merkleRoot } from '../../packs/integrity/merkle';
import { MAX_FRAMES } from '../index';
import {
  BIRTHDAY_BITS,
  BIRTHDAY_SEED,
  EXTENSION_INPUT,
  HMAC_INPUT,
  MERKLE_INPUT,
  ids,
  kit,
  type BirthdayFrame,
  type ExtensionFrame,
  type HmacFrame,
  type MerkleFrame,
} from './integrity';

const framesOf = <T,>(id: string) => kit.frames(id) as T[];
const draw = (frame: unknown) => renderToString(<kit.Picture frame={frame} />);
/** The characters a visitor can read in a drawn frame. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the integrity previews', () => {
  it('draws the four integrity topics', () => {
    expect(ids).toEqual(['hmac', 'merkle-tree', 'birthday-attack', 'length-extension']);
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with only a few characters', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = draw(frame);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(textOf(html).length).toBeLessThanOrEqual(16);
    }
    // The picture changes from the first frame to the last.
    expect(draw(frames[0])).not.toBe(draw(frames[frames.length - 1]));
  });

  it('hmac ends with the real tag on both sides, found equal', () => {
    const frames = framesOf<HmacFrame>('hmac');
    const tag = toHex(hmacSha256(utf8(HMAC_INPUT.key), utf8(HMAC_INPUT.message)));
    expect(frames.map((frame) => frame.stage)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const last = frames[frames.length - 1];
    expect(last.tag).toBe(tag);
    expect(last.theirs).toBe(tag);
    expect(last.valid).toBe(true);
    // The first two hex digits of the tag are what is written in the tag boxes.
    expect(textOf(draw(last))).toContain(tag.slice(0, 2));
  });

  it('merkle-tree builds to the real root, and the proof climbs to it', () => {
    const frames = framesOf<MerkleFrame>('merkle-tree');
    const leaves = MERKLE_INPUT.leaves.map(utf8);
    const tree = buildTree(leaves);
    const root = toHex(merkleRoot(leaves));
    expect(frames[0].nodes.every((node) => node.tone === 'faint')).toBe(true);
    const last = frames[frames.length - 1];
    expect(last.nodes).toHaveLength(tree.nodes.length);
    expect(last.root).toBe(root);
    expect(last.reached).toBe(root);
    expect(last.accepted).toBe(true);
    // Green from the proved leaf up to the root, and the proof's sibling hashes in orange.
    const tones = (tone: string) => last.nodes.filter((node) => node.tone === tone).map((node) => node.id);
    const path = [MERKLE_INPUT.prove];
    while (tree.nodes[path[path.length - 1]].parent !== undefined) path.push(tree.nodes[path[path.length - 1]].parent!);
    expect(tones('done')).toEqual(path);
    expect(tones('cipher').sort()).toEqual(auditPath(tree, MERKLE_INPUT.prove).map((item) => item.node).sort());
    // Every pair sits above its two children, between them.
    for (const node of last.nodes) {
      const parent = last.nodes.find((other) => other.id === node.parent);
      if (parent) expect(parent.y).toBeLessThan(node.y);
    }
    // Nodes never move.
    for (const frame of frames) expect(frame.nodes.map((node) => [node.x, node.y])).toEqual(last.nodes.map((node) => [node.x, node.y]));
  });

  it('birthday-attack ends on the two tries that really share a hash value', () => {
    const frames = framesOf<BirthdayFrame>('birthday-attack');
    // The same hunt, done here: hash one message after another until a value comes up twice.
    const values: number[] = [];
    let x = BIRTHDAY_SEED;
    let first = -1;
    while (first < 0) {
      x = nextState(x);
      const value = shortHash(`m-${x.toString(16).padStart(8, '0')}`, BIRTHDAY_BITS);
      first = values.indexOf(value);
      values.push(value);
    }
    expect(frames[0].tries).toBe(0);
    expect(frames[0].pair).toBeUndefined();
    const last = frames[frames.length - 1];
    expect(last.values).toEqual(values);
    expect(last.tries).toBe(values.length);
    expect(last.pair).toEqual([first, values.length - 1]);
    expect(last.values[last.pair![0]]).toBe(last.values[last.pair![1]]);
    expect(last.checked).toBe(true);
    // No other two tries share a value.
    expect(new Set(values).size).toBe(values.length - 1);
    // And no other two are close enough to look level in a picture 56 pixels high (a dot is 7 pixels across).
    const heights = [...new Set(values)].sort((a, b) => a - b);
    for (let i = 1; i < heights.length; i++) expect(((heights[i] - heights[i - 1]) / 255) * 35).toBeGreaterThanOrEqual(4);
    // One more try in each frame until the collision.
    for (let i = 1; i < frames.length; i++) expect(frames[i].tries).toBeGreaterThanOrEqual(frames[i - 1].tries);
  });

  it('length-extension ends with a forged tag the server would accept', () => {
    const frames = framesOf<ExtensionFrame>('length-extension');
    const secret = utf8(EXTENSION_INPUT.secret);
    const message = utf8(EXTENSION_INPUT.message);
    const tag = sha256(concat(secret, message));
    // The attacker's side uses only the tag, the message and the length of the secret.
    const attack = extend(tag, secret.length, message, utf8(EXTENSION_INPUT.extra));
    const last = frames[frames.length - 1];
    expect(last.tag).toBe(toHex(tag));
    expect(last.forgedTag).toBe(toHex(attack.forgedTag));
    expect(last.forgedTag).toBe(toHex(sha256(concat(secret, attack.forged))));
    expect(last.accepted).toBe(true);
    expect(last.server).toEqual(['secret', 'message', 'pad']);
    expect(last.forged).toEqual(['message', 'pad', 'extra']);
    expect(frames[0].stage).toBe(0);
    expect(last.stage).toBe(9);
    expect(textOf(draw(last))).toContain(last.forgedTag.slice(0, 2));
  });
});
