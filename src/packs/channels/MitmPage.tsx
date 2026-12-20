// The man-in-the-middle page: Alice, Mallory and Bob as three lanes, what
// each of them holds, and the message's journey through Mallory's hands.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  ErrorNote,
  Field,
  HowItWorks,
  Legend,
  NumberField,
  PageHeader,
  Panel,
  PresetButton,
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
  inputClass,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { channelCode } from './code';
import { ALICE_KEY, BOB_KEY, MAX_MESSAGE, runMitm, type MitmStep } from './mitm';
import { ByteStrip, Holdings, SequenceDiagram, StageRow, type Lane } from './pictures';
import { mitmTrace } from './trace';

const LANES: Lane[] = [
  { name: 'Alice', sub: 'wants to talk to Bob' },
  { name: 'Mallory', sub: 'sits on the wire', attacker: true },
  { name: 'Bob', sub: 'wants to talk to Alice' },
];

type Defence = 'off' | 'on';

interface Preset {
  label: string;
  p: string;
  g: string;
  a: string;
  b: string;
  m: string;
  message: string;
  forged: string;
  defence: Defence;
}

const PRESETS: Preset[] = [
  { label: 'The attack: p = 23', p: '23', g: '5', a: '6', b: '15', m: '13', message: 'pay Bob 10 pounds', forged: 'pay Mal 90 pounds', defence: 'off' },
  { label: 'Same attack, defence on', p: '23', g: '5', a: '6', b: '15', m: '13', message: 'pay Bob 10 pounds', forged: 'pay Mal 90 pounds', defence: 'on' },
  { label: 'Bigger numbers: p = 353', p: '353', g: '3', a: '97', b: '233', m: '151', message: 'meet at noon', forged: 'meet at midnight', defence: 'off' },
  { label: 'Bigger numbers, defence on', p: '353', g: '3', a: '97', b: '233', m: '151', message: 'meet at noon', forged: 'meet at midnight', defence: 'on' },
];

const NO_STEPS: MitmStep[] = [];

