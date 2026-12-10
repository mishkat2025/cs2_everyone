// The network topics: how machines on a network find and talk to each other,
// and how each step can be abused and defended. Everything is simulated
// inside the page against pretend hosts; nothing is sent anywhere.

import type { PackTopic } from '../../topic';
import { ArpPage } from './ArpPage';
import { DnsPage } from './DnsPage';
import { FirewallPage } from './FirewallPage';
import { ScanPage } from './ScanPage';
import { TcpPage } from './TcpPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'tcp-handshake',
    name: 'TCP handshake and SYN flood',
    group: 'Networks',
    summary:
      "How TCP opens a connection with three segments, how a flood of fake openings fills the server's queue, and how SYN cookies keep it working.",
    keywords: 'tcp three-way handshake syn ack syn-ack sequence number half-open backlog syn flood denial of service dos syn cookies',
    render: () => <TcpPage />,
  },
  {
    id: 'port-scanning',
    name: 'Port scanning',
    group: 'Networks',
    summary:
      'Knocking on every numbered port of a pretend host to see which services answer. Compares connect and SYN scans, what the defender sees, and how to show less.',
    keywords: 'port scan nmap connect scan syn scan half-open open closed filtered rst intrusion detection ids firewall rate limit',
    render: () => <ScanPage />,
  },
  {
    id: 'firewall',
    name: 'Firewall rules',
    group: 'Networks',
    summary:
      'An ordered table of rules where the first match decides whether a packet gets in. Reorder the rules and watch a shadowed rule, or a leaky default, let the wrong packet through.',
    keywords: 'firewall packet filter rules acl access control list first match default deny allow shadowed rule cidr port protocol',
    render: () => <FirewallPage />,
  },
  {
    id: 'arp-spoofing',
    name: 'ARP spoofing',
    group: 'Networks',
    summary:
      'Machines on a local network find each other by asking out loud and believing any answer. Forged answers send the traffic through an attacker, unless the switch checks them.',
    keywords: 'arp spoofing arp poisoning address resolution protocol mac address switch gateway man in the middle mitm static arp dynamic arp inspection dai',
    render: () => <ArpPage />,
  },
  {
    id: 'dns-poisoning',
    name: 'DNS lookup and cache poisoning',
    group: 'Networks',
    summary:
      'How a resolver turns a name into an address by asking down a chain of servers, and how forged answers that guess the right ID poison its cache for everyone.',
    keywords: 'dns domain name system resolver recursive root tld authoritative cache poisoning spoofing transaction id kaminsky source port randomisation dnssec signature',
    render: () => <DnsPage />,
  },
];
