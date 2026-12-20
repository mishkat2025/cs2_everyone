// The length extension attack page: the server's input cut into blocks with
// SHA-256's padding, the state after each block (the last one is the tag), and
// the attacker loading that tag back in as a state and hashing one more block.
// A switch turns the server over to HMAC and the same trick fails.

import { useMemo, useState } from 'react';
import { CodeCard } from '../../components/CodeCard';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  NumberField,
  PageHeader,
  PresetButton,
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { utf8 } from '../../lib/hash';
import { Tag } from '../../structures/parts';
import {
  MAX_EXTRA_BYTES,
  MAX_MESSAGE_BYTES,
  MAX_SECRET_BYTES,
  extensionPseudocode,
  extensionPseudocodeHmac,
  runExtension,
  type Block,
  type ByteKind,
  type ExtensionStep,
  type ExtensionStepKind,
  type Mode,
} from './lengthExtension';
import { extensionSources, fixSources } from './lengthExtensionCode';
import { Board, ByteGrid, Caption, Examples, Flow, Lane, Prose, Verdict, WordRow, type CellTone } from './parts';
import { bytesToWords } from './sha';
import { extensionTrace } from './trace';

interface Preset {
  label: string;
  mode: Mode;
  secret: string;
  message: string;
  extra: string;
  /** Leave out to guess the secret's real length. */
  guess?: number;
}

const PRESETS: Preset[] = [
  { label: 'Forge a request', mode: 'plain', secret: 'k3y-0042-example', message: 'user=alice&role=reader', extra: '&role=admin' },
  { label: 'Same attack against HMAC', mode: 'hmac', secret: 'k3y-0042-example', message: 'user=alice&role=reader', extra: '&role=admin' },
  { label: 'Wrong guess of the secret length', mode: 'plain', secret: 'k3y-0042-example', message: 'user=alice&role=reader', extra: '&role=admin', guess: 12 },
  { label: 'Input of two blocks', mode: 'plain', secret: 'another-made-up-secret', message: 'file=report-2026.pdf&owner=bob&expires=never', extra: '&owner=eve' },
];

// Written out in full so Tailwind can see the class names.
const kindTone: Record<ByteKind, CellTone> = {
  secret: 'key',
  keypad: 'key',
  message: 'plain',
  pad: 'violet',
  inner: 'cipher',
  extra: 'attack',
  pad2: 'cyan',
};

const NO_STEPS: ExtensionStep[] = [];

