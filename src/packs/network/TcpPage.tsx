// The page for the TCP handshake and the SYN flood: a sequence diagram of
// every segment, the server's queue of half-open connections drawn as slots,
// and a switch that turns SYN cookies on.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, PresetButton, StepNote, Swatch, cx } from '../../components/ui';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Mark, NumberBox, OnOff, PhaseStrip, Presets, SequenceDiagram } from './parts';
import { LANES, MAX_BACKLOG, MAX_FORGED, MIN_BACKLOG, MSS_TABLE, SERVER, run, type Cookie, type HalfOpen, type Phase, type TcpStep } from './tcp';
import { tcpTrace } from './trace';
import { wholeNumber } from './wire';

const PRESETS = [
  { label: 'Flood fills the queue', backlog: '5', forged: '6', cookies: false },
  { label: 'Small flood, queue survives', backlog: '5', forged: '3', cookies: false },
  { label: 'Same flood with SYN cookies', backlog: '5', forged: '6', cookies: true },
  { label: 'Handshake only', backlog: '5', forged: '0', cookies: false },
];

const PHASES: { id: Phase; label: string }[] = [
  { id: 'first', label: '1. A real client connects' },
  { id: 'flood', label: '2. The attacker floods' },
  { id: 'second', label: '3. Another real client tries' },
];

