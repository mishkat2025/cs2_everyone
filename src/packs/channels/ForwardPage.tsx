// The forward-secrecy page: a timeline of recorded sessions, the day the
// server's long-term key is stolen, and which recordings it then opens.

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
  NumberField,
  PageHeader,
  PresetButton,
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { channelCode } from './code';
import { MAX_MESSAGE, SERVER_KEY, pseudocode, runForward, type FsSession, type FsStep, type KeyDesign } from './forward';
import { ByteStrip } from './pictures';
import { textBytes } from './toy';
import { forwardTrace } from './trace';

const DEFAULT_MESSAGES = ['order 17: 2 books', 'address: 1 Elm St', 'reset code 4071', 'see you at 6'];

interface Preset {
  label: string;
  design: KeyDesign;
  count: number;
  p: string;
  g: string;
  seed: string;
  messages: string[];
}

const PRESETS: Preset[] = [
  { label: 'RSA transport: every recording opens', design: 'rsa', count: 3, p: '2027', g: '2', seed: '42', messages: DEFAULT_MESSAGES },
  { label: 'Fresh Diffie-Hellman: none opens', design: 'dhe', count: 3, p: '2027', g: '2', seed: '42', messages: DEFAULT_MESSAGES },
  { label: 'Four short sessions, p = 9973', design: 'dhe', count: 4, p: '9973', g: '11', seed: '7', messages: ['hi', 'yo', 'ok', 'no'] },
  { label: 'Two sessions, another seed', design: 'rsa', count: 2, p: '23', g: '5', seed: '9999', messages: ['hi', 'there', 'ok', 'no'] },
];

const DESIGNS: { id: KeyDesign; label: string }[] = [
  { id: 'rsa', label: 'RSA key transport' },
  { id: 'dhe', label: 'Fresh Diffie-Hellman' },
];

const COUNTS: { id: '2' | '3' | '4'; label: string }[] = [
  { id: '2', label: '2' },
  { id: '3', label: '3' },
  { id: '4', label: '4' },
];

// Written out in full so Tailwind can see the class names.
const gridFor: Record<number, string> = {
  2: 'grid-cols-[repeat(2,minmax(14rem,1fr))_minmax(13rem,0.8fr)]',
  3: 'grid-cols-[repeat(3,minmax(14rem,1fr))_minmax(13rem,0.8fr)]',
  4: 'grid-cols-[repeat(4,minmax(14rem,1fr))_minmax(13rem,0.8fr)]',
};

/** The pretend day of each session on the timeline, and of the theft. */
const DAYS = [1, 2, 5, 9];
const THEFT_DAY = 200;

const NO_STEPS: FsStep[] = [];

