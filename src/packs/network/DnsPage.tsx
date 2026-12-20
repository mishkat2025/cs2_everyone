// The page for DNS lookup and cache poisoning: the resolver, the servers it
// asks and the attacker drawn as boxes and wires, the resolver's cache, a grid
// of every transaction ID the attacker might guess, the DNS message of the
// current step, and the DNSSEC signature check when it is switched on.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, PresetButton, SimLayout, StepNote, Swatch, cx } from '../../components/ui';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import {
  ADDRESSES,
  FIXED_PORT,
  ID_SPACE,
  MAX_FORGED,
  MAX_RACES,
  MAX_SEED,
  NAME,
  PORT_BASE,
  PORT_SPACE,
  ZONE_KEY,
  run,
  type CacheEntry,
  type DnsMessage,
  type DnsPhase,
  type DnsStep,
  type Race,
  type SigCheck,
} from './dns';
import { Mark, NetDiagram, NumberBox, OnOff, PhaseStrip, Presets, type NetBox, type NetFlow, type NetRow } from './parts';
import { dnsTrace } from './trace';
import { wholeNumber } from './wire';

const PRESETS = [
  { label: 'The attack works', forged: '8', races: '3', seed: '37', ports: false, dnssec: false },
  { label: 'The real answer keeps winning', forged: '3', races: '3', seed: '0', ports: false, dnssec: false },
  { label: '16 guesses, a sure hit', forged: '16', races: '1', seed: '37', ports: false, dnssec: false },
  { label: 'Random ports: far more to guess', forged: '8', races: '3', seed: '37', ports: true, dnssec: false },
  { label: 'DNSSEC: a lucky guess is not enough', forged: '8', races: '3', seed: '37', ports: false, dnssec: true },
];
const PHASES: { id: DnsPhase; label: string }[] = [
  { id: 'lookup', label: '1. A normal lookup' },
  { id: 'attack', label: '2. Forged answers race the real one' },
  { id: 'result', label: '3. Where the victim ends up' },
];

/* ---------- The network picture ---------- */

const WIDTH = 1240;
const HEIGHT = 700;
const WIRES: [string, string][] = [
  ['victim', 'resolver'],
  ['resolver', 'root'],
  ['resolver', 'com'],
  ['resolver', 'ns'],
  ['attacker', 'resolver'],
  ['victim', 'real'],
  ['victim', 'fake'],
];

const ttlText = (seconds: number) => (seconds >= 86400 ? `${seconds / 86400} day${seconds === 86400 ? '' : 's'}` : `${seconds} s`);

function cacheRows(cache: CacheEntry[], touched: string | undefined): NetRow[] {
  if (cache.length === 0) return [{ left: 'empty', state: 'empty' }];
  return cache.map((entry) => ({
    left: entry.name,
    right: entry.value,
    state: entry.poisoned ? 'bad' : entry.name === touched ? 'now' : 'idle',
    tag: entry.poisoned ? `${ttlText(entry.ttl)}, forged` : entry.signed ? `${ttlText(entry.ttl)}, signed` : ttlText(entry.ttl),
  }));
}

