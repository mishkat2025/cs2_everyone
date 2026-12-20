// The Merkle tree page: the tree of hashes built bottom up, then a proof that
// one leaf is in the tree made of only the sibling hashes on its path, and a
// verifier who holds nothing but the root checking that proof. Handing the
// verifier a changed leaf shows the change carried all the way to the root.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Button,
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  Panel,
  PresetButton,
  Segmented,
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { toHex, utf8 } from '../../lib/hash';
import { Tag } from '../../structures/parts';
import {
  MAX_LEAF_BYTES,
  MAX_LEAVES,
  MIN_LEAVES,
  buildTree,
  merklePseudocode,
  runMerkle,
  shortHash,
  type MerkleStep,
  type MerkleStepKind,
} from './merkle';
import { merkleSources } from './merkleCode';
import { MerkleTreePicture, type NodeLook } from './MerkleTreePicture';
import { Board, Examples, Prose, Verdict } from './parts';
import { merkleTrace } from './trace';

const PAYMENTS = [
  'Amy pays Bob 5',
  'Bob pays Cal 2',
  'Cal pays Dee 9',
  'Dee pays Eve 4',
  'Eve pays Fay 7',
  'Fay pays Gus 3',
  'Gus pays Hal 8',
  'Hal pays Amy 1',
];

interface Preset {
  label: string;
  leaves: string[];
  prove: number;
  tamper: boolean;
  changed: string;
}

const PRESETS: Preset[] = [
  { label: 'Six payments, prove one', leaves: PAYMENTS.slice(0, 6), prove: 2, tamper: false, changed: 'Cal pays Dee 90' },
  { label: 'Eight leaves: a full tree', leaves: PAYMENTS, prove: 5, tamper: false, changed: 'Fay pays Gus 30' },
  { label: 'Five leaves: one hash moves up alone', leaves: PAYMENTS.slice(0, 5), prove: 4, tamper: false, changed: 'Eve pays Fay 70' },
  { label: 'Hand the verifier a changed leaf', leaves: PAYMENTS.slice(0, 6), prove: 2, tamper: true, changed: 'Cal pays Dee 90' },
  { label: 'Four files in a folder', leaves: ['README.md', 'main.ts', 'logo.svg', 'notes.txt'], prove: 1, tamper: false, changed: 'main.js' },
];

const NO_STEPS: MerkleStep[] = [];

/** The leaf with its last character changed, for the tamper card when the visitor has not typed a change. */
const alter = (leaf: string) => leaf.slice(0, -1) + (leaf.endsWith('0') ? '1' : '0');
const BUILD: MerkleStepKind[] = ['leaf', 'pair', 'root'];
const PROOF: MerkleStepKind[] = ['pick', 'sibling'];

