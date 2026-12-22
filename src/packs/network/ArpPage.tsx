// The page for ARP spoofing: the local network drawn as boxes and wires, with
// every machine's addresses and ARP table, the frames of the current step on
// the wires, the ARP message itself field by field, and the path a packet
// takes before and after the tables are poisoned.

import { Fragment, useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, PresetButton, SimLayout, StepNote, Swatch, cx } from '../../components/ui';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { HOSTS, MAC_TABLE, SHOP, initialTables, run, type ArpDefence, type ArpEntry, type ArpMessage, type ArpPhase, type ArpStep, type Attack, type NodeId } from './arp';
import { Choice, LogList, Mark, NetDiagram, PhaseStrip, Presets, type NetBox, type NetFlow, type NetRow } from './parts';
import { arpTrace } from './trace';

const ATTACKS: { id: Attack; label: string }[] = [
  { id: 'off', label: 'Stays quiet' },
  { id: 'victim', label: 'Poisons the victim' },
  { id: 'both', label: 'Poisons both' },
];
const DEFENCES: { id: ArpDefence; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'static', label: 'Static entries' },
  { id: 'inspection', label: 'ARP inspection' },
];
const PRESETS: { label: string; attack: Attack; defence: ArpDefence }[] = [
  { label: 'Full man in the middle', attack: 'both', defence: 'none' },
  { label: 'One direction only', attack: 'victim', defence: 'none' },
  { label: 'Static entries hold', attack: 'both', defence: 'static' },
  { label: 'The switch drops the lies', attack: 'both', defence: 'inspection' },
  { label: 'A normal day', attack: 'off', defence: 'none' },
];
const PHASES: { id: ArpPhase; label: string }[] = [
  { id: 'normal', label: '1. Ask and answer' },
  { id: 'attack', label: '2. Forged replies' },
  { id: 'after', label: '3. Where packets go now' },
];

const NAMES: Record<NodeId, string> = {
  victim: 'Victim',
  gateway: 'Gateway',
  attacker: 'Attacker',
  switch: 'Switch',
  internet: SHOP.name,
};

/* ---------- The network picture ---------- */

const WIDTH = 1240;
const HEIGHT = 760;
const WIRES: [string, string][] = [
  ['victim', 'switch'],
  ['gateway', 'switch'],
  ['attacker', 'switch'],
  ['gateway', 'internet'],
];

function tableRows(entries: ArpEntry[], host: 'victim' | 'gateway', step: ArpStep | undefined): NetRow[] {
  if (entries.length === 0) return [{ left: 'empty', state: 'empty' }];
  return entries.map((entry) => {
    const touched = step?.touched?.host === host && step.touched.ip === entry.ip ? step.touched.how : undefined;
    return {
      left: entry.ip,
      right: entry.mac,
      state: entry.poisoned ? 'bad' : touched === 'refused' ? 'good' : touched ? 'now' : 'idle',
      tag: entry.poisoned ? 'poisoned' : touched === 'refused' ? 'kept' : entry.kind,
    };
  });
}

