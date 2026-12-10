// Port scanning against a pretend host: what a full connect scan and a
// half-open SYN scan send to each port, what the scanner concludes, and what
// the host's own logs and an intrusion detector see meanwhile. No React here,
// and no network: every packet is a line in a list.

import type { Message } from './wire';

/** What a port looks like from outside. */
export type PortState = 'open' | 'closed' | 'filtered';
export type ScanKind = 'connect' | 'syn';
/**
 * Who a service is for. public: anyone on the internet. private: needed, but
 * not by strangers (the administrators, or programs on the host itself).
 * unused: nothing needs it, it was just never switched off.
 */
export type Role = 'public' | 'private' | 'unused';

export interface Port {
  number: number;
  service: string;
  role: Role;
}

/** The dozen ports of the pretend host, in the order the scanner tries them. */
export const PORTS: Port[] = [
  { number: 21, service: 'ftp', role: 'unused' },
  { number: 22, service: 'ssh', role: 'private' },
  { number: 23, service: 'telnet', role: 'unused' },
  { number: 25, service: 'smtp', role: 'unused' },
  { number: 53, service: 'dns', role: 'unused' },
  { number: 80, service: 'http', role: 'public' },
  { number: 110, service: 'pop3', role: 'unused' },
  { number: 143, service: 'imap', role: 'unused' },
  { number: 443, service: 'https', role: 'public' },
  { number: 3306, service: 'mysql', role: 'private' },
  { number: 3389, service: 'rdp', role: 'unused' },
  { number: 8080, service: 'http-alt', role: 'unused' },
];

export const HOST = { name: 'files.example.net', ip: '192.0.2.44' };
export const SCANNER = { ip: '203.0.113.77' };

/** The detector raises an alarm when one sender has tried this many different ports. */
export const DETECTOR_THRESHOLD = 4;
/** With rate limiting on, the firewall blocks a sender after this many new connection attempts. */
export const RATE_LIMIT = 5;

/** The lanes of the small sequence diagram. */
export const LANES = [
  { label: 'Scanner', sub: SCANNER.ip },
  { label: 'Firewall', sub: 'in front of the host' },
  { label: 'Host', sub: HOST.ip },
];
const SCANNER_LANE = 0;
const HOST_LANE = 2;

export interface Defences {
  /** Switch off every service nothing needs. */
  closeUnused: boolean;
  /** The firewall drops everything except the public ports. */
  defaultDeny: boolean;
  /** The firewall blocks a sender that opens too many connections too fast. */
  rateLimit: boolean;
}

export const NO_DEFENCES: Defences = { closeUnused: false, defaultDeny: false, rateLimit: false };

export interface ScanInput {
  /** One state per port of PORTS. */
  states: PortState[];
  kind: ScanKind;
  defences: Defences;
}

export interface ScanLog {
  text: string;
  tone: 'quiet' | 'bad';
}

export interface ScanStep {
  note: string;
  /** Index of the port being probed, or -1 on the closing summary. */
  port: number;
  /** The packets of this port's probe, and how many of them have been sent so far. */
  messages: Message[];
  shown: number;
  /** What the scanner has concluded so far. null means not probed yet. */
  verdicts: (PortState | null)[];
  /** True on the step where the port's verdict is reached. */
  decided: boolean;
  /** What the services on the host wrote to their own logs. */
  appLog: ScanLog[];
  /** What the firewall recorded. */
  firewallLog: ScanLog[];
  /** What the intrusion detector recorded. */
  detectorLog: ScanLog[];
  /** How many lines each log gained in this step: [app, firewall, detector]. */
  fresh: [number, number, number];
  /** Different ports this sender has tried so far, as the detector counts them. */
  portsSeen: number;
  alarm: boolean;
  /** Packets the scanner has sent so far. */
  sent: number;
}

