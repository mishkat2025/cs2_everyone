// The page for one classical cipher. From top to bottom: the message and key,
// the steps with the output they build, the code, and how it works. Ciphers
// that can be attacked also get a "Break it" tab.

import { useMemo, useState } from 'react';
import { cipherCode } from '../ciphers/code';
import { AttackPanel } from './AttackPanel';
import { CodeCard } from './CodeCard';
import { CopyIcon, SwapIcon } from './Icons';
import { KeyInputs } from './KeyInputs';
import { PlayerControls } from './PlayerControls';
import { StepLog } from './StepLog';
import { GridView } from './views/GridView';
import { PermutationView } from './views/PermutationView';
import { PlayfairView } from './views/PlayfairView';
import { StripView } from './views/StripView';
import {
  Button,
  Card,
  ErrorNote,
  Field,
  HowItWorks,
  Label,
  Legend,
  LegendDot,
  PageHeader,
  PresetButton,
  Segmented,
  Swatch,
  Tabs,
  cx,
  inputName,
  inputTone,
  outputName,
} from './ui';
import type { Cipher, Example, KeyValues, Mode, Trace } from '../ciphers/types';
import { KeyError } from '../ciphers/util';
import { letterTrace } from '../ciphers/trace';
import { PILOTS } from '../engine/trace';
import { usePlayer, usePlayerKeys } from '../hooks/usePlayer';

type Tab = 'steps' | 'attack';

