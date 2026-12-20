// The replay attack page: a sequence diagram of a key fob (or banking app),
// an eavesdropper and the lock (or bank). Eve records a valid message and
// sends it again. Switches turn on a nonce, a timestamp and a counter, and the
// same recording is refused.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Button,
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  Field,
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
  cx,
  inputClass,
} from '../../components/ui';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { Examples, Prose, Toggle, Verdict } from './parts';
import { MAX_KEY_CHARS, WINDOW, packetLines, runReplay, type Defences, type MessageTone, type Party, type ReplayStep, type ReplayTrace, type Row, type ScenarioId } from './replay';
import { replayTrace } from './trace';

interface Settings {
  scenario: ScenarioId;
  key: string;
  defences: Defences;
  delay: string;
}

const NONE: Defences = { nonce: false, timestamp: false, counter: false };
const DEFAULTS: Settings = { scenario: 'door', key: 'fob-key-2291', defences: NONE, delay: '60' };

export const PRESETS: { label: string; settings: Settings }[] = [
  { label: 'No defence: the replay works', settings: DEFAULTS },
  { label: 'Nonce: a fresh challenge each time', settings: { ...DEFAULTS, defences: { ...NONE, nonce: true } } },
  { label: 'Timestamp, replayed a minute later', settings: { ...DEFAULTS, defences: { ...NONE, timestamp: true } } },
  { label: 'Timestamp, replayed within 30 s', settings: { ...DEFAULTS, defences: { ...NONE, timestamp: true }, delay: '20' } },
  { label: 'Counter', settings: { ...DEFAULTS, defences: { ...NONE, counter: true } } },
  { label: 'Timestamp and counter together', settings: { ...DEFAULTS, defences: { ...NONE, timestamp: true, counter: true }, delay: '20' } },
  { label: 'A payment paid twice', settings: { ...DEFAULTS, scenario: 'payment', key: 'app-key-7f3e' } },
];

/* ---------- The sequence diagram ---------- */

const COLUMN: Record<Party, number> = { client: 0, attacker: 1, server: 2 };
const LIFELINE_LEFT = ['16.667%', '50%', '83.333%'];

// Written out in full so Tailwind can see the class names.
const partyBorder: Record<Party, string> = { client: 'border-plain', attacker: 'border-danger', server: 'border-line-strong' };
const toneBorder: Record<MessageTone, string> = {
  request: 'border-plain',
  genuine: 'border-plain',
  challenge: 'border-cyan',
  replay: 'border-danger',
  forged: 'border-danger border-dashed',
};
const toneVar: Record<MessageTone, string> = {
  request: 'var(--plain)',
  genuine: 'var(--plain)',
  challenge: 'var(--cyan)',
  replay: 'var(--danger)',
  forged: 'var(--danger)',
};

/** The arrow under a message: a line and a head pointing from the sender to the receiver. */
function Arrow({ right, tone }: { right: boolean; tone: MessageTone }) {
  const head = (
    <svg viewBox="0 0 10 12" className="h-3 w-2.5 shrink-0" aria-hidden="true">
      <path d={right ? 'M0 0 L10 6 L0 12 Z' : 'M10 0 L0 6 L10 12 Z'} fill={toneVar[tone]} />
    </svg>
  );
  return (
    <div className="flex w-full items-center">
      {!right && head}
      <span className={cx('flex-1 border-t-2', toneBorder[tone])} />
      {right && head}
    </div>
  );
}