export interface ScanTrace {
  error?: string;
  steps: ScanStep[];
  /** How each port really behaves once the defences are applied. */
  truth: PortState[];
  /** What the scanner ends up believing. */
  verdicts: PortState[];
  /** Open ports the scan found, by number. */
  found: number[];
  /** Ports that are open but that the scan could not see. */
  missed: number[];
  sent: number;
  appLines: number;
  alarmAt?: number;
}

/** How each port answers a stranger once the chosen defences are in place. */
export function effectiveStates(states: PortState[], defences: Defences): PortState[] {
  return states.map((state, i) => {
    const role = PORTS[i].role;
    let now = state;
    if (defences.closeUnused && role === 'unused' && now === 'open') now = 'closed';
    if (defences.defaultDeny && role !== 'public') now = 'filtered';
    return now;
  });
}

export function run(input: ScanInput): ScanTrace {
  const { states, kind, defences } = input;
  const bad = (error: string): ScanTrace => ({ error, steps: [], truth: [], verdicts: [], found: [], missed: [], sent: 0, appLines: 0 });
  if (states.length !== PORTS.length || states.some((state) => state !== 'open' && state !== 'closed' && state !== 'filtered'))
    return bad(`Give each of the ${PORTS.length} ports one of the states open, closed or filtered.`);

  const truth = effectiveStates(states, defences);
  const steps: ScanStep[] = [];
  const verdicts: (PortState | null)[] = PORTS.map(() => null);
  const appLog: ScanLog[] = [];
  const firewallLog: ScanLog[] = [];
  const detectorLog: ScanLog[] = [];
  let sent = 0;
  let portsSeen = 0;
  let alarm = false;
  let alarmAt: number | undefined;
  let blocked = false;
  let sizes = [0, 0, 0];

  let messages: Message[] = [];
  const step = (note: string, port: number, decided = false) => {
    const now = [appLog.length, firewallLog.length, detectorLog.length];
    steps.push({
      note,
      port,
      messages,
      shown: messages.length,
      verdicts: [...verdicts],
      decided,
      appLog: [...appLog],
      firewallLog: [...firewallLog],
      detectorLog: [...detectorLog],
      fresh: [now[0] - sizes[0], now[1] - sizes[1], now[2] - sizes[2]],
      portsSeen,
      alarm,
      sent,
    });
    sizes = now;
  };
  /** Adds a packet to the current probe. The list is copied so earlier steps keep their own view. */
  const send = (message: Message) => {
    messages = [...messages, message];
    if (message.sender === 'attacker') sent++;
  };
  const fromScanner = (label: string, lost?: Message['lost']): Message => ({ from: SCANNER_LANE, to: HOST_LANE, label, sender: 'attacker', lost });
  const fromHost = (label: string): Message => ({ from: HOST_LANE, to: SCANNER_LANE, label, sender: 'server' });

  PORTS.forEach((port, i) => {
    messages = [];
    const name = `port ${port.number} (${port.service})`;

    // The detector and the rate limiter both count the first SYN to each new port.
    portsSeen++;
    const tripsAlarm = !alarm && portsSeen >= DETECTOR_THRESHOLD;
    if (tripsAlarm) {
      alarm = true;
      alarmAt = port.number;
      detectorLog.push({ text: `alert: port scan, ${SCANNER.ip} tried ${portsSeen} ports in 1 second`, tone: 'bad' });
    }
    const alarmNote = tripsAlarm
      ? ` That makes ${portsSeen} different ports from one sender within a second, so the intrusion detector raises an alarm.`
      : '';

    const justBlocked = defences.rateLimit && !blocked && portsSeen > RATE_LIMIT;
    if (justBlocked) {
      blocked = true;
      firewallLog.push({ text: `block ${SCANNER.ip} for 10 minutes: more than ${RATE_LIMIT} new connections in 1 second`, tone: 'bad' });
    }

    if (blocked || truth[i] === 'filtered') {
      const why = blocked ? 'sender blocked' : 'dropped by the firewall';
      send(fromScanner(`SYN to port ${port.number}`, { reach: 0.5, why }));
      firewallLog.push({ text: `drop tcp ${SCANNER.ip} to port ${port.number}`, tone: 'quiet' });
      step(
        justBlocked
          ? `The scanner sends a SYN to ${name}, its ${portsSeen}th new connection within a second. The limit is ${RATE_LIMIT}, so the firewall blocks ${SCANNER.ip} for ten minutes and throws the packet away, whatever is behind the port.${alarmNote}`
          : blocked
            ? `The scanner sends a SYN to ${name}. The rate limiter has blocked this sender, so the firewall throws the packet away, whatever is behind the port.${alarmNote}`
            : `The scanner sends a SYN to ${name}. The firewall has no rule that lets it in and throws it away without answering.${alarmNote}`,
        i,
      );
      send(fromScanner(`SYN to port ${port.number} (again)`, { reach: 0.5, why }));
      firewallLog.push({ text: `drop tcp ${SCANNER.ip} to port ${port.number}`, tone: 'quiet' });
      verdicts[i] = 'filtered';
      step(
        blocked
          ? `No answer, so it tries once more. Silence again. The scanner writes "filtered", and can no longer tell an open port from a protected one.`
          : `No answer, so it tries once more. Silence again. The scanner writes "filtered": something is dropping packets, and it cannot tell what is behind it.`,
        i,
        true,
      );
      return;
    }

    send(fromScanner(`SYN to port ${port.number}`));
    step(`The scanner sends a SYN to ${name}, as if it wanted to open a connection.${alarmNote}`, i);

    if (truth[i] === 'closed') {
      send(fromHost('RST, ACK'));
      verdicts[i] = 'closed';
      step(
        `No program is listening on port ${port.number}, so the host's operating system answers with RST ("reset"). The scanner writes "closed". No service saw anything, so nothing is logged on the host.`,
        i,
        true,
      );
      return;
    }

    send(fromHost('SYN-ACK'));
    step(`A program is listening on port ${port.number}, so the host answers SYN-ACK. That answer alone tells the scanner the port is open.`, i);

    if (kind === 'connect') {
      send(fromScanner('ACK'));
      step(`A connect scan finishes the handshake with an ACK, like any ordinary program would. The connection is now fully open and is handed to the ${port.service} service.`, i);
      send(fromScanner('RST'));
      appLog.push({ text: `${port.service}: connection from ${SCANNER.ip} closed, no data sent`, tone: 'bad' });
      verdicts[i] = 'open';
      step(
        `The scanner hangs up at once and writes "open". The ${port.service} service saw a connection open and close with nothing said, and records it in its log.`,
        i,
        true,
      );
    } else {
      send(fromScanner('RST'));
      verdicts[i] = 'open';
      step(
        `A SYN scan never finishes the handshake. It sends RST to tear the half-open connection down and writes "open". The ${port.service} service was never handed a connection, so its log stays empty.`,
        i,
        true,
      );
    }
  });

  const final = verdicts as PortState[];
  const found = PORTS.filter((_, i) => final[i] === 'open').map((port) => port.number);
  const missed = PORTS.filter((_, i) => truth[i] === 'open' && final[i] !== 'open').map((port) => port.number);
  messages = [];
  const foundText = found.length === 0 ? 'no open ports' : `${found.length} open port${found.length === 1 ? '' : 's'} (${found.join(', ')})`;
  const logText =
    appLog.length === 0 ? 'The services on the host logged nothing' : `The services on the host logged ${appLog.length} odd connection${appLog.length === 1 ? '' : 's'}`;
  const alarmText = alarmAt === undefined ? 'the detector stayed quiet' : `the detector raised its alarm at port ${alarmAt}`;
  step(`The scan is over after ${sent} packets. The scanner found ${foundText}. ${logText}, and ${alarmText}.`, -1);

  return { steps, truth, verdicts: final, found, missed, sent, appLines: appLog.length, alarmAt };
}
