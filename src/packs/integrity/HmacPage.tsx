// The HMAC page: the key filled out to a block, the two XORs byte by byte,
// the inner and outer hash, and then the receiver working the tag out again
// and comparing. The visitor can change the message on the way or give the
// receiver the wrong key and watch the tags disagree.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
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
  SimLayout,
  StepNote,
  Swatch,
  TextField,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { IPAD, MAX_KEY_BYTES, MAX_MESSAGE_BYTES, OPAD, hmacPseudocode, runHmac, type HmacStep, type HmacStepKind, type Mishap } from './hmac';
import { hmacSources } from './hmacCode';
import { hmacTrace } from './trace';
import { BitRow, Board, ByteGrid, Caption, Examples, Flow, Lane, Prose, Verdict, type CellTone } from './parts';

interface Preset {
  label: string;
  key: string;
  message: string;
  mishap: Mishap;
  tampered?: string;
  otherKey?: string;
}

const PRESETS: Preset[] = [
  { label: 'A genuine message', key: 'shared-key-42', message: 'Pay Bob 10 pounds', mishap: 'none' },
  { label: 'Message changed on the way', key: 'shared-key-42', message: 'Pay Bob 10 pounds', mishap: 'tamper', tampered: 'Pay Eve 90 pounds' },
  { label: 'Receiver holds the wrong key', key: 'shared-key-42', message: 'Pay Bob 10 pounds', mishap: 'wrong-key', otherKey: 'shared-key-43' },
  { label: 'Test from RFC 4231: key Jefe', key: 'Jefe', message: 'what do ya want for nothing?', mishap: 'none' },
  { label: 'A key longer than one block', key: 'a-very-long-key-'.repeat(5), message: 'Pay Bob 10 pounds', mishap: 'none' },
];

const NO_STEPS: HmacStep[] = [];

