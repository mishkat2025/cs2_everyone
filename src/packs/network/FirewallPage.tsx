// The page for firewall rules: an ordered rule table the visitor can reorder
// and switch rules on and off in, a queue of pretend packets, and a picture of
// each packet going down the table until the first rule that fits decides.

import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { GlideBand } from '../../components/GlideBand';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Button,
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  PresetButton,
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import {
  PACKETS,
  RULE_SETS,
  describePacket,
  run,
  shadowed,
  type Action,
  type FieldTests,
  type FirewallStep,
  type Packet,
  type Protocol,
  type Rule,
} from './firewall';
import { firewallPseudocode, firewallSources } from './firewallCode';
import { Choice, Mark, OnOff, Presets } from './parts';
import { firewallTrace } from './trace';
import { wholeNumber } from './wire';

const ACTIONS: { id: Action; label: string }[] = [
  { id: 'deny', label: 'Deny' },
  { id: 'allow', label: 'Allow' },
];
const PROTOCOLS: { id: Protocol; label: string }[] = [
  { id: 'tcp', label: 'tcp' },
  { id: 'udp', label: 'udp' },
  { id: 'icmp', label: 'icmp (ping)' },
];

/** The columns shared by the packet, the rules and the default, so the fields line up. */
// The first column holds the rule's number and action. The others are wide enough
// for the longest value plus its yes or no, such as "icmp yes" or "198.51.100.0/24 no".
const COLUMNS = 'grid grid-cols-[5.5rem_5rem_minmax(10.5rem,1fr)_5rem] gap-x-2';
/** A slot of fixed width for the marks that come and go, so rows keep their height while the steps play. */
const STATUS = 'flex min-h-5 w-60 shrink-0 items-center justify-end gap-1.5';

const UpIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.5 10l4.5-4.5 4.5 4.5" />
  </svg>
);
const DownIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.5 6l4.5 4.5 4.5-4.5" />
  </svg>
);

const portText = (port: Rule['port'] | undefined) => (port === undefined ? 'none' : String(port));
const ruleText = (rule: Rule) => `${rule.protocol} from ${rule.source} to port ${rule.port}`;

/* ---------- The picture ---------- */

type RowState = 'idle' | 'off' | 'missed' | 'looking' | 'allow' | 'deny';

// Written out in full so Tailwind can see the class names.
const rowClass: Record<RowState, string> = {
  idle: 'border-line-strong bg-raised',
  off: 'border-dashed border-line-strong bg-sunken opacity-60',
  missed: 'border-line bg-sunken',
  // The yellow border and tint of the row being tested are drawn by the band that glides between the rows.
  looking: 'border-transparent',
  allow: 'border-done bg-key-soft',
  deny: 'border-danger bg-danger-soft',
};

/** One field of a rule. While the rule is being tested it says whether the packet's field fits. */
function FieldCell({ value, fits }: { value: string; fits?: boolean }) {
  return (
    <span
      className={cx(
        'flex min-w-0 items-center justify-between gap-1 rounded-md border px-1.5 py-1 font-mono text-sm text-ink transition-colors duration-200',
        fits === undefined ? 'border-transparent' : fits ? 'border-done bg-key-soft' : 'border-danger bg-danger-soft',
      )}
    >
      <span className="truncate">{value}</span>
      {fits !== undefined && <span className="text-xs text-ink-2">{fits ? 'yes' : 'no'}</span>}
    </span>
  );
}

/** The marker that shows where the packet is. It slides from row to row as the steps go by. */
function PacketMarker({ number }: { number: number }) {
  return (
    <motion.span layoutId="firewall-packet" transition={{ duration: 0.25 }} className="inline-flex">
      <Tag>packet {number}</Tag>
    </motion.span>
  );
}