export function CipherPage({ cipher }: { cipher: Cipher }) {
  const [mode, setMode] = useState<Mode>(cipher.examples[0].mode);
  const [text, setText] = useState(cipher.examples[0].text);
  const [keyValues, setKeyValues] = useState<KeyValues>(cipher.examples[0].key);
  const [tab, setTab] = useState<Tab>('steps');

  const loadExample = (example: Example) => {
    setMode(example.mode);
    setText(example.text);
    setKeyValues(example.key);
  };

  // Run the cipher. useMemo re-runs it only when one of its inputs changes.
  const result = useMemo<{ trace?: Trace; error?: string }>(() => {
    try {
      return { trace: cipher.run(text, keyValues, mode) };
    } catch (error) {
      if (error instanceof KeyError) return { error: error.message };
      throw error;
    }
  }, [cipher, text, keyValues, mode]);

  const { trace, error } = result;
  const player = usePlayer(trace?.steps.length ?? 0, trace);
  usePlayerKeys(player, tab === 'steps');
  // The same steps in the shared trace shape, for the text version of the steps.
  const log = useMemo(
    () => (PILOTS.includes(cipher.id) && trace?.view === 'strip' && trace.steps.length > 0 ? letterTrace(cipher.id, trace, mode) : undefined),
    // The trace is made again whenever the mode changes, so it stands for both.
    [cipher, trace],
  );

  const output = trace?.output ?? '';
  // How much of the output the steps so far have produced.
  const revealed = trace && player.step > 0 ? trace.steps[player.step - 1].out.length : 0;
  // Green only appears in the pictures that show a key: the key stream and the transposition keys.
  const showsKey = trace?.view === 'permutation' || (trace?.view === 'strip' && trace.keyStream !== 'none');

  const swapToOutput = () => {
    setText(output);
    setMode(mode === 'encrypt' ? 'decrypt' : 'encrypt');
  };

  return (
    <>
      <PageHeader
        tags={cipher.category ? ['Cryptography', cipher.group, cipher.category] : ['Cryptography', cipher.group]}
        title={cipher.name}
        aka={cipher.aka}
        summary={cipher.summary}
      />

      {cipher.attacks.length > 0 && (
        <Tabs
          tabs={[
            { id: 'steps', label: 'Step through' },
            { id: 'attack', label: 'Break it' },
          ]}
          current={tab}
          onChange={setTab}
        />
      )}

      {tab === 'attack' && cipher.attacks.length > 0 ? (
        <AttackPanel
          cipher={cipher}
          currentCiphertext={mode === 'encrypt' ? output : text}
          onStepThrough={(ciphertext, key) => {
            setMode('decrypt');
            setText(ciphertext.toUpperCase());
            setKeyValues(key);
            setTab('steps');
          }}
        />
      ) : (
        // The cards are laid out in reading order, one under the other, so every
        // picture gets the full width of the page.
        <>
          <Card
            title="Message and key"
            action={
              <Segmented
                label="Direction"
                options={[
                  { id: 'encrypt', label: 'Encrypt' },
                  { id: 'decrypt', label: 'Decrypt' },
                ]}
                current={mode}
                onChange={setMode}
              />
            }
          >
            <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
              <Field
                label={inputName(mode)}
                tone={inputTone(mode)}
                help="Only the letters a to z are used. Spaces, digits and punctuation are dropped, as in the lecture."
              >
                <textarea
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  rows={2}
                  maxLength={300}
                  spellCheck={false}
                  placeholder={mode === 'encrypt' ? 'Type a message to encrypt' : 'Paste ciphertext to decrypt'}
                  className="block w-full rounded-lg border border-line-strong bg-sunken p-3 font-mono text-sm text-ink placeholder:text-muted"
                />
              </Field>

              <div className="min-w-0">
                <KeyInputs
                  params={cipher.params}
                  values={keyValues}
                  onChange={(id, value) => setKeyValues({ ...keyValues, [id]: value })}
                />
                {error && <ErrorNote>{error}</ErrorNote>}
              </div>
            </div>

            <div className="mt-6 border-t border-line pt-5">
              <Label>Examples from the lecture</Label>
              <div className="flex flex-wrap gap-2">
                {cipher.examples.map((example) => (
                  <PresetButton key={example.label} onClick={() => loadExample(example)}>
                    {example.label}
                  </PresetButton>
                ))}
              </div>
            </div>
          </Card>

          <Card
            title="Step by step"
            action={
              <Legend>
                <LegendDot tone="plain">Plaintext</LegendDot>
                {showsKey && <LegendDot tone="key">Key</LegendDot>}
                <LegendDot tone="cipher">Ciphertext</LegendDot>
                <Swatch className="bg-compare">Looking at</Swatch>
              </Legend>
            }
          >
            {trace && trace.steps.length > 0 ? (
              <div role="region" aria-label={`${cipher.name}, step by step`} className="flex flex-col gap-5">
                <PlayerControls player={player} />
                {trace.view === 'strip' && <StripView trace={trace} step={player.step} mode={mode} />}
                {trace.view === 'playfair' && <PlayfairView trace={trace} step={player.step} mode={mode} />}
                {trace.view === 'grid' && <GridView trace={trace} step={player.step} mode={mode} />}
                {trace.view === 'permutation' && <PermutationView trace={trace} step={player.step} mode={mode} />}
                {log && <StepLog trace={log} player={player} />}
              </div>
            ) : (
              <p className="m-0 text-base text-ink-2">
                {error ? 'Fix the key above to see the steps.' : 'Type a message above to see the steps.'}
              </p>
            )}
          </Card>

          <Card
            title={outputName(mode)}
            action={
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => navigator.clipboard.writeText(output)} disabled={!output}>
                  <CopyIcon />
                  Copy
                </Button>
                <Button onClick={swapToOutput} disabled={!output}>
                  <SwapIcon />
                  {mode === 'encrypt' ? 'Decrypt this' : 'Encrypt this'}
                </Button>
              </div>
            }
          >
            <p className="m-0 min-h-14 rounded-xl border border-line bg-sunken px-4 py-3 font-mono text-2xl leading-snug break-all">
              <span className="font-semibold text-ink">{output.slice(0, revealed)}</span>
              <span className="text-muted">{output.slice(revealed)}</span>
            </p>
            {output && revealed < output.length && (
              <p className="m-0 mt-2 text-sm text-muted">
                The full answer is shown in grey. Letters turn solid as the steps reach them.
              </p>
            )}
          </Card>

          <CodeCard sources={cipherCode[cipher.id]} subtitle="The same cipher as a small program, with an encrypt and a decrypt function." />

          <HowItWorks steps={cipher.howItWorks}>
            {cipher.formula && (
              <dl className="m-0 mb-5 shrink-0 space-y-3 rounded-xl border border-line bg-sunken p-4 font-mono text-base lg:mb-0 lg:w-96">
                {/* The formula for the current direction is marked with the accent. */}
                <div
                  className={cx(
                    'flex gap-3 border-l-2 pl-3',
                    mode === 'encrypt' ? 'border-accent text-ink' : 'border-transparent text-muted',
                  )}
                >
                  <dt className="w-16 shrink-0 font-sans text-sm leading-6">Encrypt</dt>
                  <dd className="m-0 leading-6">{cipher.formula.encrypt}</dd>
                </div>
                <div
                  className={cx(
                    'flex gap-3 border-l-2 pl-3',
                    mode === 'decrypt' ? 'border-accent text-ink' : 'border-transparent text-muted',
                  )}
                >
                  <dt className="w-16 shrink-0 font-sans text-sm leading-6">Decrypt</dt>
                  <dd className="m-0 leading-6">{cipher.formula.decrypt}</dd>
                </div>
              </dl>
            )}
          </HowItWorks>
        </>
      )}
    </>
  );
}
