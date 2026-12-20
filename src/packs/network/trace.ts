// Wraps the network pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// page's own `run` function stays the only place where its steps are made. The picture of a step is the step
// itself (it already holds everything the page draws for it), and every sentence is the step's own note, or is
// built from fields the step already holds, or reuses a sentence the page already shows.

import type { Trace, TraceStep } from '../../engine/trace';
import { HOSTS, SHOP, initialTables, type ArpEntry, type ArpPhase, type ArpStep, type ArpTrace, type Attack, type ArpDefence } from './arp';
import { ADDRESSES, NAME, type DnsInput, type DnsPhase, type DnsStep, type DnsTrace } from './dns';
import { describePacket, type Action, type FirewallStep, type FirewallTrace, type Packet, type Rule } from './firewall';
import { PORTS, type PortState, type ScanInput, type ScanStep, type ScanTrace } from './scan';
import type { Phase, TcpInput, TcpStep, TcpTrace } from './tcp';

/** Builds one trace step. The sentence read out is the step's number, its note and any extra facts. */
function traceStep<S, E>(
  i: number,
  total: number,
  step: S & { note: string },
  event: E,
  counters: Record<string, number>,
  explain: { why?: string; next?: string },
  extra = '',
): TraceStep<S, E> {
  return {
    index: i + 1,
    event,
    change: step,
    counters,
    explain: { what: step.note, ...(explain.why ? { why: explain.why } : {}), ...(explain.next ? { next: explain.next } : {}) },
    a11y: `Step ${i + 1} of ${total}: ${step.note}${extra}`,
  };
}

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

// ---------------------------------------------------------------- TCP handshake and SYN flood

export type TcpEvent = { type: Phase; segments: number; slot?: number; cookie?: 'made' | 'checked'; connected?: boolean };
export type TcpTraceShape = Trace<TcpInput, TcpStep, TcpEvent>;

/** Why a step happens, from the page's own explanations of each part of the run. */
const tcpWhy = (step: TcpStep, cookies: boolean): string | undefined => {
  if (step.phase === 'flood')
    return cookies
      ? 'With SYN cookies the server answers every SYN but remembers nothing until the final ACK comes back.'
      : 'A SYN flood sends many SYNs with made-up sender addresses. The SYN-ACKs go to nobody, the final ACKs never come, and the slots stay taken until they time out.';
  if (step.verdict?.connected === false)
    return 'Once the queue is full the server has to drop new SYNs, including those from real clients. The attacker never needed a single reply.';
  return undefined;
};

export function tcpTrace(run: TcpTrace, input: TcpInput): TcpTraceShape {
  const total = run.steps.length;
  const steps = run.steps.map((step, i) => {
    const following = run.steps[i + 1];
    const sentNext = following && following.shown > step.shown ? run.messages[following.shown - 1] : undefined;
    const used = step.queue.filter(Boolean).length;
    const event: TcpEvent = { type: step.phase, segments: step.shown };
    if (step.changed !== undefined) event.slot = step.changed;
    if (step.cookie) event.cookie = step.cookie.use;
    if (step.verdict) event.connected = step.verdict.connected;
    return traceStep(
      i,
      total,
      step,
      event,
      { segments: step.shown, dropped: step.dropped, connected: step.established.length },
      { why: tcpWhy(step, input.cookies), next: sentNext ? `Next, the segment "${sentNext.label}" is sent.` : undefined },
      ` Queue: ${used} of ${step.queue.length} slots used.`,
    );
  });
  const last = run.steps[total - 1];
  const held = last.queue.filter((slot) => slot?.who === 'attacker').length;
  const handshake = run.messages.slice(0, 3).map((message) => message.label).join(', then ');
  const summary =
    run.secondConnected === undefined
      ? `Client A is connected after three segments: ${handshake}.`
      : run.secondConnected
        ? `Client B gets in. ${held} of ${last.queue.length} slots are held by forged SYNs, and ${plural(last.dropped, 'SYN was', 'SYNs were')} dropped.`
        : `Client B is turned away: all ${last.queue.length} slots are held by forged SYNs, and ${plural(last.dropped, 'SYN was', 'SYNs were')} dropped.`;
  return {
    id: 'tcp-handshake',
    version: 1,
    input,
    initial: { note: '', phase: 'first', shown: 0, queue: Array(input.backlog).fill(null), established: [], dropped: 0 },
    steps,
    result: { summary, stats: steps[total - 1].counters },
  };
}

