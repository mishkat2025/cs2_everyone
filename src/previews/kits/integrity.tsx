// The previews for the four integrity topics. Each one is a miniature of the topic's own run (the same
// function its page calls), on one of the page's own examples or a smaller input of the same kind.
//
//   hmac              a key and a message go down into a tag on the left, the message and tag cross to the
//                     receiver on the right, who works the tag out again and finds the two equal.
//   merkle-tree       four leaves are hashed up into one root, then one leaf is proved with two sibling hashes.
//   birthday-attack   one hash value after another is dropped on a chart until two land at the same height.
//   length-extension  top row: secret + message + padding give a tag. Bottom row: the attacker carries on
//                     from that tag with extra text and gets a tag the server accepts.

import { toHex } from '../../lib/hash';
import { runBirthday } from '../../packs/integrity/birthday';
import { runHmac, type HmacInput, type HmacStepKind } from '../../packs/integrity/hmac';
import { runExtension, type ByteKind, type ExtensionInput, type ExtensionStepKind } from '../../packs/integrity/lengthExtension';
import { runMerkle, type MerkleInput, type MerkleStepKind } from '../../packs/integrity/merkle';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, Line, slots, type Tone } from '../parts';

export const ids = ['hmac', 'merkle-tree', 'birthday-attack', 'length-extension'];

// ---------- HMAC ----------

/** The page's first example: a genuine message, so the run ends with the two tags equal. */
export const HMAC_INPUT: HmacInput = { key: 'shared-key-42', message: 'Pay Bob 10 pounds', mishap: 'none', tampered: 'Pay Eve 90 pounds', otherKey: 'shared-key-43' };

// The run has 17 steps (the two XORs take four each). The picture has one stage for each thing that appears.
const hmacStage: Record<HmacStepKind, number> = {
  key: 1,
  pad: 1,
  ipad: 2,
  'inner-input': 2,
  'inner-hash': 3,
  opad: 4,
  'outer-input': 4,
  tag: 5,
  send: 6,
  recompute: 7,
  compare: 8,
};

export interface HmacFrame {
  kind: 'hmac';
  /** 0 before the first step, then 1 to 8 as in hmacStage. */
  stage: number;
  /** The sender's tag and the receiver's, in hex. */
  tag: string;
  theirs: string;
  valid: boolean;
}

function hmacFrames(): HmacFrame[] {
  const { run } = runHmac(HMAC_INPUT);
  if (!run) return [];
  const stages = [0, ...run.steps.map((step) => hmacStage[step.kind])].filter((stage, i, all) => stage !== all[i - 1]);
  return sample(stages.map((stage) => ({ kind: 'hmac', stage, tag: toHex(run.sender.tag), theirs: toHex(run.receiver.tag), valid: run.valid })));
}

function HmacPicture({ frame }: { frame: HmacFrame }) {
  const { stage } = frame;
  const verdict: Tone = frame.valid ? 'done' : 'danger';
  return (
    <Canvas>
      {/* The sender, on the left: key and message on top, the inner hash under them, the tag at the bottom. */}
      <Line from={[13, 18]} to={[21, 23]} />
      <Line from={[29, 18]} to={[21, 23]} />
      <Line from={[21, 33]} to={[21, 38]} />
      <Box x={6} y={6} w={14} h={12} tone={stage === 1 || stage === 2 || stage === 4 ? 'look' : 'key'} text="K" />
      <Box x={22} y={6} w={14} h={12} tone={stage === 2 ? 'look' : 'plain'} text="M" />
      <Box x={14} y={23} w={14} h={10} tone={stage < 3 ? 'faint' : stage === 3 ? 'move' : stage === 4 ? 'look' : 'idle'} />
      <Box x={11} y={38} w={20} h={12} tone={stage < 5 ? 'faint' : 'cipher'} text={stage < 5 ? undefined : frame.tag.slice(0, 2)} />

      {/* What is sent: a copy of the message and of the tag glide across to the receiver. */}
      <Box w={14} h={12} tone="plain" text="M" slide={stage < 6 ? { x: 22, y: 6 } : { x: 44, y: 6 }} opacity={stage < 6 ? 0 : 1} />
      <Box w={20} h={12} tone={stage < 8 ? 'cipher' : verdict} text={frame.tag.slice(0, 2)} slide={stage < 6 ? { x: 11, y: 38 } : { x: 49, y: 38 }} opacity={stage < 6 ? 0 : 1} />

      {/* The receiver, on the right: the same key, and the tag it works out for itself, above the one that arrived. */}
      <Box x={60} y={6} w={14} h={12} tone={stage === 7 ? 'look' : 'key'} text="K" />
      <Box x={49} y={22} w={20} h={12} tone={stage < 8 ? 'look' : verdict} text={frame.theirs.slice(0, 2)} opacity={stage < 7 ? 0 : 1} />
    </Canvas>
  );
}

