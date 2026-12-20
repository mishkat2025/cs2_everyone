// Trace adapters of the network pack: each trace says the same as the page's own steps (the shared contract),
// its result is the generator's own answer, and the answers are checked against independent oracles written
// here: the RFC 9293 handshake numbers, the simulated host's port table, a first-match matcher of our own,
// and where a poisoned ARP or DNS entry may and may not appear.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { toHex, utf8 } from '../../lib/hash';
import { HOSTS, run as runArp, type ArpDefence, type Attack } from './arp';
import { ADDRESSES, NAME, ZONE_KEY, checkSignature, recordHash, run as runDns, signRecord, type DnsInput } from './dns';
import { PACKETS, RULE_SETS, run as runFirewall, type Action, type Packet, type Rule } from './firewall';
import { NO_DEFENCES, PORTS, RATE_LIMIT, run as runScan, type Defences, type PortState, type ScanInput } from './scan';
import { checkCookie, run as runTcp, type TcpInput } from './tcp';
import { arpTrace, dnsTrace, firewallTrace, scanTrace, tcpTrace } from './trace';

// ---------------------------------------------------------------- TCP handshake and SYN flood

// The page's defaults (TcpPage.tsx): sequence number 1000, five slots, six forged SYNs, no cookies.
const TCP_DEFAULT: TcpInput = { clientIsn: 1000, backlog: 5, forged: 6, cookies: false };
const MOD32 = 4_294_967_296;

/** Reads "SYN-ACK seq=5000 ack=1001" into its flag and numbers. */
function segment(label: string) {
  const match = /^(SYN|SYN-ACK|ACK) seq=(\d+)(?: ack=(\d+))?$/.exec(label);
  expect(match, label).not.toBeNull();
  return { flag: match![1], seq: Number(match![2]), ack: match![3] === undefined ? undefined : Number(match![3]) };
}