function boxesFor(step: ArpStep | undefined, defence: ArpDefence): NetBox[] {
  const { victim, gateway, attacker } = HOSTS;
  // Before the first step the tables are as the run starts them: empty, or the static entries.
  const tables = step?.tables ?? initialTables(defence);
  const delivered = (to: NodeId) => step?.hops.find((hop) => hop.from === 'switch' && hop.to === to);
  const read = step?.read ?? [];
  const inspecting = defence === 'inspection';

  return [
    {
      id: 'victim',
      x: 10,
      y: 10,
      w: 390,
      h: 146,
      title: victim.name,
      lines: [`IP   ${victim.ip}`, `MAC  ${victim.mac}`],
      tone: 'plain',
      rowsTitle: 'ARP table',
      rows: tableRows(tables.victim, 'victim', step),
    },
    {
      id: 'gateway',
      x: 840,
      y: 10,
      w: 390,
      h: 146,
      title: `${gateway.name} (router)`,
      lines: [`IP   ${gateway.ip}`, `MAC  ${gateway.mac}`],
      tone: 'key',
      rowsTitle: 'ARP table',
      rows: tableRows(tables.gateway, 'gateway', step),
    },
    {
      id: 'switch',
      x: 465,
      y: 290,
      w: 310,
      h: 190,
      title: 'Switch',
      lines: ['delivers frames by MAC'],
      tone: 'quiet',
      rowsTitle: 'Address table',
      rows: MAC_TABLE.map(({ port, mac }) => {
        const owner = (['victim', 'gateway', 'attacker'] as const).find((id) => HOSTS[id].port === port)!;
        const hop = delivered(owner);
        return { left: `port ${port}`, right: mac, state: hop ? (hop.kind === 'bad' ? 'bad' : 'now') : 'idle' };
      }),
      mark: inspecting
        ? step?.inspection === 'drop'
          ? { text: 'dropped', tone: 'bad' }
          : { text: step?.inspection === 'pass' ? 'passed' : 'inspecting', tone: 'good' }
        : undefined,
    },
    {
      id: 'attacker',
      x: 10,
      y: 570,
      w: 390,
      h: 176,
      title: attacker.name,
      lines: [`IP   ${attacker.ip}`, `MAC  ${attacker.mac}`],
      tone: 'danger',
      rowsTitle: 'What it has read',
      rows: read.length === 0 ? [{ left: 'nothing yet', state: 'empty' }] : read.map((text) => ({ left: text, state: 'bad' as const })),
    },
    {
      id: 'internet',
      x: 840,
      y: 610,
      w: 390,
      h: 90,
      title: SHOP.name,
      lines: [`IP   ${SHOP.ip}`, 'on the internet'],
      tone: 'quiet',
    },
  ];
}

/* ---------- The ARP message, field by field ---------- */