// ---------- Merkle tree ----------

/** The page's smallest example: four leaves make a full tree of seven hashes, and a proof of two. */
export const MERKLE_INPUT: MerkleInput = { leaves: ['README.md', 'main.ts', 'logo.svg', 'notes.txt'], prove: 1, tamper: false, changed: 'main.js' };

interface MerkleDot {
  id: number;
  x: number;
  y: number;
  parent?: number;
  tone: Tone;
  /** Nodes that play no part in the proof step back once the tree is built. */
  dim: boolean;
}

export interface MerkleFrame {
  kind: 'merkle';
  nodes: MerkleDot[];
  /** The published root, and what the verifier has climbed to so far (empty before it starts). */
  root: string;
  reached: string;
  accepted: boolean;
}

function merkleFrames(): MerkleFrame[] {
  const { run } = runMerkle(MERKLE_INPUT);
  if (!run) return [];
  const { tree, path, proof, climbed } = run;
  const last = run.leaves.length - 1;
  const place = (node: (typeof tree.nodes)[number]) => ({
    id: node.id,
    // A node sits above the middle of the leaves it stands for.
    x: 11 + (((node.lo + node.hi - 1) / 2) * 58) / last,
    y: 45 - (node.level * 34) / tree.height,
    parent: node.parent,
  });
  const root = toHex(tree.root.hash);

  const frameOf = (built: number, gathered: number, checked: number, at?: number, step?: MerkleStepKind): MerkleFrame => ({
    kind: 'merkle',
    root,
    reached: checked ? toHex(climbed[checked - 1]) : '',
    accepted: run.accepted,
    nodes: tree.nodes.map((node) => {
      const onPath = path.indexOf(node.id);
      const inProof = proof.findIndex((item) => item.node === node.id);
      let tone: Tone = 'idle';
      let dim = false;
      if (node.id >= built) tone = 'faint';
      else if (step === 'leaf' || step === 'pair' || step === 'root') {
        // Building: the hash just worked out is lit, and the root turns green when it is published.
        if (node.id === at) tone = step === 'root' ? 'done' : 'look';
      } else if (onPath >= 0 && onPath < checked) {
        // The verifier's own hash for this node: green if it is what the tree has here.
        tone = toHex(climbed[onPath]) === toHex(node.hash) ? 'done' : 'danger';
      } else if (inProof >= 0 && inProof < gathered) tone = 'cipher';
      else if (onPath === 0) tone = 'plain';
      else dim = built > 0 && (checked === 0 || onPath < 0);
      return { ...place(node), tone, dim };
    }),
  });

  const steps = run.steps.map((step) => frameOf(step.built, step.gathered, step.checked, step.node, step.kind));
  return sample([frameOf(0, 0, 0), ...steps]);
}

/** The radius of a node's dot. */
const MERKLE_R = 5;

function MerklePicture({ frame }: { frame: MerkleFrame }) {
  const byId = new Map(frame.nodes.map((node) => [node.id, node]));
  return (
    <Canvas>
      {frame.nodes.map((node) => {
        const parent = node.parent === undefined ? undefined : byId.get(node.parent);
        if (!parent) return null;
        // The line stops at the edge of each dot, so it does not show through a dot that has stepped back.
        const length = Math.hypot(parent.x - node.x, parent.y - node.y);
        if (length <= 2 * MERKLE_R) return null;
        const dx = ((parent.x - node.x) / length) * MERKLE_R;
        const dy = ((parent.y - node.y) / length) * MERKLE_R;
        return <Line key={node.id} from={[node.x + dx, node.y + dy]} to={[parent.x - dx, parent.y - dy]} tone={parent.tone === 'faint' ? 'faint' : 'idle'} />;
      })}
      {frame.nodes.map((node) => (
        <Dot key={node.id} x={node.x} y={node.y} r={MERKLE_R} tone={node.tone} opacity={node.dim ? 0.4 : 1} />
      ))}
    </Canvas>
  );
}

