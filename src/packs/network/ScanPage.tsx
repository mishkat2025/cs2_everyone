// The page for port scanning: the host's twelve ports as squares that fill
// with the scanner's verdict, the packets of the probe in progress, and
// beside them what the host's logs and an intrusion detector record.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, PresetButton, StepNote, Swatch, cx } from '../../components/ui';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Choice, LogList, Mark, OnOff, Presets, SequenceDiagram } from './parts';
import { scanTrace } from './trace';
import { DETECTOR_THRESHOLD, HOST, LANES, NO_DEFENCES, PORTS, RATE_LIMIT, SCANNER, run, type Defences, type PortState, type ScanKind } from './scan';

const o: PortState = 'open';
const c: PortState = 'closed';
const f: PortState = 'filtered';

const PRESETS: { label: string; states: PortState[] }[] = [
  { label: 'A careless server', states: [c, o, o, f, c, o, c, f, o, o, f, o] },
  { label: 'Every service left on', states: [o, o, o, o, o, o, o, o, o, o, o, o] },
  { label: 'Only the web ports answer', states: [f, f, f, f, f, o, f, f, o, f, f, f] },
  { label: 'No firewall at all', states: [c, o, c, c, c, o, c, c, o, o, c, c] },
];

const KINDS: { id: ScanKind; label: string }[] = [
  { id: 'connect', label: 'Connect scan' },
  { id: 'syn', label: 'SYN scan' },
];

const NEXT: Record<PortState, PortState> = { open: 'closed', closed: 'filtered', filtered: 'open' };
const markTone = { open: 'good', closed: 'quiet', filtered: 'violet' } as const;
// Written out in full so Tailwind can see the class names.
const squareClass: Record<PortState, string> = {
  open: 'border-done bg-key-soft',
  closed: 'border-line-strong bg-bar/40',
  filtered: 'border-violet bg-violet-soft',
};
const dotClass: Record<PortState, string> = {
  open: 'border-done bg-done',
  closed: 'border-line-strong bg-bar',
  filtered: 'border-violet bg-violet',
};

/** A row of twelve small squares: what a scan believes about each port. */
function VerdictRow({ verdicts, label }: { verdicts: PortState[]; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="img" aria-label={label}>
      {verdicts.map((verdict, i) => (
        <span key={i} className={cx('flex h-9 w-12 items-center justify-center rounded-md border font-mono text-xs font-semibold', dotClass[verdict], verdict === 'closed' ? 'text-ink' : 'text-on-signal')}>
          {PORTS[i].number}
        </span>
      ))}
    </div>
  );
}

