// A Merkle tree with its working shown: the leaves hashed, the tree of
// hashes built bottom up, a proof that one leaf is in the tree made of the
// sibling hashes on its path, and a verifier checking that proof against the
// root.
//
// The hashing rules are those of Certificate Transparency (RFC 6962): a 00
// byte goes in front of a leaf and a 01 byte in front of a pair, so that a
// pair of hashes can never be passed off as a leaf. A hash left without a
// partner moves up a level unchanged. No React here.

import { concat, sha256, toHex, utf8 } from '../../lib/hash';

export const MIN_LEAVES = 4;
export const MAX_LEAVES = 8;
export const MAX_LEAF_BYTES = 16;

export const merklePseudocode = [
  'leaf hash = SHA-256(00 + leaf)',
  'pair hash = SHA-256(01 + left hash + right hash), level by level',
  'the one hash left at the top is the root: publish it',
  'proof for a leaf: the sibling hash at each level, bottom to top',
  'verifier: h = hash of the leaf it was handed',
  'for each sibling in the proof: h = pair hash of the two, in order',
  'accept only if h equals the published root',
];

const LEAF_PREFIX = new Uint8Array([0x00]);
const PAIR_PREFIX = new Uint8Array([0x01]);

export const leafHash = (leaf: Uint8Array) => sha256(concat(LEAF_PREFIX, leaf));
export const pairHash = (left: Uint8Array, right: Uint8Array) => sha256(concat(PAIR_PREFIX, left, right));

/** A hash cut down to its first 8 hex digits, which is how the picture shows it. */
export const shortHash = (hash: Uint8Array) => toHex(hash.subarray(0, 4));

export interface MerkleNode {
  /** Its place in the list of nodes, which is also the order the nodes are worked out in. */
  id: number;
  hash: Uint8Array;
  /** The leaves under this node: from `lo` up to but not including `hi`. */
  lo: number;
  hi: number;
  /** 0 for a leaf hash, 1 for a pair of leaf hashes, and so on up. */
  level: number;
  left?: number;
  right?: number;
  parent?: number;
}

export interface MerkleTree {
  /** Leaf hashes first, in order, then the pairs level by level. The last node is the root. */
  nodes: MerkleNode[];
  root: MerkleNode;
  /** How many levels of pairs sit above the leaf hashes. */
  height: number;
}

/** Builds the tree bottom up. `leaves` must not be empty. */
export function buildTree(leaves: Uint8Array[]): MerkleTree {
  const nodes: MerkleNode[] = leaves.map((leaf, i) => ({ id: i, hash: leafHash(leaf), lo: i, hi: i + 1, level: 0 }));
  let row = nodes.map((node) => node.id);
  let level = 0;
  while (row.length > 1) {
    level++;
    const above: number[] = [];
    for (let i = 0; i + 1 < row.length; i += 2) {
      const [left, right] = [nodes[row[i]], nodes[row[i + 1]]];
      const pair: MerkleNode = {
        id: nodes.length,
        hash: pairHash(left.hash, right.hash),
        lo: left.lo,
        hi: right.hi,
        level,
        left: left.id,
        right: right.id,
      };
      left.parent = pair.id;
      right.parent = pair.id;
      nodes.push(pair);
      above.push(pair.id);
    }
    // An odd one out has no partner on this level. It moves up unchanged.
    if (row.length % 2 === 1) above.push(row[row.length - 1]);
    row = above;
  }
  return { nodes, root: nodes[row[0]], height: level };
}

export const merkleRoot = (leaves: Uint8Array[]) => buildTree(leaves).root.hash;

export interface ProofItem {
  /** The node of the tree this hash comes from. */
  node: number;
  hash: Uint8Array;
  /** Which side of the pair the sibling sits on. */
  side: 'left' | 'right';
}

/** The sibling hashes on the way from a leaf to the root, bottom to top. */
export function auditPath(tree: MerkleTree, leaf: number): ProofItem[] {
  const path: ProofItem[] = [];
  let node = tree.nodes[leaf];
  while (node.parent !== undefined) {
    const parent = tree.nodes[node.parent];
    const side = parent.left === node.id ? 'right' : 'left';
    const sibling = tree.nodes[side === 'left' ? parent.left! : parent.right!];
    path.push({ node: sibling.id, hash: sibling.hash, side });
    node = parent;
  }
  return path;
}