function boxesFor(step: DnsStep | undefined): NetBox[] {
  const cache = step?.cache ?? [];
  const poisoned = cache.some((entry) => entry.poisoned);
  const waiting = step?.waiting;
  const ending = step?.ending;
  const server = (id: string, x: number, title: string, line: string): NetBox => ({ id, x, y: 10, w: 360, h: 80, title, lines: [line], tone: 'quiet' });
  return [
    server('root', 20, 'Root server', `${ADDRESSES.root}, knows who runs com`),
    server('com', 440, 'com server', `${ADDRESSES.com}, knows example.com`),
    { ...server('ns', 860, 'ns.example.com', `${ADDRESSES.ns}, the real answer`), tone: 'key' },
    {
      id: 'resolver',
      x: 420,
      y: 250,
      w: 440,
      h: 214,
      title: 'Resolver',
      lines: [`IP   ${ADDRESSES.resolver}`, waiting ? `waiting for id ${waiting.id} at port ${waiting.port}` : 'not waiting for an answer'],
      tone: 'quiet',
      rowsTitle: 'Cache',
      rows: cacheRows(cache, step?.touched),
      mark: poisoned ? { text: 'poisoned', tone: 'bad' } : waiting ? { text: 'waiting', tone: 'now' } : undefined,
    },
    {
      id: 'victim',
      x: 20,
      y: 300,
      w: 230,
      h: 100,
      title: "Victim's laptop",
      lines: [`IP   ${ADDRESSES.victim}`, `wants ${NAME}`],
      tone: 'plain',
    },
    {
      id: 'attacker',
      x: 990,
      y: 560,
      w: 240,
      h: 100,
      title: 'Attacker',
      lines: [`IP   ${ADDRESSES.attacker}`, `poses as ${ADDRESSES.ns}`],
      tone: 'danger',
    },
    {
      id: 'real',
      x: 10,
      y: 600,
      w: 280,
      h: 80,
      title: NAME,
      lines: [`${ADDRESSES.real}, the real bank`],
      tone: 'key',
      mark: ending === 'real' ? { text: 'arrived', tone: 'good' } : undefined,
    },
    {
      id: 'fake',
      x: 470,
      y: 600,
      w: 340,
      h: 80,
      title: 'Fake bank',
      lines: [`${ADDRESSES.attacker}, the attacker's`],
      tone: 'danger',
      mark: ending === 'fake' ? { text: 'arrived', tone: 'bad' } : undefined,
    },
  ];
}

/* ---------- The race: every ID (and port) the attacker might guess ---------- */

function RaceGrid({ race, randomPorts, guessing }: { race?: Race; randomPorts: boolean; guessing: boolean }) {
  const rows = randomPorts ? PORT_SPACE : 1;
  const ids = Array.from({ length: ID_SPACE }, (_, i) => i);
  const latest = race && guessing ? race.guesses.at(-1) : undefined;
  const label = race
    ? `Race ${race.round}: the resolver waits for ID ${race.realId}${randomPorts ? ` on port ${race.realPort}` : ''}. ${race.guesses.length} forged answers so far, ${race.guesses.filter((guess) => guess.hit).length} right.`
    : 'No race yet';

  return (
    <div className="scroll-thin overflow-x-auto">
      <div role="img" aria-label={label} className={cx('grid gap-1', randomPorts ? 'min-w-[24rem] grid-cols-[3.5rem_repeat(16,minmax(0,1fr))]' : 'min-w-[24rem] grid-cols-[repeat(16,minmax(0,1fr))]')}>
        {/* With ports there are too many cells to number, so the IDs head the columns instead. */}
        {randomPorts && <span />}
        {randomPorts &&
          ids.map((id) => (
            <span key={`head-${id}`} className="text-center font-mono text-xs text-muted">
              {id}
            </span>
          ))}
        {Array.from({ length: rows }, (_, row) => {
          const port = randomPorts ? PORT_BASE + row : FIXED_PORT;
          return [
            randomPorts && (
              <span key={`port-${row}`} className="self-center font-mono text-xs text-muted">
                {port}
              </span>
            ),
            ...ids.map((id) => {
              const guess = race?.guesses.find((g) => g.id === id && g.port === port);
              const real = race !== undefined && race.realId === id && race.realPort === port;
              const now = latest !== undefined && latest.id === id && latest.port === port;
              return (
                <span
                  key={`${row}-${id}`}
                  className={cx(
                    'flex items-center justify-center rounded-sm border font-mono transition-colors duration-200',
                    randomPorts ? 'aspect-square text-xs' : 'h-11 text-sm font-semibold',
                    guess ? (guess.hit ? 'border-danger bg-danger text-on-signal' : 'border-danger bg-danger-soft text-ink') : 'border-line-strong bg-raised text-ink-2',
                    real && 'ring-2 ring-done ring-offset-1 ring-offset-sunken',
                    now && 'outline-2 outline-offset-2 outline-compare',
                  )}
                >
                  {!randomPorts && id}
                </span>
              );
            }),
          ];
        })}
      </div>
    </div>
  );
}

/* ---------- The message and the signature check ---------- */

