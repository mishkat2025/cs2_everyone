// The previews for the network topics. Each one is a miniature run of the topic's own steps (the run function
// its page calls) on a small fixed input, drawn as a few machines, the wire a message is crossing, and the one
// piece of state the topic is about: the server's queue, the scanner's list of ports, the rule table, the ARP
// tables, the resolver's cache. Red is the attacker's part, green the part that held or was let through.
//
// Everything here is the pretend data the simulations already produce. Nothing is sent anywhere.

import * as arp from '../../packs/network/arp';
import * as dns from '../../packs/network/dns';
import * as firewall from '../../packs/network/firewall';
import * as scan from '../../packs/network/scan';
import * as tcp from '../../packs/network/tcp';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, Line, PAD, WIDTH, fill, slots, type Tone } from '../parts';

export const ids = ['tcp-handshake', 'port-scanning', 'firewall', 'arp-spoofing', 'dns-poisoning'];

type Point = [number, number];

/**
 * A message crossing a wire: a coloured line with a small bead showing which way it is going. `cut` is how far
 * along the line is drawn (less than 1 for a message that never arrives), `head` where the bead sits.
 */
function Wire({ from, to, tone, cut = 1, head = 0.68, dashed }: { from: Point; to: Point; tone: Tone; cut?: number; head?: number; dashed?: boolean }) {
  const along = (part: number): Point => [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part];
  const bead = along(Math.min(head, cut));
  return (
    <g>
      <Line from={from} to={along(cut)} tone={tone} width={1.6} dashed={dashed} />
      <circle cx={bead[0]} cy={bead[1]} r={2} className={`preview-colour ${fill[tone]}`} />
    </g>
  );
}

// ---------- TCP handshake and SYN flood ----------
//
// One real client connects, the attacker sends three forged SYNs at a queue with three slots, and a second
// real client is turned away. Three slots and three forged SYNs are the smallest numbers that show the queue
// filling one slot at a time. SYN cookies are off, so the flood works: that is the problem the topic is about.

export const TCP_INPUT: tcp.TcpInput = { clientIsn: 1000, backlog: 3, forged: 3, cookies: false };

export interface TcpFrame {
  kind: 'tcp';
  /** One entry per slot of the server's queue of half-open connections. */
  queue: ('free' | 'client' | 'attacker')[];
  /** The message sent in this step, if one was. Lanes: 0 real clients, 1 server, 2 attacker. */
  arrow?: { from: number; to: number; sender: 'client' | 'server' | 'attacker'; reach: number };
  /** What has become of the real clients so far: still trying, connected, or turned away. */
  client: 'trying' | 'in' | 'out';
}

function tcpFrames(): TcpFrame[] {
  const trace = tcp.run(TCP_INPUT);
  let client: TcpFrame['client'] = 'trying';
  let sent = 0;
  const all = trace.steps.map((step): TcpFrame => {
    // The second real client arrives after the flood: the dot stands for it from then on, still trying.
    if (step.verdict) client = step.verdict.connected ? 'in' : 'out';
    else if (step.phase === 'second') client = 'trying';
    const message = step.shown > sent ? trace.messages[step.shown - 1] : undefined;
    sent = step.shown;
    return {
      kind: 'tcp',
      queue: step.queue.map((slot) => (slot ? slot.who : 'free')),
      arrow: message && { from: message.from, to: message.to, sender: message.sender, reach: message.lost?.reach ?? 1 },
      client,
    };
  });
  return sample([{ kind: 'tcp', queue: TCP_INPUT.backlog ? Array(TCP_INPUT.backlog).fill('free') : [], client: 'trying' }, ...all]);
}

const LANE_X = [14, 40, 66];
const LANE_Y = 16;
const senderTone: Record<'client' | 'server' | 'attacker', Tone> = { client: 'plain', server: 'idle', attacker: 'danger' };
const slotTone: Record<TcpFrame['queue'][number], Tone> = { free: 'faint', client: 'plain', attacker: 'danger' };
const clientTone: Record<TcpFrame['client'], Tone> = { trying: 'plain', in: 'done', out: 'danger' };