// ---------- Birthday attack ----------

/**
 * The smallest hash the page allows, and a seed whose run finds its collision on the seventh try: few enough to
 * draw one by one. With this seed the other values are all far apart, so no two dots look level by accident:
 * the only pair at the same height is the real collision.
 */
export const BIRTHDAY_BITS = 8;
export const BIRTHDAY_SEED = 1767;

export interface BirthdayFrame {
  kind: 'birthday';
  /** The hash value of every try of the run, in order. */
  values: number[];
  /** How many values there can be: 2 to the power of the hash size. */
  space: number;
  /** How many tries have been made so far. */
  tries: number;
  /** The two tries with the same value, once the run has found them. */
  pair?: [number, number];
  /** True on the last frame, when the collision has been checked. */
  checked: boolean;
}

function birthdayFrames(): BirthdayFrame[] {
  const { run } = runBirthday(BIRTHDAY_BITS, BIRTHDAY_SEED);
  if (!run) return [];
  const values = run.tries.map((one) => one.value);
  return sample(
    run.steps.map((step) => {
      const found = step.kind === 'found' || step.kind === 'check';
      return { kind: 'birthday', values, space: run.space, tries: step.tries, pair: found ? [run.first, run.second] : undefined, checked: step.kind === 'check' };
    }),
  );
}

function BirthdayPicture({ frame }: { frame: BirthdayFrame }) {
  const { values, tries, pair } = frame;
  // Across: one try after another. Up: the hash value. Two dots at the same height are a collision.
  const slot = slots(values.length, 2, 11, 74);
  const x = (i: number) => slot.x(i) + slot.width / 2;
  const y = (value: number) => 45 - (value / (frame.space - 1)) * 35;
  const clash: Tone = frame.checked ? 'danger' : 'look';
  return (
    <Canvas>
      <Line from={[7, 6]} to={[7, 50]} tone="faint" />
      <Line from={[7, 50]} to={[74, 50]} tone="faint" />
      {pair && <Line from={[x(pair[0]), y(values[pair[0]])]} to={[x(pair[1]), y(values[pair[1]])]} tone={clash} dashed />}
      {values.map((value, i) => (
        <Dot key={i} x={x(i)} y={y(value)} r={3.5} tone={pair?.includes(i) ? clash : i === tries - 1 ? 'look' : 'idle'} opacity={i < tries ? 1 : 0} />
      ))}
    </Canvas>
  );
}

// ---------- Length extension ----------

/** The page's first example, with the attacker's guess of the secret's length correct (16 bytes), so the forged tag is accepted. */
export const EXTENSION_INPUT: ExtensionInput = { mode: 'plain', secret: 'k3y-0042-example', message: 'user=alice&role=reader', extra: '&role=admin', guess: 16 };

const extensionOrder: ExtensionStepKind[] = ['secret', 'pad', 'block', 'publish', 'state', 'guess-pad', 'forge', 'resume', 'forged-tag', 'check'];

export interface ExtensionFrame {
  kind: 'extend';
  /** How far the run has got: the place of the step's kind in extensionOrder. */
  stage: number;
  /** The parts of what the server hashed, and of the forged message, in order. */
  server: ByteKind[];
  forged: ByteKind[];
  /** The server's tag and the attacker's, in hex. */
  tag: string;
  forgedTag: string;
  accepted: boolean;
}

/** The runs of equal kinds in a row of bytes: secret, message, padding. */
const parts = (kinds: ByteKind[]) => kinds.filter((kind, i) => kind !== kinds[i - 1]);