/** One slot of the queue: free, held for a real client, or held by a forged SYN. */
function SlotBox({ index, entry, changed }: { index: number; entry: HalfOpen | null; changed: boolean }) {
  return (
    <div
      className={cx(
        'flex min-h-24 min-w-0 flex-col gap-1 rounded-lg border px-2.5 py-2 transition-colors duration-200',
        !entry && 'border-dashed border-line-strong bg-sunken',
        entry?.who === 'client' && 'border-plain bg-plain-soft',
        entry?.who === 'attacker' && 'border-danger bg-danger-soft',
        changed && 'outline-2 outline-compare',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-sm text-muted">slot {index + 1}</span>
        {changed && <Mark tone="now">{entry ? 'new' : 'freed'}</Mark>}
      </div>
      {entry ? (
        <>
          <span className="font-mono text-sm font-semibold break-all text-ink">{entry.from}</span>
          <span className="text-sm text-ink-2">{entry.who === 'attacker' ? 'forged, waits for ever' : `${entry.name}, waiting for ACK`}</span>
        </>
      ) : (
        <span className="text-sm text-muted">free</span>
      )}
    </div>
  );
}

const bits = (value: number, width: number) => value.toString(2).padStart(width, '0').split('');

/**
 * The 32 bits of a SYN cookie, split into the three fields the server packs
 * into it. Before the first cookie the cells are empty, so the panel already
 * has its final size and nothing below it moves when the first one arrives.
 */
function CookieBits({ cookie }: { cookie?: Cookie }) {
  const empty = (width: number) => Array<string>(width).fill('');
  const fields = [
    { name: 'clock', value: cookie ? String(cookie.clock) : 'none yet', cells: cookie ? bits(cookie.clock, 5) : empty(5), fill: 'border-violet bg-violet-soft' },
    {
      name: 'segment size',
      value: cookie ? String(MSS_TABLE[cookie.mss]) : 'none yet',
      cells: cookie ? bits(cookie.mss, 3) : empty(3),
      fill: 'border-cyan bg-cyan-soft',
    },
    {
      name: 'keyed hash',
      value: cookie ? `0x${cookie.hash.toString(16).padStart(6, '0')}` : 'none yet',
      cells: cookie ? bits(cookie.hash, 24) : empty(24),
      fill: 'border-key bg-key-soft',
    },
  ];
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-3">
      {fields.map((field) => (
        <div key={field.name} className="min-w-0">
          <div className="flex flex-wrap gap-px">
            {field.cells.map((bit, i) => (
              <span
                key={i}
                className={cx(
                  'flex h-7 w-4 items-center justify-center rounded-sm border font-mono text-xs text-ink transition-colors duration-200',
                  cookie ? field.fill : 'border-dashed border-line-strong',
                )}
              >
                {bit}
              </span>
            ))}
          </div>
          <span className="mt-1 block text-sm text-ink-2">
            {field.name}: <span className="font-mono text-ink">{field.value}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

export function TcpPage() {
  const [isn, setIsn] = useState('1000');
  const [backlog, setBacklog] = useState('5');
  const [forged, setForged] = useState('6');
  const [cookies, setCookies] = useState(false);

  const input = useMemo(
    () => ({ clientIsn: wholeNumber(isn) ?? -1, backlog: wholeNumber(backlog) ?? -1, forged: wholeNumber(forged) ?? -1, cookies }),
    [isn, backlog, forged, cookies],
  );
  const trace = useMemo(() => run(input), [input]);
  const { steps, messages } = trace;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps written out as text, for the list under the step note.
  const log = useMemo(() => (trace.error || steps.length === 0 ? undefined : tcpTrace(trace, input)), [trace, steps, input]);

  const current: TcpStep | undefined = player.step > 0 ? steps[player.step - 1] : undefined;
  // The cookie of this step, or else the last one made, so the cookie panel never comes and goes while playing.
  const cookieShown = current?.cookie ?? steps.slice(0, player.step).reverse().find((step) => step.cookie)?.cookie;
  const slots = wholeNumber(backlog) ?? 0;
  const queue = current?.queue ?? Array<HalfOpen | null>(trace.error ? 0 : slots).fill(null);
  const used = queue.filter(Boolean).length;

  // The same flood with the defence the other way round, for the comparison card.
  const other = useMemo(
    () => run({ clientIsn: wholeNumber(isn) ?? -1, backlog: wholeNumber(backlog) ?? -1, forged: wholeNumber(forged) ?? -1, cookies: !cookies }),
    [isn, backlog, forged, cookies],
  );
  const plainRun = cookies ? other : trace;
  const cookieRun = cookies ? trace : other;

  return (
    <>
      <PageHeader
        tags={['Security', 'Networks']}
        title="TCP handshake and SYN flood"
        summary="Before two computers exchange data over TCP they swap three short segments to agree on starting numbers. The server has to remember every handshake it has started, and an attacker can fill that memory with handshakes that never finish."
        stats={[
          { label: 'Handshake', value: '3 segments' },
          { label: 'Sequence numbers', value: '32 bits' },
          { label: 'Attack known since', value: '1996' },
          { label: 'Defence', value: 'SYN cookies' },
        ]}
        simplified="The server's queue has a few slots and the attacker sends at most ten SYNs, where real servers hold hundreds and floods send thousands a second. Segments show only their flags and numbers: windows, options, timers and retries are left out, without SYN cookies the server's own starting numbers are fixed (5000 and 9000) instead of random, and the cookie uses a stand-in keyed hash."
      />

      <Card title="The server, the flood and the defence">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <NumberBox label="Client A's first sequence number" value={isn} onChange={setIsn} min={0} help="Real ones are random 32-bit numbers." />
          <NumberBox
            label="Slots in the server's queue"
            value={backlog}
            onChange={setBacklog}
            min={MIN_BACKLOG}
            max={MAX_BACKLOG}
            help={`${MIN_BACKLOG} to ${MAX_BACKLOG}. Real servers have a few hundred.`}
          />
          <NumberBox
            label="Forged SYNs the attacker sends"
            value={forged}
            onChange={setForged}
            min={0}
            max={MAX_FORGED}
            help={`0 to ${MAX_FORGED}. A real flood sends thousands a second.`}
          />
          <OnOff
            label="Defence: SYN cookies"
            on={cookies}
            onChange={setCookies}
            help="The server answers every SYN but remembers nothing until the final ACK comes back."
          />
        </div>
        {trace.error && <ErrorNote>{trace.error}</ErrorNote>}
        <Presets>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setBacklog(preset.backlog);
                setForged(preset.forged);
                setCookies(preset.cookies);
              }}
            >
              {preset.label}
            </PresetButton>
          ))}
        </Presets>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-plain">Real client</Swatch>
            <Swatch className="bg-cipher">Server's reply</Swatch>
            <Swatch className="bg-danger">Forged or dropped</Swatch>
            <Swatch className="bg-done">Connected</Swatch>
            {cookies && (
              <>
                <Swatch className="bg-violet">Cookie: clock</Swatch>
                <Swatch className="bg-cyan">Cookie: segment size</Swatch>
                <Swatch className="bg-key">Cookie: keyed hash</Swatch>
              </>
            )}
          </Legend>
        }
      >
        {steps.length === 0 ? (
          <p className="m-0 text-base text-ink-2">Fix the values above to see the steps.</p>
        ) : (
          <div role="region" aria-label="TCP handshake and SYN flood, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <PhaseStrip phases={PHASES} current={current?.phase} reached={PHASES.map((phase) => phase.id).filter((id) => steps.some((step) => step.phase === id))} />

            {/* Side by side only from 2xl: below that the diagram's three lanes need the whole width. */}
            <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
              <div className="stage-grid min-w-0 rounded-xl border border-line p-3">
                <SequenceDiagram
                  lanes={LANES}
                  messages={messages}
                  shown={current?.shown ?? 0}
                  bodyHeight="max-h-[34rem]"
                  label={`Segments sent so far between the real clients, the server ${SERVER.name} and the attacker`}
                />
              </div>

              <div className="flex min-w-0 flex-col gap-4">
                <StepNote error={current?.verdict?.connected === false}>
                  {current
                    ? current.note
                    : `Press play, or step forward, to watch Client A open a connection to ${SERVER.name}.${(wholeNumber(forged) ?? 0) > 0 ? ' Then the attacker starts sending.' : ''}`}
                </StepNote>
                {log && <StepLog trace={log} player={player} />}

                <Panel title="The server's queue of half-open connections" hint={`${used} of ${queue.length} used`}>
                  {cookies && (
                    <p className="m-0 mb-3 text-sm text-ink-2">With SYN cookies on, the server never needs these slots.</p>
                  )}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-2">
                    {queue.map((entry, i) => (
                      <SlotBox key={i} index={i} entry={entry} changed={current?.changed === i} />
                    ))}
                  </div>
                </Panel>

                {cookies && (
                  <Panel
                    title={
                      current?.cookie
                        ? current.cookie.use === 'made'
                          ? 'The cookie the server sends'
                          : 'The cookie that came back'
                        : 'The last cookie the server made'
                    }
                    hint={cookieShown ? `for ${cookieShown.for}` : 'none yet'}
                  >
                    <p className="m-0 mb-3 font-mono text-lg font-semibold text-ink">seq = {cookieShown ? cookieShown.value : 'not made yet'}</p>
                    <CookieBits cookie={cookieShown} />
                  </Panel>
                )}

                <Panel title="Established connections" hint="handshake finished">
                  {current && current.established.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {current.established.map((name) => (
                        <span key={name} className="flex items-center gap-2 rounded-lg border border-done bg-key-soft px-3 py-2 font-mono text-sm font-semibold text-ink">
                          {name}
                          <Mark tone="good">open</Mark>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="m-0 py-1 text-sm text-muted">None yet</p>
                  )}
                </Panel>

                <CounterRow>
                  <Counter label="Segments sent" value={current?.shown ?? 0} />
                  <Counter label="Slots used" value={`${used}/${queue.length}`} />
                  <Counter label="SYNs dropped" value={current?.dropped ?? 0} />
                  <Counter label="Connected" value={current?.established.length ?? 0} />
                </CounterRow>
              </div>
            </div>
          </div>
        )}
      </Card>

      {!trace.error && plainRun.secondConnected !== undefined && cookieRun.secondConnected !== undefined && (
        <Card title="The same flood, with and without the defence" subtitle="What Client B finds when it arrives after the attacker's SYNs.">
          <div className="grid gap-4 lg:grid-cols-2">
            {[
              { name: 'Without SYN cookies', result: plainRun, on: !cookies },
              { name: 'With SYN cookies', result: cookieRun, on: cookies },
            ].map(({ name, result, on }) => {
              const last = result.steps[result.steps.length - 1];
              return (
                <div key={name} className={cx('min-w-0 rounded-lg border p-4', on ? 'border-line-strong bg-raised' : 'border-line bg-sunken')}>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 text-base font-semibold text-ink">{name}</h3>
                    {on && <Mark tone="quiet">shown above</Mark>}
                  </div>
                  <div className="mb-3 flex flex-wrap gap-1.5" role="img" aria-label={`Queue after the flood: ${last.queue.filter(Boolean).length} of ${last.queue.length} slots used`}>
                    {last.queue.map((entry, i) => (
                      <span
                        key={i}
                        className={cx(
                          'h-8 w-8 rounded-md border',
                          entry ? (entry.who === 'attacker' ? 'border-danger bg-danger' : 'border-plain bg-plain') : 'border-dashed border-line-strong',
                        )}
                      />
                    ))}
                  </div>
                  <p className="m-0 flex flex-wrap items-center gap-2 text-base text-ink-2">
                    <Mark tone={result.secondConnected ? 'good' : 'bad'}>{result.secondConnected ? 'connected' : 'turned away'}</Mark>
                    {result.secondConnected
                      ? `Client B gets in. ${last.queue.filter(Boolean).length} of ${last.queue.length} slots are held by forged SYNs.`
                      : `Client B is dropped ${last.dropped - result.steps.filter((step) => step.phase === 'flood').slice(-1)[0].dropped} times: every slot is held by a forged SYN.`}
                  </p>
                </div>
              );
            })}
          </div>
          <p className="mt-4 mb-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
            Other defences help too: a longer queue, a shorter wait before a half-open entry is thrown away, and filters at the
            network edge that refuse packets whose sender address cannot be real.
          </p>
        </Card>
      )}

      <HowItWorks
        steps={[
          'Every byte sent over TCP has a sequence number. The handshake exists so that each side can tell the other which number it will start from.',
          'The client sends SYN with its starting number x. The server replies SYN-ACK with its own starting number y and ack = x + 1. The client finishes with ACK, ack = y + 1.',
          'Between the SYN and the final ACK the connection is half-open, and the server keeps a note of it in a queue with a fixed number of slots.',
          'A SYN flood sends many SYNs with made-up sender addresses. The SYN-ACKs go to nobody, the final ACKs never come, and the slots stay taken until they time out.',
          'Once the queue is full the server has to drop new SYNs, including those from real clients. The attacker never needed a single reply.',
          'With SYN cookies the server packs what it would have stored into its own starting number: a clock, a segment size and a keyed hash of the addresses. A real client echoes it back in the final ACK and the server checks the hash. A forged SYN costs the server nothing.',
          'Real servers usually switch cookies on only when the queue overflows, because a cookie has no room for some TCP options.',
        ]}
      />
    </>
  );
}