function TcpPicture({ frame }: { frame: TcpFrame }) {
  const queue = slots(frame.queue.length, 2, 23, 57);
  const arrow = frame.arrow;
  // An arrow runs between the edges of two lanes' dots, not their middles.
  const way = arrow ? Math.sign(arrow.to - arrow.from) : 0;
  return (
    <Canvas>
      {arrow && (
        <Wire
          from={[LANE_X[arrow.from] + way * 8, LANE_Y]}
          to={[LANE_X[arrow.to] - way * 8, LANE_Y]}
          tone={senderTone[arrow.sender]}
          cut={arrow.reach}
          head={1}
          dashed={arrow.reach < 1}
        />
      )}
      <Dot x={LANE_X[0]} y={LANE_Y} tone={clientTone[frame.client]} text="C" />
      <Dot x={LANE_X[1]} y={LANE_Y} tone="idle" text="S" />
      <Dot x={LANE_X[2]} y={LANE_Y} tone="danger" text="A" />
      {/* The server's queue, under the server. */}
      {frame.queue.map((slot, i) => (
        <Box key={i} x={queue.x(i)} y={32} w={queue.width} h={12} tone={slotTone[slot]} />
      ))}
    </Canvas>
  );
}

// ---------- Port scanning ----------
//
// A SYN scan of the pretend host's twelve ports with no defences on. Four ports are open (the two public ones
// and the two private ones a stranger should not reach) and two are filtered, so all three verdicts show.

export const SCAN_INPUT: scan.ScanInput = {
  states: ['closed', 'open', 'filtered', 'closed', 'closed', 'open', 'closed', 'closed', 'open', 'open', 'filtered', 'closed'],
  kind: 'syn',
  defences: scan.NO_DEFENCES,
};

export interface ScanFrame {
  kind: 'scan';
  /** What the scanner has concluded about each port so far. */
  verdicts: (scan.PortState | null)[];
  /** The port being probed, or -1 before the first and after the last. */
  port: number;
}

function scanFrames(): ScanFrame[] {
  const steps = scan.run(SCAN_INPUT).steps;
  // One frame per port, taken at the step where the scanner reaches its verdict, and the closing summary.
  const told = steps.filter((step) => step.decided || step.port < 0);
  return sample([
    { kind: 'scan', verdicts: SCAN_INPUT.states.map(() => null), port: -1 },
    ...told.map((step): ScanFrame => ({ kind: 'scan', verdicts: step.verdicts, port: step.port })),
  ]);
}

// The same meanings as the full simulation: green for open, grey for closed, violet for filtered.
const verdictTone: Record<scan.PortState, Tone> = { open: 'done', closed: 'idle', filtered: 'violet' };

function ScanPicture({ frame }: { frame: ScanFrame }) {
  const ports = slots(frame.verdicts.length, 1.5);
  return (
    <Canvas>
      {frame.port >= 0 && <Line from={[WIDTH / 2, 12]} to={[ports.x(frame.port) + ports.width / 2, 27]} tone="danger" width={1.4} />}
      <Dot x={WIDTH / 2} y={12} r={5} tone="danger" />
      {frame.verdicts.map((verdict, i) => (
        <Box key={i} x={ports.x(i)} y={30} w={ports.width} h={18} tone={verdict ? verdictTone[verdict] : 'faint'} />
      ))}
    </Canvas>
  );
}

// ---------- Firewall rules ----------
//
// The sensible default-deny table (four rules) judging two packets to the admin login: one from the office,
// which rule 3 lets through, and one from a stranger, which matches nothing and is dropped by the default.
// Together they show both endings of "the first match decides".

export const FIREWALL_SET = firewall.RULE_SETS[0];
export const FIREWALL_PACKETS = firewall.PACKETS.filter((packet) => packet.id === 'admin' || packet.id === 'stranger-ssh');