function MessageFields({ message }: { message: DnsMessage }) {
  const fields: { name: string; value: string; lie?: boolean; wide?: boolean }[] = [
    { name: 'from', value: message.from, lie: message.forged },
    { name: 'to', value: message.to },
    { name: 'transaction ID', value: String(message.id) },
    { name: 'resolver port', value: String(message.port) },
    { name: message.kind === 'question' ? 'question' : message.kind === 'referral' ? 'referral' : 'answer', value: message.text, wide: true },
  ];
  if (message.ttl !== undefined) fields.push({ name: 'keep for', value: `${message.ttl} s` });
  if (message.signature !== undefined) fields.push({ name: 'signature', value: String(message.signature) });
  return (
    <div className="flex flex-wrap gap-1.5">
      {fields.map((field) => (
        <div
          key={field.name}
          className={cx('min-w-0 rounded-md border px-2 py-1', field.lie ? 'border-danger bg-danger-soft' : 'border-line-strong bg-raised', field.wide && 'basis-full sm:basis-auto')}
        >
          <span className="flex items-center gap-1.5 text-sm text-ink-2">
            {field.name}
            {field.lie && <Mark tone="bad">forged</Mark>}
          </span>
          <span className="block font-mono text-sm font-semibold break-all text-ink">{field.value}</span>
        </div>
      ))}
    </div>
  );
}