function extensionFrames(): ExtensionFrame[] {
  const { run } = runExtension(EXTENSION_INPUT);
  if (!run) return [];
  const server = parts(run.blocks.flatMap((block) => block.kinds));
  const forged = parts(run.forgedKinds);
  // Ten steps: sample leaves out one from the middle. Every part stays once it has appeared, so nothing is lost.
  return sample(
    run.steps.map((step) => ({
      kind: 'extend',
      stage: extensionOrder.indexOf(step.kind),
      server,
      forged,
      tag: toHex(run.tag),
      forgedTag: toHex(run.forgedTag),
      accepted: run.accepted,
    })),
  );
}

// As on the topic's page: the secret is the key colour, the message blue, the attacker's text red.
const partTone: Record<ByteKind, Tone> = {
  secret: 'key',
  keypad: 'key',
  message: 'plain',
  pad: 'idle',
  inner: 'cipher',
  extra: 'danger',
  pad2: 'idle',
};
const partText: Record<ByteKind, string | undefined> = {
  secret: 'S',
  keypad: 'S',
  message: 'M',
  pad: undefined,
  inner: undefined,
  extra: '+',
  pad2: undefined,
};

function ExtensionPicture({ frame }: { frame: ExtensionFrame }) {
  const { stage } = frame;
  // When each part of the forged message appears: the padding is worked out first, then the message and the extra text join it.
  const forgedFrom = (kind: ByteKind) => (kind === 'pad' ? 5 : 6);
  return (
    <Canvas>
      {/* Top: what the server hashed, and the tag that came out. */}
      {frame.server.map((kind, i) => (
        <Box key={i} x={6 + 11 * i} y={8} w={10} h={12} tone={kind === 'pad' && stage === 1 ? 'look' : partTone[kind]} text={partText[kind]} opacity={kind === 'pad' && stage < 1 ? 0 : 1} />
      ))}
      <Line from={[7 + 11 * frame.server.length, 14]} to={[56, 14]} opacity={stage < 2 ? 0 : 1} />
      <Box x={58} y={8} w={16} h={12} tone={stage === 3 || stage === 4 ? 'look' : 'cipher'} text={frame.tag.slice(0, 2)} opacity={stage < 2 ? 0 : 1} />

      {/* The attacker starts from the tag, not from the secret. */}
      <Line from={[66, 21]} to={[66, 35]} tone="danger" opacity={stage < 4 ? 0 : 1} />

      {/* Bottom: the forged message. The first place is the secret, which only the server can put there, when it checks. */}
      <Box x={6} y={36} w={10} h={12} tone={stage < 9 ? 'faint' : 'key'} text={stage < 9 ? undefined : 'S'} opacity={stage < 6 ? 0 : 1} />
      {frame.forged.map((kind, i) => (
        <Box key={i} x={17 + 11 * i} y={36} w={10} h={12} tone={kind === 'pad' && stage === 5 ? 'look' : partTone[kind]} text={partText[kind]} opacity={stage < forgedFrom(kind) ? 0 : 1} />
      ))}
      <Line from={[18 + 11 * frame.forged.length, 42]} to={[56, 42]} tone="danger" opacity={stage < 7 ? 0 : 1} />
      <Box x={58} y={36} w={16} h={12} tone={stage === 9 && !frame.accepted ? 'faint' : 'danger'} text={frame.forgedTag.slice(0, 2)} opacity={stage < 8 ? 0 : 1} />
    </Canvas>
  );
}

// ---------- The kit ----------

export type IntegrityFrame = HmacFrame | MerkleFrame | BirthdayFrame | ExtensionFrame;

function frames(id: string): IntegrityFrame[] | undefined {
  if (id === 'hmac') return hmacFrames();
  if (id === 'merkle-tree') return merkleFrames();
  if (id === 'birthday-attack') return birthdayFrames();
  if (id === 'length-extension') return extensionFrames();
  return undefined;
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as IntegrityFrame;
  if (one.kind === 'hmac') return <HmacPicture frame={one} />;
  if (one.kind === 'merkle') return <MerklePicture frame={one} />;
  if (one.kind === 'birthday') return <BirthdayPicture frame={one} />;
  return <ExtensionPicture frame={one} />;
}

export const kit: PreviewKit = { frames, Picture };
