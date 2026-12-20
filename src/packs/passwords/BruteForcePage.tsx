// The page for "Brute force and lockouts": every possible PIN as a square of
// a grid, crossed off as the attacker tries it, the pretend login's replies,
// and the attacker's clock as the defences switch on.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  Panel,
  PresetButton,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import {
  ACCOUNT,
  DELAY_CAP,
  LOCK_AFTER,
  PSEUDOCODE,
  RATE_TRIES,
  runBruteForce,
  timeForGuesses,
  type BruteStep,
  type BruteTrace,
  type Defences,
  type Order,
} from './bruteForce';
import { bruteForceCode } from './bruteForceCode';
import { Choice, Mark, OnOff, Presets, TimeScale, type TimeRow } from './parts';
import { bruteTrace } from './trace';
import { YEAR, formatClock, formatDuration } from './units';

type Digits = '2' | '3';

const DEFAULT_PIN: Record<Digits, string> = { '2': '47', '3': '472' };
const NO_DEFENCE: Defences = { lockout: false, delay: false, rateLimit: false };

const PRESETS: { label: string; digits: Digits; pin: string; order: Order; defences: Defences }[] = [
  { label: 'No defence: PIN 472', digits: '3', pin: '472', order: 'counting', defences: NO_DEFENCE },
  { label: 'A popular PIN: 123 falls first', digits: '3', pin: '123', order: 'common', defences: NO_DEFENCE },
  { label: `Lock after ${LOCK_AFTER} wrong tries`, digits: '3', pin: '472', order: 'counting', defences: { ...NO_DEFENCE, lockout: true } },
  { label: 'A growing delay', digits: '3', pin: '472', order: 'counting', defences: { ...NO_DEFENCE, delay: true } },
  { label: `Rate limit: ${RATE_TRIES} tries a minute`, digits: '3', pin: '472', order: 'counting', defences: { ...NO_DEFENCE, rateLimit: true } },
  { label: 'Two digits: only 100 PINs', digits: '2', pin: '47', order: 'counting', defences: NO_DEFENCE },
];

const DIGIT_OPTIONS: { id: Digits; label: string }[] = [
  { id: '2', label: '2 digits' },
  { id: '3', label: '3 digits' },
];
const ORDER_OPTIONS: { id: Order; label: string }[] = [
  { id: 'counting', label: 'Counting up' },
  { id: 'common', label: 'Popular PINs first' },
];

/* ---------- The grid of every PIN ---------- */

type CellLook = 'untouched' | 'tried' | 'now' | 'found';

const cellFill: Record<CellLook, { fill: string; opacity: number }> = {
  untouched: { fill: 'var(--bar)', opacity: 0.35 },
  tried: { fill: 'var(--danger)', opacity: 0.5 },
  now: { fill: 'var(--compare)', opacity: 1 },
  found: { fill: 'var(--done)', opacity: 1 },
};

function lookOf(position: number, step: BruteStep | undefined): CellLook {
  if (!step || position >= step.tried) return 'untouched';
  if (step.found && position === step.tried - 1) return 'found';
  if (position >= step.tried - step.batch) return 'now';
  return 'tried';
}

