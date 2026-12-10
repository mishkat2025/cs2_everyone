// Tests for the network pack. The SYN cookie values were computed separately
// in Python (hashlib.sha256 over the same text), and the expected outcomes of
// the scans, the firewall, ARP and DNS were worked out by hand from the rules
// each page describes, so they do not come from the code under test.

import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { run as runArp, type ArpDefence, type Attack } from './arp';
import { checkSignature as checkDnsSignature, recordHash, run as runDns, signRecord, type DnsInput, type Race } from './dns';
import { topics } from './index';
import {
  PACKETS,
  RULE_SETS,
  decide,
  inBlock,
  ipToNumber,
  parseBlock,
  run as runFirewall,
  shadowed,
  type Action,
  type Packet,
  type Rule,
} from './firewall';
import { NO_DEFENCES, effectiveStates, run as runScan, type PortState } from './scan';
import { checkCookie, makeCookie, run as runTcp, type TcpInput } from './tcp';

// The player is replaced by one that stands at a chosen step, so that the
// pages can be drawn on the server in the middle of a run, not only at step 0.
const forced = vi.hoisted(() => ({ step: 0 }));
vi.mock('../../hooks/usePlayer', () => ({
  usePlayer: (total: number) => ({
    step: Math.min(forced.step, total),
    total,
    playing: false,
    speed: 1,
    setSpeed: () => {},
    goTo: () => {},
    next: () => {},
    previous: () => {},
    toggle: () => {},
  }),
  usePlayerKeys: () => {},
}));

describe('TCP handshake and SYN flood', () => {
  const base: TcpInput = { clientIsn: 1000, backlog: 5, forged: 0, cookies: false };

  it('numbers the three segments of the handshake as the RFC describes', () => {
    const trace = runTcp(base);
    expect(trace.error).toBeUndefined();
    expect(trace.messages.map((message) => message.label)).toEqual(['SYN seq=1000', 'SYN-ACK seq=5000 ack=1001', 'ACK seq=1001 ack=5001']);
    expect(trace.steps).toHaveLength(4);
    expect(trace.steps.at(-1)!.established).toEqual(['Client A']);
    expect(trace.steps.at(-1)!.queue.every((slot) => slot === null)).toBe(true);
    // No flood, so there is no second client to report on.
    expect(trace.secondConnected).toBeUndefined();
  });

  it('wraps sequence numbers round at 2^32', () => {
    const trace = runTcp({ ...base, clientIsn: 4_294_967_295 });
    expect(trace.messages[1].label).toBe('SYN-ACK seq=5000 ack=0');
    expect(trace.messages[2].label).toBe('ACK seq=0 ack=5001');
  });

  it('holds a slot for each half-open connection while the handshake is under way', () => {
    const trace = runTcp(base);
    expect(trace.steps[0].queue.filter(Boolean)).toHaveLength(0);
    expect(trace.steps[1].queue[0]).toEqual({ from: '198.51.100.7:51000', who: 'client', name: 'Client A' });
    expect(trace.steps[3].queue[0]).toBeNull();
  });

  it('turns the second client away once forged SYNs fill the queue', () => {
    const trace = runTcp({ ...base, forged: 6 });
    expect(trace.secondConnected).toBe(false);
    const last = trace.steps.at(-1)!;
    expect(last.queue.every((slot) => slot?.who === 'attacker')).toBe(true);
    // The sixth forged SYN and both tries of Client B are dropped.
    expect(last.dropped).toBe(3);
    expect(last.established).toEqual(['Client A']);
    expect(last.verdict).toEqual({ name: 'Client B', connected: false });
    expect(trace.steps.length).toBeGreaterThanOrEqual(10);
    expect(trace.steps.length).toBeLessThanOrEqual(120);
  });

  it('lets the second client in when the flood is smaller than the queue', () => {
    const trace = runTcp({ ...base, forged: 3 });
    expect(trace.secondConnected).toBe(true);
    expect(trace.steps.at(-1)!.queue.filter((slot) => slot?.who === 'attacker')).toHaveLength(3);
  });

  it('packs the clock, the segment size and a keyed hash into a SYN cookie', () => {
    // Python: sha256(b"kept-only-on-the-server|198.51.100.7:51000|192.0.2.10:443|9")[:3] = 2f965b
    const cookie = makeCookie('198.51.100.7', 51000);
    expect(cookie).toEqual({ value: 1328518747, clock: 9, mss: 7, hash: 0x2f965b });
    expect(cookie.value).toBe((9 << 27) + (7 << 24) + 0x2f965b);
    expect(makeCookie('198.51.100.23', 49152).value).toBe(1330364301);
    expect(makeCookie('203.0.113.5', 1024).value).toBe(1337202059);
  });

  it('accepts only an ACK that echoes a cookie it made, within two clock ticks', () => {
    const ack = 1328518748;
    expect(checkCookie(ack, '198.51.100.7', 51000)?.value).toBe(1328518747);
    expect(checkCookie(ack, '198.51.100.7', 51000, 10)?.value).toBe(1328518747);
    expect(checkCookie(ack, '198.51.100.7', 51000, 11)).toBeUndefined();
    expect(checkCookie(ack + 1, '198.51.100.7', 51000)).toBeUndefined();
    expect(checkCookie(ack, '198.51.100.8', 51000)).toBeUndefined();
    expect(checkCookie(ack, '198.51.100.7', 51001)).toBeUndefined();
  });

  it('keeps no state with SYN cookies, so the second client gets through the same flood', () => {
    const trace = runTcp({ ...base, forged: 6, cookies: true });
    expect(trace.secondConnected).toBe(true);
    expect(trace.steps.every((step) => step.queue.every((slot) => slot === null))).toBe(true);
    expect(trace.messages[1].label).toBe('SYN-ACK seq=1328518747 ack=1001');
    expect(trace.messages[2].label).toBe('ACK seq=1001 ack=1328518748');
    expect(trace.steps.at(-1)!.established).toEqual(['Client A', 'Client B']);
    expect(trace.steps.at(-1)!.dropped).toBe(0);
  });

  it('explains bad input instead of failing', () => {
    expect(runTcp({ ...base, backlog: 1 }).error).toMatch(/slots/);
    expect(runTcp({ ...base, forged: 11 }).error).toMatch(/forged/);
    expect(runTcp({ ...base, clientIsn: -1 }).error).toMatch(/sequence number/);
    expect(runTcp({ ...base, clientIsn: 2 ** 32 }).error).toMatch(/sequence number/);
    expect(runTcp({ ...base, backlog: 1 }).steps).toEqual([]);
  });
});