describe('tcp-handshake trace', () => {
  it.each([
    ['default flood', TCP_DEFAULT],
    ['same flood with SYN cookies', { ...TCP_DEFAULT, cookies: true }],
    ['small flood', { ...TCP_DEFAULT, forged: 3 }],
    ['handshake only', { ...TCP_DEFAULT, forged: 0 }],
  ])('keeps the contract: %s', (_, input) => {
    const run = runTcp(input);
    expectTraceContract(tcpTrace(run, input), 'tcp-handshake', run.steps);
  });

  // RFC 9293 section 3.5: SYN seq=x; SYN-ACK seq=y ack=x+1; ACK seq=x+1 ack=y+1, all modulo 2^32.
  it.each([
    [1000, false],
    [1000, true],
    [0, false],
    [4_294_967_295, false],
    [4_294_967_295, true],
    [123_456_789, true],
  ])('the handshake of Client A follows RFC 9293: ISN %i, cookies %s', (x, cookies) => {
    const run = runTcp({ ...TCP_DEFAULT, clientIsn: x, cookies });
    const [syn, synAck, ack] = run.messages.slice(0, 3).map((message) => segment(message.label));
    expect(syn).toEqual({ flag: 'SYN', seq: x, ack: undefined });
    expect(synAck.flag).toBe('SYN-ACK');
    const y = synAck.seq;
    expect(synAck.ack).toBe((x + 1) % MOD32);
    expect(ack).toEqual({ flag: 'ACK', seq: (x + 1) % MOD32, ack: (y + 1) % MOD32 });
    // With cookies, y is the cookie, and the server accepts the ACK that echoes it.
    if (cookies) expect(checkCookie(ack.ack!, '198.51.100.7', 51000)?.value).toBe(y);
  });

  // The SYN cookie worked out again with Node's own SHA-256: clock 9 in the top 5 bits, the largest segment size
  // (index 7) in the next 3, and the first 24 bits of SHA-256 over the secret, both ends and the clock.
  // Recomputed outside the repo too: Client A's cookie is 1328518747.
  it("the SYN cookie is the page's packing of Node's SHA-256", async () => {
    const crypto = (await import('node:crypto' as string)) as {
      createHash: (name: string) => { update: (data: string, encoding: string) => { digest: () => Uint8Array } };
    };
    const cookie = (client: string) => {
      const d = crypto.createHash('sha256').update(`kept-only-on-the-server|${client}|192.0.2.10:443|9`, 'utf8').digest();
      return 9 * 2 ** 27 + 7 * 2 ** 24 + ((d[0] << 16) | (d[1] << 8) | d[2]);
    };
    const run = runTcp({ ...TCP_DEFAULT, cookies: true });
    const synAcks = run.messages.filter((message) => message.label.startsWith('SYN-ACK seq=')).map((message) => segment(message.label).seq);
    expect(synAcks).toEqual([cookie('198.51.100.7:51000'), cookie('198.51.100.23:49152')]);
    expect(synAcks[0]).toBe(1_328_518_747);
  });

  // Client B starts at x + 4242 (mod 2^32). When it gets in, its handshake follows RFC 9293 as well.
  it.each([
    ['cookies on', { ...TCP_DEFAULT, cookies: true }],
    ['room left in the queue', { ...TCP_DEFAULT, backlog: 8, forged: 3 }],
    ['cookies on, ISN at the top', { ...TCP_DEFAULT, clientIsn: 4_294_967_295, cookies: true }],
  ])('the handshake of Client B follows RFC 9293: %s', (_, input) => {
    const run = runTcp(input);
    expect(run.secondConnected).toBe(true);
    const x = (input.clientIsn + 4242) % MOD32;
    const own = run.messages.filter((message) => /^(SYN|SYN-ACK|ACK) seq=/.test(message.label)).slice(3).map((message) => segment(message.label));
    expect(own).toHaveLength(3);
    const [syn, synAck, ack] = own;
    expect(syn).toEqual({ flag: 'SYN', seq: x, ack: undefined });
    expect(synAck.flag).toBe('SYN-ACK');
    expect(synAck.ack).toBe((x + 1) % MOD32);
    expect(ack).toEqual({ flag: 'ACK', seq: (x + 1) % MOD32, ack: (synAck.seq + 1) % MOD32 });
  });

  it("the result is the generator's own answer", () => {
    for (const input of [TCP_DEFAULT, { ...TCP_DEFAULT, cookies: true }, { ...TCP_DEFAULT, forged: 0 }]) {
      const run = runTcp(input);
      const trace = tcpTrace(run, input);
      const last = run.steps.at(-1)!;
      expect(trace.steps.at(-1)!.change).toBe(last);
      expect(trace.result.stats).toEqual({ segments: run.messages.length, dropped: last.dropped, connected: last.established.length });
      if (run.secondConnected === undefined) expect(trace.result.summary).toContain('Client A is connected');
      else expect(trace.result.summary).toContain(run.secondConnected ? 'Client B gets in' : 'Client B is turned away');
    }
    expect(runTcp(TCP_DEFAULT).secondConnected).toBe(false);
    expect(runTcp({ ...TCP_DEFAULT, cookies: true }).secondConnected).toBe(true);
  });

  it('invalid input gives a message and no steps', () => {
    for (const bad of [{ ...TCP_DEFAULT, clientIsn: -1 }, { ...TCP_DEFAULT, backlog: 1 }, { ...TCP_DEFAULT, forged: 11 }]) {
      const run = runTcp(bad);
      expect(run.error).toBeTruthy();
      expect(run.steps).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------- Port scanning

const o: PortState = 'open';
const c: PortState = 'closed';
const f: PortState = 'filtered';
// The page's first preset (ScanPage.tsx PRESETS[0], "A careless server") and "Every service left on".
const CARELESS = [c, o, o, f, c, o, c, f, o, o, f, o];
const ALL_ON = PORTS.map(() => o);
const SCAN_DEFAULT: ScanInput = { states: CARELESS, kind: 'connect', defences: NO_DEFENCES };

/**
 * What each port must look like to the scanner, worked out here from the host table alone: close an unused
 * open port, let a default-deny firewall hide everything but the public ports, and once the rate limiter has
 * seen more than RATE_LIMIT ports, every later port is silent.
 */
function expectedVerdicts(states: PortState[], defences: Defences): PortState[] {
  return PORTS.map((port, i) => {
    if (defences.rateLimit && i >= RATE_LIMIT) return 'filtered';
    if (defences.defaultDeny && port.role !== 'public') return 'filtered';
    if (defences.closeUnused && port.role === 'unused' && states[i] === 'open') return 'closed';
    return states[i];
  });
}

const DEFENCE_SETS: Defences[] = [
  NO_DEFENCES,
  { closeUnused: true, defaultDeny: false, rateLimit: false },
  { closeUnused: false, defaultDeny: true, rateLimit: false },
  { closeUnused: false, defaultDeny: false, rateLimit: true },
  { closeUnused: true, defaultDeny: true, rateLimit: true },
];

describe('port-scanning trace', () => {
  it.each([
    ['default', SCAN_DEFAULT],
    ['SYN scan', { ...SCAN_DEFAULT, kind: 'syn' } as ScanInput],
    ['with every defence', { ...SCAN_DEFAULT, defences: DEFENCE_SETS[4] }],
    ['rate limited, all open', { states: ALL_ON, kind: 'syn', defences: DEFENCE_SETS[3] } as ScanInput],
  ])('keeps the contract: %s', (_, input) => {
    const run = runScan(input);
    expectTraceContract(scanTrace(run, input), 'port-scanning', run.steps);
  });

  it('every verdict matches the simulated host table, for both scans and every defence', () => {
    for (const states of [CARELESS, ALL_ON]) {
      for (const kind of ['connect', 'syn'] as const) {
        for (const defences of DEFENCE_SETS) {
          const run = runScan({ states, kind, defences });
          const want = expectedVerdicts(states, defences);
          expect(run.verdicts, `${kind} ${JSON.stringify(defences)}`).toEqual(want);
          // Each port's verdict is reached on its own step, and that step's sentence names it.
          const trace = scanTrace(run, { states, kind, defences });
          PORTS.forEach((port, i) => {
            const decided = trace.steps.filter((step) => step.event.type === 'verdict' && step.event.port === port.number);
            expect(decided).toHaveLength(1);
            expect(decided[0].event.verdict).toBe(want[i]);
            expect(decided[0].a11y).toContain(`Port ${port.number}: ${want[i]}.`);
          });
        }
      }
    }
  });

  it("the result is the generator's own answer", () => {
    const run = runScan(SCAN_DEFAULT);
    const trace = scanTrace(run, SCAN_DEFAULT);
    expect(trace.steps.at(-1)!.change.verdicts).toEqual(run.verdicts);
    expect(trace.result.stats.packetsSent).toBe(run.sent);
    expect(trace.result.stats.serviceLogLines).toBe(run.appLines);
    expect(trace.result.summary).toContain(`After ${run.sent} packets`);
    expect(trace.result.summary).toContain(run.found.join(', '));
  });

  it('invalid input gives a message and no steps', () => {
    for (const states of [[], CARELESS.slice(1), [...CARELESS.slice(1), 'shut' as PortState]]) {
      const run = runScan({ ...SCAN_DEFAULT, states });
      expect(run.error).toMatch(/open, closed or filtered/);
      expect(run.steps).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------- Firewall rules

/** An address as a number, written again here: four parts from 0 to 255. */
function toNumber(ip: string): number {
  const parts = ip.split('.').map(Number);
  expect(parts).toHaveLength(4);
  return ((parts[0] * 256 + parts[1]) * 256 + parts[2]) * 256 + parts[3];
}

/** Does `ip` fall inside `source` ("any", an address, or a CIDR block)? Uses BigInt masks, not the page's division. */
function within(ip: string, source: string): boolean {
  if (source === 'any') return true;
  const [net, bits = '32'] = source.split('/');
  const mask = ((1n << 32n) - 1n) ^ ((1n << BigInt(32 - Number(bits))) - 1n);
  return (BigInt(toNumber(ip)) & mask) === (BigInt(toNumber(net)) & mask);
}

/** An independent first-match matcher: the first switched-on rule that fits decides, otherwise the default. */
function firstMatch(rules: Rule[], packet: Packet, fallback: Action) {
  const tested: number[] = [];
  for (let r = 0; r < rules.length; r++) {
    const rule = rules[r];
    if (!rule.on) continue;
    tested.push(r);
    const fits =
      (rule.protocol === 'any' || rule.protocol === packet.protocol) && within(packet.source, rule.source) && (rule.port === 'any' || rule.port === packet.port);
    if (fits) return { action: rule.action, by: rule.id, tested };
  }
  return { action: fallback, by: 'default', tested };
}

const FIREWALL_DEFAULT = RULE_SETS[0];

/** The rule tables to try: the three examples, each reversed, and the first with one rule switched off. */
const TABLES: { label: string; rules: Rule[]; fallback: Action }[] = [
  ...RULE_SETS.map((set) => ({ label: set.label, rules: set.rules, fallback: set.fallback })),
  ...RULE_SETS.map((set) => ({ label: `${set.label}, reversed`, rules: [...set.rules].reverse(), fallback: set.fallback })),
  { label: 'admin login switched off', rules: FIREWALL_DEFAULT.rules.map((rule) => (rule.id === 'ssh-office' ? { ...rule, on: false } : rule)), fallback: 'deny' },
];

describe('firewall trace', () => {
  const own: Packet = { id: 'yours', protocol: 'tcp', source: '203.0.113.50', port: 3389, what: 'Your own packet' };

  it.each([
    ['default', FIREWALL_DEFAULT.rules, PACKETS, FIREWALL_DEFAULT.fallback],
    ['shadowed rule, with an own packet', RULE_SETS[2].rules, [...PACKETS, own], RULE_SETS[2].fallback],
  ])('keeps the contract: %s', (_, rules, packets, fallback) => {
    const run = runFirewall(rules, packets, fallback);
    expectTraceContract(firewallTrace(run, rules, packets, fallback), 'firewall', run.steps);
  });

  it.each(TABLES.map((table) => [table.label, table] as const))('first match wins, checked by an independent matcher: %s', (_, table) => {
    const packets = [...PACKETS, own];
    const run = runFirewall(table.rules, packets, table.fallback);
    const trace = firewallTrace(run, table.rules, packets, table.fallback);
    packets.forEach((packet, p) => {
      const want = firstMatch(table.rules, packet, table.fallback);
      expect(run.verdicts[p], packet.id).toBe(want.action);
      expect(run.decidedBy[p], packet.id).toBe(want.by);
      // The rules the packet is tested against are the switched-on ones, top down, up to the first match.
      const tested = trace.steps.filter((step) => step.event.packet === p && step.event.type === 'test').map((step) => step.event.rule! - 1);
      expect(tested, packet.id).toEqual(want.tested);
    });
  });

  it("the result is the generator's own answer", () => {
    const run = runFirewall(FIREWALL_DEFAULT.rules, PACKETS, 'deny');
    const trace = firewallTrace(run, FIREWALL_DEFAULT.rules, PACKETS, 'deny');
    expect(trace.steps.at(-1)!.change.verdicts).toEqual(run.verdicts);
    const letIn = run.verdicts.filter((verdict) => verdict === 'allow').length;
    expect(trace.result.stats).toEqual({ ruleTests: run.steps.at(-1)!.tests_made, judged: PACKETS.length, letIn, dropped: PACKETS.length - letIn });
    expect(trace.result.summary).toContain(`${letIn} of ${PACKETS.length} packets let in`);
  });

  it('empty and invalid input give a message and no steps', () => {
    const cases: Packet[][] = [[], [...PACKETS, { ...own, source: '' }], [...PACKETS, { ...own, source: '300.1.1.1' }], [...PACKETS, { ...own, port: undefined }]];
    for (const packets of cases) {
      const run = runFirewall(FIREWALL_DEFAULT.rules, packets, 'deny');
      expect(run.error).toBeTruthy();
      expect(run.steps).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------- ARP spoofing

const ATTACKS: Attack[] = ['off', 'victim', 'both'];
const ARP_DEFENCES: ArpDefence[] = ['none', 'static', 'inspection'];

describe('arp-spoofing trace', () => {
  it.each([
    ['default: poisons both, no defence', { attack: 'both', defence: 'none' }],
    ['poisons both, static entries', { attack: 'both', defence: 'static' }],
    ['poisons both, ARP inspection', { attack: 'both', defence: 'inspection' }],
    ['a normal day', { attack: 'off', defence: 'none' }],
  ] as [string, { attack: Attack; defence: ArpDefence }][])('keeps the contract: %s', (_, input) => {
    const run = runArp(input);
    expectTraceContract(arpTrace(run, input), 'arp-spoofing', run.steps);
  });

  it('a poisoned entry appears only when the defence is off, and each defence step blocks it', () => {
    for (const attack of ATTACKS) {
      for (const defence of ARP_DEFENCES) {
        const run = runArp({ attack, defence });
        const trace = arpTrace(run, { attack, defence });
        const poisonedSteps = run.steps.filter((step) => [...step.tables.victim, ...step.tables.gateway].some((entry) => entry.poisoned));
        const forgedCount = attack === 'off' ? 0 : attack === 'victim' ? 1 : 2;
        expect(trace.result.stats.forgedReplies, `${attack}/${defence}`).toBe(forgedCount);
        if (defence === 'none' && attack !== 'off') {
          expect(poisonedSteps.length).toBeGreaterThan(0);
          // Every poisoned entry points at the attacker.
          for (const step of poisonedSteps)
            for (const entry of [...step.tables.victim, ...step.tables.gateway].filter((one) => one.poisoned)) expect(entry.mac).toBe(HOSTS.attacker.mac);
          // And they are the entries the forged replies lied about: the victim's for the gateway, the gateway's for the victim.
          const last = run.steps.at(-1)!.tables;
          expect(last.victim.filter((one) => one.poisoned).map((one) => one.ip)).toEqual([HOSTS.gateway.ip]);
          expect(last.gateway.filter((one) => one.poisoned).map((one) => one.ip)).toEqual(attack === 'both' ? [HOSTS.victim.ip] : []);
          expect(run.poisoned).toEqual({ victim: true, gateway: attack === 'both' });
        } else {
          expect(poisonedSteps, `${attack}/${defence}`).toHaveLength(0);
          expect(run.poisoned).toEqual({ victim: false, gateway: false });
          expect(trace.result.stats.packetsRead).toBe(0);
        }
        // The defence step: a static entry refuses each forged reply, or the switch drops each one.
        const refused = trace.steps.filter((step) => step.event.entry === 'refused').length;
        const droppedSteps = trace.steps.filter((step) => step.event.inspection === 'drop').length;
        expect(refused).toBe(defence === 'static' ? forgedCount : 0);
        expect(droppedSteps).toBe(defence === 'inspection' ? forgedCount : 0);
        expect(trace.result.stats.droppedBySwitch).toBe(run.dropped);
      }
    }
  });

  it("the result is the generator's own answer", () => {
    const run = runArp({ attack: 'both', defence: 'none' });
    const trace = arpTrace(run, { attack: 'both', defence: 'none' });
    expect(trace.steps.at(-1)!.change).toBe(run.steps.at(-1));
    expect(trace.result.stats.packetsRead).toBe(run.steps.at(-1)!.read.length);
    expect(trace.result.summary).toContain('Both tables are poisoned');
    expect(arpTrace(runArp({ attack: 'both', defence: 'inspection' }), { attack: 'both', defence: 'inspection' }).result.summary).toContain('dropped 2 forged replies');
  });

  it('invalid input gives a message and no steps', () => {
    for (const bad of [{ attack: 'loud' as Attack, defence: 'none' as ArpDefence }, { attack: 'both' as Attack, defence: 'wall' as ArpDefence }]) {
      const run = runArp(bad);
      expect(run.error).toBeTruthy();
      expect(run.steps).toEqual([]);
    }
  });
});

// ---------------------------------------------------------------- DNS lookup and cache poisoning

// The page's defaults (DnsPage.tsx): 8 forged answers per race, 3 races, luck 37, no defences.
const DNS_DEFAULT: DnsInput = { forged: 8, races: 3, seed: 37, randomPorts: false, dnssec: false };

/** b^e mod m with BigInt, written again here. */
function powMod(b: number, e: number, m: number): number {
  let result = 1n;
  let base = BigInt(b) % BigInt(m);
  for (let k = BigInt(e); k > 0n; k >>= 1n) {
    if (k & 1n) result = (result * base) % BigInt(m);
    base = (base * base) % BigInt(m);
  }
  return Number(result);
}

describe('dns-poisoning trace', () => {
  it.each([
    ['default', DNS_DEFAULT],
    ['random ports', { ...DNS_DEFAULT, randomPorts: true }],
    ['DNSSEC', { ...DNS_DEFAULT, dnssec: true }],
    ['16 guesses, one race', { ...DNS_DEFAULT, forged: 16, races: 1 }],
  ])('keeps the contract: %s', (_, input) => {
    const run = runDns(input);
    expectTraceContract(dnsTrace(run, input), 'dns-poisoning', run.steps);
  });

  it('a poisoned cache entry appears only without DNSSEC, and the DNSSEC check rejects every right guess', () => {
    for (const seed of [0, 7, 37, 1234]) {
      for (const forged of [3, 8, 16]) {
        for (const randomPorts of [false, true]) {
          for (const dnssec of [false, true]) {
            const input = { forged, races: 3, seed, randomPorts, dnssec };
            const run = runDns(input);
            const label = JSON.stringify(input);
            const firstPoisoned = run.steps.findIndex((step) => step.cache.some((entry) => entry.poisoned));
            if (dnssec) expect(firstPoisoned, label).toBe(-1);
            // The poisoned entry appears exactly on the step where a guess matched both the ID and the port.
            const hits = run.steps.filter((step) => step.message?.forged && step.race?.guesses.at(-1)?.hit);
            if (!dnssec && hits.length > 0) {
              expect(firstPoisoned, label).toBe(run.steps.indexOf(hits[0]));
              const entry = run.steps[firstPoisoned].cache.find((one) => one.name === NAME)!;
              expect(entry.value).toBe(ADDRESSES.attacker);
            }
            if (!dnssec && hits.length === 0) expect(firstPoisoned, label).toBe(-1);
            // With DNSSEC, every right guess is met by a failed signature check.
            if (dnssec) for (const hit of hits) expect(hit.sig?.ok, label).toBe(false);
            // A right guess must match the ID and the port the resolver is waiting for.
            for (const hit of hits) {
              const guess = hit.race!.guesses.at(-1)!;
              expect(guess.id).toBe(hit.race!.realId);
              expect(guess.port).toBe(hit.race!.realPort);
            }
            expect(run.ending, label).toBe(firstPoisoned >= 0 ? 'fake' : 'real');
            expect(run.space).toBe(randomPorts ? 256 : 16);
          }
        }
      }
    }
  });

  it('the default is poisoned and DNSSEC on the same luck is not', () => {
    expect(runDns(DNS_DEFAULT).ending).toBe('fake');
    expect(runDns({ ...DNS_DEFAULT, dnssec: true }).ending).toBe('real');
  });

  it('with DNSSEC on, no step says plain DNS has no other proof', () => {
    for (const forged of [3, 8, 16]) {
      const input = { ...DNS_DEFAULT, forged, dnssec: true };
      const trace = dnsTrace(runDns(input), input);
      expect(trace.steps.some((step) => step.event.message === 'forged answer')).toBe(true);
      for (const step of trace.steps) expect(step.explain.why ?? '').not.toContain('Plain DNS has no other proof');
    }
  });

  it('the textbook signing key and the real signature check out independently', async () => {
    // p = 61, q = 53: n = 3233, and e * d = 1 mod (p - 1)(q - 1).
    expect(61 * 53).toBe(ZONE_KEY.n);
    expect((ZONE_KEY.e * ZONE_KEY.d) % (60 * 52)).toBe(1);
    const record = `${NAME} A ${ADDRESSES.real}`;
    const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', utf8(record) as BufferSource));
    const fingerprint = (((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0) % ZONE_KEY.n;
    expect(recordHash(record)).toBe(fingerprint);
    expect(powMod(signRecord(record), ZONE_KEY.e, ZONE_KEY.n)).toBe(fingerprint);
    expect(checkSignature(record, signRecord(record)).ok).toBe(true);
    expect(toHex(digest).length).toBe(64);
  });

  it("the result is the generator's own answer", () => {
    for (const input of [DNS_DEFAULT, { ...DNS_DEFAULT, dnssec: true }]) {
      const run = runDns(input);
      const trace = dnsTrace(run, input);
      expect(trace.steps.at(-1)!.change.ending).toBe(run.ending);
      expect(trace.result.summary).toContain(run.ending === 'fake' ? 'fake bank' : 'real bank');
      if (run.poisonedIn !== undefined) expect(trace.result.summary).toContain(`race ${run.poisonedIn}`);
      expect(trace.result.stats.forgedAnswers).toBe(run.steps.filter((step) => step.message?.forged).length);
    }
  });

  it('empty and invalid input give a message and no steps', () => {
    // The page turns an empty box into -1.
    for (const bad of [{ ...DNS_DEFAULT, forged: -1 }, { ...DNS_DEFAULT, races: 0 }, { ...DNS_DEFAULT, seed: -1 }, { ...DNS_DEFAULT, forged: 17 }]) {
      const run = runDns(bad);
      expect(run.error).toBeTruthy();
      expect(run.steps).toEqual([]);
    }
  });
});
