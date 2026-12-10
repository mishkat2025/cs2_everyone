// ARP and ARP spoofing on a small pretend network: a victim's laptop, the
// gateway router, an attacker and the switch that joins them. run() steps
// through a normal ARP request and reply, then forged replies that poison the
// ARP tables, and shows where packets go before and after. Two defences can
// be switched on: static ARP entries, and ARP inspection on the switch.
// No React here, and nothing is sent anywhere.

export type HostId = 'victim' | 'gateway' | 'attacker';
export type NodeId = HostId | 'switch' | 'internet';
export type Attack = 'off' | 'victim' | 'both';
export type ArpDefence = 'none' | 'static' | 'inspection';

export interface Host {
  name: string;
  ip: string;
  mac: string;
  /** The switch port it is plugged into. */
  port: number;
}

export const HOSTS: Record<HostId, Host> = {
  victim: { name: "Victim's laptop", ip: '192.168.1.20', mac: '0a:00:00:00:00:20', port: 1 },
  gateway: { name: 'Gateway', ip: '192.168.1.1', mac: '0a:00:00:00:00:01', port: 2 },
  attacker: { name: 'Attacker', ip: '192.168.1.66', mac: '0a:00:00:00:00:66', port: 3 },
};
export const SHOP = { name: 'shop.example.com', ip: '203.0.113.80' };
export const BROADCAST = 'ff:ff:ff:ff:ff:ff';
/** What a request puts in the target hardware field: it is the thing being asked for. */
export const UNKNOWN_MAC = '00:00:00:00:00:00';

export interface ArpEntry {
  ip: string;
  mac: string;
  /** Static entries are typed in by an administrator, and ARP replies never change them. */
  kind: 'dynamic' | 'static';
  poisoned: boolean;
}

/** One ARP message inside its Ethernet frame. */
export interface ArpMessage {
  op: 'request' | 'reply';
  frameDst: string;
  frameSrc: string;
  senderMac: string;
  senderIp: string;
  targetMac: string;
  targetIp: string;
  /** The sender fields are a lie. */
  forged: boolean;
}

export type HopKind = 'arp' | 'data' | 'bad';

/** A frame crossing one wire in this step. */
export interface Hop {
  from: NodeId;
  to: NodeId;
  kind: HopKind;
  label: string;
  /** Stopped before it arrives: the switch dropped it. */
  blocked?: boolean;
}

export type ArpPhase = 'normal' | 'attack' | 'after';

export interface LogEntry {
  text: string;
  tone: 'good' | 'bad';
}

export interface ArpStep {
  note: string;
  phase: ArpPhase;
  tables: Record<'victim' | 'gateway', ArpEntry[]>;
  hops: Hop[];
  message?: ArpMessage;
  /** The ARP entry this step looked up, wrote or refused to change. */
  touched?: { host: 'victim' | 'gateway'; ip: string; how: 'read' | 'added' | 'poisoned' | 'refused' };
  /** The switch's verdict on an ARP message, when inspection is on. */
  inspection?: 'pass' | 'drop';
  inspectionLog: LogEntry[];
  /** What the attacker has read so far. */
  read: string[];
}

export interface ArpTrace {
  error?: string;
  steps: ArpStep[];
  /** The machines a packet to the shop passes through, out and back, before the attack and after it. */
  paths: { before: { out: NodeId[]; back: NodeId[] }; after?: { out: NodeId[]; back: NodeId[] } };
  poisoned: { victim: boolean; gateway: boolean };
  /** Forged replies the switch threw away. */
  dropped: number;
}

/** The switch's address table: which hardware address is on which port. It learned these from earlier traffic. */
export const MAC_TABLE = (['victim', 'gateway', 'attacker'] as const).map((id) => ({ port: HOSTS[id].port, mac: HOSTS[id].mac }));

const ATTACKS: Attack[] = ['off', 'victim', 'both'];
const DEFENCES: ArpDefence[] = ['none', 'static', 'inspection'];

/** The ARP tables before anything happens: empty, or holding the administrator's static entries. */
export function initialTables(defence: ArpDefence): Record<'victim' | 'gateway', ArpEntry[]> {
  const { victim, gateway } = HOSTS;
  return {
    victim: defence === 'static' ? [{ ip: gateway.ip, mac: gateway.mac, kind: 'static', poisoned: false }] : [],
    gateway: defence === 'static' ? [{ ip: victim.ip, mac: victim.mac, kind: 'static', poisoned: false }] : [],
  };
}

