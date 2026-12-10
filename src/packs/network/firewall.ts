// A packet-filtering firewall: an ordered table of rules where the first rule
// that matches a packet decides what happens to it. run() tests each packet
// against each rule in turn and records every test. No React here, and no
// imports, so the same file can be run on its own to check the code samples.

export type Action = 'allow' | 'deny';
export type Protocol = 'tcp' | 'udp' | 'icmp';

export interface Rule {
  id: string;
  action: Action;
  protocol: Protocol | 'any';
  /** 'any', one address, or a block such as 198.51.100.0/24. */
  source: string;
  /** The destination port, or 'any'. ICMP has no ports, so only 'any' can match it. */
  port: number | 'any';
  /** Rules that are switched off are skipped. */
  on: boolean;
  /** Why the rule is there, in a few words. */
  why: string;
}

export interface Packet {
  id: string;
  protocol: Protocol;
  source: string;
  /** The destination port. ICMP packets have none. */
  port?: number;
  /** Who is sending it, in a few words. */
  what: string;
}

/* ---------- Addresses ---------- */

/** Turns 198.51.100.14 into one 32-bit number, or undefined if it is not an address. */
export function ipToNumber(ip: string): number | undefined {
  const parts = ip.split('.');
  if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return undefined;
  return parts.reduce((value, part) => value * 256 + Number(part), 0);
}

/** Splits "198.51.100.0/24" into the network number and how many leading bits must match. */
export function parseBlock(source: string): { net: number; bits: number } | undefined {
  if (source === 'any') return { net: 0, bits: 0 };
  const [address, length, extra] = source.split('/');
  if (extra !== undefined) return undefined;
  const net = ipToNumber(address);
  if (net === undefined) return undefined;
  if (length === undefined) return { net, bits: 32 };
  if (!/^\d{1,2}$/.test(length) || Number(length) > 32) return undefined;
  return { net, bits: Number(length) };
}

/** True if the first `bits` bits of the two addresses are the same. */
export function sameNetwork(ip: number, net: number, bits: number): boolean {
  if (bits === 0) return true;
  // Dividing by a power of two drops the low bits without the sign trouble of >> on 32-bit values.
  const size = 2 ** (32 - bits);
  return Math.floor(ip / size) === Math.floor(net / size);
}

/** Is the address inside the block? */
export function inBlock(ip: string, source: string): boolean {
  const block = parseBlock(source);
  const address = ipToNumber(ip);
  if (!block || address === undefined) return false;
  return sameNetwork(address, block.net, block.bits);
}

/* ---------- Matching ---------- */

export interface FieldTests {
  protocol: boolean;
  source: boolean;
  port: boolean;
}

/** Tests the three fields of a rule against a packet. The rule matches only if all three do. */
export function testRule(rule: Rule, packet: Packet): FieldTests {
  return {
    protocol: rule.protocol === 'any' || rule.protocol === packet.protocol,
    source: inBlock(packet.source, rule.source),
    port: rule.port === 'any' || rule.port === packet.port,
  };
}

export const matches = (rule: Rule, packet: Packet) => {
  const tests = testRule(rule, packet);
  return tests.protocol && tests.source && tests.port;
};

/** The whole algorithm: the first rule that matches decides. */
export function decide(rules: Rule[], packet: Packet, fallback: Action): { action: Action; by?: string } {
  for (const rule of rules) {
    if (rule.on && matches(rule, packet)) return { action: rule.action, by: rule.id };
  }
  return { action: fallback };
}

/**
 * Finds rules that can never match: an earlier rule already catches every
 * packet they describe. Returns, for each such rule, the id of the rule that
 * shadows it.
 */
export function shadowed(rules: Rule[]): Record<string, string> {
  const found: Record<string, string> = {};
  const active = rules.filter((rule) => rule.on);
  active.forEach((rule, i) => {
    const mine = parseBlock(rule.source);
    if (!mine) return;
    for (const earlier of active.slice(0, i)) {
      const theirs = parseBlock(earlier.source);
      if (!theirs) continue;
      const protocol = earlier.protocol === 'any' || earlier.protocol === rule.protocol;
      const source = theirs.bits <= mine.bits && sameNetwork(mine.net, theirs.net, theirs.bits);
      const port = earlier.port === 'any' || earlier.port === rule.port;
      if (protocol && source && port) {
        found[rule.id] = earlier.id;
        return;
      }
    }
  });
  return found;
}