describe('port scanning', () => {
  const o: PortState = 'open';
  const c: PortState = 'closed';
  const f: PortState = 'filtered';
  // 21 ftp, 22 ssh, 23 telnet, 25 smtp, 53 dns, 80 http, 110 pop3, 143 imap, 443 https, 3306 mysql, 3389 rdp, 8080 http-alt
  const careless = [c, o, o, f, c, o, c, f, o, o, f, o];

  it('reads open, closed and filtered from SYN-ACK, RST and silence', () => {
    const trace = runScan({ states: careless, kind: 'connect', defences: NO_DEFENCES });
    expect(trace.error).toBeUndefined();
    expect(trace.verdicts).toEqual(careless);
    expect(trace.found).toEqual([22, 23, 80, 443, 3306, 8080]);
    expect(trace.missed).toEqual([]);
  });

  it('sends SYN, ACK, RST to each open port in a connect scan, and the services log it', () => {
    const trace = runScan({ states: careless, kind: 'connect', defences: NO_DEFENCES });
    // 6 open ports x 3 packets + 3 closed x 1 + 3 filtered x 2 (one retry each)
    expect(trace.sent).toBe(27);
    expect(trace.appLines).toBe(6);
    expect(trace.steps).toHaveLength(6 * 4 + 3 * 2 + 3 * 2 + 1);
    const ssh = trace.steps.filter((step) => step.port === 1).at(-1)!;
    expect(ssh.messages.map((message) => message.label)).toEqual(['SYN to port 22', 'SYN-ACK', 'ACK', 'RST']);
    expect(ssh.decided).toBe(true);
  });

  it('never finishes the handshake in a SYN scan, so the services log nothing', () => {
    const trace = runScan({ states: careless, kind: 'syn', defences: NO_DEFENCES });
    expect(trace.verdicts).toEqual(careless);
    expect(trace.sent).toBe(6 * 2 + 3 + 3 * 2);
    expect(trace.appLines).toBe(0);
    const ssh = trace.steps.filter((step) => step.port === 1).at(-1)!;
    expect(ssh.messages.map((message) => message.label)).toEqual(['SYN to port 22', 'SYN-ACK', 'RST']);
    const closed = trace.steps.filter((step) => step.port === 0).at(-1)!;
    expect(closed.messages.map((message) => message.label)).toEqual(['SYN to port 21', 'RST, ACK']);
  });

  it('raises the detector alarm at the fourth port for either kind of scan', () => {
    for (const kind of ['connect', 'syn'] as const) {
      const trace = runScan({ states: careless, kind, defences: NO_DEFENCES });
      expect(trace.alarmAt).toBe(25);
      expect(trace.steps.at(-1)!.detectorLog).toHaveLength(1);
    }
  });

  it('applies the defences to what a stranger sees', () => {
    expect(effectiveStates(careless, { ...NO_DEFENCES, closeUnused: true })).toEqual([c, o, c, f, c, o, c, f, o, o, f, c]);
    expect(effectiveStates(careless, { ...NO_DEFENCES, defaultDeny: true })).toEqual([f, f, f, f, f, o, f, f, o, f, f, f]);
  });

  it('shows only the public web ports behind a default-deny firewall', () => {
    const trace = runScan({ states: careless, kind: 'connect', defences: { ...NO_DEFENCES, defaultDeny: true } });
    expect(trace.found).toEqual([80, 443]);
    expect(trace.sent).toBe(2 * 3 + 10 * 2);
  });

  it('blocks the scanner after five ports with rate limiting, hiding the rest', () => {
    const trace = runScan({ states: careless, kind: 'connect', defences: { ...NO_DEFENCES, rateLimit: true } });
    expect(trace.verdicts).toEqual([c, o, o, f, c, f, f, f, f, f, f, f]);
    expect(trace.found).toEqual([22, 23]);
    expect(trace.missed).toEqual([80, 443, 3306, 8080]);
    expect(trace.steps.at(-1)!.firewallLog.filter((line) => line.text.startsWith('block'))).toHaveLength(1);
  });

  it('explains bad input instead of failing', () => {
    expect(runScan({ states: [o, c], kind: 'syn', defences: NO_DEFENCES }).error).toMatch(/12 ports/);
  });
});