/** Two-digit PINs: one 10 × 10 grid with every PIN written in its square. */
function SmallGrid({ trace, step, positionOf }: { trace: BruteTrace; step: BruteStep | undefined; positionOf: number[] }) {
  const CELL = 40;
  const PITCH = 44;
  const LEFT = 30;
  const TOP = 26;
  return (
    <svg viewBox={`0 0 ${LEFT + 10 * PITCH} ${TOP + 10 * PITCH}`} className="w-full min-w-[24rem] max-w-[40rem]" role="img" aria-label={gridLabel(trace, step)}>
      {Array.from({ length: 10 }, (_, d) => (
        <g key={d}>
          <text x={LEFT + d * PITCH + CELL / 2} y={16} textAnchor="middle" fontSize={14} fill="var(--muted)" className="font-mono">
            {`_${d}`}
          </text>
          <text x={0} y={TOP + d * PITCH + CELL / 2 + 5} fontSize={14} fill="var(--muted)" className="font-mono">
            {`${d}_`}
          </text>
        </g>
      ))}
      {Array.from({ length: 100 }, (_, pin) => {
        const look = lookOf(positionOf[pin], step);
        const x = LEFT + (pin % 10) * PITCH;
        const y = TOP + Math.floor(pin / 10) * PITCH;
        const solid = look === 'now' || look === 'found';
        return (
          <g key={pin}>
            <rect
              x={x}
              y={y}
              width={CELL}
              height={CELL}
              rx={3}
              fill={cellFill[look].fill}
              fillOpacity={cellFill[look].opacity}
              stroke={look === 'untouched' ? 'var(--line-strong)' : cellFill[look].fill}
              style={{ transition: 'fill 200ms, fill-opacity 200ms' }}
            />
            {look === 'tried' && <path d={`M${x + 8} ${y + CELL - 8}L${x + CELL - 8} ${y + 8}`} stroke="var(--danger)" strokeWidth={2} />}
            <text
              x={x + CELL / 2}
              y={y + CELL / 2 + 5}
              textAnchor="middle"
              fontSize={14}
              fontWeight={600}
              fill={solid ? 'var(--on-signal)' : look === 'tried' ? 'var(--ink-2)' : 'var(--ink)'}
              className="font-mono"
            >
              {String(pin).padStart(2, '0')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Three-digit PINs: ten blocks of 10 × 10, one block for each first digit. */
function LargeGrid({ trace, step, positionOf }: { trace: BruteTrace; step: BruteStep | undefined; positionOf: number[] }) {
  const CELL = 15;
  const PITCH = 17;
  const BLOCK = 10 * PITCH;
  const BLOCK_GAP = 24;
  const HEAD = 24;
  const width = 5 * BLOCK + 4 * BLOCK_GAP;
  const height = 2 * (HEAD + BLOCK) + 12;
  const blockX = (b: number) => (b % 5) * (BLOCK + BLOCK_GAP);
  const blockY = (b: number) => Math.floor(b / 5) * (HEAD + BLOCK + 12);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[46rem]" role="img" aria-label={gridLabel(trace, step)}>
      {Array.from({ length: 10 }, (_, b) => (
        <text key={b} x={blockX(b)} y={blockY(b) + 16} fontSize={15} fill="var(--ink-2)" className="font-mono">
          {`${b}00 to ${b}99`}
        </text>
      ))}
      {Array.from({ length: 1000 }, (_, pin) => {
        const look = lookOf(positionOf[pin], step);
        const b = Math.floor(pin / 100);
        const x = blockX(b) + (pin % 10) * PITCH;
        const y = blockY(b) + HEAD + Math.floor((pin % 100) / 10) * PITCH;
        return (
          <rect
            key={pin}
            x={x}
            y={y}
            width={CELL}
            height={CELL}
            rx={2}
            fill={cellFill[look].fill}
            fillOpacity={cellFill[look].opacity}
            stroke={look === 'found' ? 'var(--ink)' : 'none'}
            strokeWidth={look === 'found' ? 2 : 0}
            style={{ transition: 'fill 200ms, fill-opacity 200ms' }}
          />
        );
      })}
    </svg>
  );
}

function gridLabel(trace: BruteTrace, step: BruteStep | undefined): string {
  const tried = step?.tried ?? 0;
  return `All ${trace.space} PINs. ${tried} crossed off so far${step?.found ? `, PIN ${trace.secret} found` : ''}${step?.locked ? ', account locked' : ''}.`;
}

/** How far the attacker has got, against the number of tries a random PIN takes on average. */
function Progress({ trace, step }: { trace: BruteTrace; step: BruteStep | undefined }) {
  const tried = step?.tried ?? 0;
  const share = (tried / trace.space) * 100;
  const expected = (trace.space + 1) / 2;
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-sm text-ink-2">
        <span>
          Tried <span className="font-mono font-semibold text-ink">{tried.toLocaleString('en-GB')}</span> of{' '}
          <span className="font-mono">{trace.space.toLocaleString('en-GB')}</span>
        </span>
        <span>
          On average a random PIN falls after <span className="font-mono font-semibold text-ink">{expected.toLocaleString('en-GB')}</span> tries
        </span>
      </div>
      <div className="relative h-7 rounded-md border border-line bg-sunken">
        <span
          className={cx('absolute inset-y-1 left-0 rounded-sm transition-[width] duration-300', step?.found ? 'bg-done' : 'bg-danger')}
          style={{ width: `${share}%` }}
        />
        <span className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: '50%' }} aria-hidden="true" />
      </div>
    </div>
  );
}

/** The pretend login form, showing the attacker's last guess and the site's answer. */
function LoginBox({ trace, step }: { trace: BruteTrace; step: BruteStep | undefined }) {
  const guess = step && step.tried > 0 ? trace.order[step.tried - 1] : null;
  const reply = step?.reply ?? null;
  return (
    <Panel title={`Sign in to ${ACCOUNT.site}`} hint="pretend site">
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-2">
          <span className="text-sm text-muted">User</span>
          <span className="rounded-md border border-line-strong bg-surface px-2.5 py-1.5 font-mono text-sm text-ink">{ACCOUNT.user}</span>
          <span className="text-sm text-muted">PIN</span>
          <span className="rounded-md border border-line-strong bg-surface px-2.5 py-1.5 font-mono text-base font-semibold text-ink">
            {guess ?? '-'.repeat(trace.digits)}
          </span>
        </div>
        <div className="flex min-h-14 flex-wrap items-start gap-2 rounded-md border border-line bg-surface px-2.5 py-2">
          {reply ? (
            <>
              <Mark tone={reply.kind === 'ok' ? 'good' : 'bad'}>{reply.kind === 'ok' ? 'in' : reply.kind === 'locked' ? 'locked' : 'wrong'}</Mark>
              <span className="min-w-0 flex-1 text-sm text-ink">{reply.text}</span>
            </>
          ) : (
            <span className="text-sm text-muted">No guess sent yet.</span>
          )}
        </div>
      </div>
    </Panel>
  );
}

/* ---------- The page ---------- */

/** A four-digit PIN at real size: how long trying all 10,000 takes under each defence. */
function realRows(): TimeRow[] {
  const all = 10_000;
  const rows: { key: string; label: string; sub: string; seconds: number; text?: string }[] = [
    { key: 'none', label: 'No defence', sub: '1 guess a second', seconds: timeForGuesses(all, NO_DEFENCE) },
    { key: 'rate', label: 'Rate limit', sub: `${RATE_TRIES} tries a minute`, seconds: timeForGuesses(all, { ...NO_DEFENCE, rateLimit: true }) },
    { key: 'delay', label: 'Growing delay', sub: `doubling, at most ${formatDuration(DELAY_CAP)}`, seconds: timeForGuesses(all, { ...NO_DEFENCE, delay: true }) },
    {
      key: 'lock',
      label: 'Lockout',
      sub: `locked after ${LOCK_AFTER} wrong tries`,
      seconds: Infinity,
      text: `never: ${LOCK_AFTER} tries, a ${((LOCK_AFTER / all) * 100).toFixed(2)}% chance`,
    },
  ];
  return rows.map((row) => {
    // A rate limit stretches the search to about a day and a half: slower, but it still falls.
    const falls = row.seconds < YEAR;
    return {
      key: row.key,
      label: row.label,
      sub: row.sub,
      seconds: row.seconds,
      text: row.text ?? formatDuration(row.seconds),
      tone: falls ? 'bad' : 'good',
      mark: { tone: falls ? 'bad' : 'good', text: row.seconds < 86_400 ? 'falls within a day' : falls ? 'falls within a year' : 'holds' },
    };
  });
}

export function BruteForcePage() {
  const [digits, setDigits] = useState<Digits>('3');
  const [pin, setPin] = useState(DEFAULT_PIN['3']);
  const [order, setOrder] = useState<Order>('counting');
  const [defences, setDefences] = useState<Defences>(NO_DEFENCE);

  const result = useMemo(() => runBruteForce(Number(digits), pin, order, defences), [digits, pin, order, defences]);
  const trace = 'error' in result ? undefined : result;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? bruteTrace(trace, order, defences) : undefined), [trace, order, defences]);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;

  // positionOf[pin] = when the attacker tries that PIN, counting from 0.
  const positionOf = useMemo(() => {
    const where: number[] = [];
    trace?.order.forEach((text, i) => (where[Number(text)] = i));
    return where;
  }, [trace]);
  const real = useMemo(() => realRows(), []);

  const toggle = (key: keyof Defences) => (on: boolean) => setDefences((d) => ({ ...d, [key]: on }));
  const anyDefence = defences.lockout || defences.delay || defences.rateLimit;

  return (
    <>
      <PageHeader
        tags={['Security', 'Passwords']}
        title="Brute force and lockouts"
        summary="Brute force means trying every possible key until one works. Against a short PIN that is quick, so login pages fight back: they lock the account, make each wrong try wait longer, or limit how many tries come in a minute."
        stats={[
          { label: 'Four-digit PINs', value: '10,000' },
          { label: 'Average tries', value: 'half of them' },
          { label: 'Typical lockout', value: '3 to 10 tries' },
          { label: 'The catch', value: 'locks out the owner' },
        ]}
        simplified="The PINs here have only 2 or 3 digits, the site is pretend, and the attacker sends one guess a second from a single computer. The lockout here never lifts, where many real sites unlock after a while or by email."
      />

      <Card title="The attack" subtitle={`An attacker guesses ${ACCOUNT.user}'s PIN at the sign-in page of the pretend site ${ACCOUNT.site}.`}>
        <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
          <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
            <Choice
              label="PIN length"
              options={DIGIT_OPTIONS}
              current={digits}
              onChange={(next) => {
                setDigits(next);
                setPin(DEFAULT_PIN[next]);
              }}
            />
            <TextField
              label={`${ACCOUNT.user}'s PIN`}
              value={pin}
              onChange={setPin}
              maxLength={8}
              className="w-40"
              help={`${digits} digits. The attacker does not know it.`}
            />
            <Choice label="The attacker tries" options={ORDER_OPTIONS} current={order} onChange={setOrder} />
          </div>
          <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
            <OnOff label="Lockout" on={defences.lockout} onChange={toggle('lockout')} help={`Lock the account after ${LOCK_AFTER} wrong tries in a row.`} />
            <OnOff
              label="Growing delay"
              on={defences.delay}
              onChange={toggle('delay')}
              help={`After each wrong try, refuse the next for 2, 4, 8 ... seconds, at most ${formatDuration(DELAY_CAP)}.`}
            />
            <OnOff label="Rate limit" on={defences.rateLimit} onChange={toggle('rateLimit')} help={`Accept at most ${RATE_TRIES} tries in any minute.`} />
          </div>
        </div>
        {'error' in result && <ErrorNote>{result.error}</ErrorNote>}
        <Presets>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setDigits(preset.digits);
                setPin(preset.pin);
                setOrder(preset.order);
                setDefences(preset.defences);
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
            <Swatch className="bg-bar">Not tried yet</Swatch>
            <Swatch className="bg-compare">Tried in this step</Swatch>
            <Swatch className="bg-danger">Crossed off</Swatch>
            <Swatch className="bg-done">The right PIN</Swatch>
          </Legend>
        }
      >
        {!trace ? (
          <p className="m-0 text-base text-ink-2">Fix the PIN above to start the attack.</p>
        ) : (
          <div role="region" aria-label="Brute force and lockouts, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={bruteForceCode} pseudocode={PSEUDOCODE} line={current?.line ?? -1} />}>
              <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_18rem]">
                <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-4">
                  {trace.digits === 2 ? (
                    <SmallGrid trace={trace} step={current} positionOf={positionOf} />
                  ) : (
                    <LargeGrid trace={trace} step={current} positionOf={positionOf} />
                  )}
                </div>
                <LoginBox trace={trace} step={current} />
              </div>
              <Progress trace={trace} step={current} />
              <StepNote>
                {current
                  ? current.note
                  : `Press play, or step forward, to watch the attacker try all ${trace.space.toLocaleString('en-GB')} PINs ${
                      order === 'counting' ? 'in order' : 'starting with the popular ones'
                    }${anyDefence ? ' against the defences you switched on' : ', with no defence in the way'}.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Guesses" value={(current?.tried ?? 0).toLocaleString('en-GB')} />
                <Counter label="Attacker's clock" value={formatClock(current?.clock ?? 0)} />
                <Counter label="Spent waiting" value={formatClock(current?.waited ?? 0)} />
                <Counter label="Account" value={current?.locked ? 'locked' : current?.found ? 'broken into' : 'open'} />
              </CounterRow>
            </SimLayout>
          </div>
        )}
      </Card>

      <Card title="A four-digit PIN at real size" subtitle="How long trying all 10,000 PINs takes, one guess a second, under each defence on its own.">
        <TimeScale rows={real} label={`Time to try all 10,000 four-digit PINs: ${real.map((row) => `${row.label}, ${row.text}`).join('; ')}`} />
      </Card>

      <Card title="What each defence costs" subtitle="Every defence also gets in the way of the real owner. Sites pick a mix.">
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
          <Panel title="Lockout">
            <p className="m-0 text-sm leading-relaxed text-ink-2">
              Stops guessing dead, but anyone who knows a username can lock its owner out on purpose. Locking everyone at a
              bank on payday is a cheap attack. Many sites unlock after a while, or by email.
            </p>
          </Panel>
          <Panel title="Growing delay">
            <p className="m-0 text-sm leading-relaxed text-ink-2">
              The owner who mistypes twice waits a few seconds. An attacker who needs thousands of tries waits years. Phones
              do this to their unlock PIN.
            </p>
          </Panel>
          <Panel title="Rate limit">
            <p className="m-0 text-sm leading-relaxed text-ink-2">
              Cheap and rarely noticed by people, but an attacker with many computers spreads the guesses so each one stays
              under the limit.
            </p>
          </Panel>
          <Panel title="What attackers do instead">
            <p className="m-0 text-sm leading-relaxed text-ink-2">
              Try one popular password against thousands of accounts, a few times a day: no single account trips a defence.
              This is password spraying. The answer is to refuse popular passwords and to add a second factor.
            </p>
          </Panel>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'A PIN of n digits has 10^n possibilities. Trying them all always works in the end; for a PIN picked at random, it takes half of them on average.',
          'People do not pick at random. An attacker who tries popular PINs such as 123 or 111 first often wins in a handful of guesses.',
          'Brute force only works if guesses are cheap. A login page decides how cheap: it sees every guess, so it can count them.',
          'A lockout stops the attack after a few wrong tries, at the price of locking out the real owner, which an attacker can do on purpose.',
          'A growing delay and a rate limit let the owner in after a short wait, but stretch a full search from minutes to days or years.',
          'None of this helps once the password hashes are stolen: then the thief guesses offline at full speed, which is why the way passwords are stored matters too.',
        ]}
      />
    </>
  );
}