export function ForwardPage() {
  const [design, setDesign] = useState<KeyDesign>('rsa');
  const [count, setCount] = useState(3);
  const [p, setP] = useState('2027');
  const [g, setG] = useState('2');
  const [seed, setSeed] = useState('42');
  const [messages, setMessages] = useState(DEFAULT_MESSAGES);

  const { trace, error, log } = useMemo(() => {
    // An empty box must not count as the number 0.
    const number = (text: string) => (text.trim() === '' ? NaN : Number(text));
    const input = { design, p: number(p), g: number(g), seed: number(seed), messages: messages.slice(0, count) };
    const result = runForward(input);
    return { ...result, log: result.trace ? forwardTrace(input, result.trace) : undefined };
  }, [design, count, p, g, seed, messages]);

  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const step = player.step;
  const current = step > 0 ? steps[step - 1] : undefined;
  const stolen = trace !== undefined && step >= trace.stolenAt;

  const load = (preset: Preset) => {
    setDesign(preset.design);
    setCount(preset.count);
    setP(preset.p);
    setG(preset.g);
    setSeed(preset.seed);
    setMessages(preset.messages);
  };
  const setMessage = (index: number, text: string) => setMessages((old) => old.map((item, i) => (i === index ? text : item)));

  const recorded = trace ? trace.sessions.filter((session) => step >= session.sentAt).length : 0;
  const opened = trace ? trace.sessions.filter((session) => session.opened && step >= session.attackAt).length : 0;

  return (
    <>
      <PageHeader
        tags={['Security', 'Secure channels']}
        title="Forward secrecy"
        aka="perfect forward secrecy, PFS"
        summary="An eavesdropper can record encrypted traffic today and wait. If the server's long-term key is stolen later, can she open what she recorded? That depends on how each session key was agreed."
        stats={[
          { label: 'Needs', value: 'a fresh key exchange per session' },
          { label: 'Required in', value: 'TLS 1.3 (2018)' },
          { label: 'Not given by', value: 'RSA key transport' },
          { label: 'Threat', value: 'record now, decrypt later' },
        ]}
        simplified="The numbers are toys: a small Diffie-Hellman prime, textbook RSA with a tiny key, a toy hash and keystream, and a seeded generator in place of real randomness. With numbers this small Eve could try every private value; real groups make that hopeless."
      />

      <Card title="The sessions">
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">How the session key is agreed</span>
            <Segmented label="How the session key is agreed" options={DESIGNS} current={design} onChange={setDesign} />
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Sessions Eve records</span>
            <Segmented label="Sessions Eve records" options={COUNTS} current={String(count) as '2' | '3' | '4'} onChange={(id) => setCount(Number(id))} />
          </div>
        </div>

        <div className="mt-5 grid gap-x-5 gap-y-4 sm:grid-cols-2 2xl:grid-cols-4">
          {messages.slice(0, count).map((message, i) => (
            <TextField key={i} label={`Message in session ${i + 1}`} value={message} onChange={(text) => setMessage(i, text)} tone="plain" maxLength={MAX_MESSAGE} />
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-start gap-x-5 gap-y-4">
          <NumberField label="Prime p" value={p} onChange={setP} tone="plain" help="Diffie-Hellman only" />
          <NumberField label="Generator g" value={g} onChange={setG} tone="plain" help="Diffie-Hellman only" />
          <NumberField label="Random seed" value={seed} onChange={setSeed} help="Picks the fresh numbers" />
          <p className="m-0 max-w-[60ch] self-center text-sm leading-relaxed text-muted">
            The server's long-term RSA key is n = {SERVER_KEY.n}, e = {SERVER_KEY.e}, with private d = {SERVER_KEY.d}. It is the key in the server's
            certificate, and it lasts for years.
          </p>
        </div>

        <div className="mt-5 border-t border-line pt-5">
          <span className="mb-1.5 block text-sm font-medium text-ink">Try an example</span>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <PresetButton key={preset.label} onClick={() => load(preset)}>
                {preset.label}
              </PresetButton>
            ))}
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-plain">Public, readable</Swatch>
            <Swatch className="bg-cipher">Encrypted recording</Swatch>
            <Swatch className="bg-key">Secret, or still sealed</Swatch>
            <Swatch className="bg-danger">Stolen, or opened by Eve</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Forward secrecy, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={channelCode.forward} pseudocode={pseudocode} line={current ? current.line : -1} />}>
              <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-4">
                <div className={cx('grid gap-3', gridFor[trace.sessions.length])}>
                  {trace.sessions.map((session, i) => (
                    <SessionColumn key={session.number} session={session} day={DAYS[i]} step={step} current={current?.session === session.number} />
                  ))}
                  <TheftColumn stolen={stolen} current={current !== undefined && current.session === 0} opened={opened} total={trace.sessions.length} design={design} />
                </div>
              </div>

              <StepNote>
                {current
                  ? current.note
                  : 'Press play, or step forward, to watch Eve record each session and then, months later, try the stolen key on her recordings.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Sessions recorded" value={recorded} />
                <Counter label="Opened by Eve" value={opened} />
                <Counter label="Long-term key" value={stolen ? 'stolen' : 'safe'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the values above to see the steps.</p>
        )}
      </Card>

      <Card title="What the stolen key gives Eve" subtitle="The same theft, the same recordings, two different designs.">
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col items-start gap-2 rounded-lg border border-line bg-sunken p-4">
            <h3 className="m-0 text-base font-semibold text-ink">RSA key transport</h3>
            <p className="m-0 max-w-[72ch] flex-1 text-sm leading-relaxed text-ink-2">
              Every session key crossed the wire locked with the long-term key. Eve recorded each lock, so one stolen key opens every session ever
              recorded. TLS 1.2 allowed this; TLS 1.3 removed it.
            </p>
            <Button onClick={() => setDesign('rsa')}>Show RSA key transport</Button>
          </div>
          <div className="flex min-w-0 flex-col items-start gap-2 rounded-lg border border-line bg-sunken p-4">
            <h3 className="m-0 text-base font-semibold text-ink">Fresh Diffie-Hellman per session</h3>
            <p className="m-0 max-w-[72ch] flex-1 text-sm leading-relaxed text-ink-2">
              The long-term key only signed the server's share, to prove who sent it. The session key came from two private numbers that were
              deleted, so old recordings stay sealed. Only future sessions are at risk, until the key is replaced.
            </p>
            <Button onClick={() => setDesign('dhe')}>Show fresh Diffie-Hellman</Button>
          </div>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'An eavesdropper cannot read encrypted traffic, but she can store all of it and wait for a key to leak.',
          'With RSA key transport the client picks the session key and sends it locked with the server\'s long-term public key. The lock is on the wire, so it is in her recording.',
          'When the long-term private key is stolen, she unlocks every recorded session key and reads every session, however old.',
          'With fresh Diffie-Hellman each session makes its key from two private numbers that never cross the wire and are deleted when the session ends. The long-term key only signs the server\'s share.',
          'After the theft she holds the public shares and a signing key, but no way to rebuild a deleted private number. With numbers this small she could try every value; real groups make that hopeless.',
          'This is why TLS 1.3 allows only Diffie-Hellman key exchange: a stolen key exposes the future, not the past.',
        ]}
      />
    </>
  );
}