export function run(input: { attack: Attack; defence: ArpDefence }): ArpTrace {
  const { attack, defence } = input;
  const empty = { steps: [], paths: { before: { out: [], back: [] } }, poisoned: { victim: false, gateway: false }, dropped: 0 };
  if (!ATTACKS.includes(attack)) return { error: 'Choose what the attacker does: nothing, poison the victim, or poison both.', ...empty };
  if (!DEFENCES.includes(defence)) return { error: 'Choose a defence: none, static entries, or ARP inspection.', ...empty };

  const { victim, gateway, attacker } = HOSTS;
  const tables = initialTables(defence);
  const log: LogEntry[] = [];
  const read: string[] = [];
  const steps: ArpStep[] = [];
  let phase: ArpPhase = 'normal';
  let dropped = 0;

  const step = (note: string, extra: Partial<ArpStep> = {}) =>
    steps.push({
      note,
      phase,
      tables: { victim: tables.victim.map((entry) => ({ ...entry })), gateway: tables.gateway.map((entry) => ({ ...entry })) },
      hops: [],
      inspectionLog: [...log],
      read: [...read],
      ...extra,
    });
  const lookup = (host: 'victim' | 'gateway', ip: string) => tables[host].find((entry) => entry.ip === ip);

  /**
   * What a host does with an ARP mapping it hears. A static entry never
   * changes. Otherwise the entry is added or overwritten: ARP has no way to
   * check who sent it. Returns what happened.
   */
  const hear = (host: 'victim' | 'gateway', ip: string, mac: string): 'added' | 'poisoned' | 'refused' => {
    const entry = lookup(host, ip);
    if (entry?.kind === 'static') return 'refused';
    const poisoned = mac === attacker.mac;
    if (entry) Object.assign(entry, { mac, poisoned });
    else tables[host].push({ ip, mac, kind: 'dynamic', poisoned });
    return poisoned ? 'poisoned' : 'added';
  };

  /** ARP inspection: does the sender of this message match the binding of the port it came in on? */
  const inspect = (from: HostId, message: ArpMessage): boolean => {
    const owner = HOSTS[from];
    const ok = message.senderIp === owner.ip && message.senderMac === owner.mac;
    log.push(
      ok
        ? { text: `port ${owner.port}: ${message.senderIp} is at ${message.senderMac}, matches, passed`, tone: 'good' }
        : { text: `port ${owner.port}: claims ${message.senderIp} is at ${message.senderMac}, port belongs to ${owner.ip}, dropped`, tone: 'bad' },
    );
    return ok;
  };
  const inspecting = defence === 'inspection';
  const checked = (ok: boolean) =>
    inspecting
      ? ok
        ? ' ARP inspection on the switch compares the sender with the binding for that port: it matches, so the message passes.'
        : ''
      : '';

  /* ---------- 1. The normal way: ask, answer, send ---------- */

  const out: Hop[] = [
    { from: 'victim', to: 'switch', kind: 'data', label: 'to the shop' },
    { from: 'switch', to: 'gateway', kind: 'data', label: 'to …:01' },
    { from: 'gateway', to: 'internet', kind: 'data', label: 'to the shop' },
  ];
  const back: Hop[] = [
    { from: 'internet', to: 'gateway', kind: 'data', label: 'reply' },
    { from: 'gateway', to: 'switch', kind: 'data', label: 'to …:20' },
    { from: 'switch', to: 'victim', kind: 'data', label: 'reply' },
  ];

  if (defence === 'static') {
    step(
      `The victim has a packet for ${SHOP.name} at ${SHOP.ip}. That address is not on the local network, so the packet goes to the gateway, ${gateway.ip}. Frames on a local network are addressed by hardware (MAC) address, and the victim's ARP table already holds a static entry for the gateway, typed in by an administrator. No question needs to be asked.`,
      { touched: { host: 'victim', ip: gateway.ip, how: 'read' } },
    );
  } else {
    step(
      `The victim has a packet for ${SHOP.name} at ${SHOP.ip}. That address is not on the local network, so the packet goes to the gateway, ${gateway.ip}. Frames on a local network are addressed by hardware (MAC) address, and the victim's ARP table, its list of IP-to-hardware answers, is empty.`,
    );

    const request: ArpMessage = {
      op: 'request',
      frameDst: BROADCAST,
      frameSrc: victim.mac,
      senderMac: victim.mac,
      senderIp: victim.ip,
      targetMac: UNKNOWN_MAC,
      targetIp: gateway.ip,
      forged: false,
    };
    const requestOk = inspecting ? inspect('victim', request) : true;
    step(
      `So it uses ARP, the address resolution protocol. It asks everyone at once: "who has ${gateway.ip}? Tell ${victim.ip}". The frame goes to the broadcast address ${BROADCAST}.${checked(requestOk)}`,
      { message: request, hops: [{ from: 'victim', to: 'switch', kind: 'arp', label: 'who has .1?' }], inspection: inspecting ? 'pass' : undefined },
    );

    const learned = hear('gateway', victim.ip, victim.mac);
    step(
      `The switch sends a broadcast out of every other port. The gateway sees its own address in the question and, as ARP allows, also notes the asker: ${victim.ip} is at ${victim.mac}. The attacker hears the question too.`,
      {
        message: request,
        hops: [
          { from: 'switch', to: 'gateway', kind: 'arp', label: 'who has .1?' },
          { from: 'switch', to: 'attacker', kind: 'arp', label: 'who has .1?' },
        ],
        touched: { host: 'gateway', ip: victim.ip, how: learned === 'refused' ? 'refused' : 'added' },
      },
    );

    const reply: ArpMessage = {
      op: 'reply',
      frameDst: victim.mac,
      frameSrc: gateway.mac,
      senderMac: gateway.mac,
      senderIp: gateway.ip,
      targetMac: victim.mac,
      targetIp: victim.ip,
      forged: false,
    };
    const replyOk = inspecting ? inspect('gateway', reply) : true;
    hear('victim', gateway.ip, gateway.mac);
    step(
      `The gateway answers the victim alone: "${gateway.ip} is at ${gateway.mac}". The switch knows ${victim.mac} is on port ${victim.port}, so the reply goes there and nowhere else. The victim stores the answer in its ARP table.${checked(replyOk)}`,
      {
        message: reply,
        hops: [
          { from: 'gateway', to: 'switch', kind: 'arp', label: 'ARP reply' },
          { from: 'switch', to: 'victim', kind: 'arp', label: '.1 is at …:01' },
        ],
        touched: { host: 'victim', ip: gateway.ip, how: 'added' },
        inspection: inspecting ? 'pass' : undefined,
      },
    );
  }

  step(
    `The victim sends its packet in a frame addressed to ${gateway.mac}. The switch delivers it to port ${gateway.port}, and the gateway passes it on to ${SHOP.name}. This is the normal path.`,
    { hops: out, touched: { host: 'victim', ip: gateway.ip, how: 'read' } },
  );
  step(
    `${SHOP.name} answers. The gateway looks up ${victim.ip} in its own ARP table, finds ${victim.mac} and sends the reply straight to the victim.${attack === 'off' ? ' Nothing on this network checks that an ARP answer is true. Let the attacker loose to see why that matters.' : ''}`,
    { hops: back, touched: { host: 'gateway', ip: victim.ip, how: 'read' } },
  );

  const paths: ArpTrace['paths'] = {
    before: { out: ['victim', 'switch', 'gateway', 'internet'], back: ['internet', 'gateway', 'switch', 'victim'] },
  };
  if (attack === 'off') return { steps, paths, poisoned: { victim: false, gateway: false }, dropped };

  /* ---------- 2. The attack: forged replies ---------- */

  phase = 'attack';
  /** One forged reply telling `to` that `about`'s IP address is at the attacker's hardware address. */
  const forge = (to: 'victim' | 'gateway', about: 'victim' | 'gateway') => {
    const target = HOSTS[to];
    const claimed = HOSTS[about];
    const message: ArpMessage = {
      op: 'reply',
      frameDst: target.mac,
      frameSrc: attacker.mac,
      senderMac: attacker.mac,
      senderIp: claimed.ip,
      targetMac: target.mac,
      targetIp: target.ip,
      forged: true,
    };
    const lie = `"${claimed.ip} is at ${attacker.mac}"`;
    const whom = to === 'victim' ? 'the victim' : 'the gateway';
    const label = `${claimed.ip.slice(claimed.ip.lastIndexOf('.'))} is at …:66`;

    if (inspecting) {
      inspect('attacker', message);
      dropped++;
      step(
        `The attacker sends ${whom} an ARP reply nobody asked for: ${lie}, its own hardware address. The switch checks it against its bindings: port ${attacker.port} belongs to ${attacker.ip}, not ${claimed.ip}. The reply is a lie, so the switch drops it and logs it.`,
        { message, hops: [{ from: 'attacker', to: 'switch', kind: 'bad', label, blocked: true }], inspection: 'drop' },
      );
      return;
    }

    const outcome = hear(to, claimed.ip, attacker.mac);
    const hops: Hop[] = [
      { from: 'attacker', to: 'switch', kind: 'bad', label },
      { from: 'switch', to, kind: 'bad', label: 'forged reply' },
    ];
    step(
      outcome === 'refused'
        ? `The attacker sends ${whom} an ARP reply nobody asked for: ${lie}. The switch delivers it. But ${whom}'s entry for ${claimed.ip} is static, and ARP replies never overwrite a static entry, so the lie is ignored.`
        : `The attacker sends ${whom} an ARP reply nobody asked for: ${lie}, its own hardware address. ARP has no way to check who sent a reply, and ${whom} accepts it. Its entry for ${claimed.ip} now points at the attacker: the table is poisoned.`,
      { message, hops, touched: { host: to, ip: claimed.ip, how: outcome } },
    );
  };

  forge('victim', 'gateway');
  if (attack === 'both') forge('gateway', 'victim');

  /* ---------- 3. Where packets go now ---------- */

  phase = 'after';
  const victimSees = lookup('victim', gateway.ip)!.mac;
  const gatewaySees = lookup('gateway', victim.ip)!.mac;
  const after: NonNullable<ArpTrace['paths']['after']> = { out: [], back: [] };

  if (victimSees === attacker.mac) {
    read.push(`packet for ${SHOP.name}`);
    step(
      `The victim sends another packet to ${SHOP.name}. Its ARP table says the gateway is at ${attacker.mac}, so that is where the frame is addressed. The switch is not fooled, it simply delivers by hardware address: port ${attacker.port}, the attacker.`,
      {
        hops: [
          { from: 'victim', to: 'switch', kind: 'data', label: 'to …:66' },
          { from: 'switch', to: 'attacker', kind: 'bad', label: 'to …:66' },
        ],
        touched: { host: 'victim', ip: gateway.ip, how: 'read' },
      },
    );
    step(
      `The attacker reads the packet, and could change it, then passes it on to the real gateway at ${gateway.mac} so that nothing looks broken.`,
      {
        hops: [
          { from: 'attacker', to: 'switch', kind: 'bad', label: 'to …:01' },
          { from: 'switch', to: 'gateway', kind: 'bad', label: 'to …:01' },
          { from: 'gateway', to: 'internet', kind: 'data', label: 'to the shop' },
        ],
      },
    );
    after.out = ['victim', 'switch', 'attacker', 'switch', 'gateway', 'internet'];
  } else {
    step(
      `The victim sends another packet to ${SHOP.name}. Its table still says the gateway is at ${gateway.mac}, so the packet takes the normal path and the attacker sees nothing.`,
      { hops: out, touched: { host: 'victim', ip: gateway.ip, how: 'read' } },
    );
    after.out = ['victim', 'switch', 'gateway', 'internet'];
  }

  if (gatewaySees === attacker.mac) {
    read.push(`reply from ${SHOP.name}`);
    step(
      `${SHOP.name} answers. The gateway looks up ${victim.ip} and finds the attacker's address, ${attacker.mac}, so the reply goes to the attacker as well.`,
      {
        hops: [
          { from: 'internet', to: 'gateway', kind: 'data', label: 'reply' },
          { from: 'gateway', to: 'switch', kind: 'data', label: 'to …:66' },
          { from: 'switch', to: 'attacker', kind: 'bad', label: 'to …:66' },
        ],
        touched: { host: 'gateway', ip: victim.ip, how: 'read' },
      },
    );
    step(
      `The attacker reads the reply and passes it on to the victim. Both directions now run through the attacker, a man in the middle, and neither side can tell. Entries expire after a minute or so, so a real attacker repeats the forged replies every few seconds.`,
      {
        hops: [
          { from: 'attacker', to: 'switch', kind: 'bad', label: 'to …:20' },
          { from: 'switch', to: 'victim', kind: 'bad', label: 'reply' },
        ],
      },
    );
    after.back = ['internet', 'gateway', 'switch', 'attacker', 'switch', 'victim'];
  } else {
    const why =
      defence !== 'none'
        ? ' The forged replies changed nothing: the attacker saw neither direction.'
        : victimSees === attacker.mac
          ? " The gateway's table was never poisoned, so the attacker sees only one direction of the conversation."
          : '';
    step(`${SHOP.name} answers, and the gateway sends the reply straight to ${victim.mac}.${why}`, {
      hops: back,
      touched: { host: 'gateway', ip: victim.ip, how: 'read' },
    });
    after.back = ['internet', 'gateway', 'switch', 'victim'];
  }

  paths.after = after;
  return {
    steps,
    paths,
    poisoned: { victim: victimSees === attacker.mac, gateway: gatewaySees === attacker.mac },
    dropped,
  };
}