describe('firewall rules', () => {
  const [sensible, leaky, withShadow] = RULE_SETS;
  const verdictsOf = (rules: Rule[], fallback: Action) => PACKETS.map((packet) => decide(rules, packet, fallback).action);
  // Packets: customer 443, admin 22 from the office, stranger 22, stranger 3306, guest laptop 22, udp probe 161, office ping.

  it('reads addresses and blocks the way CIDR notation means them', () => {
    expect(ipToNumber('198.51.100.14')).toBe(198 * 2 ** 24 + 51 * 2 ** 16 + 100 * 256 + 14);
    expect(ipToNumber('256.1.1.1')).toBeUndefined();
    expect(ipToNumber('1.2.3')).toBeUndefined();
    expect(parseBlock('198.51.100.0/24')).toEqual({ net: ipToNumber('198.51.100.0'), bits: 24 });
    expect(parseBlock('1.2.3.4/33')).toBeUndefined();
    expect(inBlock('198.51.100.200', '198.51.100.0/24')).toBe(true);
    expect(inBlock('198.51.101.1', '198.51.100.0/24')).toBe(false);
    expect(inBlock('10.200.3.4', '10.0.0.0/8')).toBe(true);
    expect(inBlock('255.255.255.7', '255.255.255.0/24')).toBe(true);
    expect(inBlock('203.0.113.99', 'any')).toBe(true);
    expect(inBlock('198.51.100.7', '198.51.100.7')).toBe(true);
    expect(inBlock('198.51.100.8', '198.51.100.7')).toBe(false);
  });

  it('lets the first matching rule decide, falling back to the default', () => {
    expect(verdictsOf(sensible.rules, 'deny')).toEqual(['allow', 'allow', 'deny', 'deny', 'allow', 'deny', 'allow']);
    expect(verdictsOf(leaky.rules, 'allow')).toEqual(['allow', 'allow', 'allow', 'deny', 'allow', 'allow', 'deny']);
    expect(verdictsOf(withShadow.rules, 'deny')).toEqual(['allow', 'allow', 'deny', 'deny', 'allow', 'deny', 'allow']);
  });

  it('finds the shadowed rule, and moving it up makes it work', () => {
    expect(shadowed(sensible.rules)).toEqual({});
    expect(shadowed(withShadow.rules)).toEqual({ 'no-guest-ssh': 'office-all' });
    const [tls, office, guest, ping] = withShadow.rules;
    const fixed = [tls, guest, office, ping];
    expect(shadowed(fixed)).toEqual({});
    expect(decide(fixed, PACKETS[4], 'deny')).toEqual({ action: 'deny', by: 'no-guest-ssh' });
    expect(decide(fixed, PACKETS[1], 'deny')).toEqual({ action: 'allow', by: 'office-all' });
  });

  it('records one step per rule tested, with the pseudocode line', () => {
    const trace = runFirewall(sensible.rules, PACKETS, 'deny');
    expect(trace.error).toBeUndefined();
    // customer 1 test, admin 3, stranger 4, stranger 4, guest 3, probe 4, ping 4
    expect(trace.steps.at(-1)!.tests_made).toBe(23);
    // each packet adds an arriving step and a verdict step, and the default adds one more
    expect(trace.steps).toHaveLength(7 * 2 + 23 + 3);
    expect(trace.steps.slice(0, 3).map((step) => [step.at, step.line])).toEqual([
      ['arriving', 0],
      [0, 1],
      ['out', 2],
    ]);
    expect(trace.steps[1].tests).toEqual({ protocol: true, source: true, port: true });
    const strangerAtSsh = trace.steps.find((step) => step.packet === 2 && step.at === 2)!;
    expect(strangerAtSsh.tests).toEqual({ protocol: true, source: false, port: true });
    expect(trace.steps.filter((step) => step.at === 'default').every((step) => step.line === 3)).toBe(true);
    expect(trace.decidedBy).toEqual(['web-tls', 'ssh-office', 'default', 'default', 'ssh-office', 'default', 'ping-office']);
  });

  it('skips a rule that is switched off', () => {
    const rules = sensible.rules.map((rule) => (rule.id === 'ssh-office' ? { ...rule, on: false } : rule));
    const trace = runFirewall(rules, PACKETS, 'deny');
    expect(trace.verdicts[1]).toBe('deny');
    expect(trace.steps.some((step) => step.at === 2)).toBe(false);
  });

  it("explains a bad packet of the visitor's own instead of failing", () => {
    const yours = (source: string, port?: number): Packet => ({ id: 'yours', protocol: 'tcp', source, port, what: 'Yours' });
    expect(runFirewall(sensible.rules, [yours('203.0.113.300', 22)], 'deny').error).toMatch(/not an address/);
    expect(runFirewall(sensible.rules, [yours('203.0.113.3', 0)], 'deny').error).toMatch(/1 to 65535/);
    expect(runFirewall(sensible.rules, [yours('203.0.113.3')], 'deny').error).toMatch(/1 to 65535/);
    expect(runFirewall(sensible.rules, [], 'deny').error).toMatch(/no packets/);
    expect(runFirewall(sensible.rules, [{ ...yours('203.0.113.3'), protocol: 'icmp' }], 'deny').verdicts).toEqual(['deny']);
  });
});