export function MerklePage() {
  const [leaves, setLeaves] = useState<string[]>(PRESETS[0].leaves);
  const [prove, setProve] = useState(PRESETS[0].prove);
  const [tamper, setTamper] = useState(PRESETS[0].tamper);
  const [changed, setChanged] = useState(PRESETS[0].changed);

  const result = useMemo(() => runMerkle({ leaves, prove, tamper, changed }), [leaves, prove, tamper, changed]);
  const run = result.run;
  const steps = run?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (run ? merkleTrace(run) : undefined), [run]);

  const at = player.step;
  const current = at > 0 ? steps[at - 1] : undefined;
  const built = current?.built ?? 0;
  const gathered = current?.gathered ?? 0;
  const checked = current?.checked ?? 0;
  const phase = !current || BUILD.includes(current.kind) ? 'build' : PROOF.includes(current.kind) ? 'proof' : 'verify';

  const setLeaf = (index: number, text: string) => setLeaves((old) => old.map((leaf, i) => (i === index ? text : leaf)));
  const addLeaf = () => setLeaves((old) => [...old, PAYMENTS[old.length] ?? `Leaf ${old.length}`]);
  const removeLeaf = () => {
    setProve((p) => Math.min(p, leaves.length - 2));
    setLeaves((old) => old.slice(0, -1));
  };

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Hashes and integrity']}
        title="Merkle tree"
        aka="hash tree"
        summary="A tree of hashes over a list of items. One short root hash stands for the whole list, and any single item can be proved to be in it with only a handful of hashes."
        stats={[
          { label: 'Proof size', value: 'log2 n hashes' },
          { label: 'Hash', value: 'SHA-256' },
          { label: 'Rules', value: 'RFC 6962' },
          { label: 'Invented', value: '1979' },
        ]}
      />

      <Card title="Leaves and the proof">
        <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
          {leaves.map((leaf, i) => (
            <TextField key={i} label={`Leaf ${i}`} tone="plain" value={leaf} onChange={(text) => setLeaf(i, text)} />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={addLeaf} disabled={leaves.length >= MAX_LEAVES}>
            Add a leaf
          </Button>
          <Button onClick={removeLeaf} disabled={leaves.length <= MIN_LEAVES}>
            Remove the last leaf
          </Button>
          <span className="self-center text-sm text-muted">
            {MIN_LEAVES} to {MAX_LEAVES} leaves, each up to {MAX_LEAF_BYTES} bytes.
          </span>
        </div>
        <div className="mt-5 flex flex-wrap items-start gap-x-6 gap-y-4">
          <SelectField
            label="Leaf to prove"
            value={String(prove)}
            onChange={(value) => setProve(Number(value))}
            options={leaves.map((leaf, i) => ({ id: String(i), label: `Leaf ${i}: ${leaf}` }))}
          />
          <div>
            <p className="m-0 mb-1.5 text-sm font-medium text-ink">What the verifier is handed</p>
            <Segmented
              label="What the verifier is handed"
              current={tamper ? 'changed' : 'real'}
              onChange={(id) => setTamper(id === 'changed')}
              options={[
                { id: 'real', label: 'The real leaf' },
                { id: 'changed', label: 'A changed leaf' },
              ]}
            />
          </div>
          {tamper && (
            <TextField
              label="The changed leaf"
              value={changed}
              onChange={setChanged}
              className="min-w-0 flex-1 basis-64"
              help="Handed over with the real proof hashes. Even one changed character should be caught."
            />
          )}
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setLeaves(preset.leaves);
                setProve(preset.prove);
                setTamper(preset.tamper);
                setChanged(preset.changed);
              }}
            >
              {preset.label}
            </PresetButton>
          ))}
        </Examples>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Leaf data</Swatch>
            <Swatch className="bg-compare">Worked out in this step</Swatch>
            <Swatch className="bg-cipher">Published root</Swatch>
            <Swatch className="bg-cyan">Hash in the proof</Swatch>
            <Swatch className="bg-violet">Path to the root</Swatch>
            <Swatch className="bg-done">Verifier agrees</Swatch>
            <Swatch className="bg-danger">Verifier differs</Swatch>
          </Legend>
        }
      >
        {!run ? (
          <Prose>Fix the leaves above and the tree appears here.</Prose>
        ) : (
          <div role="region" aria-label="Merkle tree, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={merkleSources} pseudocode={merklePseudocode} line={current?.line ?? -1} />}>
              <Board>
                <MerkleTreePicture
                  tree={run.tree}
                  leaves={run.leaves.map((leaf, i) => (i === run.prove && phase === 'verify' ? run.handed : leaf))}
                  label={`A Merkle tree over ${run.leaves.length} leaves. ${current ? current.note : ''}`}
                  look={(id): NodeLook => {
                    const node = run.tree.nodes[id];
                    const isRoot = id === run.tree.root.id;
                    const pathIndex = run.path.indexOf(id);
                    const proofIndex = run.proof.findIndex((item) => item.node === id);
                    if (id >= built) return { tone: 'empty' };
                    if (phase === 'build') {
                      if (isRoot && current?.kind === 'root') return { tone: 'root', label: 'root', ring: true };
                      return { tone: current?.node === id ? 'current' : 'idle' };
                    }
                    const look: NodeLook = { tone: 'idle', path: pathIndex >= 0, faded: pathIndex < 0 && proofIndex < 0 };
                    if (proofIndex >= 0 && proofIndex < gathered) {
                      look.tone = 'proof';
                      look.label = `proof ${proofIndex + 1}`;
                    }
                    if (isRoot) {
                      look.tone = 'root';
                      look.label = 'root';
                    }
                    if (phase === 'proof' && current?.node === id) look.tone = 'current';
                    if (phase === 'verify' && pathIndex >= 0 && pathIndex < checked) {
                      const mine = run.climbed[pathIndex];
                      look.hash = mine;
                      look.tone = toHex(mine) === toHex(node.hash) ? 'agree' : 'differ';
                      look.label = isRoot ? 'verifier gets' : undefined;
                      look.ring = current?.node === id && current.kind !== 'compare';
                    }
                    if (phase === 'verify' && isRoot && current?.kind === 'compare') look.ring = true;
                    return look;
                  }}
                  leafLook={(i) => {
                    if (phase === 'build') return { tone: 'leaf' };
                    if (i !== run.prove) return { tone: 'leaf', faded: true };
                    if (phase === 'verify' && run.tampered) return { tone: 'changed', tag: 'changed' };
                    return { tone: 'chosen', tag: 'to prove' };
                  }}
                />
              </Board>

              <StepNote>
                {current
                  ? current.note
                  : `Here are ${run.leaves.length} leaves. Press play, or step forward, to hash them and build the tree from the bottom up.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title="The proof" hint="sent with the leaf">
                  {gathered === 0 ? (
                    <p className="m-0 text-sm text-ink-2">
                      Once the tree is built, the sibling hashes on the path from the chosen leaf to the root are collected here.
                    </p>
                  ) : (
                    <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
                      {run.proof.slice(0, gathered).map((item, i) => (
                        <li key={item.node} className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
                          <span className="w-16">Level {i + 1}</span>
                          <span className="rounded-sm border border-cyan bg-cyan-soft px-2 py-0.5 font-mono text-sm text-ink">
                            {shortHash(item.hash)}
                          </span>
                          <Tag>{item.side}</Tag>
                        </li>
                      ))}
                    </ol>
                  )}
                </Panel>
                <Panel title="Sizes">
                  <CounterRow>
                    <Counter label="Leaves" value={run.leaves.length} />
                    <Counter label="Levels of pairs" value={run.tree.height} />
                    <Counter label="Hashes in the proof" value={run.proof.length} />
                    <Counter label="Hashes the verifier works out" value={checked} />
                  </CounterRow>
                </Panel>
              </div>

              {current?.kind === 'compare' && (
                <Verdict good={run.accepted}>
                  {run.accepted
                    ? `Accepted: the verifier arrived at the published root ${shortHash(run.tree.root.hash)}.`
                    : `Rejected: the verifier arrived at ${shortHash(run.climbed[run.climbed.length - 1])}, not the published root ${shortHash(run.tree.root.hash)}.`}
                </Verdict>
              )}
            </SimLayout>
          </div>
        )}
      </Card>

      {run && <TamperCard leaves={run.leaves} index={run.prove} changed={tamper ? changed : alter(run.leaves[run.prove])} />}

      <Card title="Where Merkle trees are used">
        <div className="grid gap-5 lg:grid-cols-3">
          <div>
            <h3 className="m-0 mb-1.5 text-base font-semibold text-ink">Git</h3>
            <Prose>
              Every file, folder and commit is named by its hash, and a folder's hash covers the hashes of what is inside it. One
              commit hash therefore pins down every byte of the project at that moment.
            </Prose>
          </div>
          <div>
            <h3 className="m-0 mb-1.5 text-base font-semibold text-ink">Bitcoin</h3>
            <Prose>
              Each block header holds the Merkle root of the block's transactions. A phone wallet can check that a payment is in a
              block with a short proof, without downloading the whole block.
            </Prose>
          </div>
          <div>
            <h3 className="m-0 mb-1.5 text-base font-semibold text-ink">Certificate transparency</h3>
            <Prose>
              Public logs list every certificate issued for websites, in a Merkle tree built with exactly the rules on this page (RFC
              6962). A browser can ask for a proof that a certificate is in the log.
            </Prose>
          </div>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'Each leaf is hashed on its own. A 00 byte goes in front, so a leaf hash can never be mistaken for a pair hash.',
          'Neighbouring hashes are joined in pairs and hashed again, with a 01 byte in front. A hash left without a partner moves up a level unchanged.',
          'Pairing repeats level by level until one hash is left: the root. Publishing the root fixes every leaf, because changing any leaf changes every hash above it.',
          'To prove one leaf is in the tree, send the leaf and the sibling hash at each level of its path. For n leaves that is about log2 n hashes: 3 for 8 leaves, 20 for a million.',
          'The verifier hashes the leaf, joins it with each sibling in turn on the side given, and compares the result with the root it already trusts.',
          'To pass with a changed leaf, an attacker would need a different input with the same SHA-256 hash somewhere on the path. Nobody knows how to find one.',
        ]}
      />
    </>
  );
}

/** The tree before and after one leaf is changed: every hash on the way up changes, and nothing else does. */
function TamperCard({ leaves, index, changed }: { leaves: string[]; index: number; changed: string }) {
  const error =
    changed.length === 0 || utf8(changed).length > MAX_LEAF_BYTES
      ? `Type a changed leaf of 1 to ${MAX_LEAF_BYTES} bytes to see what it does to the tree.`
      : undefined;
  const before = useMemo(() => buildTree(leaves.map(utf8)), [leaves]);
  const after = useMemo(
    () => buildTree(leaves.map((leaf, i) => utf8(i === index ? changed : leaf))),
    [leaves, index, changed],
  );
  const same = (id: number) => toHex(before.nodes[id].hash) === toHex(after.nodes[id].hash);
  const differ = after.nodes.filter((node) => !same(node.id)).length;

  return (
    <Card
      title="Change one leaf, change the root"
      subtitle={`Leaf ${index} becomes "${changed}"`}
      action={
        <Legend>
          <Swatch className="border border-line-strong bg-raised">Hash unchanged</Swatch>
          <Swatch className="bg-danger">Changed by the new leaf</Swatch>
        </Legend>
      }
    >
      {error ? (
        <ErrorNote>{error}</ErrorNote>
      ) : (
        <div className="flex flex-col gap-4">
          <Board>
            <MerkleTreePicture
              tree={after}
              leaves={leaves.map((leaf, i) => (i === index ? changed : leaf))}
              label={`The tree with leaf ${index} changed. ${differ} hashes change, all on the path to the root.`}
              look={(id) => ({
                tone: same(id) ? 'idle' : 'changed',
                label: id === after.root.id ? 'new root' : undefined,
              })}
              leafLook={(i) => (i === index ? { tone: 'changed', tag: 'changed' } : { tone: 'leaf' })}
            />
          </Board>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-2">
            <span>
              Old root <span className="font-mono text-ink">{shortHash(before.root.hash)}</span>
            </span>
            <span>
              New root <span className="font-mono text-ink">{shortHash(after.root.hash)}</span>
            </span>
            <span>
              {differ} of {after.nodes.length} hashes changed
            </span>
          </div>
          <Prose>
            Only the hashes on the path from the changed leaf to the root change, marked in pink-red. That is why a proof needs only
            the hashes beside that path: everything else in the tree stays exactly as it was.
          </Prose>
        </div>
      )}
    </Card>
  );
}