// ---------------------------------------------------------------- Port scanning

export type ScanEvent = { type: 'probe' | 'verdict' | 'summary'; port: number; verdict?: PortState };
export type ScanTraceShape = Trace<ScanInput, ScanStep, ScanEvent>;

/** How each answer is read, in the page's own words. */
const scanWhy: Record<PortState, string> = {
  open: 'If a program is listening, the host answers SYN-ACK: the port is open.',
  closed: 'If nothing is listening, the operating system answers RST: the port is closed.',
  filtered: 'If a firewall drops the SYN, nothing comes back at all: the port is filtered.',
};

export function scanTrace(run: ScanTrace, input: ScanInput): ScanTraceShape {
  const total = run.steps.length;
  const steps = run.steps.map((step, i) => {
    const verdict = step.port >= 0 && step.decided ? step.verdicts[step.port] ?? undefined : undefined;
    const port = step.port >= 0 ? PORTS[step.port].number : -1;
    const event: ScanEvent = step.port < 0 ? { type: 'summary', port } : verdict ? { type: 'verdict', port, verdict } : { type: 'probe', port };
    const following = run.steps[i + 1];
    const next =
      following && following.port !== step.port
        ? following.port >= 0
          ? `Next, the scanner moves on to port ${PORTS[following.port].number} (${PORTS[following.port].service}).`
          : 'Next, the scan is over.'
        : undefined;
    return traceStep(
      i,
      total,
      step,
      event,
      {
        packetsSent: step.sent,
        verdicts: step.verdicts.filter((one) => one !== null).length,
        serviceLogLines: step.appLog.length,
        portsTried: step.portsSeen,
        alarms: step.alarm ? 1 : 0,
      },
      { why: verdict ? scanWhy[verdict] : undefined, next },
      verdict ? ` Port ${port}: ${verdict}.` : '',
    );
  });
  const count = (state: PortState) => run.verdicts.filter((verdict) => verdict === state).length;
  const missed = run.missed.length > 0 ? ` It cannot see ${run.missed.join(', ')}.` : '';
  return {
    id: 'port-scanning',
    version: 1,
    input,
    initial: {
      note: '',
      port: -1,
      messages: [],
      shown: 0,
      verdicts: PORTS.map(() => null),
      decided: false,
      appLog: [],
      firewallLog: [],
      detectorLog: [],
      fresh: [0, 0, 0],
      portsSeen: 0,
      alarm: false,
      sent: 0,
    },
    steps,
    result: {
      summary: `After ${run.sent} packets the scanner reads ${count('open')} open (${run.found.join(', ') || 'none'}), ${count('closed')} closed and ${count('filtered')} filtered.${missed} ${run.alarmAt === undefined ? 'The detector stays quiet.' : `The detector raises its alarm at port ${run.alarmAt}.`}`,
      stats: steps[total - 1].counters,
    },
  };
}

// ---------------------------------------------------------------- Firewall rules

export type FirewallEvent = { type: 'arrive' | 'test' | 'default' | 'verdict'; packet: number; rule?: number; match?: boolean };
export type FirewallTraceShape = Trace<{ rules: Rule[]; packets: Packet[]; fallback: Action }, FirewallStep, FirewallEvent>;