type RowState = 'idle' | 'missed' | 'testing' | firewall.Action;

export interface FirewallFrame {
  kind: 'firewall';
  /** One entry per rule, and a last one for the default. */
  rows: RowState[];
  /** The packets that have arrived so far. `row` is the rule a packet is at, or the one that decided it. */
  packets: { id: number; row: number; verdict: firewall.Action | null; now: boolean }[];
}

function firewallFrames(): FirewallFrame[] {
  const { rules, fallback } = FIREWALL_SET;
  const trace = firewall.run(rules, FIREWALL_PACKETS, fallback);
  const last = rules.length;
  const rowOf = (by: string | null) => (by === 'default' ? last : rules.findIndex((rule) => rule.id === by));
  const all = trace.steps.map((step): FirewallFrame => {
    const rows: RowState[] = [...rules.map((): RowState => 'idle'), 'idle'];
    for (const r of step.missed) rows[r] = 'missed';
    const decided = step.verdicts[step.packet];
    const at = typeof step.at === 'number' ? step.at : step.at === 'default' ? last : step.at === 'out' ? rowOf(step.decidedBy[step.packet]) : 0;
    if (typeof step.at === 'number') rows[at] = step.tests && step.tests.protocol && step.tests.source && step.tests.port ? rules[at].action : 'testing';
    if (step.at === 'default') rows[at] = 'testing';
    if (step.at === 'out' && decided) rows[at] = decided;
    return {
      kind: 'firewall',
      rows,
      packets: step.verdicts.slice(0, step.packet + 1).map((verdict, p) => ({
        id: p,
        row: p === step.packet ? at : rowOf(step.decidedBy[p]),
        verdict,
        now: p === step.packet,
      })),
    };
  });
  return sample(all);
}

const rowTone: Record<RowState, Tone> = { idle: 'idle', missed: 'faint', testing: 'look', allow: 'done', deny: 'danger' };
const ROW_Y = (row: number) => PAD + row * 9;

function FirewallPicture({ frame }: { frame: FirewallFrame }) {
  return (
    <Canvas>
      {frame.rows.map((row, i) => (
        <Box key={i} x={30} y={ROW_Y(i)} w={26} h={7} tone={rowTone[row]} />
      ))}
      {/* A packet walks down the left of the table. Allowed, it comes out on the right; dropped, it stays. */}
      {frame.packets.map((packet) => (
        <Box
          key={packet.id}
          w={12}
          h={7}
          tone={packet.verdict === 'allow' ? 'done' : packet.verdict === 'deny' ? 'danger' : 'plain'}
          slide={{ x: packet.verdict === 'allow' ? 62 : 12, y: ROW_Y(packet.row) }}
          opacity={packet.now ? 1 : 0.55}
        />
      ))}
    </Canvas>
  );
}

// ---------- ARP spoofing ----------
//
// The attacker poisons both tables and no defence is on: the normal question and answer, then the two forged
// replies, then traffic in both directions running through the attacker. This is the run that shows the whole
// man-in-the-middle, which is what the topic is named after.

export const ARP_INPUT: { attack: arp.Attack; defence: arp.ArpDefence } = { attack: 'both', defence: 'none' };

type TableState = 'empty' | 'true' | 'poisoned';

export interface ArpFrame {
  kind: 'arp';
  /** The victim's entry for the gateway, and the gateway's entry for the victim. */
  tables: { victim: TableState; gateway: TableState };
  /** The frames crossing a wire in this step. */
  hops: { from: arp.NodeId; to: arp.NodeId; kind: arp.HopKind; blocked: boolean }[];
}