describe('ARP spoofing', () => {
  const VICTIM = '0a:00:00:00:00:20';
  const GATEWAY = '0a:00:00:00:00:01';
  const ATTACKER = '0a:00:00:00:00:66';

  it('asks by broadcast, answers by unicast, and both sides learn', () => {
    const trace = runArp({ attack: 'off', defence: 'none' });
    expect(trace.error).toBeUndefined();
    expect(trace.steps).toHaveLength(6);
    const request = trace.steps[1].message!;
    expect(request).toMatchObject({ op: 'request', frameDst: 'ff:ff:ff:ff:ff:ff', senderIp: '192.168.1.20', senderMac: VICTIM, targetMac: '00:00:00:00:00:00', targetIp: '192.168.1.1' });
    // The gateway, being asked, notes the asker (RFC 826).
    expect(trace.steps[2].tables.gateway).toEqual([{ ip: '192.168.1.20', mac: VICTIM, kind: 'dynamic', poisoned: false }]);
    expect(trace.steps[2].hops.map((hop) => hop.to)).toEqual(['gateway', 'attacker']);
    const reply = trace.steps[3].message!;
    expect(reply).toMatchObject({ op: 'reply', frameDst: VICTIM, frameSrc: GATEWAY, senderIp: '192.168.1.1', senderMac: GATEWAY });
    expect(trace.steps[3].tables.victim).toEqual([{ ip: '192.168.1.1', mac: GATEWAY, kind: 'dynamic', poisoned: false }]);
    expect(trace.paths.before.out).toEqual(['victim', 'switch', 'gateway', 'internet']);
    expect(trace.paths.after).toBeUndefined();
  });

  it('poisons both tables with forged replies and puts the attacker in the middle', () => {
    const trace = runArp({ attack: 'both', defence: 'none' });
    expect(trace.steps).toHaveLength(12);
    const forged = trace.steps.filter((step) => step.message?.forged).map((step) => step.message!);
    expect(forged).toEqual([
      { op: 'reply', frameDst: VICTIM, frameSrc: ATTACKER, senderMac: ATTACKER, senderIp: '192.168.1.1', targetMac: VICTIM, targetIp: '192.168.1.20', forged: true },
      { op: 'reply', frameDst: GATEWAY, frameSrc: ATTACKER, senderMac: ATTACKER, senderIp: '192.168.1.20', targetMac: GATEWAY, targetIp: '192.168.1.1', forged: true },
    ]);
    const last = trace.steps.at(-1)!;
    expect(last.tables.victim).toEqual([{ ip: '192.168.1.1', mac: ATTACKER, kind: 'dynamic', poisoned: true }]);
    expect(last.tables.gateway).toEqual([{ ip: '192.168.1.20', mac: ATTACKER, kind: 'dynamic', poisoned: true }]);
    expect(trace.poisoned).toEqual({ victim: true, gateway: true });
    expect(trace.paths.after).toEqual({
      out: ['victim', 'switch', 'attacker', 'switch', 'gateway', 'internet'],
      back: ['internet', 'gateway', 'switch', 'attacker', 'switch', 'victim'],
    });
    expect(last.read).toEqual(['packet for shop.example.com', 'reply from shop.example.com']);
  });

  it('sees only one direction when only the victim is poisoned', () => {
    const trace = runArp({ attack: 'victim', defence: 'none' });
    expect(trace.steps).toHaveLength(10);
    expect(trace.poisoned).toEqual({ victim: true, gateway: false });
    expect(trace.paths.after?.back).toEqual(['internet', 'gateway', 'switch', 'victim']);
    expect(trace.steps.at(-1)!.read).toEqual(['packet for shop.example.com']);
  });

  it('ignores forged replies about a static entry', () => {
    const trace = runArp({ attack: 'both', defence: 'static' });
    // No question to ask: one look-up, out, back, two refused lies, out, back.
    expect(trace.steps).toHaveLength(7);
    expect(trace.steps.filter((step) => step.touched?.how === 'refused')).toHaveLength(2);
    expect(trace.poisoned).toEqual({ victim: false, gateway: false });
    expect(trace.steps.at(-1)!.tables.victim).toEqual([{ ip: '192.168.1.1', mac: GATEWAY, kind: 'static', poisoned: false }]);
    expect(trace.paths.after?.out).toEqual(['victim', 'switch', 'gateway', 'internet']);
    expect(trace.steps.at(-1)!.read).toEqual([]);
  });

  it('lets the switch drop replies whose sender does not match the port', () => {
    const trace = runArp({ attack: 'both', defence: 'inspection' });
    expect(trace.steps).toHaveLength(10);
    expect(trace.dropped).toBe(2);
    const log = trace.steps.at(-1)!.inspectionLog;
    expect(log.map((line) => line.tone)).toEqual(['good', 'good', 'bad', 'bad']);
    expect(log[2].text).toContain('claims 192.168.1.1 is at 0a:00:00:00:00:66');
    const forged = trace.steps.filter((step) => step.message?.forged);
    expect(forged.every((step) => step.inspection === 'drop' && step.hops.every((hop) => hop.blocked))).toBe(true);
    expect(trace.poisoned).toEqual({ victim: false, gateway: false });
    expect(trace.paths.after?.back).toEqual(['internet', 'gateway', 'switch', 'victim']);
  });

  it('explains bad input instead of failing', () => {
    expect(runArp({ attack: 'loud' as Attack, defence: 'none' }).error).toMatch(/attacker/);
    expect(runArp({ attack: 'both', defence: 'magic' as ArpDefence }).error).toMatch(/defence/);
  });
});