export function LengthExtensionPage() {
  const [mode, setMode] = useState<Mode>('plain');
  const [secret, setSecret] = useState(PRESETS[0].secret);
  const [message, setMessage] = useState(PRESETS[0].message);
  const [extra, setExtra] = useState(PRESETS[0].extra);
  const [guessText, setGuessText] = useState(String(utf8(PRESETS[0].secret).length));
  const guess = Number(guessText);

  const result = useMemo(
    () => (guessText.trim() === '' ? { error: "Type the attacker's guess of the secret length." } : runExtension({ mode, secret, message, extra, guess })),
    [mode, secret, message, extra, guess, guessText],
  );
  const run = result.run;
  const steps = run?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (run ? extensionTrace(run) : undefined), [run]);

  const at = player.step;
  const current = at > 0 ? steps[at - 1] : undefined;
  const reached = (kind: ExtensionStepKind) => steps.slice(0, at).some((step) => step.kind === kind);
  const blocksDone = steps.slice(0, at).filter((step) => step.kind === 'block').length;
  const shown = (kind: ExtensionStepKind, tone: CellTone): CellTone => (!reached(kind) ? 'empty' : current?.kind === kind ? 'current' : tone);

  const applyPreset = (preset: Preset) => {
    setMode(preset.mode);
    setSecret(preset.secret);
    setMessage(preset.message);
    setExtra(preset.extra);
    setGuessText(String(preset.guess ?? utf8(preset.secret).length));
  };

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Breaking ciphers']}
        title="Length extension attack"
        summary="Why SHA-256(secret + message) is a bad tag: from the tag alone, an attacker can carry on the hash and make a valid tag for the message with extra text on the end."
        stats={[
          { label: 'Affects', value: 'SHA-256, SHA-1, MD5' },
          { label: 'Needs', value: 'tag + secret length' },
          { label: 'Not affected', value: 'HMAC, SHA-3' },
          { label: 'Block size', value: '64 bytes' },
        ]}
        simplified="The hashes are real SHA-256 and HMAC-SHA-256 at full size. The server here counts how many tag bytes differ so you can see them; real code compares tags in constant time, so the time taken gives nothing away."
      />

      <Card title="The server, the message and the attacker">
        <div className="flex flex-col gap-4">
          <div>
            <p className="m-0 mb-1.5 text-sm font-medium text-ink">How the pretend server at api.example.com makes tags</p>
            <Segmented
              label="How the server makes tags"
              current={mode}
              onChange={setMode}
              options={[
                { id: 'plain', label: 'SHA-256(secret + message)' },
                { id: 'hmac', label: 'HMAC, the fix' },
              ]}
            />
          </div>
          <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2 2xl:grid-cols-4">
            <TextField label="Server's secret" tone="key" value={secret} onChange={setSecret} help={`Never sent. Up to ${MAX_SECRET_BYTES} bytes.`} />
            <TextField label="Message" tone="plain" value={message} onChange={setMessage} help={`Sent in the open with its tag. Up to ${MAX_MESSAGE_BYTES} bytes.`} />
            <TextField label="Attacker's extra text" value={extra} onChange={setExtra} help={`Added to the end. Up to ${MAX_EXTRA_BYTES} bytes.`} />
            <NumberField
              label="Attacker's guess of the secret length"
              value={guessText}
              onChange={setGuessText}
              tone="key"
              help={`The real length is ${utf8(secret).length} bytes.`}
            />
          </div>
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton key={preset.label} onClick={() => applyPreset(preset)}>
              {preset.label}
            </PresetButton>
          ))}
        </Examples>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-key">Secret, or bytes made from it</Swatch>
            <Swatch className="bg-plain">Message</Swatch>
            <Swatch className="bg-violet">Padding SHA-256 adds</Swatch>
            <Swatch className="bg-danger">Attacker's bytes, or a mismatch</Swatch>
            <Swatch className="bg-cyan">Fresh padding</Swatch>
            <Swatch className="bg-cipher">Tag</Swatch>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-done">Tags match</Swatch>
          </Legend>
        }
      >
        {!run ? (
          <Prose>Fix the inputs above and the blocks appear here.</Prose>
        ) : (
          <div role="region" aria-label="Length extension attack, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout
              code={
                <CodePanel
                  sources={extensionSources}
                  pseudocode={run.mode === 'plain' ? extensionPseudocode : extensionPseudocodeHmac}
                  line={current?.line ?? -1}
                />
              }
            >
              <Board className="grid gap-3 xl:grid-cols-2 2xl:grid-cols-1 min-[1800px]:grid-cols-2">
                <Lane
                  title={run.mode === 'plain' ? '1. The server hashes secret + message' : "1. The end of the server's HMAC: the outer hash"}
                  hint={`${run.blocks.length} ${run.blocks.length === 1 ? 'block' : 'blocks'} of 64 bytes`}
                >
                  <Caption>SHA-256's fixed starting state</Caption>
                  <WordRow words={run.states[0]} tone="idle" label="The eight starting words of SHA-256" />
                  {run.blocks.map((block, i) => (
                    <BlockAndState
                      key={i}
                      index={i}
                      block={block}
                      state={run.states[i + 1]}
                      last={i === run.blocks.length - 1}
                      padShown={reached('pad')}
                      kindsShown={reached('secret')}
                      done={blocksDone > i}
                      current={current?.kind === 'block' && current.block === i}
                    />
                  ))}
                </Lane>

                <div className="flex min-w-0 flex-col gap-3">
                  <Lane title="2. The attacker carries on" badge={reached('state') ? <Tag>no secret needed</Tag> : undefined}>
                    <Caption>The tag read back as a state</Caption>
                    <WordRow words={bytesToWords(run.tag)} tone={shown('state', 'cipher')} label="The tag read back as eight words" />
                    <Caption>One more block: the extra text, then fresh padding</Caption>
                    <ByteGrid
                      chars
                      bytes={run.tail.bytes}
                      tone={(i) => (!reached('resume') ? 'empty' : kindTone[run.tail.kinds[i]])}
                      label="The block the attacker mixes in: extra text and fresh padding"
                    />
                    <Flow active={current?.kind === 'resume' || current?.kind === 'forged-tag'}>mixed in, starting from the tag's state</Flow>
                    <WordRow words={bytesToWords(run.forgedTag)} tone={shown('forged-tag', 'attack')} label="The forged tag" />
                  </Lane>

                  <Lane title="3. What the attacker sends" hint={`${run.forged.length} bytes`}>
                    <Caption>Message, then the padding the attacker worked out, then the extra text</Caption>
                    <ByteGrid
                      chars
                      bytes={run.forged}
                      tone={(i) => {
                        const kind = run.forgedKinds[i];
                        if (kind === 'message') return 'plain';
                        if (kind === 'pad') return reached('guess-pad') ? (current?.kind === 'guess-pad' ? 'current' : 'violet') : 'empty';
                        return reached('forge') ? (current?.kind === 'forge' ? 'current' : 'attack') : 'empty';
                      }}
                      label={`The forged message, ${run.forged.length} bytes`}
                    />
                  </Lane>

                  <Lane
                    title="4. The server checks"
                    badge={reached('check') ? <Tag>{run.accepted ? 'accepted' : 'rejected'}</Tag> : undefined}
                  >
                    <Caption>{run.mode === 'plain' ? 'SHA-256(secret + forged message)' : 'HMAC of the forged message'}</Caption>
                    <ByteGrid
                      bytes={run.serverTag}
                      tone={(i) => (!reached('check') ? 'empty' : run.matches[i] ? 'done' : 'danger')}
                      label="The tag the server works out, byte by byte against the forged tag"
                    />
                    {reached('check') && (
                      <Verdict good={!run.accepted}>
                        {run.accepted
                          ? 'The forged tag is valid. The server accepts a message its owner never sent.'
                          : `The tags differ in ${run.matches.filter((same) => !same).length} of 32 bytes. The forgery is rejected.`}
                      </Verdict>
                    )}
                  </Lane>
                </div>
              </Board>

              <StepNote>
                {current
                  ? current.note
                  : 'A server tags messages with a secret it never shares. Press play, or step forward, to watch an attacker make a valid tag without it.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Secret bytes" value={run.secretLength} />
                <Counter label="Guessed length" value={run.guess} />
                <Counter label="Blocks before the tag" value={run.blocks.length} />
                <Counter label="Forged message bytes" value={run.forged.length} />
              </CounterRow>
            </SimLayout>
          </div>
        )}
      </Card>

      <CodeCard sources={fixSources} subtitle="The weak tag and the fix. Only the line that makes the tag changes." />

      <HowItWorks
        steps={[
          'SHA-256 pads its input and works through it 64 bytes at a time, mixing each block into eight state words.',
          'When the last block is done, the hash is simply those eight words written out. Nothing hides where the hashing stopped.',
          'So a tag made as SHA-256(secret + message) is also a saved state. Anyone who sees it can load it and keep hashing.',
          'The attacker needs the padding the server added, which depends only on the length. Secrets have a fixed length, and trying 1 to 64 is cheap.',
          'The forged message is message + padding + extra. Its tag comes from hashing one more block from the saved state, and the server agrees with it.',
          'HMAC defeats this: its tag is the end of an outer hash over the key and the inner hash, so carrying on from it never touches the message. SHA-3 and SHA-512/256 do not leak their full state either.',
        ]}
      />
    </>
  );
}

/** One block of the server's input, the arrow and the state after it. */
function BlockAndState({
  index,
  block,
  state,
  last,
  padShown,
  kindsShown,
  done,
  current,
}: {
  index: number;
  block: Block;
  state: number[];
  last: boolean;
  padShown: boolean;
  kindsShown: boolean;
  done: boolean;
  current: boolean;
}) {
  return (
    <>
      <Caption>Block {index + 1}</Caption>
      <ByteGrid
        chars
        bytes={block.bytes}
        tone={(i) => {
          const kind = block.kinds[i];
          if (kind === 'pad') return padShown ? 'violet' : 'empty';
          return kindsShown ? kindTone[kind] : 'empty';
        }}
        label={`Block ${index + 1} of the server's input`}
      />
      <Flow active={current}>{last ? 'mixed in: this state is the tag' : 'mixed in'}</Flow>
      <WordRow
        words={state}
        tone={!done ? 'empty' : current ? 'current' : last ? 'cipher' : 'idle'}
        label={last ? 'The final state, which is the tag' : `The state after block ${index + 1}`}
      />
    </>
  );
}