function arpFrames(): ArpFrame[] {
  const { victim, gateway } = arp.HOSTS;
  const state = (entries: arp.ArpEntry[], ip: string): TableState => {
    const entry = entries.find((one) => one.ip === ip);
    return entry ? (entry.poisoned ? 'poisoned' : 'true') : 'empty';
  };
  return sample(
    arp.run(ARP_INPUT).steps.map((step): ArpFrame => ({
      kind: 'arp',
      tables: { victim: state(step.tables.victim, gateway.ip), gateway: state(step.tables.gateway, victim.ip) },
      hops: step.hops.map((hop) => ({ from: hop.from, to: hop.to, kind: hop.kind, blocked: !!hop.blocked })),
    })),
  );
}

const ARP_AT: Record<arp.NodeId, Point> = { victim: [13, 23], switch: [40, 23], gateway: [67, 23], attacker: [40, 44], internet: [67, 46] };
const ARP_WIRES: [arp.NodeId, arp.NodeId][] = [
  ['victim', 'switch'],
  ['switch', 'gateway'],
  ['switch', 'attacker'],
  ['gateway', 'internet'],
];
const hopTone: Record<arp.HopKind, Tone> = { arp: 'look', data: 'plain', bad: 'danger' };
const tableTone: Record<TableState, Tone> = { empty: 'faint', true: 'done', poisoned: 'danger' };

function ArpPicture({ frame }: { frame: ArpFrame }) {
  return (
    <Canvas>
      {ARP_WIRES.map(([a, b]) => (
        <Line key={a + b} from={ARP_AT[a]} to={ARP_AT[b]} tone="faint" />
      ))}
      {frame.hops.map((hop, i) => (
        <Wire key={i} from={ARP_AT[hop.from]} to={ARP_AT[hop.to]} tone={hopTone[hop.kind]} cut={hop.blocked ? 0.55 : 1} dashed={hop.blocked} />
      ))}
      {/* Each ARP table is the small box above its machine: empty, holding the true answer, or poisoned. */}
      <Box x={ARP_AT.victim[0] - 6} y={PAD} w={12} h={6} tone={tableTone[frame.tables.victim]} />
      <Box x={ARP_AT.gateway[0] - 6} y={PAD} w={12} h={6} tone={tableTone[frame.tables.gateway]} />
      <Dot x={ARP_AT.victim[0]} y={ARP_AT.victim[1]} tone="plain" text="V" />
      <Box x={ARP_AT.switch[0] - 5} y={ARP_AT.switch[1] - 4} w={10} h={8} tone="idle" />
      <Dot x={ARP_AT.gateway[0]} y={ARP_AT.gateway[1]} tone="idle" text="G" />
      <Dot x={ARP_AT.attacker[0]} y={ARP_AT.attacker[1]} tone="danger" text="A" />
      <Dot x={ARP_AT.internet[0]} y={ARP_AT.internet[1]} r={3.5} tone="idle" />
    </Canvas>
  );
}

// ---------- DNS lookup and cache poisoning ----------
//
// A lookup down the chain of servers, then one race in which the attacker gets three forged answers in before
// the real one. Source ports are fixed and DNSSEC is off, so only the ID has to be guessed. Luck number 18 is
// the first one where the third guess is the hit: two visible misses, then the cache is poisoned.

export const DNS_INPUT: dns.DnsInput = { forged: 3, races: 1, seed: 18, randomPorts: false, dnssec: false };

type CacheState = 'empty' | 'real' | 'poisoned';

export interface DnsFrame {
  kind: 'dns';
  /** What the resolver's cache holds for the bank's name. */
  cache: CacheState;
  hops: { from: dns.DnsNode; to: dns.DnsNode; bad: boolean; blocked: boolean }[];
  /** The attacker's guesses in the race so far: true for the one that hit. */
  guesses: boolean[];
  /** Where the victim's browser ends up, on the last frame. */
  ending?: 'real' | 'fake';
}