describe('DNS lookup and cache poisoning', () => {
  const base: DnsInput = { forged: 8, races: 3, seed: 37, randomPorts: false, dnssec: false };
  const races = (trace: ReturnType<typeof runDns>) => {
    const last = new Map<number, Race>();
    for (const step of trace.steps) if (step.race) last.set(step.race.round, step.race);
    return [...last.values()].map((race) => ({ realId: race.realId, guesses: race.guesses.map((guess) => guess.id), hit: race.guesses.some((guess) => guess.hit) }));
  };

  it('signs with the textbook RSA key, and only the real record verifies', () => {
    // Python: int.from_bytes(sha256(record)[:4], 'big') % 3233, then pow(h, 2753, 3233)
    expect(recordHash('bank.example.com A 192.0.2.80')).toBe(2599);
    expect(recordHash('bank.example.com A 203.0.113.66')).toBe(2123);
    expect(signRecord('bank.example.com A 192.0.2.80')).toBe(709);
    expect(checkDnsSignature('bank.example.com A 192.0.2.80', 709)).toEqual({ record: 'bank.example.com A 192.0.2.80', hash: 2599, signature: 709, opened: 2599, ok: true });
    expect(checkDnsSignature('bank.example.com A 203.0.113.66', 709).ok).toBe(false);
    expect(checkDnsSignature('bank.example.com A 203.0.113.66', undefined).ok).toBe(false);
  });

  it('walks down from the root to the domain server and caches each answer', () => {
    const trace = runDns(base);
    const lookup = trace.steps.filter((step) => step.phase === 'lookup');
    expect(lookup).toHaveLength(8);
    expect(lookup.filter((step) => step.message?.kind === 'question').map((step) => [step.message!.to, step.message!.id])).toEqual([
      ['192.0.2.4', 8],
      ['192.0.2.30', 15],
      ['192.0.2.53', 0],
    ]);
    expect(lookup.at(-1)!.cache.map((entry) => [entry.name, entry.value, entry.ttl])).toEqual([
      ['com servers', '192.0.2.30', 172800],
      ['example.com servers', '192.0.2.53', 86400],
      ['bank.example.com', '192.0.2.80', 300],
    ]);
  });

  it('is poisoned when a forged answer guesses the ID first (seed 37, checked in Python)', () => {
    const trace = runDns(base);
    expect(races(trace)).toEqual([
      { realId: 11, guesses: [3, 0, 10, 2, 6, 15, 5, 12], hit: false },
      { realId: 1, guesses: [7, 10, 12, 11, 1], hit: true },
    ]);
    expect(trace.poisonedIn).toBe(2);
    expect(trace.ending).toBe('fake');
    expect(trace.steps).toHaveLength(8 + (1 + 8 + 1) + (1 + 5 + 1) + 2);
    const last = trace.steps.at(-1)!;
    expect(last.cache.find((entry) => entry.name === 'bank.example.com')).toEqual({ name: 'bank.example.com', value: '203.0.113.66', ttl: 86400, poisoned: true, signed: false });
    const winner = trace.steps.find((step) => step.message?.forged && step.race?.guesses.at(-1)?.hit)!;
    expect(winner.message).toMatchObject({ from: '192.0.2.53', id: 1, port: 33333, text: 'bank.example.com A 203.0.113.66' });
    // The real answer comes too late and is not accepted.
    expect(trace.steps.find((step) => step.hops.some((hop) => hop.from === 'ns' && hop.blocked))).toBeDefined();
  });

  it('keeps the real answer when every guess misses (seed 0, 3 guesses, checked in Python)', () => {
    const trace = runDns({ ...base, forged: 3, seed: 0 });
    expect(races(trace)).toEqual([
      { realId: 2, guesses: [7, 10, 8], hit: false },
      { realId: 3, guesses: [1, 7, 11], hit: false },
      { realId: 10, guesses: [9, 4, 6], hit: false },
    ]);
    expect(trace.ending).toBe('real');
    expect(trace.steps).toHaveLength(8 + 3 * (1 + 3 + 1) + 2);
  });

  it('always wins when it can send every one of the 16 IDs', () => {
    for (let seed = 0; seed < 20; seed++) expect(runDns({ ...base, forged: 16, races: 1, seed }).poisonedIn).toBe(1);
  });

  it('squares the space to guess with random source ports', () => {
    const trace = runDns({ ...base, randomPorts: true });
    expect(trace.space).toBe(256);
    expect(trace.ending).toBe('real');
    const guesses = trace.steps.filter((step) => step.message?.forged).map((step) => `${step.message!.id}:${step.message!.port}`);
    expect(new Set(guesses.slice(0, 8)).size).toBe(8);
    expect(trace.steps.filter((step) => step.message?.forged).every((step) => step.message!.port >= 40000 && step.message!.port < 40016)).toBe(true);
  });

  it('rejects a forged answer that guesses right when DNSSEC is on', () => {
    const trace = runDns({ ...base, dnssec: true });
    expect(trace.ending).toBe('real');
    expect(trace.poisonedIn).toBeUndefined();
    const rejected = trace.steps.filter((step) => step.message?.forged && step.sig);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].sig!.ok).toBe(false);
    expect(rejected[0].race!.round).toBe(2);
    expect(trace.steps.at(-1)!.cache.find((entry) => entry.name === 'bank.example.com')).toMatchObject({ value: '192.0.2.80', signed: true });
    expect(trace.steps).toHaveLength(8 + 3 * (1 + 8 + 1) + 2);
  });

  it('explains bad input instead of failing', () => {
    expect(runDns({ ...base, forged: 0 }).error).toMatch(/forged answers/);
    expect(runDns({ ...base, forged: 17 }).error).toMatch(/forged answers/);
    expect(runDns({ ...base, races: 6 }).error).toMatch(/races/);
    expect(runDns({ ...base, seed: -1 }).error).toMatch(/luck/);
    expect(runDns({ ...base, seed: 1_000_000 }).error).toMatch(/luck/);
  });
});