function FirewallPicture({
  rules,
  packets,
  fallback,
  step,
  shadows,
}: {
  rules: Rule[];
  packets: Packet[];
  fallback: Action;
  step: FirewallStep | undefined;
  shadows: Record<string, string>;
}) {
  const p = step?.packet ?? 0;
  const packet = packets[p];
  const verdicts = step?.verdicts ?? packets.map(() => null);
  const decidedBy = step?.decidedBy[p] ?? null;
  const at = step?.at;

  const stateOf = (rule: Rule, r: number): RowState => {
    if (!rule.on) return 'off';
    if (!step) return 'idle';
    if (at === r) return 'looking';
    if (at === 'out' && decidedBy === rule.id) return rule.action;
    if (step.missed.includes(r)) return 'missed';
    return 'idle';
  };
  const defaultState: RowState = at === 'default' ? 'looking' : at === 'out' && decidedBy === 'default' ? fallback : 'idle';
  const tests: FieldTests | undefined = typeof at === 'number' ? step?.tests : undefined;
  const indexOf = (id: string) => rules.findIndex((rule) => rule.id === id);

  return (
    <div className="stage-grid min-w-0 rounded-xl border border-line p-3 sm:p-4">
      <p className="m-0 mb-2 text-sm font-semibold text-ink-2">The queue of packets at the firewall</p>
      <ol className="m-0 mb-5 flex list-none flex-wrap gap-2 p-0" aria-label="Packets in the queue and what happened to each">
        {packets.map((item, i) => {
          const verdict = verdicts[i];
          const now = step !== undefined && i === p;
          return (
            <li
              key={item.id}
              className={cx(
                'flex min-w-[6.5rem] flex-col items-start gap-1 rounded-lg border px-2.5 py-1.5 transition-colors duration-200',
                verdict === 'allow' ? 'border-done bg-key-soft' : verdict === 'deny' ? 'border-danger bg-danger-soft' : 'border-plain bg-plain-soft',
                now && 'outline-2 outline-offset-1 outline-compare',
              )}
            >
              <span className="font-mono text-sm font-semibold text-ink">
                {i + 1}. {item.protocol}
                {item.port !== undefined && `:${item.port}`}
              </span>
              {verdict ? <Mark tone={verdict === 'allow' ? 'good' : 'bad'}>{verdict === 'allow' ? 'let in' : 'dropped'}</Mark> : now ? <Mark tone="now">judging</Mark> : <Mark tone="quiet">waiting</Mark>}
            </li>
          );
        })}
      </ol>

      <div className="scroll-thin overflow-x-auto">
        <div className="relative isolate flex min-w-[30rem] flex-col gap-1.5" role="group" aria-label="The rule table, with the packet being judged above it">
          {/* Marks the rule, or the default, that the packet is being tested against now. */}
          <GlideBand watch={`${at}:${p}:${rules.length}`} className="rounded-lg border border-l-4 border-compare bg-compare/15" />
          <div className={cx(COLUMNS, 'px-3 text-sm text-muted')}>
            <span>Rule</span>
            <span>Protocol</span>
            <span>Source</span>
            <span>Port</span>
          </div>

          {/* The packet being judged, with its fields under the rules' columns. */}
          <div className={cx('rounded-lg border-l-4 border border-plain bg-plain-soft px-2 py-1.5', at === 'arriving' && 'outline-2 -outline-offset-2 outline-compare')}>
            <div className={cx(COLUMNS, 'items-center')}>
              <span className="text-sm font-semibold text-ink">Packet {p + 1}</span>
              <FieldCell value={packet.protocol} />
              <FieldCell value={packet.source} />
              <FieldCell value={portText(packet.port)} />
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span className="min-w-0 flex-1 text-sm text-ink-2">{packet.what}</span>
              <span className={STATUS}>{at === 'arriving' && <PacketMarker number={p + 1} />}</span>
            </div>
          </div>

          {rules.map((rule, r) => {
            const state = stateOf(rule, r);
            const looking = state === 'looking';
            const all = tests && tests.protocol && tests.source && tests.port;
            const shadow = shadows[rule.id];
            return (
              <div key={rule.id} data-now={looking ? '' : undefined} className={cx('rounded-lg border border-l-4 px-2 py-1.5 transition-colors duration-200', rowClass[state])}>
                <div className={cx(COLUMNS, 'items-center')}>
                  <span className="flex items-center gap-1.5">
                    <span className="w-5 font-mono text-base font-semibold text-ink">{r + 1}</span>
                    <Mark tone={rule.action === 'allow' ? 'good' : 'bad'}>{rule.action}</Mark>
                  </span>
                  <FieldCell value={rule.protocol} fits={looking ? tests?.protocol : undefined} />
                  <FieldCell value={rule.source} fits={looking ? tests?.source : undefined} />
                  <FieldCell value={String(rule.port)} fits={looking ? tests?.port : undefined} />
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
                    {rule.why}
                    {shadow && <Mark tone="violet">shadowed by rule {indexOf(shadow) + 1}</Mark>}
                    {state === 'off' && <Mark tone="quiet">off, skipped</Mark>}
                  </span>
                  <span className={STATUS}>
                    {state === 'missed' && <Mark tone="quiet">no match</Mark>}
                    {looking && <Mark tone="now">{all ? 'match' : 'testing'}</Mark>}
                    {(state === 'allow' || state === 'deny') && <Mark tone={state === 'allow' ? 'good' : 'bad'}>first match: {state}</Mark>}
                    {(looking || state === 'allow' || state === 'deny') && <PacketMarker number={p + 1} />}
                  </span>
                </div>
              </div>
            );
          })}

          <div data-now={defaultState === 'looking' ? '' : undefined} className={cx('rounded-lg border border-l-4 px-2 py-1.5 transition-colors duration-200', rowClass[defaultState])}>
            <div className={cx(COLUMNS, 'items-center')}>
              <span className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-ink">End</span>
                <Mark tone={fallback === 'allow' ? 'good' : 'bad'}>{fallback}</Mark>
              </span>
              <span className="col-span-3 text-sm text-ink-2">The default, for a packet that no rule matched</span>
            </div>
            <div className="mt-1 flex justify-end">
              <span className={STATUS}>
                {(defaultState === 'allow' || defaultState === 'deny') && <Mark tone={defaultState === 'allow' ? 'good' : 'bad'}>default: {defaultState}</Mark>}
                {defaultState !== 'idle' && <PacketMarker number={p + 1} />}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- The page ---------- */

export function FirewallPage() {
  const [rules, setRules] = useState<Rule[]>(RULE_SETS[0].rules);
  const [fallback, setFallback] = useState<Action>(RULE_SETS[0].fallback);
  const [own, setOwn] = useState(false);
  const [ownProtocol, setOwnProtocol] = useState<Protocol>('tcp');
  const [ownSource, setOwnSource] = useState('203.0.113.50');
  const [ownPort, setOwnPort] = useState('3389');

  const packets = useMemo(() => {
    if (!own) return PACKETS;
    const yours: Packet = {
      id: 'yours',
      protocol: ownProtocol,
      source: ownSource.trim(),
      port: ownProtocol === 'icmp' ? undefined : wholeNumber(ownPort),
      what: 'Your own packet',
    };
    return [...PACKETS, yours];
  }, [own, ownProtocol, ownSource, ownPort]);

  const trace = useMemo(() => run(rules, packets, fallback), [rules, packets, fallback]);
  const shadows = useMemo(() => shadowed(rules), [rules]);
  const { steps } = trace;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps written out as text, for the list under the step note.
  const log = useMemo(() => (trace.error || steps.length === 0 ? undefined : firewallTrace(trace, rules, packets, fallback)), [trace, steps, rules, packets, fallback]);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const verdicts = current?.verdicts ?? [];

  const move = (from: number, to: number) =>
    setRules((list) => {
      const next = [...list];
      const [rule] = next.splice(from, 1);
      next.splice(to, 0, rule);
      return next;
    });
  const toggle = (index: number) => setRules((list) => list.map((rule, i) => (i === index ? { ...rule, on: !rule.on } : rule)));

  return (
    <>
      <PageHeader
        tags={['Security', 'Networks']}
        title="Firewall rules"
        summary="A firewall reads each arriving packet against a list of rules, from the top. The first rule that fits decides whether the packet is let in or dropped, so the order of the rules matters as much as the rules themselves."
        stats={[
          { label: 'Rule order', value: 'first match wins' },
          { label: 'Fields tested', value: 'protocol, source, port' },
          { label: 'Safe default', value: 'deny' },
          { label: 'Work per packet', value: 'up to n rules' },
        ]}
        simplified="A stateless filter that reads only the protocol, the source address and the destination port. Real firewalls also match the destination address, the network interface and the direction, and most keep track of open connections."
      />

      <Card title="The rule table and the packets" subtitle="A pretend firewall in front of shop.example.com. The packets are made up and nothing leaves this page.">
        <div className="grid gap-x-10 gap-y-6 2xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <span className="mb-1.5 block text-sm font-medium text-ink">Rules, read from the top. Move them or switch them off.</span>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {rules.map((rule, i) => (
                <li
                  key={rule.id}
                  className={cx(
                    'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-sunken px-3 py-2',
                    rule.on ? 'border-line-strong' : 'border-dashed border-line',
                  )}
                >
                  <span className="w-5 font-mono text-base font-semibold text-ink">{i + 1}</span>
                  <Mark tone={rule.action === 'allow' ? 'good' : 'bad'}>{rule.action}</Mark>
                  <span className={cx('font-mono text-sm', rule.on ? 'text-ink' : 'text-muted')}>{ruleText(rule)}</span>
                  <span className="min-w-[12rem] flex-1 text-sm text-muted">{rule.why}</span>
                  {shadows[rule.id] && <Mark tone="violet">never matches</Mark>}
                  {!rule.on && <Mark tone="quiet">off</Mark>}
                  <span className="flex gap-1.5">
                    <Button label={`Move rule ${i + 1} up`} onClick={() => move(i, i - 1)} disabled={i === 0}>
                      <UpIcon />
                    </Button>
                    <Button label={`Move rule ${i + 1} down`} onClick={() => move(i, i + 1)} disabled={i === rules.length - 1}>
                      <DownIcon />
                    </Button>
                    <Button onClick={() => toggle(i)}>{rule.on ? 'Switch off' : 'Switch on'}</Button>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            <Choice
              label="When no rule matches"
              options={ACTIONS}
              current={fallback}
              onChange={setFallback}
              help={fallback === 'deny' ? 'Default deny: only what a rule allows gets in.' : 'Default allow: everything gets in unless a rule forbids it.'}
            />
            <OnOff label="Send a packet of your own" on={own} onChange={setOwn} help="It joins the end of the queue." />
            {own && (
              <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
                <SelectField label="Protocol" value={ownProtocol} onChange={setOwnProtocol} options={PROTOCOLS} />
                <TextField label="From address" value={ownSource} onChange={setOwnSource} className="w-44" maxLength={18} />
                {ownProtocol !== 'icmp' && <TextField label="To port" value={ownPort} onChange={setOwnPort} className="w-24" maxLength={5} />}
              </div>
            )}
          </div>
        </div>
        {trace.error && <ErrorNote>{trace.error}</ErrorNote>}
        <Presets>
          {RULE_SETS.map((set) => (
            <PresetButton
              key={set.label}
              onClick={() => {
                setRules(set.rules);
                setFallback(set.fallback);
              }}
            >
              {set.label}
            </PresetButton>
          ))}
        </Presets>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Packet</Swatch>
            <Swatch className="bg-compare">Rule being tested</Swatch>
            <Swatch className="bg-done">Fits, or let in</Swatch>
            <Swatch className="bg-danger">Does not fit, or dropped</Swatch>
            <Swatch className="bg-violet">Shadowed rule</Swatch>
          </Legend>
        }
      >
        {steps.length === 0 ? (
          <p className="m-0 text-base text-ink-2">Fix the packet above to see the steps.</p>
        ) : (
          <div role="region" aria-label="Firewall rules, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={firewallSources} pseudocode={firewallPseudocode} line={current?.line ?? -1} />}>
              <FirewallPicture rules={rules} packets={packets} fallback={fallback} step={current} shadows={shadows} />
              <StepNote>
                {current ? current.note : `Press play, or step forward, to send ${packets.length} packets through the table one at a time.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Packets judged" value={verdicts.filter(Boolean).length} />
                <Counter label="Rule tests" value={current?.tests_made ?? 0} />
                <Counter label="Let in" value={verdicts.filter((verdict) => verdict === 'allow').length} />
                <Counter label="Dropped" value={verdicts.filter((verdict) => verdict === 'deny').length} />
              </CounterRow>
            </SimLayout>
          </div>
        )}
      </Card>

      {!trace.error && (
        <Card title="What this table does to every packet" subtitle="The final verdicts, and the rule that gave each one.">
          <ol className="m-0 grid list-none gap-2 p-0 lg:grid-cols-2">
            {packets.map((packet, i) => {
              const by = trace.decidedBy[i];
              const at = rules.findIndex((rule) => rule.id === by);
              return (
                <li key={packet.id} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-line bg-sunken px-3 py-2">
                  <Mark tone={trace.verdicts[i] === 'allow' ? 'good' : 'bad'}>{trace.verdicts[i] === 'allow' ? 'let in' : 'dropped'}</Mark>
                  <span className="min-w-[12rem] flex-1 text-sm text-ink-2">
                    {i + 1}. {packet.what}: <span className="font-mono text-ink">{describePacket(packet)}</span>
                  </span>
                  <span className="text-sm text-muted">{by === 'default' ? 'by the default' : `by rule ${at + 1}`}</span>
                </li>
              );
            })}
          </ol>
          {Object.keys(shadows).length > 0 && (
            <div className="mt-4 rounded-lg border border-violet bg-violet-soft px-4 py-3">
              {Object.entries(shadows).map(([id, by]) => {
                const at = rules.findIndex((rule) => rule.id === id);
                const above = rules.findIndex((rule) => rule.id === by);
                return (
                  <p key={id} className="m-0 max-w-[72ch] text-base leading-relaxed text-ink">
                    Rule {at + 1} ({rules[at].why.toLowerCase()}) can never match: rule {above + 1} above it already catches every
                    packet it describes. Move rule {at + 1} above rule {above + 1} and replay to see the difference.
                  </p>
                );
              })}
            </div>
          )}
          <p className="mt-4 mb-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
            Compare the tables with the examples above. Default allow lets the stranger reach the admin login and lets the probe
            through, because nobody wrote a rule against them. Default deny drops both without anyone having to think of them.
          </p>
        </Card>
      )}

      <HowItWorks
        steps={[
          'A packet filter looks only at the header of each packet: the protocol, the address it comes from and the port it is going to. A port is the number that picks a service on the machine, such as 22 for admin login or 443 for the web.',
          'The rules are read from the top. The first rule whose protocol, source and port all fit the packet decides, and the rules below it are never read.',
          'A source can be one address or a block such as 198.51.100.0/24, which means every address whose first 24 bits are the same: here 198.51.100.0 to 198.51.100.255.',
          'If no rule fits, the default applies. Default deny fails safe: a service nobody remembered stays unreachable instead of open to everyone.',
          'Order matters. A broad rule above a narrow one catches the narrow rule\'s packets first, so the narrow rule is shadowed and never matches. Put specific rules above general ones.',
          'Real firewalls are also stateful: they remember connections that were opened from inside, so the replies are let back in without a rule of their own.',
        ]}
      />
    </>
  );
}