/** The bar along the top of each column: together they make the timeline. */
function TimelineBar({ tone, label, now }: { tone: 'bar' | 'compare' | 'cipher' | 'key' | 'danger'; label: string; now: boolean }) {
  // Written out in full so Tailwind can see the class names.
  const fill = { bar: 'bg-bar', compare: 'bg-compare', cipher: 'bg-cipher', key: 'bg-key', danger: 'bg-danger' }[tone];
  return (
    <div className="flex flex-col gap-1.5">
      <div className={cx('h-2.5 rounded-sm transition-colors duration-200', fill)} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-ink">{label}</span>
        {now && <Tag>now</Tag>}
      </div>
    </div>
  );
}

/**
 * One recorded session: what crossed the wire, what the two ends held, and
 * what Eve can do with it. Every value is drawn from the start but stays
 * invisible until its step, so the column keeps its height while playing.
 */
function SessionColumn({ session, day, step, current }: { session: FsSession; day: number; step: number; current: boolean }) {
  const started = step >= session.startAt;
  const ended = step >= session.endAt;
  const sent = step >= session.sentAt;
  const attacked = session.attackAt > 0 && step >= session.attackAt;
  const tone = !started ? 'bar' : !ended ? 'compare' : attacked ? (session.opened ? 'danger' : 'key') : 'cipher';
  const nothingRecorded = !session.recorded.some((item) => step >= item.at);
  const nothingHeld = !session.secrets.some((item) => step >= item.at);

  return (
    <div
      className={cx(
        'flex min-w-0 flex-col gap-3 rounded-lg border bg-surface p-3 transition-colors duration-200',
        current ? 'border-compare' : 'border-line',
        !started && 'opacity-60',
      )}
    >
      <TimelineBar tone={tone} label={`Session ${session.number}, day ${day}`} now={current} />

      <div>
        <h3 className="m-0 mb-1 text-sm font-semibold text-ink-2">Eve records</h3>
        <div className="relative">
          {nothingRecorded && <p className="absolute top-0 left-0 m-0 text-sm text-muted">Nothing yet</p>}
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {session.recorded.map((item) => (
              <li key={item.label} className={cx('flex flex-wrap items-center justify-between gap-x-2 gap-y-1', step < item.at && 'invisible')}>
                <span className="text-sm text-ink-2">{item.label}</span>
                {item.label === 'encrypted message' ? (
                  <span className="text-sm text-muted">{item.value}</span>
                ) : (
                  <span className="rounded-sm border border-plain bg-plain-soft px-1.5 font-mono text-sm leading-6 font-semibold text-ink">{item.value}</span>
                )}
              </li>
            ))}
          </ul>
          <div className={cx('mt-1.5', !sent && 'invisible')}>
            <ByteStrip bytes={session.cipher} tone="cipher" show="hex" />
          </div>
        </div>
      </div>

      <div>
        <h3 className="m-0 mb-1 text-sm font-semibold text-ink-2">Client and server hold</h3>
        <div className="relative">
          {nothingHeld && <p className="absolute top-0 left-0 m-0 text-sm text-muted">Nothing yet</p>}
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {session.secrets.map((secret) => {
              const gone = step >= secret.gone;
              return (
                <li
                  key={`${secret.who}-${secret.label}`}
                  className={cx('flex flex-wrap items-center justify-between gap-x-2 gap-y-1', step < secret.at && 'invisible')}
                >
                  <span className="text-sm text-ink-2">
                    {secret.label} <span className="text-muted">({secret.who})</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    {gone && <span className="text-sm text-muted">deleted</span>}
                    <span
                      className={cx(
                        'rounded-sm border px-1.5 font-mono text-sm leading-6 font-semibold text-ink transition-colors duration-200',
                        gone ? 'border-dashed border-line-strong line-through opacity-60' : 'border-key bg-key-soft',
                      )}
                    >
                      {secret.value}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* The status before the theft and the result after it share one cell, so the box is always as tall as the larger. */}
      <div
        className={cx(
          'mt-auto grid rounded-md border px-2.5 py-2 transition-colors duration-200',
          attacked ? (session.opened ? 'border-danger bg-danger-soft' : 'border-key bg-key-soft') : 'border-line bg-sunken',
        )}
      >
        <p className={cx('col-start-1 row-start-1 m-0 text-sm text-ink-2', attacked && 'invisible')}>
          {!started ? 'Not started' : !ended ? 'In progress' : 'Recorded, sealed for now'}
        </p>
        <div className={cx('col-start-1 row-start-1', !attacked && 'invisible')}>
          {session.opened ? (
            <>
              <p className="m-0 mb-1.5 text-sm font-semibold text-ink">Opened by Eve with K = {session.opened.key}</p>
              <ByteStrip bytes={textBytes(session.opened.text)} tone="danger" show="text" />
            </>
          ) : (
            <p className="m-0 text-sm font-semibold text-ink">Still sealed: no way to rebuild K</p>
          )}
        </div>
      </div>
    </div>
  );
}

/** The last column of the timeline: the day the long-term key is stolen. */
function TheftColumn({ stolen, current, opened, total, design }: { stolen: boolean; current: boolean; opened: number; total: number; design: KeyDesign }) {
  return (
    <div
      className={cx(
        'flex min-w-0 flex-col gap-3 rounded-lg border-2 border-dashed p-3 transition-colors duration-200',
        current ? 'border-compare' : stolen ? 'border-danger' : 'border-line-strong',
      )}
    >
      <TimelineBar tone={stolen ? 'danger' : 'bar'} label={`Later, day ${THEFT_DAY}`} now={current} />
      <div>
        <h3 className="m-0 mb-1 text-sm font-semibold text-ink-2">Server's long-term key</h3>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          <li className="flex items-center justify-between gap-2">
            <span className="text-sm text-ink-2">public n, e</span>
            <span className="rounded-sm border border-plain bg-plain-soft px-1.5 font-mono text-sm leading-6 font-semibold text-ink">
              {SERVER_KEY.n}, {SERVER_KEY.e}
            </span>
          </li>
          <li className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm text-ink-2">
              private d {stolen && <Tag>stolen</Tag>}
            </span>
            <span
              className={cx(
                'rounded-sm border px-1.5 font-mono text-sm leading-6 font-semibold text-ink transition-colors duration-200',
                stolen ? 'border-danger bg-danger-soft' : 'border-key bg-key-soft',
              )}
            >
              {SERVER_KEY.d}
            </span>
          </li>
        </ul>
      </div>
      <p className="m-0 text-sm leading-relaxed text-ink-2">
        {!stolen
          ? 'The key is safe on the server for now.'
          : design === 'rsa'
            ? `Every recorded session key was locked with this key. Opened so far: ${opened} of ${total}.`
            : `This key only ever signed. Opened so far: ${opened} of ${total}.`}
      </p>
    </div>
  );
}