export function firewallTrace(run: FirewallTrace, rules: Rule[], packets: Packet[], fallback: Action): FirewallTraceShape {
  const total = run.steps.length;
  const steps = run.steps.map((step, i) => {
    let event: FirewallEvent;
    let why: string | undefined;
    if (step.at === 'arriving') event = { type: 'arrive', packet: step.packet };
    else if (step.at === 'default') {
      event = { type: 'default', packet: step.packet };
      why = 'If no rule fits, the default applies.';
    } else if (step.at === 'out') {
      event = { type: 'verdict', packet: step.packet };
      why =
        step.decidedBy[step.packet] === 'default'
          ? 'If no rule fits, the default applies.'
          : 'The first rule whose protocol, source and port all fit the packet decides, and the rules below it are never read.';
    } else {
      const tests = step.tests!;
      event = { type: 'test', packet: step.packet, rule: step.at + 1, match: tests.protocol && tests.source && tests.port };
    }
    const following = run.steps[i + 1];
    const next =
      following?.at === 'arriving'
        ? `Next, packet ${following.packet + 1} arrives.`
        : typeof following?.at === 'number'
          ? `Next, the packet is tested against rule ${following.at + 1}.`
          : undefined;
    const verdict = step.at === 'out' ? step.verdicts[step.packet] : null;
    return traceStep(
      i,
      total,
      step,
      event,
      {
        ruleTests: step.tests_made,
        judged: step.verdicts.filter((one) => one !== null).length,
        letIn: step.verdicts.filter((one) => one === 'allow').length,
        dropped: step.verdicts.filter((one) => one === 'deny').length,
      },
      { why, next },
      verdict ? ` Packet ${step.packet + 1}: ${verdict === 'allow' ? 'let in' : 'dropped'}.` : '',
    );
  });
  const by = (index: number) => {
    const id = run.decidedBy[index];
    return id === 'default' ? 'the default' : `rule ${rules.findIndex((rule) => rule.id === id) + 1}`;
  };
  const lines = packets.map((packet, i) => `packet ${i + 1} (${describePacket(packet)}) ${run.verdicts[i] === 'allow' ? 'let in' : 'dropped'} by ${by(i)}`);
  const letIn = run.verdicts.filter((verdict) => verdict === 'allow').length;
  return {
    id: 'firewall',
    version: 1,
    input: { rules, packets, fallback },
    initial: { note: '', line: -1, packet: 0, at: 'arriving', missed: [], verdicts: packets.map(() => null), decidedBy: packets.map(() => null), tests_made: 0 },
    steps,
    result: {
      summary: `${letIn} of ${packets.length} packets let in, ${packets.length - letIn} dropped: ${lines.join('; ')}.`,
      stats: steps[total - 1].counters,
    },
  };
}

// ---------------------------------------------------------------- ARP spoofing

export type ArpEvent = { type: ArpPhase; message?: 'request' | 'reply' | 'forged reply'; entry?: 'read' | 'added' | 'poisoned' | 'refused'; inspection?: 'pass' | 'drop' };
export type ArpTraceShape = Trace<{ attack: Attack; defence: ArpDefence }, ArpStep, ArpEvent>;

/** One ARP table read out: every entry with its address and whether it is static or poisoned. */
const tableText = (entries: ArpEntry[]) =>
  entries.length === 0 ? 'nothing' : entries.map((entry) => `${entry.ip} at ${entry.mac} (${entry.poisoned ? 'poisoned' : entry.kind})`).join(', ');

const arpWhy = (step: ArpStep): string | undefined => {
  if (step.touched?.how === 'poisoned') return 'ARP has no proof of who sent a reply, and most machines accept replies they never asked for, overwriting what they had.';
  if (step.touched?.how === 'refused') return 'Static entries make a machine ignore replies.';
  if (step.inspection === 'drop') return 'ARP inspection lets the switch drop replies whose sender does not match the port they came from.';
  if (step.message?.op === 'request') return 'To send to an IP address, a machine needs the matching hardware address. ARP finds it: the machine broadcasts "who has this IP?" and the owner replies.';
  return undefined;
};