export function HmacPage() {
  const [key, setKey] = useState(PRESETS[0].key);
  const [message, setMessage] = useState(PRESETS[0].message);
  const [mishap, setMishap] = useState<Mishap>('none');
  const [tampered, setTampered] = useState('Pay Eve 90 pounds');
  const [otherKey, setOtherKey] = useState('shared-key-43');

  const result = useMemo(() => runHmac({ key, message, mishap, tampered, otherKey }), [key, message, mishap, tampered, otherKey]);
  const run = result.run;
  const steps = run?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (run ? hmacTrace(run) : undefined), [run]);

  const at = player.step;
  const current = at > 0 ? steps[at - 1] : undefined;
  /** Has the step of this kind been played? */
  const reached = (kind: HmacStepKind) => steps.slice(0, at).some((step) => step.kind === kind);
  /** How many of the four rows of an XOR have been worked out. */
  const rowsDone = (kind: 'ipad' | 'opad') => steps.slice(0, at).filter((step) => step.kind === kind).length;
  /** The colour of something that appears in one step: yellow while that step is the current one. */
  const shown = (kind: HmacStepKind, tone: CellTone): CellTone => (!reached(kind) ? 'empty' : current?.kind === kind ? 'current' : tone);
  /** The colour of one byte of an XOR result, which appears a row of 16 at a time. */
  const xorTone = (kind: 'ipad' | 'opad', tone: CellTone, index: number): CellTone => {
    const row = index >> 4;
    if (row >= rowsDone(kind)) return 'empty';
    return current?.kind === kind && current.row === row ? 'current' : tone;
  };

  const xorStep = current && (current.kind === 'ipad' || current.kind === 'opad') ? current : undefined;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Hashes and integrity']}
        title="HMAC"
        aka="keyed-hash message authentication code"
        summary="A tag made from a message and a secret key. Anyone who holds the key can check that the message is genuine and unchanged, and nobody without the key can make the tag."
        stats={[
          { label: 'Tag size', value: '256 bits' },
          { label: 'Block size', value: '64 bytes' },
          { label: 'Hashes run', value: '2' },
          { label: 'Standard', value: 'RFC 2104' },
          { label: 'Year', value: '1996' },
        ]}
        simplified="The tags are real HMAC-SHA-256. The receiver here counts how many bytes differ so you can see them; real code compares tags in constant time, so the time taken gives nothing away."
      />

      <Card title="Key, message and what goes wrong">
        <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
          <TextField
            label="Secret key"
            tone="key"
            value={key}
            onChange={setKey}
            help={`Shared by sender and receiver. Up to ${MAX_KEY_BYTES} bytes.`}
          />
          <TextField
            label="Message"
            tone="plain"
            value={message}
            onChange={setMessage}
            help={`Sent in the open with its tag. Up to ${MAX_MESSAGE_BYTES} bytes.`}
          />
        </div>
        <div className="mt-5 flex flex-wrap items-start gap-x-6 gap-y-4">
          <div>
            <p className="m-0 mb-1.5 text-sm font-medium text-ink">On the way to the receiver</p>
            <Segmented
              label="What goes wrong on the way"
              current={mishap}
              onChange={setMishap}
              options={[
                { id: 'none', label: 'Nothing goes wrong' },
                { id: 'tamper', label: 'Message is changed' },
                { id: 'wrong-key', label: 'Wrong key' },
              ]}
            />
          </div>
          {mishap === 'tamper' && (
            <TextField
              label="The message that arrives"
              value={tampered}
              onChange={setTampered}
              className="min-w-0 flex-1 basis-64"
              help="The attacker cannot make a new tag, so the old one arrives with it."
            />
          )}
          {mishap === 'wrong-key' && (
            <TextField
              label="The receiver's key"
              value={otherKey}
              onChange={setOtherKey}
              className="min-w-0 flex-1 basis-64"
              help="Even one different character gives a different tag."
            />
          )}
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setKey(preset.key);
                setMessage(preset.message);
                setMishap(preset.mishap);
                if (preset.tampered) setTampered(preset.tampered);
                if (preset.otherKey) setOtherKey(preset.otherKey);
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
            <Swatch className="bg-key">Key, or a byte that matches</Swatch>
            <Swatch className="bg-plain">Message</Swatch>
            <Swatch className="bg-violet">Inner pad and hash</Swatch>
            <Swatch className="bg-cyan">Outer pad</Swatch>
            <Swatch className="bg-cipher">Tag</Swatch>
            <Swatch className="bg-compare">Worked out in this step</Swatch>
            <Swatch className="bg-danger">Changed, or does not match</Swatch>
          </Legend>
        }
      >
        {!run ? (
          <Prose>Fix the key or the message above and the steps appear here.</Prose>
        ) : (
          <div role="region" aria-label="HMAC, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout code={<CodePanel sources={hmacSources} pseudocode={hmacPseudocode} line={current?.line ?? -1} />}>
              <Board className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-1 min-[1800px]:grid-cols-2">
                <Lane title="1. The key becomes one block" hint="64 bytes">
                  <Caption>The key as typed, {run.sender.key.length} bytes</Caption>
                  <ByteGrid
                    chars
                    bytes={run.sender.key}
                    tone={() => 'key'}
                    label={`The key, ${run.sender.key.length} bytes`}
                  />
                  <Flow active={current?.kind === 'key' || current?.kind === 'pad'}>
                    {run.sender.keyHashed ? 'SHA-256, then zeros to fill the block' : 'zeros to fill the block'}
                  </Flow>
                  <ByteGrid
                    bytes={run.sender.block}
                    tone={(i) => (i < run.sender.keyBytes ? shown('key', 'key') : shown('pad', 'zero'))}
                    label="The key filled out to a block of 64 bytes, in hex"
                  />
                </Lane>

                <Lane title="2. Inner hash" hint="block XOR 36, then the message">
                  <ByteGrid
                    bytes={run.sender.innerPad}
                    tone={(i) => xorTone('ipad', 'violet', i)}
                    label="The inner pad: every byte of the block XOR 36"
                  />
                  <Caption>followed by the message</Caption>
                  <ByteGrid
                    chars
                    bytes={run.sender.message}
                    tone={() => shown('inner-input', 'plain')}
                    label={`The message, ${run.sender.message.length} bytes`}
                  />
                  <Flow active={current?.kind === 'inner-hash'}>SHA-256 gives the inner hash</Flow>
                  <ByteGrid bytes={run.sender.innerHash} tone={() => shown('inner-hash', 'violet')} label="The inner hash, 32 bytes" />
                </Lane>

                <Lane title="3. Outer hash" hint="block XOR 5c, then the inner hash">
                  <ByteGrid
                    bytes={run.sender.outerPad}
                    tone={(i) => xorTone('opad', 'cyan', i)}
                    label="The outer pad: every byte of the block XOR 5c"
                  />
                  <Caption>followed by the inner hash</Caption>
                  <ByteGrid bytes={run.sender.innerHash} tone={() => shown('outer-input', 'violet')} label="The inner hash again, 32 bytes" />
                  <Flow active={current?.kind === 'tag'}>SHA-256 gives the tag</Flow>
                  <ByteGrid bytes={run.sender.tag} tone={() => shown('tag', 'cipher')} label="The tag, 32 bytes" />
                </Lane>

                <Lane
                  title="4. The receiver checks"
                  badge={reached('compare') ? <Tag>{run.valid ? 'accepted' : 'rejected'}</Tag> : undefined}
                >
                  <Caption>The message that arrives</Caption>
                  <ByteGrid
                    chars
                    bytes={run.receiver.message}
                    tone={(i) => {
                      if (!reached('send')) return 'empty';
                      return run.receiver.message[i] === run.sender.message[i] ? 'plain' : 'danger';
                    }}
                    label={`The message that arrives: ${run.receivedText}`}
                  />
                  {run.keysDiffer && (
                    <>
                      <Caption>The receiver's key</Caption>
                      <ByteGrid
                        chars
                        bytes={run.receiver.key}
                        tone={(i) => (run.receiver.key[i] === run.sender.key[i] ? 'key' : 'danger')}
                        label="The receiver's key, which is not the sender's"
                      />
                    </>
                  )}
                  <Caption>The tag that arrives with it</Caption>
                  <ByteGrid bytes={run.sender.tag} tone={() => shown('send', 'cipher')} label="The tag that arrives" />
                  <Flow active={current?.kind === 'recompute'}>the receiver runs steps 1 to 3 itself</Flow>
                  <ByteGrid
                    bytes={run.receiver.tag}
                    tone={(i) => {
                      if (!reached('recompute')) return 'empty';
                      if (!reached('compare')) return 'current';
                      return run.matches[i] ? 'done' : 'danger';
                    }}
                    label="The tag the receiver works out"
                  />
                  {reached('compare') && (
                    <Verdict good={run.valid}>
                      {run.valid
                        ? 'The tags are equal. The message is accepted.'
                        : `The tags differ in ${run.matches.filter((same) => !same).length} of 32 bytes. The message is rejected.`}
                    </Verdict>
                  )}
                </Lane>
              </Board>

              <StepNote>
                {current
                  ? current.note
                  : 'The sender holds a key and a message. Press play, or step forward, to watch the key turn into a tag that only a key holder can make.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-1 min-[1800px]:grid-cols-2">
                <Panel title="One byte under the XOR" hint="a bit flips where the pad has a 1">
                  {xorStep ? (
                    <XorWorking
                      index={(xorStep.row ?? 0) * 16}
                      block={run.sender.block}
                      pad={xorStep.kind === 'ipad' ? IPAD : OPAD}
                      resultTone={xorStep.kind === 'ipad' ? 'violet' : 'cyan'}
                    />
                  ) : (
                    <p className="m-0 text-sm text-ink-2">
                      During the XOR steps, the first byte of the row being worked on is written out here bit by bit.
                    </p>
                  )}
                </Panel>
                <Panel title="Sizes">
                  <CounterRow>
                    <Counter label="Key bytes" value={run.sender.key.length} />
                    <Counter label="Message bytes" value={run.sender.message.length} />
                    <Counter label="Inner hash input" value={64 + run.sender.message.length} />
                    <Counter label="Outer hash input" value={96} />
                  </CounterRow>
                </Panel>
              </div>
            </SimLayout>
          </div>
        )}
      </Card>

      <Card title="Why two hashes and not one">
        <div className="flex flex-col gap-3">
          <Prose>
            The simpler idea is to hash the key and the message together once: SHA-256(key + message). It looks safe, but SHA-256
            works through its input a block at a time, and the hash it hands back is the whole of its working state. An attacker
            can load that state back in, carry on hashing, and get a valid tag for the message with extra bytes on the end,
            without the key.
          </Prose>
          <Prose>
            HMAC closes that door. The tag comes out of the outer hash, whose input is always the outer pad and the 32-byte inner
            hash, so there is nothing useful to carry on from. The{' '}
            <a href="#length-extension" className="font-medium text-accent-ink underline underline-offset-2">
              length extension attack
            </a>{' '}
            page shows the trick working against the simple tag and failing against HMAC.
          </Prose>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'Sender and receiver share a secret key. The sender wants the receiver to be sure of two things: the message came from a key holder, and nobody changed it on the way.',
          'The key is filled out with zero bytes to one block of 64 bytes, the size SHA-256 works on. A key longer than a block is hashed first to make it fit.',
          'Every byte of the block is XORed with 36 to make the inner pad. SHA-256 hashes the inner pad followed by the message. This is the inner hash.',
          'Every byte of the block is XORed with 5c to make the outer pad. SHA-256 hashes the outer pad followed by the inner hash. The result is the tag, sent along with the message.',
          'The receiver runs the same steps on the message that arrived and compares its own tag with the one that came with it.',
          'Change one byte of the message, or one byte of the key, and about half the bits of the tag change. Without the key, an attacker cannot work out the tag for a changed message.',
          'HMAC proves the message is genuine but does not hide it: the message travels in the open. To keep it secret as well, it has to be encrypted too.',
        ]}
      />
    </>
  );
}

/** One byte of the block, the pad byte and the result, as three rows of bits. */
function XorWorking({ index, block, pad, resultTone }: { index: number; block: Uint8Array; pad: number; resultTone: CellTone }) {
  const value = block[index];
  return (
    <div className="scroll-thin flex flex-col gap-1 overflow-x-auto">
      <BitRow label={`Block byte ${index}`} value={value} tone={value === 0 ? 'zero' : 'key'} />
      <BitRow label="Pad byte" value={pad} tone="idle" />
      <div className="border-t border-line-strong pt-1">
        <BitRow label="XOR" value={value ^ pad} tone={resultTone} />
      </div>
    </div>
  );
}