describe('every topic draws', () => {
  it.each(topics.map((topic) => [topic.id, topic] as const))('%s renders on the server', (_, topic) => {
    const html = renderToString(<>{topic.render()}</>);
    expect(html.length).toBeGreaterThan(200);
    // No value leaked into the page as text.
    expect(html).not.toMatch(/>(undefined|null|NaN)<|\[object Object\]|NaN/);
  });

  it('uses the ids and group of the assignment', () => {
    expect(topics.map((topic) => topic.id)).toEqual(['tcp-handshake', 'port-scanning', 'firewall', 'arp-spoofing', 'dns-poisoning']);
    for (const topic of topics) {
      expect(topic.group).toBe('Networks');
      expect(topic.summary.length).toBeLessThanOrEqual(180);
    }
  });

  it('keeps every default run within a comfortable number of steps', () => {
    const lengths = [
      runTcp({ clientIsn: 1000, backlog: 5, forged: 6, cookies: false }).steps.length,
      runScan({ states: ['closed', 'open', 'open', 'filtered', 'closed', 'open', 'closed', 'filtered', 'open', 'open', 'filtered', 'open'], kind: 'connect', defences: NO_DEFENCES }).steps.length,
      runFirewall(RULE_SETS[0].rules, PACKETS, 'deny').steps.length,
      runArp({ attack: 'both', defence: 'none' }).steps.length,
      runDns({ forged: 8, races: 3, seed: 37, randomPorts: false, dnssec: false }).steps.length,
    ];
    for (const length of lengths) {
      expect(length).toBeGreaterThanOrEqual(10);
      expect(length).toBeLessThanOrEqual(120);
    }
  });
});