function DiagramRow({ row, current }: { row: Row; current: boolean }) {
  const frame = cx('relative grid grid-cols-6 rounded-lg px-1 py-2 transition-colors duration-200', current && 'bg-accent-soft');

  if (row.kind === 'gap') {
    return (
      <div className={frame}>
        <div className="col-span-6 flex items-center gap-3 py-2">
          <span className="flex-1 border-t border-dashed border-line-strong" />
          <span className="rounded-sm border border-line bg-surface px-2 py-0.5 text-sm text-ink-2">{row.text}</span>
          {current && <Tag>now</Tag>}
          <span className="flex-1 border-t border-dashed border-line-strong" />
        </div>
      </div>
    );
  }

  if (row.kind === 'message') {
    const from = COLUMN[row.from];
    const to = COLUMN[row.to];
    const low = Math.min(from, to);
    const high = Math.max(from, to);
    return (
      <div className={frame}>
        <div className="flex min-w-0 flex-col items-center gap-1.5" style={{ gridColumn: `${2 + 2 * low} / ${2 + 2 * high}` }}>
          <div className={cx('max-w-full min-w-0 rounded-md border-2 bg-surface px-3 py-1.5', toneBorder[row.tone])}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-ink">{row.title}</span>
              {current && <Tag>now</Tag>}
              {row.recorded && <Tag>Eve records it</Tag>}
            </div>
            <div className="font-mono text-sm break-all text-ink-2">
              {row.lines.map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          </div>
          <Arrow right={to > from} tone={row.tone} />
        </div>
      </div>
    );
  }

  // A box of working on one lifeline. It is wider than one column so that the hex fits.
  const at = COLUMN[row.at];
  const span = at === 0 ? '1 / 4' : at === 1 ? '2 / 6' : '4 / 7';
  return (
    <div className={frame}>
      <div className={cx('min-w-0 rounded-md border-2 bg-surface px-3 py-2', partyBorder[row.at])} style={{ gridColumn: span }}>
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-ink">{row.title}</span>
          {current && <Tag>now</Tag>}
        </div>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {row.lines.map((line) => (
            <li key={line.text} className="flex items-start gap-2 font-mono text-sm break-all text-ink-2">
              {line.ok !== undefined && (
                <span className={cx('shrink-0 rounded-sm border px-1 font-sans text-xs leading-5 font-semibold text-ink', line.ok ? 'border-done bg-key-soft' : 'border-danger bg-danger-soft')}>
                  {line.ok ? 'pass' : 'fail'}
                </span>
              )}
              <span className="min-w-0">{line.text}</span>
            </li>
          ))}
        </ul>
        {row.verdict && (
          <p className={cx('m-0 mt-2 rounded-sm border-l-4 px-2 py-1 text-sm font-semibold text-ink', row.verdict.accepted ? 'border-done bg-key-soft' : 'border-danger bg-danger-soft')}>
            {row.verdict.accepted ? 'Accepted' : 'Refused'}: {row.verdict.text}
          </p>
        )}
      </div>
    </div>
  );
}

export function SequenceDiagram({ trace, step }: { trace: ReplayTrace; step: ReplayStep | undefined }) {
  const rows = step?.rows ?? [];
  const names: Record<Party, string> = { client: trace.scenario.client, attacker: trace.scenario.attacker, server: trace.scenario.server };
  return (
    <div
      className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line"
      role="img"
      aria-label={`A sequence diagram of ${names.client}, ${names.attacker} and ${names.server}. ${step ? step.note : 'No messages yet.'}`}
    >
      <div className="relative min-w-[48rem] p-4">
        {/* The three lifelines run behind everything else. Their layer is inset by the same
            20px (p-4 here plus px-1 on each row) as the rows' six-column grid, so a line sits
            exactly where the arrows start and end. */}
        <div aria-hidden="true" className="pointer-events-none absolute top-16 right-5 bottom-4 left-5">
          {(['client', 'attacker', 'server'] as Party[]).map((party) => (
            <span
              key={party}
              className={cx('absolute top-0 bottom-0 -ml-px border-l-2 border-dashed', partyBorder[party])}
              style={{ left: LIFELINE_LEFT[COLUMN[party]] }}
            />
          ))}
        </div>
        <div className="relative grid grid-cols-3 px-1 pb-3">
          {(['client', 'attacker', 'server'] as Party[]).map((party) => (
            <div key={party} className="flex justify-center">
              <span className={cx('rounded-md border-2 bg-surface px-3 py-2 text-sm font-semibold text-ink', partyBorder[party])}>{names[party]}</span>
            </div>
          ))}
        </div>
        {/* Every row of the whole run is laid out from the start, invisibly, so the diagram
            keeps its full height while the steps play and nothing below it jumps. */}
        <div className="relative flex flex-col gap-1">
          {trace.rows.map((final) => {
            const shown = rows.find((row) => row.id === final.id);
            return (
              <div key={final.id} className="grid">
                <div aria-hidden="true" className="invisible col-start-1 row-start-1">
                  <DiagramRow row={final} current />
                </div>
                {shown && (
                  <div className="col-start-1 row-start-1">
                    <DiagramRow row={shown} current={shown.id === step?.current} />
                  </div>
                )}
              </div>
            );
          })}
          {rows.length === 0 && (
            <div className="absolute inset-x-0 top-6 flex justify-center">
              <span className="rounded-sm border border-line bg-surface px-2 py-0.5 text-sm text-muted">No messages yet.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- The page ---------- */

const PHASE_NAME: Record<ReplayStep['phase'], string> = { genuine: 'real message', replay: 'replay', forgery: 'edited replay' };

export function ReplayPage() {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [seed, setSeed] = useState(7);
  const { scenario, key, defences } = settings;
  const delay = settings.delay.trim() === '' ? NaN : Number(settings.delay);
  const setDefence = (name: keyof Defences, on: boolean) => setSettings((old) => ({ ...old, defences: { ...old.defences, [name]: on } }));

  const result = useMemo(() => runReplay({ scenario, key, defences, delay, seed }), [scenario, key, defences, delay, seed]);
  const trace = 'trace' in result ? result.trace : undefined;
  const error = 'error' in result ? result.error : undefined;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const finished = trace !== undefined && player.step >= steps.length;
  const server = current?.server;
  const log = useMemo(() => (trace ? replayTrace(trace) : undefined), [trace]);

  return (
    <>
      <PageHeader
        tags={['Security', 'Authentication']}
        title="Replay attacks and nonces"
        aka="playback attack"
        summary="An eavesdropper does not need to break the cryptography. She records a message that worked once and sends it again later. The defence is to make every message usable only once, with a fresh challenge, a timestamp or a counter."
        simplified="The lock and the bank are made up, and the MAC is HMAC-SHA256 cut to 8 bytes. The server's challenges come from a fixed seed so that a run can be repeated exactly; real nonces come from a secure random source."
        stats={[
          { label: 'Attacker needs', value: 'a recording' },
          { label: 'Key needed', value: 'none' },
          { label: 'MAC here', value: 'HMAC-SHA256' },
          { label: 'Defences', value: 'nonce, time, counter' },
        ]}
      />

      <Card title="The system and its defences" subtitle="A made-up lock and a made-up bank. The client and the server share a key; Eve does not know it.">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
          <div className="min-w-0">
            <span className="mb-1.5 block text-sm font-medium text-ink">System</span>
            <Segmented
              label="System"
              options={[
                { id: 'door', label: 'Door lock' },
                { id: 'payment', label: 'Payment' },
              ]}
              current={scenario}
              onChange={(value) => setSettings((old) => ({ ...old, scenario: value }))}
            />
          </div>
          <TextField
            label="Shared key"
            tone="key"
            value={key}
            onChange={(value) => setSettings((old) => ({ ...old, key: value }))}
            maxLength={MAX_KEY_CHARS + 10}
            className="min-w-0 basis-56"
            help="Held by the client and the server."
          />
          <Field label="Seconds before Eve replays" help="From 1 second to one day." className="basis-48">
            <input
              type="number"
              min={1}
              value={settings.delay}
              onChange={(event) => setSettings((old) => ({ ...old, delay: event.target.value }))}
              className={cx(inputClass, 'w-28')}
            />
          </Field>
        </div>
        <div className="mt-5 flex flex-wrap items-start gap-x-8 gap-y-4 border-t border-line pt-4">
          <Toggle label="Nonce" on={defences.nonce} onChange={(on) => setDefence('nonce', on)} help="The server sends a random challenge; the answer must contain it." />
          <Toggle label="Timestamp" on={defences.timestamp} onChange={(on) => setDefence('timestamp', on)} help={`The message carries the time; the server refuses anything more than ${WINDOW} s old.`} />
          <Toggle label="Counter" on={defences.counter} onChange={(on) => setDefence('counter', on)} help="The message carries a number that must be higher than the last one." />
          {defences.nonce && (
            <div className="min-w-0 self-end">
              <Button onClick={() => setSeed((old) => old + 1)}>Draw new challenges</Button>
            </div>
          )}
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton key={preset.label} onClick={() => setSettings(preset.settings)}>
              {preset.label}
            </PresetButton>
          ))}
        </Examples>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Honest client</Swatch>
            <Swatch className="bg-cyan">Challenge</Swatch>
            <Swatch className="bg-danger">Eve, or a failed check</Swatch>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-done">Check passed</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Replay attack, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout>
              <SequenceDiagram trace={trace} step={current} />
              <StepNote>
                {current
                  ? current.note
                  : `Press play to watch the ${trace.scenario.clientNoun} send one real message while Eve records it, and then Eve send her copy.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <div className="grid gap-4 lg:grid-cols-2">
                <Panel title={`Inside the ${trace.scenario.serverNoun}`} hint="what it remembers">
                  <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 font-mono text-sm">
                    <dt className="font-sans text-muted">Clock</dt>
                    <dd className="m-0 text-ink">{(server?.clock ?? 1000).toLocaleString('en-GB')}</dd>
                    {defences.nonce && (
                      <>
                        <dt className="font-sans text-muted">Waiting for nonce</dt>
                        <dd className="m-0 text-ink">{server?.pending ?? 'none'}</dd>
                      </>
                    )}
                    {defences.counter && (
                      <>
                        <dt className="font-sans text-muted">Highest counter</dt>
                        <dd className="m-0 text-ink">{server?.lastCounter ?? 41}</dd>
                      </>
                    )}
                    {defences.timestamp && (
                      <>
                        <dt className="font-sans text-muted">Accepts times</dt>
                        <dd className="m-0 text-ink">
                          {((server?.clock ?? 1000) - WINDOW).toLocaleString('en-GB')} to {((server?.clock ?? 1000) + WINDOW).toLocaleString('en-GB')}
                        </dd>
                      </>
                    )}
                  </dl>
                </Panel>
                <Panel title="Eve's recording" hint={current?.recorded ? 'every byte, but not the key' : 'nothing yet'}>
                  {current?.recorded ? (
                    <div className="font-mono text-sm break-all text-ink">
                      {packetLines(current.recorded).map((line) => (
                        <div key={line}>{line}</div>
                      ))}
                    </div>
                  ) : (
                    <p className="m-0 text-sm text-muted">Eve is listening.</p>
                  )}
                </Panel>
              </div>
              <CounterRow>
                <Counter label="Messages accepted" value={server?.accepted ?? 0} />
                <Counter label="Messages Eve sent" value={current ? current.rows.filter((row) => row.kind === 'message' && row.from === 'attacker').length : 0} />
                <Counter label="Now showing" value={current ? PHASE_NAME[current.phase] : 'start'} />
              </CounterRow>
              {finished && (
                <Verdict
                  good={!trace.replayAccepted}
                  title={trace.replayAccepted ? `The replay worked: ${trace.scenario.harm.toLowerCase()}` : 'The replay failed'}
                >
                  {trace.replayAccepted
                    ? defences.timestamp
                      ? `The timestamp was still within ${WINDOW} seconds, so the recording passed. Add a counter or a nonce to close that gap, or replay later.`
                      : 'Nothing in the message tells an old copy from a new one. Turn on a nonce, a timestamp or a counter and play again.'
                    : 'The recording was refused, and editing it broke the MAC. Each real message can be used once.'}
                </Verdict>
              )}
            </SimLayout>
          </div>
        ) : (
          <Prose>Fix the input above to see the steps.</Prose>
        )}
      </Card>

      <Card title="The three defences side by side" subtitle="Each one makes a recorded message stale. They cost different things.">
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="Nonce" hint="challenge and response">
            <Prose>
              The server sends a random number it has never used, and the client puts it inside the MAC. A recording answers an old challenge, so it is useless. It
              costs one extra message each time, and the server must remember the challenge it is waiting for.
            </Prose>
          </Panel>
          <Panel title="Timestamp" hint="fresh for a short time">
            <Prose>
              The client puts the time inside the MAC and the server refuses old messages. No extra message is needed, but both clocks must agree, and a replay
              inside the window still works.
            </Prose>
          </Panel>
          <Panel title="Counter" hint="always going up">
            <Prose>
              The client puts a number inside the MAC that goes up by one each time, and the server remembers the highest it has seen. No clocks are needed, but
              both sides must store the counter and keep it in step.
            </Prose>
          </Panel>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'The client proves it holds the shared key by adding a MAC: a short tag computed from the message and the key. Without the key nobody can make a valid tag.',
          'A MAC proves who wrote a message, not when. A recorded message keeps its valid tag for ever, so sending it again works unless something else stops it.',
          'A nonce stops it: the server sends a fresh random challenge, and only an answer that contains that challenge and a valid MAC is accepted.',
          'A timestamp or a counter inside the message also stops it, as long as the MAC covers that field. The server refuses anything too old or any counter it has seen.',
          'Eve cannot just edit the field, because any change breaks the MAC and she has no key to make a new one.',
          'Car key fobs, payment cards and login protocols all use one of these ideas. Systems without them have been opened with nothing more than a radio recorder.',
        ]}
      />
    </>
  );
}