/* ---------- The trace ---------- */

export interface FirewallStep {
  note: string;
  /** Line of the pseudocode. */
  line: number;
  /** Index of the packet being judged. */
  packet: number;
  /** Where the packet is: above the table, at a rule (index into the full list), at the default, or out. */
  at: 'arriving' | number | 'default' | 'out';
  /** The field tests of the rule the packet is at. */
  tests?: FieldTests;
  /** Rules this packet has already passed without a match (indexes into the full list). */
  missed: number[];
  /** The verdict on every packet so far. null means still waiting. */
  verdicts: (Action | null)[];
  /** Which rule decided each packet: a rule id, or 'default'. */
  decidedBy: (string | null)[];
  /** How many rule tests have been made so far. */
  tests_made: number;
}

export interface FirewallTrace {
  error?: string;
  steps: FirewallStep[];
  verdicts: Action[];
  decidedBy: string[];
  shadowed: Record<string, string>;
}

export const MAX_RULES = 8;
export const MAX_PACKETS = 8;

const portText = (packet: Packet) => (packet.port === undefined ? 'no port' : `port ${packet.port}`);
export const describePacket = (packet: Packet) =>
  packet.port === undefined ? `${packet.protocol} from ${packet.source}` : `${packet.protocol} from ${packet.source} to port ${packet.port}`;

export function run(rules: Rule[], packets: Packet[], fallback: Action): FirewallTrace {
  const bad = (error: string): FirewallTrace => ({ error, steps: [], verdicts: [], decidedBy: [], shadowed: {} });
  if (packets.length === 0) return bad('There are no packets to judge. Pick one of the examples.');
  if (rules.length > MAX_RULES || packets.length > MAX_PACKETS) return bad(`Keep to ${MAX_RULES} rules and ${MAX_PACKETS} packets so the picture fits.`);
  for (const rule of rules) {
    if (!parseBlock(rule.source)) return bad(`Rule "${rule.why}" has a source that is not an address or a block: ${rule.source}. Try 198.51.100.0/24.`);
  }
  for (const packet of packets) {
    if (ipToNumber(packet.source) === undefined)
      return bad(`"${packet.source}" is not an address. Type four numbers from 0 to 255 joined by dots, such as 203.0.113.50.`);
    if (packet.protocol !== 'icmp' && (packet.port === undefined || !Number.isInteger(packet.port) || packet.port < 1 || packet.port > 65535))
      return bad(`A ${packet.protocol} packet needs a destination port from 1 to 65535, such as 22 or 443.`);
  }

  const steps: FirewallStep[] = [];
  const verdicts: (Action | null)[] = packets.map(() => null);
  const decidedBy: (string | null)[] = packets.map(() => null);
  let made = 0;
  // Rules are numbered by their place in the table, switched off or not, as the picture shows them.
  const numberOf = (index: number) => index + 1;

  packets.forEach((packet, p) => {
    const missed: number[] = [];
    const step = (note: string, line: number, at: FirewallStep['at'], tests?: FieldTests) =>
      steps.push({ note, line, packet: p, at, tests, missed: [...missed], verdicts: [...verdicts], decidedBy: [...decidedBy], tests_made: made });

    step(`Packet ${p + 1} arrives: ${describePacket(packet)}. ${packet.what}. The firewall starts at the top of the table.`, 0, 'arriving');

    let decided = false;
    for (let r = 0; r < rules.length && !decided; r++) {
      const rule = rules[r];
      // A switched-off rule is not tested at all, so it gets no step.
      if (!rule.on) continue;
      const tests = testRule(rule, packet);
      made++;
      const n = numberOf(r);
      if (tests.protocol && tests.source && tests.port) {
        step(
          `Rule ${n} is for ${rule.protocol} from ${rule.source} to port ${rule.port}. The packet is ${packet.protocol} from ${packet.source} with ${portText(packet)}: all three fit, so it is a match.`,
          1,
          r,
          tests,
        );
        verdicts[p] = rule.action;
        decidedBy[p] = rule.id;
        decided = true;
        step(
          rule.action === 'allow'
            ? `The first match wins. Rule ${n} says allow, so the packet is let through. The rules below it are never looked at.`
            : `The first match wins. Rule ${n} says deny, so the packet is dropped. The rules below it are never looked at.`,
          2,
          'out',
        );
      } else {
        const reason = !tests.protocol
          ? `it is for ${rule.protocol}, and the packet is ${packet.protocol}`
          : !tests.source
            ? `${packet.source} is not ${rule.source.includes('/') ? `inside ${rule.source}` : rule.source}`
            : `it is for port ${rule.port}, and the packet has ${portText(packet)}`;
        step(`Rule ${n} does not match: ${reason}. On to the next rule.`, 1, r, tests);
        missed.push(r);
      }
    }

    if (!decided) {
      step(`No rule matched packet ${p + 1}, so it falls off the end of the table.`, 3, 'default');
      verdicts[p] = fallback;
      decidedBy[p] = 'default';
      step(
        fallback === 'allow'
          ? `The default is allow: anything nobody thought to forbid gets through.`
          : `The default is deny: anything nobody thought to permit is dropped.`,
        3,
        'out',
      );
    }
  });

  return { steps, verdicts: verdicts as Action[], decidedBy: decidedBy as string[], shadowed: shadowed(rules) };
}