function SignatureCheck({ sig }: { sig: SigCheck }) {
  const rows: { name: string; value: string }[] = [
    { name: 'record', value: sig.record },
    { name: 'fingerprint h', value: `${sig.hash}  (SHA-256 of the record, mod ${ZONE_KEY.n})` },
    { name: 'signature s', value: sig.signature === undefined ? 'none' : String(sig.signature) },
    { name: `s^${ZONE_KEY.e} mod ${ZONE_KEY.n}`, value: sig.opened === undefined ? 'cannot be checked' : String(sig.opened) },
  ];
  return (
    <div className={cx('rounded-lg border px-3 py-2', sig.ok ? 'border-done bg-key-soft' : 'border-danger bg-danger-soft')}>
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        {rows.map((row) => (
          <div key={row.name} className="contents">
            <dt className="font-mono text-sm text-ink-2">{row.name}</dt>
            <dd className="m-0 font-mono text-sm break-all text-ink">{row.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 mb-0 flex flex-wrap items-center gap-2 text-sm text-ink">
        <Mark tone={sig.ok ? 'good' : 'bad'}>{sig.ok ? 'genuine' : 'rejected'}</Mark>
        {sig.ok ? 'The opened signature equals the fingerprint.' : 'The opened signature does not equal the fingerprint.'}
      </p>
    </div>
  );
}

/* ---------- The page ---------- */

export function DnsPage() {
  const [forged, setForged] = useState('8');
  const [races, setRaces] = useState('3');
  const [seed, setSeed] = useState('37');
  const [randomPorts, setRandomPorts] = useState(false);
  const [dnssec, setDnssec] = useState(false);

  const input = useMemo(
    () => ({ forged: wholeNumber(forged) ?? -1, races: wholeNumber(races) ?? -1, seed: wholeNumber(seed) ?? -1, randomPorts, dnssec }),
    [forged, races, seed, randomPorts, dnssec],
  );
  const trace = useMemo(() => run(input), [input]);
  const { steps } = trace;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps written out as text, for the list under the step note.
  const log = useMemo(() => (trace.error || steps.length === 0 ? undefined : dnsTrace(trace, input)), [trace, steps, input]);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;

  const flows: NetFlow[] = (current?.hops ?? []).map((hop) => ({ from: hop.from, to: hop.to, label: hop.label, state: hop.kind === 'bad' ? 'bad' : 'now', blocked: hop.blocked }));
  const forgedSoFar = steps.slice(0, player.step).filter((step) => step.message?.forged).length;
  const entry = current?.cache.find((other) => other.name === NAME);
  const guessing = !!current?.message?.forged;
  // After the attack the grid keeps showing the last race, so the end of the run still shows how it went.
  const race = current?.race ?? (current?.phase === 'result' ? [...steps].reverse().find((step) => step.race)?.race : undefined);
  const alarming = (current?.touched === NAME && !!entry?.poisoned) || current?.ending === 'fake';

  return (
    <>
      <PageHeader
        tags={['Security', 'Networks']}
        title="DNS lookup and cache poisoning"
        summary="DNS turns a name like bank.example.com into the number a computer connects to. A resolver asks down a chain of servers and remembers the answer. If an attacker gets a forged answer remembered instead, everyone who asks is sent to the wrong place."
        stats={[
          { label: 'Transaction ID', value: '16 bits' },
          { label: 'IDs on this page', value: `4 bits (${ID_SPACE})` },
          { label: 'Kaminsky attack', value: '2008' },
          { label: 'Defences', value: 'random ports, DNSSEC' },
        ]}
        simplified="Transaction IDs here have 16 values instead of 65,536, the resolver picks from 16 ports instead of about 64,000, and the DNSSEC key is textbook RSA with n = 3233. Real DNSSEC signs whole sets of records with full-size keys and checks a chain of keys up to the root; here that chain is cut to the com server vouching for one key."
      />

      <Card title="The race and the defences" subtitle="A pretend resolver, pretend servers and made-up addresses. Nothing leaves this page.">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <NumberBox
            label="Forged answers per race"
            value={forged}
            onChange={setForged}
            min={1}
            max={MAX_FORGED}
            help={`1 to ${MAX_FORGED}: how many the attacker sends before the real answer arrives.`}
          />
          <NumberBox label="Races" value={races} onChange={setRaces} min={1} max={MAX_RACES} help={`1 to ${MAX_RACES}. Each one waits for the cached answer to expire.`} />
          <NumberBox
            label="Luck"
            value={seed}
            onChange={setSeed}
            min={0}
            max={MAX_SEED}
            help={`0 to ${MAX_SEED.toLocaleString('en-GB')}. It decides which IDs come up, so the same number gives the same run.`}
          />
          <OnOff
            label="Defence: random source ports"
            on={randomPorts}
            onChange={setRandomPorts}
            help={`The resolver asks from one of ${PORT_SPACE} ports picked at random, so a forged answer must guess the port as well.`}
          />
          <OnOff label="Defence: DNSSEC" on={dnssec} onChange={setDnssec} help="example.com signs its answers, and the resolver checks the signature before it trusts one." />
        </div>
        {trace.error && <ErrorNote>{trace.error}</ErrorNote>}
        <Presets>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setForged(preset.forged);
                setRaces(preset.races);
                setSeed(preset.seed);
                setRandomPorts(preset.ports);
                setDnssec(preset.dnssec);
              }}
            >
              {preset.label}
            </PresetButton>
          ))}
        </Presets>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-danger">Forged or poisoned</Swatch>
            <Swatch className="bg-done">Real server or answer, the ID awaited</Swatch>
            <Swatch className="bg-plain">Victim</Swatch>
          </Legend>
        }
      >
        {steps.length === 0 ? (
          <p className="m-0 text-base text-ink-2">Fix the values above to see the steps.</p>
        ) : (
          <div role="region" aria-label="DNS lookup and cache poisoning, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <PhaseStrip phases={PHASES} current={current?.phase} reached={PHASES.map((phase) => phase.id)} />
            <SimLayout>
              <div className="stage-grid min-w-0 rounded-xl border border-line p-2">
                <NetDiagram
                  width={WIDTH}
                  height={HEIGHT}
                  boxes={boxesFor(current)}
                  wires={WIRES}
                  flows={flows}
                  label={`The victim, the resolver and its cache, the root, com and example.com servers, and the attacker.${entry ? ` The cache says ${NAME} is at ${entry.value}.` : ''}`}
                />
              </div>
              <StepNote error={alarming}>
                {current ? current.note : `Press play, or step forward, to follow a lookup of ${NAME} from the victim to the servers and back. Then the attacker strikes.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <div className="grid gap-4 xl:grid-cols-2">
                <Panel
                  title={race ? `Race ${race.round}: every ${randomPorts ? 'ID and port' : 'ID'} the attacker might guess` : 'The race'}
                  hint={randomPorts ? `${ID_SPACE} IDs across, ${PORT_SPACE} ports down` : `IDs 0 to ${ID_SPACE - 1}`}
                >
                  <RaceGrid race={race} randomPorts={randomPorts} guessing={guessing} />
                  <p className="mt-3 mb-0 max-w-[72ch] text-sm text-ink-2">
                    {race
                      ? `Green ring: the ${randomPorts ? 'ID and port' : 'ID'} the resolver is waiting for, which the attacker cannot see. Red: forged answers sent so far.`
                      : 'The grid fills once the attacker starts guessing.'}
                  </p>
                </Panel>

                <div className="flex min-w-0 flex-col gap-4">
                  <Panel title="The DNS message in this step" hint={current?.message ? (current.message.forged ? 'forged' : current.message.kind) : undefined}>
                    {current?.message ? <MessageFields message={current.message} /> : <p className="m-0 py-1 text-sm text-muted">{current ? 'No new message from a server in this step.' : 'Nothing sent yet.'}</p>}
                  </Panel>
                  {current?.sig && (
                    <Panel title="DNSSEC signature check" hint={`public key n = ${ZONE_KEY.n}, e = ${ZONE_KEY.e}`}>
                      <SignatureCheck sig={current.sig} />
                    </Panel>
                  )}
                </div>
              </div>

              <CounterRow>
                <Counter label="Forged answers sent" value={forgedSoFar} />
                <Counter label="Chance per guess" value={`1 in ${trace.space}`} />
                <Counter label="Cache says" value={entry ? entry.value : 'nothing'} />
                <Counter label="Victim ends up at" value={current?.ending ? (current.ending === 'fake' ? 'fake bank' : 'real bank') : 'not yet'} />
              </CounterRow>
            </SimLayout>
          </div>
        )}
      </Card>

      <Card title="Why the defences work" subtitle="How many possibilities one forged answer has to hit.">
        <div className="grid gap-4 lg:grid-cols-3">
          {[
            {
              name: 'Transaction ID only',
              here: `1 in ${ID_SPACE}`,
              real: '1 in 65,536',
              text: 'A fast attacker can send thousands of guesses while the real answer is on its way, so 16 bits are not enough on their own.',
            },
            {
              name: 'ID and random source port',
              here: `1 in ${ID_SPACE * PORT_SPACE}`,
              real: 'about 1 in 4 billion',
              text: 'Picking the port at random as well multiplies the space. This became standard in 2008, after Dan Kaminsky showed how to start a new race at once by asking for made-up names.',
            },
            {
              name: 'DNSSEC',
              here: 'guessing does not help',
              real: 'guessing does not help',
              text: 'The answer must carry a signature that only the domain\'s private key can make, and each parent zone vouches for its child\'s key. A forged answer fails the check however good the guess.',
            },
          ].map((item) => (
            <div key={item.name} className="min-w-0 rounded-lg border border-line bg-sunken p-4">
              <h3 className="m-0 mb-3 text-base font-semibold text-ink">{item.name}</h3>
              <CounterRow>
                <Counter label="On this page" value={item.here} />
                <Counter label="In real DNS" value={item.real} />
              </CounterRow>
              <p className="mt-3 mb-0 max-w-[72ch] text-base leading-relaxed text-ink-2">{item.text}</p>
            </div>
          ))}
        </div>
      </Card>

      <HowItWorks
        steps={[
          'A resolver finds an address by asking down the tree: a root server points it to the com servers, they point it to example.com\'s own server, and that server gives the answer.',
          'The resolver keeps every answer for as long as the answer says (its time to live), so the next person who asks gets it at once.',
          'Each question carries a transaction ID. The resolver accepts the first answer that comes from the right server, to the right port, with the right ID. Plain DNS has no other proof.',
          'An attacker who makes the resolver ask, and then sends many forged answers with guessed IDs, can win the race against the real answer. The forged address is then cached and handed to everyone.',
          'Random source ports make the guess far harder. DNSSEC makes it useless: answers are signed, and a forged one fails the check.',
          'HTTPS gives a last line of defence: the fake bank cannot show a valid certificate for bank.example.com, so the browser warns.',
        ]}
      />
    </>
  );
}