function MessageFields({ message }: { message: ArpMessage }) {
  const fields: { group: string; name: string; value: string; lie?: boolean }[] = [
    { group: 'Ethernet frame', name: 'to', value: message.frameDst },
    { group: 'Ethernet frame', name: 'from', value: message.frameSrc },
    { group: 'ARP message', name: 'operation', value: message.op },
    { group: 'ARP message', name: 'sender MAC', value: message.senderMac },
    { group: 'ARP message', name: 'sender IP', value: message.senderIp, lie: message.forged },
    { group: 'ARP message', name: 'target MAC', value: message.targetMac },
    { group: 'ARP message', name: 'target IP', value: message.targetIp },
  ];
  return (
    <div className="flex flex-col gap-3">
      {['Ethernet frame', 'ARP message'].map((group) => (
        <div key={group}>
          <span className="mb-1 block text-sm text-muted">{group}</span>
          <div className="flex flex-wrap gap-1.5">
            {fields
              .filter((field) => field.group === group)
              .map((field) => (
                <div
                  key={field.name}
                  className={cx(
                    'min-w-0 rounded-md border px-2 py-1 transition-colors duration-200',
                    field.lie ? 'border-danger bg-danger-soft' : 'border-line-strong bg-raised',
                  )}
                >
                  <span className="flex items-center gap-1.5 text-sm text-ink-2">
                    {field.name}
                    {field.lie && <Mark tone="bad">lie</Mark>}
                  </span>
                  <span className="block font-mono text-sm font-semibold break-all text-ink">{field.value}</span>
                </div>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const Chevron = () => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-muted">
    <path d="M4 2.5l3.5 3.5L4 9.5" />
  </svg>
);

/** The machines a packet passes through, as a row of boxes. The attacker's box stands out. */
function PathRow({ label, path, current }: { label: string; path: NodeId[]; current: boolean }) {
  return (
    <div className="min-w-0">
      <span className="mb-1 flex items-center gap-2 text-sm text-ink-2">
        {label}
        {current && <Mark tone="now">this step</Mark>}
      </span>
      <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0" aria-label={`${label}: ${path.map((node) => NAMES[node]).join(', then ')}`}>
        {path.map((node, i) => (
          <Fragment key={i}>
            {i > 0 && <Chevron />}
            <li
              className={cx(
                'rounded-md border px-2 py-0.5 font-mono text-sm text-ink',
                node === 'attacker' ? 'border-danger bg-danger-soft' : 'border-line-strong bg-raised',
              )}
            >
              {NAMES[node]}
            </li>
          </Fragment>
        ))}
      </ol>
    </div>
  );
}

/* ---------- The page ---------- */

export function ArpPage() {
  const [attack, setAttack] = useState<Attack>('both');
  const [defence, setDefence] = useState<ArpDefence>('none');

  const trace = useMemo(() => run({ attack, defence }), [attack, defence]);
  const { steps } = trace;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps written out as text, for the list under the step note.
  const log = useMemo(() => (trace.error || steps.length === 0 ? undefined : arpTrace(trace, { attack, defence })), [trace, steps, attack, defence]);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;

  const flows: NetFlow[] = (current?.hops ?? []).map((hop) => ({
    from: hop.from,
    to: hop.to,
    state: hop.kind === 'bad' ? 'bad' : 'now',
    label: hop.label,
    blocked: hop.blocked,
  }));
  const boxes = boxesFor(current, defence);
  const poisonedNow = current ? [...current.tables.victim, ...current.tables.gateway].filter((entry) => entry.poisoned).length : 0;
  const forgedSoFar = steps.slice(0, player.step).filter((step) => step.message?.forged).length;
  const droppedSoFar = steps.slice(0, player.step).filter((step) => step.inspection === 'drop').length;
  // Which of the path rows the current step is drawing: ordinary packets moving out or back.
  const moving = !!current && !current.message && current.hops.length > 0;
  const outward = !!current?.hops.some((hop) => hop.from === 'victim' || hop.to === 'internet');
  const pathNow = (phase: ArpPhase, out: boolean) => moving && current?.phase === phase && outward === out;
  // The note turns red when a table is poisoned or the attacker reads something new.
  const readBefore = player.step > 1 ? steps[player.step - 2].read.length : 0;
  const alarming = !!current && (current.touched?.how === 'poisoned' || current.read.length > readBefore);

  return (
    <>
      <PageHeader
        tags={['Security', 'Networks']}
        title="ARP spoofing"
        summary="On a local network, machines find each other's hardware addresses by asking out loud and believing whoever answers. An attacker who answers falsely can make both sides send their traffic through it."
        stats={[
          { label: 'Protocol', value: 'ARP, 1982' },
          { label: 'Checks the answer', value: 'never' },
          { label: 'Reach', value: 'local network' },
          { label: 'Defence', value: 'ARP inspection' },
        ]}
        simplified="Three machines on one switch, and each forged reply is sent once. Table entries expiring, the repeated replies a real attacker sends, how the switch learns its bindings from DHCP, and IPv6's version of ARP (neighbour discovery) are left out."
      />

      <Card title="The network and the attacker" subtitle="A pretend office network. The addresses are made up and nothing leaves this page.">
        <div className="flex flex-wrap items-start gap-x-10 gap-y-5">
          <Choice
            label="The attacker"
            options={ATTACKS}
            current={attack}
            onChange={setAttack}
            help={
              attack === 'off'
                ? 'Plugged in, but sends nothing of its own.'
                : attack === 'victim'
                  ? 'Lies to the victim about the gateway only.'
                  : 'Lies to the victim about the gateway, and to the gateway about the victim.'
            }
          />
          <Choice
            label="Defence"
            options={DEFENCES}
            current={defence}
            onChange={setDefence}
            help={
              defence === 'none'
                ? 'Every machine believes every ARP reply.'
                : defence === 'static'
                  ? "The victim and the gateway have each other's address typed in by hand, and ignore replies about it."
                  : 'The switch knows which addresses belong to each port, and drops ARP messages that claim otherwise.'
            }
          />
        </div>
        {trace.error && <ErrorNote>{trace.error}</ErrorNote>}
        <Presets>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setAttack(preset.attack);
                setDefence(preset.defence);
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
            <Swatch className="bg-compare">Frames in this step</Swatch>
            <Swatch className="bg-danger">Forged, or going to the attacker</Swatch>
            <Swatch className="bg-done">Kept or passed by a defence</Swatch>
            <Swatch className="bg-plain">Victim</Swatch>
            <Swatch className="bg-key">Real gateway</Swatch>
          </Legend>
        }
      >
        {steps.length === 0 ? (
          <p className="m-0 text-base text-ink-2">Choose an attacker and a defence above to see the steps.</p>
        ) : (
          <div role="region" aria-label="ARP spoofing, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <PhaseStrip phases={PHASES} current={current?.phase} reached={PHASES.map((phase) => phase.id).filter((id) => steps.some((step) => step.phase === id))} />
            <SimLayout>
              <div className="stage-grid min-w-0 rounded-xl border border-line p-2">
                <NetDiagram
                  width={WIDTH}
                  height={HEIGHT}
                  boxes={boxes}
                  wires={WIRES}
                  flows={flows}
                  label="The local network: the victim, the gateway, the attacker and the switch, with their addresses and ARP tables"
                />
              </div>
              <StepNote error={alarming}>
                {current ? current.note : `Press play, or step forward, to watch the victim find the gateway's hardware address and send a packet to ${SHOP.name}.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <div className="grid gap-4 xl:grid-cols-2">
                <Panel title="The ARP message in this step" hint={current?.message ? (current.message.forged ? 'forged' : current.message.op) : undefined}>
                  {current?.message ? (
                    <MessageFields message={current.message} />
                  ) : (
                    <p className="m-0 py-1 text-sm text-muted">{current ? 'No ARP message in this step: ordinary packets are moving.' : 'Nothing sent yet.'}</p>
                  )}
                </Panel>
                <Panel title={`A packet to ${SHOP.name}`} hint="the machines it passes">
                  <div className="flex flex-col gap-3">
                    <PathRow label="Before the attack, out" path={trace.paths.before.out} current={pathNow('normal', true)} />
                    <PathRow label="Before the attack, back" path={trace.paths.before.back} current={pathNow('normal', false)} />
                    {trace.paths.after && (
                      <>
                        <PathRow label="After the forged replies, out" path={trace.paths.after.out} current={pathNow('after', true)} />
                        <PathRow label="After the forged replies, back" path={trace.paths.after.back} current={pathNow('after', false)} />
                      </>
                    )}
                  </div>
                </Panel>
              </div>

              {defence === 'inspection' && (
                <Panel title="The switch's inspection log" hint="each ARP message checked against its port">
                  <LogList lines={current?.inspectionLog ?? []} fresh={current?.inspection ? 1 : 0} empty="Nothing checked yet" />
                </Panel>
              )}

              <CounterRow>
                <Counter label="Forged replies sent" value={forgedSoFar} />
                <Counter label="Dropped by the switch" value={droppedSoFar} />
                <Counter label="Poisoned entries" value={poisonedNow} />
                <Counter label="Packets the attacker read" value={current?.read.length ?? 0} />
              </CounterRow>
            </SimLayout>
          </div>
        )}
      </Card>

      <Card title="Stopping it" subtitle="Each defence stops the same forged replies in a different place.">
        <div className="grid gap-4 xl:grid-cols-3">
          {[
            {
              name: 'Static entries',
              text: "An administrator types the gateway's hardware address into each machine. ARP replies never change a static entry. It works, but every machine needs updating by hand whenever a network card is replaced.",
            },
            {
              name: 'ARP inspection on the switch',
              text: 'The switch learns which IP and hardware address belong to each port by watching the server that hands out addresses (DHCP), and drops any ARP message that claims something else. Nothing changes on the machines.',
            },
            {
              name: 'Encryption above it',
              text: 'TLS (the padlock in the browser) does not stop the redirection, but an attacker in the middle then sees only scrambled bytes and cannot change them unnoticed.',
            },
          ].map((item) => (
            <div key={item.name} className="min-w-0 rounded-lg border border-line bg-sunken p-4">
              <h3 className="m-0 mb-2 text-base font-semibold text-ink">{item.name}</h3>
              <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">{item.text}</p>
            </div>
          ))}
        </div>
      </Card>

      <HowItWorks
        steps={[
          'Inside a local network, frames are delivered by hardware address (MAC address), not by IP address. A switch only reads the hardware address.',
          'To send to an IP address, a machine needs the matching hardware address. ARP finds it: the machine broadcasts "who has this IP?" and the owner replies.',
          'Answers are kept in an ARP table for a minute or so, so the question is not asked for every packet.',
          'ARP has no proof of who sent a reply, and most machines accept replies they never asked for, overwriting what they had.',
          'An attacker on the same network sends forged replies: to the victim, "the gateway is at my address", and to the gateway, "the victim is at my address". Both now send their frames to the attacker, who reads and passes them on.',
          'Static entries make a machine ignore replies. ARP inspection lets the switch drop replies whose sender does not match the port they came from.',
        ]}
      />
    </>
  );
}