/* ---------- Ready-made tables and packets ---------- */

const OFFICE = '198.51.100.0/24';

export interface RuleSet {
  label: string;
  fallback: Action;
  rules: Rule[];
}

const rule = (id: string, action: Action, protocol: Rule['protocol'], source: string, port: Rule['port'], why: string): Rule => ({
  id,
  action,
  protocol,
  source,
  port,
  on: true,
  why,
});

export const RULE_SETS: RuleSet[] = [
  {
    label: 'Default deny (sensible)',
    fallback: 'deny',
    rules: [
      rule('web-tls', 'allow', 'tcp', 'any', 443, 'The web shop, for everyone'),
      rule('web', 'allow', 'tcp', 'any', 80, 'Plain web, for everyone'),
      rule('ssh-office', 'allow', 'tcp', OFFICE, 22, 'Admin login, from the office only'),
      rule('ping-office', 'allow', 'icmp', OFFICE, 'any', 'Ping, from the office only'),
    ],
  },
  {
    label: 'Default allow (leaky)',
    fallback: 'allow',
    rules: [
      rule('no-telnet', 'deny', 'tcp', 'any', 23, 'Telnet is unsafe'),
      rule('no-db', 'deny', 'tcp', 'any', 3306, 'Nobody outside needs the database'),
      rule('no-ping', 'deny', 'icmp', 'any', 'any', 'No pings'),
    ],
  },
  {
    label: 'A shadowed rule',
    fallback: 'deny',
    rules: [
      rule('web-tls', 'allow', 'tcp', 'any', 443, 'The web shop, for everyone'),
      rule('office-all', 'allow', 'tcp', OFFICE, 'any', 'The office may reach any TCP port'),
      rule('no-guest-ssh', 'deny', 'tcp', '198.51.100.200', 22, 'The guest laptop must not use admin login'),
      rule('ping-office', 'allow', 'icmp', OFFICE, 'any', 'Ping, from the office only'),
    ],
  },
];

/** The same seven packets are sent at every table, so the tables can be compared. */
export const PACKETS: Packet[] = [
  { id: 'customer', protocol: 'tcp', source: '203.0.113.25', port: 443, what: 'A customer opens the web shop' },
  { id: 'admin', protocol: 'tcp', source: '198.51.100.14', port: 22, what: 'An administrator logs in from the office' },
  { id: 'stranger-ssh', protocol: 'tcp', source: '203.0.113.99', port: 22, what: 'A stranger tries the admin login' },
  { id: 'stranger-db', protocol: 'tcp', source: '203.0.113.99', port: 3306, what: 'The same stranger tries the database' },
  { id: 'guest-ssh', protocol: 'tcp', source: '198.51.100.200', port: 22, what: 'The guest laptop in the office tries the admin login' },
  { id: 'probe-udp', protocol: 'udp', source: '203.0.113.7', port: 161, what: 'A probe for a forgotten management service' },
  { id: 'ping', protocol: 'icmp', source: '198.51.100.14', what: 'A ping from the office' },
];