// Checks added in review: the steps must never show something before it has
// happened, and every note must carry real values, across many inputs.
describe('the steps agree with themselves', () => {
  const cleanNote = (note: string) => {
    expect(note.length).toBeGreaterThan(20);
    expect(note).not.toMatch(/undefined|NaN|\[object Object\]/);
  };

  it('TCP: the queue keeps its size, counts only grow, and cookies keep the queue empty', () => {
    for (const backlog of [2, 5, 8])
      for (const forged of [0, 1, 5, 10])
        for (const cookies of [false, true]) {
          const trace = runTcp({ clientIsn: 4_294_967_290, backlog, forged, cookies });
          expect(trace.error).toBeUndefined();
          let shown = 0;
          let dropped = 0;
          for (const step of trace.steps) {
            cleanNote(step.note);
            expect(step.queue).toHaveLength(backlog);
            expect(step.shown).toBeGreaterThanOrEqual(shown);
            expect(step.dropped).toBeGreaterThanOrEqual(dropped);
            expect(step.shown).toBeLessThanOrEqual(trace.messages.length);
            if (cookies) expect(step.queue.every((slot) => slot === null)).toBe(true);
            shown = step.shown;
            dropped = step.dropped;
          }
          // The last step has sent every message, so the picture ends complete.
          expect(trace.steps.at(-1)!.shown).toBe(trace.messages.length);
          // The second client gets in exactly when the flood leaves a free slot, or cookies are on.
          if (forged > 0) expect(trace.secondConnected).toBe(cookies || forged < backlog);
        }
  });

  it('scan: a verdict appears only on the step that reaches it, for the port being probed', () => {
    const states: PortState[][] = [
      ['closed', 'open', 'open', 'filtered', 'closed', 'open', 'closed', 'filtered', 'open', 'open', 'filtered', 'open'],
      Array(12).fill('open'),
      Array(12).fill('filtered'),
    ];
    for (const s of states)
      for (const kind of ['connect', 'syn'] as const)
        for (const closeUnused of [false, true])
          for (const defaultDeny of [false, true])
            for (const rateLimit of [false, true]) {
              const trace = runScan({ states: s, kind, defences: { closeUnused, defaultDeny, rateLimit } });
              let before: (PortState | null)[] = Array(12).fill(null);
              for (const step of trace.steps) {
                cleanNote(step.note);
                step.verdicts.forEach((verdict, i) => {
                  if (verdict !== before[i]) {
                    expect(step.decided).toBe(true);
                    expect(step.port).toBe(i);
                  }
                });
                before = step.verdicts;
              }
              expect(trace.verdicts).toEqual(trace.truth.map((state, i) => (rateLimit && i >= 5 ? 'filtered' : state)));
            }
  });

  it('scan: says so on the step where the rate limiter blocks the scanner', () => {
    const trace = runScan({ states: Array(12).fill('open'), kind: 'syn', defences: { ...NO_DEFENCES, rateLimit: true } });
    const blocking = trace.steps.find((step) => step.firewallLog.some((line) => line.text.startsWith('block')))!;
    expect(blocking.port).toBe(5);
    expect(blocking.note).toContain('6th new connection');
    expect(blocking.note).toContain('blocks 203.0.113.77');
  });

  it('firewall: a packet gets its verdict only on its last step, and rules are tested in order', () => {
    const tables = RULE_SETS.flatMap((set) => [
      { rules: set.rules, fallback: set.fallback },
      { rules: [...set.rules].reverse(), fallback: set.fallback === 'allow' ? ('deny' as const) : ('allow' as const) },
      { rules: set.rules.map((rule, i) => ({ ...rule, on: i % 2 === 0 })), fallback: set.fallback },
    ]);
    for (const { rules, fallback } of tables) {
      const trace = runFirewall(rules, PACKETS, fallback);
      let made = 0;
      trace.steps.forEach((step, k) => {
        cleanNote(step.note);
        expect([0, 1, 2, 3]).toContain(step.line);
        if (typeof step.at === 'number') {
          expect(rules[step.at].on).toBe(true);
          expect(step.missed.every((r) => r < (step.at as number))).toBe(true);
          expect(step.tests_made).toBe(made + 1);
          // The note names the rule's own values.
          expect(step.note).toContain(`Rule ${step.at + 1}`);
        }
        made = step.tests_made;
        const next = trace.steps[k + 1];
        if (step.at === 'out') expect(step.verdicts[step.packet]).not.toBeNull();
        else expect(step.verdicts[step.packet]).toBeNull();
        if (next && next.packet !== step.packet) expect(step.at).toBe('out');
      });
      PACKETS.forEach((packet, i) => expect(trace.verdicts[i]).toBe(decide(rules, packet, fallback).action));
    }
  });

  it('firewall: the match note shows the values that were compared', () => {
    const trace = runFirewall(RULE_SETS[0].rules, PACKETS, 'deny');
    expect(trace.steps[1].note).toBe(
      'Rule 1 is for tcp from any to port 443. The packet is tcp from 203.0.113.25 with port 443: all three fit, so it is a match.',
    );
  });

  it('ARP: every combination runs, and poisoned entries point at the attacker', () => {
    for (const attack of ['off', 'victim', 'both'] as const)
      for (const defence of ['none', 'static', 'inspection'] as const) {
        const trace = runArp({ attack, defence });
        expect(trace.error).toBeUndefined();
        for (const step of trace.steps) {
          cleanNote(step.note);
          for (const entry of [...step.tables.victim, ...step.tables.gateway]) expect(entry.poisoned).toBe(entry.mac === '0a:00:00:00:00:66');
        }
        expect(trace.poisoned.victim).toBe(attack !== 'off' && defence === 'none');
        expect(trace.poisoned.gateway).toBe(attack === 'both' && defence === 'none');
      }
  });

  it('DNS: the cache is poisoned only from the winning step on, and DNSSEC always keeps it clean', () => {
    for (const randomPorts of [false, true])
      for (const dnssec of [false, true])
        for (const seed of [0, 7, 37, 1234])
          for (const forged of [1, 8, 16]) {
            const trace = runDns({ forged, races: 5, seed, randomPorts, dnssec });
            let poisoned = false;
            for (const step of trace.steps) {
              cleanNote(step.note);
              const entry = step.cache.find((e) => e.name === 'bank.example.com');
              if (poisoned) expect(entry?.poisoned).toBe(true);
              if (entry?.poisoned && !poisoned) {
                poisoned = true;
                expect(step.message?.forged).toBe(true);
                expect(step.race!.guesses.at(-1)!.hit).toBe(true);
                expect(step.waiting).toBeUndefined();
              }
            }
            if (dnssec) expect(trace.ending).toBe('real');
            expect(trace.ending === 'fake').toBe(poisoned);
          }
  });
});