export function MitmPage() {
  const [p, setP] = useState(PRESETS[0].p);
  const [g, setG] = useState(PRESETS[0].g);
  const [a, setA] = useState(PRESETS[0].a);
  const [b, setB] = useState(PRESETS[0].b);
  const [m, setM] = useState(PRESETS[0].m);
  const [message, setMessage] = useState(PRESETS[0].message);
  const [forged, setForged] = useState(PRESETS[0].forged);
  const [defence, setDefence] = useState<Defence>('off');

  const { trace, error, log } = useMemo(() => {
    // An empty box must not count as the number 0.
    const number = (text: string) => (text.trim() === '' ? NaN : Number(text));
    const input = { p: number(p), g: number(g), a: number(a), b: number(b), m: number(m), message, forged, signed: defence === 'on' };
    const result = runMitm(input);
    return { ...result, log: result.trace ? mitmTrace(input, result.trace) : undefined };
  }, [p, g, a, b, m, message, forged, defence]);

  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const rows = useMemo(() => steps.map((step) => step.row), [steps]);
  const stages = trace ? trace.stages.filter((stage) => stage.since <= player.step) : [];

  const load = (preset: Preset) => {
    setP(preset.p);
    setG(preset.g);
    setA(preset.a);
    setB(preset.b);
    setM(preset.m);
    setMessage(preset.message);
    setForged(preset.forged);
    setDefence(preset.defence);
  };

  return (
    <>
      <PageHeader
        tags={['Security', 'Secure channels']}
        title="Man in the middle"
        aka="on-path attack, MITM"
        summary="Diffie-Hellman gives two people a shared key, but it never says who the other person is. An attacker sitting on the wire can run one exchange with each side, then read and rewrite everything that passes."
        stats={[
          { label: 'Attacker must be', value: 'on the path' },
          { label: 'Breaks', value: 'unsigned key exchange' },
          { label: 'Defence', value: 'signed key shares' },
          { label: 'Seen in', value: 'rogue Wi-Fi, ARP spoofing' },
        ]}
        simplified="The numbers are toys: a small Diffie-Hellman prime, a toy hash, textbook RSA signatures with tiny keys and a toy keystream for the message. The page also assumes each side already holds the other's real public key; on the web, getting that key is the job of certificates."
      />

      <Card title="The exchange and the attacker">
        <div className="grid gap-x-10 gap-y-6 xl:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
            <NumberField label="Prime p" value={p} onChange={setP} tone="plain" />
            <NumberField label="Generator g" value={g} onChange={setG} tone="plain" />
            <NumberField label="Alice's private a" value={a} onChange={setA} />
            <NumberField label="Bob's private b" value={b} onChange={setB} />
            <Field label="Mallory's private m" className="max-w-52">
              <input type="number" value={m} onChange={(event) => setM(event.target.value)} className={cx(inputClass, 'w-28')} />
            </Field>
          </div>
          <div className="flex min-w-0 flex-wrap items-start gap-x-5 gap-y-4">
            <TextField label="Alice's message" value={message} onChange={setMessage} tone="plain" maxLength={MAX_MESSAGE} className="min-w-0 flex-1 basis-56" />
            <TextField
              label="Mallory changes it to"
              value={forged}
              onChange={setForged}
              maxLength={MAX_MESSAGE}
              className="min-w-0 flex-1 basis-56"
              help="Used only while the defence is off."
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-x-10 gap-y-4 border-t border-line pt-5">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Defence</span>
            <Segmented
              label="Defence"
              options={[
                { id: 'off', label: 'Nobody checks' },
                { id: 'on', label: 'Signed key shares' },
              ]}
              current={defence}
              onChange={setDefence}
            />
          </div>
          <div className="min-w-0">
            <span className="mb-1.5 block text-sm font-medium text-ink">Try an example</span>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <PresetButton key={preset.label} onClick={() => load(preset)}>
                  {preset.label}
                </PresetButton>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-4 mb-0 max-w-[72ch] text-sm leading-relaxed text-muted">
          {defence === 'on'
            ? `With the defence on, Alice signs her value with a private key and Bob already holds her public key (e = ${ALICE_KEY.e}, n = ${ALICE_KEY.n}). Bob signs too, and Alice holds his public key (e = ${BOB_KEY.e}, n = ${BOB_KEY.n}).`
            : 'With the defence off, the two sides send bare numbers and use whatever number arrives.'}
        </p>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-plain">Sent in the clear</Swatch>
            <Swatch className="bg-cipher">Encrypted</Swatch>
            <Swatch className="bg-key">Secret or verified</Swatch>
            <Swatch className="bg-danger">The attacker's doing</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Man in the middle, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout>
              <div className="grid gap-5 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <div className="flex min-w-0 flex-col gap-4">
                  <SequenceDiagram
                    lanes={LANES}
                    rows={rows}
                    shown={player.step}
                    label="Sequence diagram: every message between Alice and Bob passes through Mallory"
                  />
                  <StepNote error={current?.error}>
                    {current
                      ? current.note
                      : defence === 'on'
                        ? 'Press play, or step forward, to watch Mallory try the same swap against signed key shares.'
                        : 'Press play, or step forward, to watch Mallory put herself between Alice and Bob.'}
                  </StepNote>
                  {log && <StepLog trace={log} player={player} />}
                </div>

                <div className="flex min-w-0 flex-col gap-4">
                  <Holdings parties={LANES} items={trace.holdings} step={player.step} />
                  <Panel title="The message on its way" hint="one box per byte">
                    {stages.length === 0 ? (
                      <p className="m-0 py-1 text-sm text-muted">Nothing has been sent yet. The message goes once the keys are agreed.</p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {stages.map((stage) => (
                          <StageRow key={stage.title} title={stage.title} hint={stage.hint} current={stage.since === player.step}>
                            <ByteStrip bytes={stage.bytes} tone={stage.tone} show={stage.show} />
                          </StageRow>
                        ))}
                      </div>
                    )}
                  </Panel>
                </div>
              </div>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the values above to see the steps.</p>
        )}
      </Card>

      <Card title="The fix in code" subtitle="The vulnerable version uses whatever number arrives. The fixed version checks a signature first.">
        <CodePanel sources={channelCode.mitm} line={-1} tall />
      </Card>

      <HowItWorks
        steps={[
          'In a Diffie-Hellman exchange each side sends one public number and combines the number it receives with its own private one.',
          'A number on its own says nothing about who sent it. Mallory keeps the real values and gives each side her own public number instead.',
          'Alice now shares a key with Mallory, and so does Bob. Each believes the key is shared with the other.',
          'Mallory decrypts what Alice sends with the first key, reads or changes it, and encrypts it again with the second key for Bob. Both ends see well-formed messages.',
          'The defence is to sign the key share with a long-term private key. Bob checks the signature with a public key for Alice that he already trusts.',
          'Mallory cannot sign her own number as Alice, so the swap fails the check. Left with nothing to swap, she sees only numbers that do not give her the key.',
          'Knowing the right public key in advance is the hard part. On the web that job is done by certificates.',
        ]}
      />
    </>
  );
}
