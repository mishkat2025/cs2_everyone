import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as arp from '../../packs/network/arp';
import * as dns from '../../packs/network/dns';
import * as firewall from '../../packs/network/firewall';
import * as scan from '../../packs/network/scan';
import * as tcp from '../../packs/network/tcp';
import { MAX_FRAMES } from '../index';
import {
  ARP_INPUT,
  DNS_INPUT,
  FIREWALL_PACKETS,
  FIREWALL_SET,
  SCAN_INPUT,
  TCP_INPUT,
  ids,
  kit,
  type ArpFrame,
  type DnsFrame,
  type FirewallFrame,
  type ScanFrame,
  type TcpFrame,
} from './network';

const framesOf = <T,>(id: string) => kit.frames(id) as T[];

describe('the network previews draw', () => {
  it('covers the five network topics', () => {
    expect(ids).toEqual(['tcp-handshake', 'port-scanning', 'firewall', 'arp-spoofing', 'dns-poisoning']);
  });

  it.each(ids)('%s: a short run that draws without an error, with almost no text', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(html.replace(/<[^>]*>/g, '').length).toBeLessThanOrEqual(16);
    }
  });

  it('answers only for its own topics, and the same way every time', () => {
    expect(kit.frames('no-such-topic')).toBeUndefined();
    expect(kit.frames('toString')).toBeUndefined();
    for (const id of ids) expect(kit.frames(id)).toEqual(kit.frames(id));
  });
});

describe("the network previews come from the topics' own steps", () => {
  it('tcp-handshake: the queue ends as the simulation leaves it, full of forged entries, and the second client is turned away', () => {
    const frames = framesOf<TcpFrame>('tcp-handshake');
    const trace = tcp.run(TCP_INPUT);
    const end = trace.steps[trace.steps.length - 1];
    const last = frames[frames.length - 1];
    expect(frames[0].queue).toEqual(['free', 'free', 'free']);
    expect(last.queue).toEqual(end.queue.map((slot) => (slot ? slot.who : 'free')));
    expect(last.queue).toEqual(['attacker', 'attacker', 'attacker']);
    expect(trace.secondConnected).toBe(false);
    expect(last.client).toBe('out');
    // The first client did get in, before the flood.
    expect(end.established).toHaveLength(1);
    expect(frames.some((frame) => frame.client === 'in')).toBe(true);
    // While the second client's SYN is on its way the dot is undecided, not still showing the first client's success.
    const second = frames.filter((frame) => frame.arrow?.sender === 'client' && frame.arrow.reach < 1);
    expect(second.length).toBeGreaterThan(0);
    for (const frame of second) expect(frame.client).toBe('trying');
    // Every arrow is one of the run's own messages.
    for (const frame of frames) {
      if (!frame.arrow) continue;
      const { from, to, sender } = frame.arrow;
      expect(trace.messages.some((message) => message.from === from && message.to === to && message.sender === sender)).toBe(true);
    }
  });

  it("port-scanning: the last frame holds the scanner's final verdict on every port", () => {
    const frames = framesOf<ScanFrame>('port-scanning');
    const trace = scan.run(SCAN_INPUT);
    const last = frames[frames.length - 1];
    expect(frames[0].verdicts.every((verdict) => verdict === null)).toBe(true);
    expect(last.verdicts).toEqual(trace.verdicts);
    expect(last.verdicts.filter((verdict) => verdict === 'open')).toHaveLength(trace.found.length);
    expect(trace.found).toEqual([22, 80, 443, 3306]);
    // With no defences the scanner sees every port as it is.
    expect(last.verdicts).toEqual(SCAN_INPUT.states);
    // A verdict, once written, stays.
    for (let i = 1; i < frames.length; i++) {
      frames[i - 1].verdicts.forEach((verdict, port) => verdict && expect(frames[i].verdicts[port]).toBe(verdict));
    }
  });

  it('firewall: each packet ends with the verdict the first matching rule gives it', () => {
    const frames = framesOf<FirewallFrame>('firewall');
    const { rules, fallback } = FIREWALL_SET;
    const last = frames[frames.length - 1];
    expect(frames[0].packets).toHaveLength(1);
    expect(frames[0].packets[0].verdict).toBeNull();
    expect(last.packets).toHaveLength(FIREWALL_PACKETS.length);
    FIREWALL_PACKETS.forEach((packet, p) => {
      const answer = firewall.decide(rules, packet, fallback);
      expect(last.packets[p].verdict).toBe(answer.action);
      expect(last.packets[p].row).toBe(answer.by ? rules.findIndex((rule) => rule.id === answer.by) : rules.length);
    });
    expect(last.packets.map((packet) => packet.verdict)).toEqual(['allow', 'deny']);
    expect(last.packets.map((packet) => packet.verdict)).toEqual(firewall.run(rules, FIREWALL_PACKETS, fallback).verdicts);
    // One row per rule and one for the default.
    for (const frame of frames) expect(frame.rows).toHaveLength(rules.length + 1);
  });

  it('arp-spoofing: both tables end poisoned, as the simulation reports, after first holding the true answer', () => {
    const frames = framesOf<ArpFrame>('arp-spoofing');
    const trace = arp.run(ARP_INPUT);
    const last = frames[frames.length - 1];
    expect(frames[0].tables).toEqual({ victim: 'empty', gateway: 'empty' });
    expect(last.tables.victim === 'poisoned').toBe(trace.poisoned.victim);
    expect(last.tables.gateway === 'poisoned').toBe(trace.poisoned.gateway);
    expect(last.tables).toEqual({ victim: 'poisoned', gateway: 'poisoned' });
    expect(frames.some((frame) => frame.tables.victim === 'true' && frame.tables.gateway === 'true')).toBe(true);
    // The last frame is the last step: the attacker passing the reply on to the victim.
    const end = trace.steps[trace.steps.length - 1];
    expect(last.hops.map((hop) => [hop.from, hop.to])).toEqual(end.hops.map((hop) => [hop.from, hop.to]));
    expect(last.hops.every((hop) => hop.kind === 'bad')).toBe(true);
  });

  it("dns-poisoning: the cache ends holding the attacker's address and the victim is sent to the fake site", () => {
    const frames = framesOf<DnsFrame>('dns-poisoning');
    const trace = dns.run(DNS_INPUT);
    const last = frames[frames.length - 1];
    const entry = trace.steps[trace.steps.length - 1].cache.find((one) => one.name === dns.NAME)!;
    expect(frames[0].cache).toBe('empty');
    expect(trace.ending).toBe('fake');
    expect(last.ending).toBe(trace.ending);
    expect(last.cache === 'poisoned').toBe(entry.poisoned);
    expect(entry.value).toBe(dns.ADDRESSES.attacker);
    expect(last.hops).toEqual([{ from: 'victim', to: 'fake', bad: true, blocked: false }]);
    // The real answer was cached first, and the race shows misses before the hit.
    expect(frames.some((frame) => frame.cache === 'real')).toBe(true);
    expect(trace.poisonedIn).toBe(1);
    expect(frames.some((frame) => frame.guesses.length > 0 && !frame.guesses.includes(true))).toBe(true);
    expect(frames.some((frame) => frame.guesses.join() === 'false,false,true')).toBe(true);
  });
});