export function arpTrace(run: ArpTrace, input: { attack: Attack; defence: ArpDefence }): ArpTraceShape {
  const total = run.steps.length;
  let forged = 0;
  let dropped = 0;
  const steps = run.steps.map((step, i) => {
    if (step.message?.forged) forged++;
    if (step.inspection === 'drop') dropped++;
    const event: ArpEvent = { type: step.phase };
    if (step.message) event.message = step.message.forged ? 'forged reply' : step.message.op;
    if (step.touched) event.entry = step.touched.how;
    if (step.inspection) event.inspection = step.inspection;
    const following = run.steps[i + 1];
    const next =
      following && following.phase !== step.phase
        ? following.phase === 'attack'
          ? 'Next, the attacker sends forged ARP replies.'
          : `Next, the victim sends another packet to ${SHOP.name}.`
        : undefined;
    return traceStep(
      i,
      total,
      step,
      event,
      { forgedReplies: forged, droppedBySwitch: dropped, packetsRead: step.read.length },
      { why: arpWhy(step), next },
      ` Victim's ARP table: ${tableText(step.tables.victim)}. Gateway's ARP table: ${tableText(step.tables.gateway)}.`,
    );
  });
  const { victim, gateway } = run.poisoned;
  const summary =
    input.attack === 'off'
      ? `The victim reaches ${SHOP.name} through the gateway at ${HOSTS.gateway.mac}, and the reply comes straight back. No table is poisoned.`
      : victim && gateway
        ? `Both tables are poisoned: traffic in both directions passes through the attacker at ${HOSTS.attacker.mac}.`
        : victim
          ? `The victim's table is poisoned, so its packets to ${SHOP.name} pass through the attacker; the replies do not.`
          : `No table is poisoned${run.dropped > 0 ? `: the switch dropped ${plural(run.dropped, 'forged reply', 'forged replies')}` : ': the static entries ignored every forged reply'}. The attacker sees nothing.`;
  return {
    id: 'arp-spoofing',
    version: 1,
    input,
    initial: { note: '', phase: 'normal', tables: initialTables(input.defence), hops: [], inspectionLog: [], read: [] },
    steps,
    result: { summary, stats: steps[total - 1].counters },
  };
}

// ---------------------------------------------------------------- DNS lookup and cache poisoning

export type DnsEvent = { type: DnsPhase; message?: 'question' | 'referral' | 'answer' | 'forged answer'; round?: number; signature?: 'genuine' | 'rejected' };
export type DnsTraceShape = Trace<DnsInput, DnsStep, DnsEvent>;

const dnsWhy = (step: DnsStep, dnssec: boolean): string | undefined => {
  if (step.sig && !step.sig.ok) return 'DNSSEC makes a lucky guess useless: answers are signed, and a forged one fails the check.';
  // With DNSSEC on, the right server, port and ID are not enough on their own, so the plain-DNS sentence would be wrong.
  if (dnssec && step.message?.forged) return 'Each question carries a transaction ID, and only an answer with the same ID will be accepted.';
  if (step.message?.forged || step.cache.some((entry) => entry.poisoned && step.touched === entry.name))
    return 'The resolver accepts the first answer that comes from the right server, to the right port, with the right ID. Plain DNS has no other proof.';
  return undefined;
};

export function dnsTrace(run: DnsTrace, input: DnsInput): DnsTraceShape {
  const total = run.steps.length;
  let forged = 0;
  let races = 0;
  const steps = run.steps.map((step, i) => {
    if (step.message?.forged) forged++;
    if (step.race) races = Math.max(races, step.race.round);
    const event: DnsEvent = { type: step.phase };
    if (step.message) event.message = step.message.forged ? 'forged answer' : step.message.kind;
    if (step.race) event.round = step.race.round;
    if (step.sig) event.signature = step.sig.ok ? 'genuine' : 'rejected';
    const following = run.steps[i + 1];
    const next =
      following && following.phase !== step.phase
        ? following.phase === 'attack'
          ? 'Next, the attacker starts a race against the real answer.'
          : `Next, the victim looks up ${NAME} again.`
        : undefined;
    const entry = step.cache.find((other) => other.name === NAME);
    return traceStep(
      i,
      total,
      step,
      event,
      { forgedAnswers: forged, races },
      { why: dnsWhy(step, input.dnssec), next },
      entry ? ` The cache says ${NAME} is at ${entry.value}${entry.poisoned ? ', a forged answer' : ''}.` : ` The cache has no answer for ${NAME}.`,
    );
  });
  const summary =
    run.ending === 'fake'
      ? `The cache was poisoned in race ${run.poisonedIn}: the resolver hands out ${ADDRESSES.attacker} for ${NAME}, and the victim lands on the fake bank.`
      : `The cache keeps ${NAME} at ${ADDRESSES.real} after ${plural(forged, 'forged answer')}, and the victim reaches the real bank.`;
  return {
    id: 'dns-poisoning',
    version: 1,
    input,
    initial: { note: '', phase: 'lookup', hops: [], cache: [] },
    steps,
    result: { summary, stats: steps[total - 1].counters },
  };
}