/**
 * What a verifier works out from a leaf and a proof: the leaf's hash, then
 * one hash for each sibling. The last one is the root the verifier arrives at.
 */
export function climb(leaf: Uint8Array, proof: { hash: Uint8Array; side: 'left' | 'right' }[]): Uint8Array[] {
  const hashes = [leafHash(leaf)];
  for (const { hash, side } of proof) {
    const h = hashes[hashes.length - 1];
    hashes.push(side === 'left' ? pairHash(hash, h) : pairHash(h, hash));
  }
  return hashes;
}

export type MerkleStepKind = 'leaf' | 'pair' | 'root' | 'pick' | 'sibling' | 'check-leaf' | 'check-pair' | 'compare';

export interface MerkleStep {
  kind: MerkleStepKind;
  /** Line of merklePseudocode this step belongs to. */
  line: number;
  note: string;
  /** The node of the tree this step is about, if any. */
  node?: number;
  /** How many nodes of the tree have been worked out after this step. */
  built: number;
  /** How many sibling hashes have been gathered into the proof. */
  gathered: number;
  /** How many hashes the verifier has worked out. */
  checked: number;
}

export interface MerkleInput {
  leaves: string[];
  /** The leaf the proof is for. */
  prove: number;
  /** True when the verifier is handed something other than the real leaf. */
  tamper: boolean;
  /** What the verifier is handed in that case. */
  changed: string;
}

export interface MerkleRun {
  leaves: string[];
  tree: MerkleTree;
  prove: number;
  /** The nodes from the chosen leaf's hash up to the root. */
  path: number[];
  proof: ProofItem[];
  /** The text the verifier is handed. */
  handed: string;
  tampered: boolean;
  /** The verifier's hash for each node of `path`. */
  climbed: Uint8Array[];
  accepted: boolean;
  steps: MerkleStep[];
}

const quote = (text: string) => `"${text}"`;
const ell = (hash: Uint8Array) => `${shortHash(hash)}...`;

/** How the leaves under a node are named in a note: "leaf 2", "leaves 4 and 5" or "leaves 0 to 3". */
const span = (node: MerkleNode) => {
  const count = node.hi - node.lo;
  if (count === 1) return `leaf ${node.lo}`;
  return count === 2 ? `leaves ${node.lo} and ${node.lo + 1}` : `leaves ${node.lo} to ${node.hi - 1}`;
};