export function ScanPage() {
  const [states, setStates] = useState<PortState[]>(PRESETS[0].states);
  const [kind, setKind] = useState<ScanKind>('connect');
  const [defences, setDefences] = useState<Defences>(NO_DEFENCES);

  const trace = useMemo(() => run({ states, kind, defences }), [states, kind, defences]);
  const undefended = useMemo(() => run({ states, kind, defences: NO_DEFENCES }), [states, kind]);
  // The same host scanned the other way, for the side-by-side card.
  const otherKind = useMemo(() => run({ states, kind: kind === 'connect' ? 'syn' : 'connect', defences }), [states, kind, defences]);
  const byKind = { connect: kind === 'connect' ? trace : otherKind, syn: kind === 'syn' ? trace : otherKind };
  const { steps } = trace;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps written out as text, for the list under the step note.
  const log = useMemo(() => (trace.error || steps.length === 0 ? undefined : scanTrace(trace, { states, kind, defences })), [trace, steps, states, kind, defences]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const verdicts = current?.verdicts ?? PORTS.map(() => null);
  const anyDefence = defences.closeUnused || defences.defaultDeny || defences.rateLimit;
  const set = (change: Partial<Defences>) => setDefences((now) => ({ ...now, ...change }));

  return (
    <>
      <PageHeader
        tags={['Security', 'Networks']}
        title="Port scanning"
        summary="A port is a numbered door on a computer, and each service waits behind its own. A scanner knocks on every door and works out, from the answer or the silence, which ones lead somewhere. It is the first thing an attacker does, and the first thing a defender should do to their own machines."
        stats={[
          { label: 'Ports per host', value: '65,535' },
          { label: 'Open port answers', value: 'SYN-ACK' },
          { label: 'Closed port answers', value: 'RST' },
          { label: 'Filtered port', value: 'silence' },
        ]}
        simplified="The pretend host has twelve ports instead of 65,535, and the scan sends TCP probes only, in order, retrying a silent port once. UDP scans, timing and the many other probe types real scanners use are left out, and the detector here simply counts ports per second."
      />

      <Card title="The host and the scan" subtitle={`A pretend host, ${HOST.name} at ${HOST.ip}. Nothing here leaves this page.`}>
        <div className="flex flex-wrap items-start gap-x-10 gap-y-5">
          <Choice
            label="Kind of scan"
            options={KINDS}
            current={kind}
            onChange={setKind}
            help={
              kind === 'connect'
                ? 'Finishes the handshake on every open port, the way an ordinary program connects.'
                : 'Stops after the SYN-ACK and never finishes the handshake. Needs permission to build raw packets.'
            }
          />
          <div className="min-w-0 flex-1 basis-96">
            <span className="mb-1.5 block text-sm font-medium text-ink">The host's ports. Press one to change how it answers.</span>
            <div className="flex flex-wrap gap-2">
              {PORTS.map((port, i) => (
                <PresetButton key={port.number} onClick={() => setStates(states.map((state, at) => (at === i ? NEXT[state] : state)))}>
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-ink">
                      {port.number} {port.service}
                    </span>
                    <Mark tone={markTone[states[i]]}>{states[i]}</Mark>
                  </span>
                </PresetButton>
              ))}
            </div>
            <span className="mt-1.5 block max-w-[72ch] text-sm text-muted">
              Open: a program is listening. Closed: nothing is listening. Filtered: a firewall drops the packets before they arrive.
            </span>
          </div>
        </div>
        {trace.error && <ErrorNote>{trace.error}</ErrorNote>}
        <Presets>
          {PRESETS.map((preset) => (
            <PresetButton key={preset.label} onClick={() => setStates(preset.states)}>
              {preset.label}
            </PresetButton>
          ))}
        </Presets>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">Being probed</Swatch>
            <Swatch className="bg-done">Open</Swatch>
            <Swatch className="bg-bar">Closed</Swatch>
            <Swatch className="bg-violet">Filtered</Swatch>
            <Swatch className="bg-danger">Scanner's packet</Swatch>
            <Swatch className="bg-cipher">Host's answer</Swatch>
          </Legend>
        }
      >
        <div role="region" aria-label="Port scanning, step by step" className="flex flex-col gap-5">
          <PlayerControls player={player} />

          {/* Side by side only from 2xl, where the port squares and the packets still get room. */}
          <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <div className="flex min-w-0 flex-col gap-4">
              <div className="stage-grid min-w-0 rounded-xl border border-line p-3 sm:p-4">
                <p className="m-0 mb-3 text-sm font-semibold text-ink-2">What the scanner knows about {HOST.ip}</p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {PORTS.map((port, i) => {
                    const verdict = verdicts[i];
                    const probing = current?.port === i && !current.decided;
                    const justDecided = current?.port === i && current.decided;
                    return (
                      <div
                        key={port.number}
                        className={cx(
                          'flex aspect-square min-w-0 flex-col items-start justify-between rounded-lg border p-2 transition-colors duration-200',
                          verdict ? squareClass[verdict] : 'border-dashed border-line-strong bg-sunken',
                          (probing || justDecided) && 'outline-2 outline-offset-1 outline-compare',
                        )}
                      >
                        <span className="font-mono text-xl leading-none font-bold text-ink">{port.number}</span>
                        <span className="font-mono text-sm text-ink-2">{port.service}</span>
                        {verdict ? <Mark tone={markTone[verdict]}>{verdict}</Mark> : probing ? <Mark tone="now">probing</Mark> : <span className="font-mono text-sm leading-5 text-muted">not tried</span>}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="stage-grid min-w-0 rounded-xl border border-line p-3">
                <p className="m-0 mb-1 text-sm font-semibold text-ink-2">
                  {current && current.port >= 0 ? `Packets for port ${PORTS[current.port].number}` : 'Packets for the port being probed'}
                </p>
                <SequenceDiagram
                  lanes={LANES}
                  messages={current?.messages ?? []}
                  shown={current?.shown ?? 0}
                  minRows={4}
                  width={640}
                  minWidth="min-w-[600px]"
                  label={`Packets between the scanner ${SCANNER.ip} and the host ${HOST.ip} for the port being probed`}
                />
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <StepNote>
                {current
                  ? current.note
                  : `Press play, or step forward, to watch a ${kind === 'connect' ? 'connect' : 'SYN'} scan knock on all ${PORTS.length} ports of ${HOST.name}, lowest number first.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <Panel title="Service logs on the host" hint="what each program recorded">
                <LogList lines={current?.appLog ?? []} fresh={current?.fresh[0]} empty="Nothing logged yet" />
              </Panel>
              <Panel title="Firewall log" hint="packets it refused">
                <LogList lines={current?.firewallLog ?? []} fresh={current?.fresh[1]} empty="Nothing dropped yet" />
              </Panel>
              <Panel title="Intrusion detector" hint={`alarm at ${DETECTOR_THRESHOLD} ports from one sender`}>
                <div className="mb-2 flex flex-wrap items-center gap-1.5" role="img" aria-label={`${current?.portsSeen ?? 0} different ports tried so far`}>
                  {PORTS.map((port, i) => (
                    <span
                      key={port.number}
                      className={cx(
                        'h-4 w-4 rounded-sm border transition-colors duration-200',
                        i < (current?.portsSeen ?? 0) ? (i + 1 >= DETECTOR_THRESHOLD ? 'border-danger bg-danger' : 'border-compare bg-compare') : 'border-line-strong',
                      )}
                    />
                  ))}
                  <span className="ml-1 font-mono text-sm text-ink-2">{current?.portsSeen ?? 0} ports tried</span>
                </div>
                <LogList lines={current?.detectorLog ?? []} fresh={current?.fresh[2]} empty="Quiet so far" />
              </Panel>

              <CounterRow>
                <Counter label="Packets sent" value={current?.sent ?? 0} />
                <Counter label="Open ports found" value={verdicts.filter((verdict) => verdict === 'open').length} />
                <Counter label="Service log lines" value={current?.appLog.length ?? 0} />
                <Counter label="Detector" value={current?.alarm ? 'alarm' : 'quiet'} />
              </CounterRow>
            </div>
          </div>
        </div>
      </Card>

      {!trace.error && (
        <Card title="Connect scan and SYN scan side by side" subtitle="The same host, with the same defences, scanned both ways.">
          <div className="grid gap-4 lg:grid-cols-2">
            {KINDS.map(({ id, label }) => {
              const result = byKind[id];
              return (
                <div key={id} className={cx('min-w-0 rounded-lg border p-4', id === kind ? 'border-line-strong bg-raised' : 'border-line bg-sunken')}>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 text-base font-semibold text-ink">{label}</h3>
                    {id === kind && <Mark tone="quiet">shown above</Mark>}
                  </div>
                  <VerdictRow
                    verdicts={result.verdicts}
                    label={`${label} verdicts: ${result.found.length} open, ${result.verdicts.filter((verdict) => verdict === 'closed').length} closed, ${result.verdicts.filter((verdict) => verdict === 'filtered').length} filtered`}
                  />
                  <div className="mt-4">
                    <CounterRow>
                      <Counter label="Packets the scanner sent" value={result.sent} />
                      <Counter label="Lines in the service logs" value={result.appLines} />
                      <Counter label="Detector" value={result.alarmAt === undefined ? 'quiet' : `alarm at ${result.alarmAt}`} />
                    </CounterRow>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-4 mb-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
            Both scans reach the same verdicts, because the SYN-ACK alone gives an open port away. The SYN scan sends one packet
            fewer per open port and never hands a connection to the service, so the service logs stay empty. The intrusion
            detector watches packets, not services, and sees both.
          </p>
        </Card>
      )}

      <Card title="Defend the host" subtitle="Switch a defence on and the scan above runs again against the protected host.">
        <div className="flex flex-wrap items-start gap-x-10 gap-y-5">
          <OnOff
            label="Close unused ports"
            on={defences.closeUnused}
            onChange={(on) => set({ closeUnused: on })}
            help="Switch off every service nothing needs, such as ftp, telnet and the spare web server on 8080."
          />
          <OnOff
            label="Default-deny firewall"
            on={defences.defaultDeny}
            onChange={(on) => set({ defaultDeny: on })}
            help="Drop everything from outside except the two public web ports, 80 and 443."
          />
          <OnOff
            label="Rate limiting"
            on={defences.rateLimit}
            onChange={(on) => set({ rateLimit: on })}
            help={`Block a sender for ten minutes once it tries more than ${RATE_LIMIT} new connections in a second.`}
          />
        </div>

        {!trace.error && (
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {[
              { name: 'Without defences', result: undefended, on: !anyDefence },
              { name: 'With the defences chosen above', result: trace, on: anyDefence },
            ].map(({ name, result, on }) => (
              <div key={name} className={cx('min-w-0 rounded-lg border p-4', on ? 'border-line-strong bg-raised' : 'border-line bg-sunken')}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="m-0 text-base font-semibold text-ink">{name}</h3>
                  {on && <Mark tone="quiet">shown above</Mark>}
                </div>
                <VerdictRow
                  verdicts={result.verdicts}
                  label={`The scanner's verdicts: ${result.verdicts.filter((verdict) => verdict === 'open').length} open, ${result.verdicts.filter((verdict) => verdict === 'closed').length} closed, ${result.verdicts.filter((verdict) => verdict === 'filtered').length} filtered`}
                />
                <p className="mt-3 mb-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
                  The scanner finds {result.found.length} open {result.found.length === 1 ? 'port' : 'ports'}
                  {result.found.length > 0 && <span className="font-mono text-ink"> ({result.found.join(', ')})</span>}
                  {result.missed.length > 0 && (
                    <>
                      {' '}
                      and cannot see <span className="font-mono text-ink">{result.missed.join(', ')}</span>
                    </>
                  )}
                  . {result.alarmAt === undefined ? 'The detector stays quiet.' : `The detector raises its alarm at port ${result.alarmAt}.`}
                </p>
              </div>
            ))}
          </div>
        )}
        <p className="mt-4 mb-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          None of these hides a public service: the web ports have to answer or the site is down. The aim is that a scan shows a
          stranger only what you meant to show, and that you hear about it. A patient scanner can stay under a rate limit by
          trying one port a minute, which is why the detector and the logs still matter.
        </p>
      </Card>

      <HowItWorks
        steps={[
          'Every TCP service listens on a numbered port: 22 for ssh, 80 and 443 for the web. To find out what a machine runs, a scanner sends a SYN, the first segment of a handshake, to each port in turn.',
          'If a program is listening, the host answers SYN-ACK: the port is open. If nothing is listening, the operating system answers RST: closed. If a firewall drops the SYN, nothing comes back at all: filtered.',
          'A connect scan finishes the handshake with an ACK and then hangs up. It needs no special rights, but the service is handed a real connection and may log it.',
          'A SYN scan answers the SYN-ACK with RST instead. The handshake never finishes, so the service never hears of it. It is quieter in the service logs and sends fewer packets.',
          `Neither scan is invisible on the wire. A detector that counts how many different ports one sender tries sees both kinds, here after ${DETECTOR_THRESHOLD} ports.`,
          'The defence is to have less to find: switch off what nothing needs, let a firewall refuse everything that is not on a short list, and slow down senders that knock on many doors.',
          'Scan only machines you own or have written permission to test. Scanning your own hosts is how you find the forgotten service before someone else does.',
        ]}
      />
    </>
  );
}