describe('the sequence diagram', () => {
  it('draws the lane names apart from the arrows, and only the arrows sent so far', async () => {
    const { SequenceDiagram } = await import('./parts');
    const messages = [
      { from: 0, to: 1, label: 'SYN seq=1', sender: 'client' as const },
      { from: 1, to: 0, label: 'SYN-ACK seq=9 ack=2', sender: 'server' as const },
    ];
    const html = renderToString(
      <SequenceDiagram lanes={[{ label: 'Client' }, { label: 'Server' }]} messages={messages} shown={1} label="test" bodyHeight="max-h-[10rem]" />,
    );
    expect(html.match(/role="img"/g)).toHaveLength(2);
    expect(html).toContain('SYN seq=1');
    expect(html).not.toContain('SYN-ACK');
    expect(html).toContain('max-h-[10rem]');
  });
});

describe('every step of every default run draws', () => {
  it.each(topics.map((topic) => [topic.id, topic] as const))('%s draws at every step', (_, topic) => {
    const pages: string[] = [];
    try {
      for (forced.step = 0; forced.step <= 130; forced.step++) pages.push(renderToString(<>{topic.render()}</>));
    } finally {
      forced.step = 0;
    }
    for (const html of pages) expect(html).not.toMatch(/>(undefined|null|NaN)<|\[object Object\]|NaN/);
    // The picture changes from step to step.
    expect(new Set(pages).size).toBeGreaterThan(10);
  });
});