function dnsFrames(): DnsFrame[] {
  return sample(
    dns.run(DNS_INPUT).steps.map((step): DnsFrame => {
      const entry = step.cache.find((one) => one.name === dns.NAME);
      return {
        kind: 'dns',
        cache: entry ? (entry.poisoned ? 'poisoned' : 'real') : 'empty',
        hops: step.hops.map((hop) => ({ from: hop.from, to: hop.to, bad: hop.kind === 'bad', blocked: !!hop.blocked })),
        guesses: step.race ? step.race.guesses.map((guess) => guess.hit) : [],
        ending: step.ending,
      };
    }),
  );
}

const DNS_AT: Record<dns.DnsNode, Point> = {
  victim: [13, 23],
  resolver: [40, 23],
  root: [69, 10],
  com: [69, 22],
  ns: [69, 34],
  attacker: [40, 44],
  real: [10, 46],
  fake: [21, 46],
};
const cacheTone: Record<CacheState, Tone> = { empty: 'faint', real: 'done', poisoned: 'danger' };

function DnsPicture({ frame }: { frame: DnsFrame }) {
  return (
    <Canvas>
      {frame.hops.map((hop, i) => (
        <Wire key={i} from={DNS_AT[hop.from]} to={DNS_AT[hop.to]} tone={hop.bad ? 'danger' : 'plain'} cut={hop.blocked ? 0.55 : 1} dashed={hop.blocked} />
      ))}
      {/* The resolver's cache is the box above it: empty, the real address, or the attacker's. */}
      <Box x={DNS_AT.resolver[0] - 6} y={PAD} w={12} h={6} tone={cacheTone[frame.cache]} />
      <Dot x={DNS_AT.victim[0]} y={DNS_AT.victim[1]} tone="plain" text="V" />
      <Dot x={DNS_AT.resolver[0]} y={DNS_AT.resolver[1]} tone="idle" text="R" />
      {/* The chain of servers the resolver asks: root, com, and the domain's own. */}
      <Dot x={DNS_AT.root[0]} y={DNS_AT.root[1]} r={4} tone="idle" />
      <Dot x={DNS_AT.com[0]} y={DNS_AT.com[1]} r={4} tone="idle" />
      <Dot x={DNS_AT.ns[0]} y={DNS_AT.ns[1]} r={4} tone="idle" />
      <Dot x={DNS_AT.attacker[0]} y={DNS_AT.attacker[1]} tone="danger" text="A" />
      {/* The real bank and the attacker's copy of it. */}
      <Dot x={DNS_AT.real[0]} y={DNS_AT.real[1]} r={3.5} tone="done" opacity={frame.ending === 'fake' ? 0.35 : 1} />
      <Dot x={DNS_AT.fake[0]} y={DNS_AT.fake[1]} r={3.5} tone="danger" opacity={frame.ending === 'fake' ? 1 : 0.35} />
      {/* The attacker's guesses, beside it: misses are dim, the hit is red. */}
      {frame.guesses.map((hit, i) => (
        <Box key={i} x={50 + i * 7} y={41} w={5} h={6} tone={hit ? 'danger' : 'faint'} />
      ))}
    </Canvas>
  );
}

// ---------- The kit ----------

export type NetworkFrame = TcpFrame | ScanFrame | FirewallFrame | ArpFrame | DnsFrame;

const runs: Record<string, () => NetworkFrame[]> = {
  'tcp-handshake': tcpFrames,
  'port-scanning': scanFrames,
  firewall: firewallFrames,
  'arp-spoofing': arpFrames,
  'dns-poisoning': dnsFrames,
};

function frames(id: string): NetworkFrame[] | undefined {
  return Object.hasOwn(runs, id) ? runs[id]() : undefined;
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as NetworkFrame;
  switch (one.kind) {
    case 'tcp':
      return <TcpPicture frame={one} />;
    case 'scan':
      return <ScanPicture frame={one} />;
    case 'firewall':
      return <FirewallPicture frame={one} />;
    case 'arp':
      return <ArpPicture frame={one} />;
    case 'dns':
      return <DnsPicture frame={one} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