/** Builds the tree, the proof and the check, and writes down every step. Bad input comes back as an error message. */
export function runMerkle(input: MerkleInput): { run: MerkleRun; error?: undefined } | { run?: undefined; error: string } {
  const { leaves } = input;
  if (leaves.length < MIN_LEAVES || leaves.length > MAX_LEAVES) {
    return { error: `The tree needs ${MIN_LEAVES} to ${MAX_LEAVES} leaves. It has ${leaves.length}.` };
  }
  for (let i = 0; i < leaves.length; i++) {
    if (leaves[i].length === 0) return { error: `Leaf ${i} is empty. Type a few characters in it, or remove a leaf.` };
    const length = utf8(leaves[i]).length;
    if (length > MAX_LEAF_BYTES) {
      return { error: `Leaf ${i} is ${length} bytes long. Keep each leaf to ${MAX_LEAF_BYTES} bytes or fewer so the picture fits.` };
    }
  }
  if (!Number.isInteger(input.prove) || input.prove < 0 || input.prove >= leaves.length) {
    return { error: `Choose a leaf to prove from 0 to ${leaves.length - 1}.` };
  }
  if (input.tamper) {
    if (input.changed.length === 0) return { error: 'The changed leaf is empty. Type what the verifier is handed instead of the real leaf.' };
    if (utf8(input.changed).length > MAX_LEAF_BYTES) {
      return { error: `The changed leaf is too long. Keep it to ${MAX_LEAF_BYTES} bytes or fewer.` };
    }
  }

  const tree = buildTree(leaves.map(utf8));
  const { nodes, root } = tree;
  const prove = input.prove;
  const proof = auditPath(tree, prove);
  const path = [prove];
  while (nodes[path[path.length - 1]].parent !== undefined) path.push(nodes[path[path.length - 1]].parent!);

  const handed = input.tamper ? input.changed : leaves[prove];
  const tampered = handed !== leaves[prove];
  const climbed = climb(utf8(handed), proof);
  const accepted = toHex(climbed[climbed.length - 1]) === toHex(root.hash);

  const steps: MerkleStep[] = [];
  let built = 0;
  let gathered = 0;
  let checked = 0;
  const add = (kind: MerkleStepKind, line: number, note: string, node?: number) =>
    steps.push({ kind, line, note, node, built, gathered, checked });

  for (const node of nodes) {
    built++;
    if (node.level === 0) {
      add('leaf', 0, `Leaf ${node.lo} is ${quote(leaves[node.lo])}. SHA-256 of a 00 byte followed by its bytes is ${ell(node.hash)}`, node.id);
    } else {
      const [left, right] = [nodes[node.left!], nodes[node.right!]];
      add(
        'pair',
        1,
        `SHA-256(01 + ${ell(left.hash)} + ${ell(right.hash)}) = ${ell(node.hash)} This one hash now stands for ${span(node)}.` +
          (right.level < left.level
            ? ` The hash of ${span(right)} had no partner on the level below, so it moved up unchanged to pair here.`
            : ''),
        node.id,
      );
    }
  }
  add(
    'root',
    2,
    `The hash at the top, ${ell(root.hash)} is the root. It is published where everyone can see it. Change any of the ${leaves.length} leaves and it changes.`,
    root.id,
  );

  add(
    'pick',
    3,
    `Now prove that leaf ${prove}, ${quote(leaves[prove])}, is in the tree to someone who holds only the root. They do not get the other ${leaves.length - 1} leaves.`,
    prove,
  );
  proof.forEach((item, i) => {
    gathered++;
    const sibling = nodes[item.node];
    add(
      'sibling',
      3,
      `Level ${i + 1} of the proof: the hash on the ${item.side} of the path, ${ell(item.hash)} It stands for ${span(sibling)}, which the verifier never sees.`,
      item.node,
    );
  });

  checked++;
  add(
    'check-leaf',
    4,
    tampered
      ? `The verifier is handed ${quote(handed)} in place of the real leaf. It hashes what it was given: ${ell(climbed[0])} The real leaf hash is ${ell(nodes[prove].hash)}`
      : `The verifier is handed the leaf ${quote(handed)} and the ${proof.length} proof ${proof.length === 1 ? 'hash' : 'hashes'}. It hashes the leaf itself: ${ell(climbed[0])}`,
    path[0],
  );
  proof.forEach((item, i) => {
    checked++;
    const order = item.side === 'left' ? `${ell(item.hash)} + ${ell(climbed[i])}` : `${ell(climbed[i])} + ${ell(item.hash)}`;
    const same = toHex(climbed[i + 1]) === toHex(nodes[path[i + 1]].hash);
    add(
      'check-pair',
      5,
      `The sibling goes on the ${item.side}: SHA-256(01 + ${order}) = ${ell(climbed[i + 1])}` +
        (same ? ' The same as the tree has here.' : ` The tree has ${ell(nodes[path[i + 1]].hash)} here, so the change is carried upward.`),
      path[i + 1],
    );
  });
  add(
    'compare',
    6,
    accepted
      ? `The verifier arrives at ${ell(climbed[climbed.length - 1])} which equals the published root. The leaf is in the tree, proved with ${proof.length} hashes instead of ${leaves.length} leaves.`
      : `The verifier arrives at ${ell(climbed[climbed.length - 1])} but the published root is ${ell(root.hash)} They differ, so the leaf it was handed is not the one in the tree. Rejected.`,
    root.id,
  );

  return { run: { leaves, tree, prove, path, proof, handed, tampered, climbed, accepted, steps } };
}
