// The page for "Storing passwords": a leaked user table, the attacker's word
// list, the hash being computed for the current guess, and the same leak at
// the size of a real site.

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
  PresetButton,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Choice, Mark, Presets, TimeScale, type TimeRow } from './parts';
import {
  EDITABLE,
  MAX_PASSWORD,
  PSEUDOCODE,
  SCALE,
  SCHEMES,
  USERS,
  WORDS,
  hashesPerGuess,
  runAttack,
  scaleCost,
  shortHex,
  storedValue,
  type AttackStep,
  type Row,
  type Scheme,
} from './storage';
import { storageCode } from './storageCode';
import { storageTrace } from './trace';
import { YEAR, formatCount, formatDuration } from './units';

const DEFAULT_PASSWORD = USERS[EDITABLE].password;

const PRESETS: { label: string; scheme: Scheme; rounds: string; password: string }[] = [
  { label: 'Plain text: nothing to crack', scheme: 'plain', rounds: '1000', password: DEFAULT_PASSWORD },
  { label: 'Fast hash: shared passwords fall together', scheme: 'hash', rounds: '1000', password: DEFAULT_PASSWORD },
  { label: 'Salted: every user is a new job', scheme: 'salted', rounds: '1000', password: DEFAULT_PASSWORD },
  { label: 'Slow: 1,000 hashes for every guess', scheme: 'slow', rounds: '1000', password: DEFAULT_PASSWORD },
  { label: 'Farah picks a common word', scheme: 'slow', rounds: '1000', password: 'dragon' },
];

const SCHEME_OPTIONS = SCHEMES.map((scheme) => ({ id: scheme.id, label: scheme.label }));
const ROUND_OPTIONS = [
  { id: '10', label: '10' },
  { id: '100', label: '100' },
  { id: '1000', label: '1,000' },
];

/** A short arrow between two boxes of the picture. */
function Arrow() {
  return (
    <svg viewBox="0 0 28 12" className="h-3 w-7 shrink-0" aria-hidden="true">
      <path d="M0 6h22M17 1l6 5-6 5" fill="none" stroke="var(--muted)" strokeWidth={1.5} />
    </svg>
  );
}

/** The attacker's list of guesses. Words already tried against the current row are dimmed. */
function WordList({ step, done, scheme }: { step: AttackStep | undefined; done: boolean; scheme: Scheme }) {
  // With plain text the list is never used, so no word is marked as the one that cracked an account.
  const winners = new Set(scheme === 'plain' ? [] : step?.cracked.filter((password) => password !== null));
  return (
    <div className="min-w-0">
      <h3 className="m-0 mb-2 text-sm font-semibold text-ink-2">The attacker's word list</h3>
      <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0">
        {WORDS.map((word, i) => {
          const current = step?.wordIndex === i;
          const tried = !current && step !== undefined && step.wordIndex > i;
          return (
            <li
              key={word}
              className={cx(
                'flex h-8 items-center gap-1.5 rounded-md border px-2 font-mono text-sm font-semibold transition-colors duration-200',
                current
                  ? 'border-compare bg-compare text-on-signal'
                  : winners.has(word)
                    ? 'border-done bg-key-soft text-ink'
                    : 'border-plain bg-plain-soft text-ink',
                (tried || done) && !winners.has(word) && 'opacity-45',
              )}
            >
              <span className={cx('text-xs font-normal', current ? 'text-on-signal' : 'text-muted')}>{i + 1}</span>
              {word}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** What happens to the current guess before it can be compared: nothing, one hash, or many rounds. */
function Machine({ scheme, rounds, step, salt }: { scheme: Scheme; rounds: number; step: AttackStep | undefined; salt: string }) {
  const word = step?.word ?? null;
  const digest = word !== null && scheme !== 'plain' ? shortHex(storedValue(scheme, word, salt, rounds)) : null;
  const hit = (step?.hits.length ?? 0) > 0;
  const box = 'flex h-10 items-center rounded-md border px-2.5 font-mono text-sm font-semibold text-ink transition-colors duration-200';

  if (scheme === 'plain') {
    return (
      <div className="rounded-lg border border-dashed border-line-strong bg-surface px-4 py-3">
        <h3 className="m-0 mb-1 text-sm font-semibold text-ink-2">What the attacker has to compute</h3>
        <p className="m-0 text-sm text-ink-2">Nothing. The table holds the passwords themselves, so reading it is the whole attack.</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-3">
      <h3 className="m-0 mb-2 text-sm font-semibold text-ink-2">What the attacker has to compute for one guess</h3>
      <div className="flex flex-wrap items-center gap-2">
        {scheme !== 'hash' && (
          <span className={cx(box, salt ? 'border-violet bg-violet-soft' : 'border-dashed border-line-strong text-muted')}>
            {salt || 'salt'}
          </span>
        )}
        <span className={cx(box, word !== null ? 'border-compare bg-compare/20' : 'border-dashed border-line-strong text-muted')}>
          {word ?? 'word'}
        </span>
        <Arrow />
        <span className="flex h-10 flex-col justify-center rounded-md border border-line-strong bg-raised px-3 text-sm leading-tight font-semibold text-ink">
          {scheme === 'slow' ? 'PBKDF2' : 'SHA-256'}
          <span className="font-mono text-xs font-normal text-muted">
            {scheme === 'slow' ? `${rounds.toLocaleString('en-GB')} rounds` : '1 hash'}
          </span>
        </span>
        <Arrow />
        <span className={cx(box, digest ? (hit ? 'border-done bg-key-soft' : 'border-cipher bg-cipher-soft') : 'border-dashed border-line-strong text-muted')}>
          {digest ?? 'hash'}
        </span>
        {digest && <Mark tone={hit ? 'good' : 'quiet'}>{hit ? 'in the table' : 'no match'}</Mark>}
      </div>
    </div>
  );
}

/** The stolen table. The last column fills in as the attacker recovers passwords. */
function LeakTable({ rows, scheme, step }: { rows: Row[]; scheme: Scheme; step: AttackStep | undefined }) {
  const columns = 'grid grid-cols-[4.5rem_5.5rem_minmax(8.5rem,1fr)_minmax(9rem,1fr)] items-center gap-x-3';
  return (
    <div className="scroll-thin overflow-x-auto">
      <div className="min-w-[31rem]">
        <div className={cx(columns, 'px-3 pb-1.5 text-sm text-muted')}>
          <span>User</span>
          <span>Salt</span>
          <span>Stored value</span>
          <span>What the attacker knows</span>
        </div>
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {rows.map((row, i) => {
            const looking = step?.rows.includes(i) ?? false;
            const hit = step?.hits.includes(i) ?? false;
            const password = step?.cracked[i] ?? null;
            const gaveUp = step?.gaveUp[i] ?? false;
            return (
              <li
                key={row.name}
                className={cx(
                  columns,
                  'min-h-12 rounded-lg border px-3 py-1.5 transition-colors duration-200',
                  hit ? 'border-done bg-key-soft' : looking ? 'border-compare bg-compare/15' : 'border-line bg-surface',
                )}
              >
                <span className="font-mono text-sm font-semibold text-ink">{row.name}</span>
                <span className={cx('font-mono text-sm', row.salt ? 'text-ink' : 'text-muted')}>{row.salt || 'none'}</span>
                <span
                  className={cx(
                    'justify-self-start rounded-md border px-2 py-1 font-mono text-sm break-all text-ink',
                    scheme === 'plain' ? 'border-danger bg-danger-soft' : 'border-cipher bg-cipher-soft',
                  )}
                >
                  {shortHex(row.stored)}
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {password !== null ? (
                    <>
                      <span className="rounded-md border border-done bg-done px-2 py-1 font-mono text-sm font-semibold break-all text-on-signal">
                        {password}
                      </span>
                      <Mark tone="bad">cracked</Mark>
                    </>
                  ) : gaveUp ? (
                    <Mark tone="quiet">not in the list</Mark>
                  ) : (
                    <span className="text-sm text-muted">{looking ? 'comparing' : 'unknown'}</span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export function StoragePage() {
  const [scheme, setScheme] = useState<Scheme>('hash');
  const [rounds, setRounds] = useState('1000');
  const [password, setPassword] = useState(DEFAULT_PASSWORD);

  const result = useMemo(() => runAttack(scheme, password, Number(rounds)), [scheme, password, rounds]);
  const trace = 'error' in result ? undefined : result;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? storageTrace(trace) : undefined), [trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const done = player.step === steps.length && steps.length > 0;
  const cracked = current ? current.cracked.filter((found) => found !== null).length : 0;
  // The salt that goes into the hash of the current guess: the one of the row being tried.
  const salt = trace && current && current.rows.length === 1 ? trace.rows[current.rows[0]].salt : '';
  const info = SCHEMES.find((entry) => entry.id === scheme)!;

  const scale: TimeRow[] = SCHEMES.map((entry) => {
    const cost = scaleCost(entry.id);
    const falls = cost.seconds < YEAR;
    return {
      key: entry.id,
      label: entry.label,
      sub: entry.id === 'plain' ? 'no hashing needed' : `${formatCount(cost.hashes)} hashes`,
      seconds: cost.seconds,
      text: formatDuration(cost.seconds),
      tone: falls ? 'bad' : 'good',
      mark: { tone: falls ? 'bad' : 'good', text: falls ? 'falls' : 'holds' },
      current: entry.id === scheme,
    };
  });

  return (
    <>
      <PageHeader
        tags={['Security', 'Passwords']}
        title="Storing passwords"
        summary="Sooner or later a site's user table leaks. What the thief can do with it depends on how the passwords were stored: as plain text, as a fast hash, as a salted hash, or as a salted hash that is slow on purpose."
        stats={[
          { label: 'Never store', value: 'plain text' },
          { label: 'Salt', value: 'random, one per user' },
          { label: 'Slow hashes', value: 'Argon2, bcrypt, PBKDF2' },
          { label: 'PBKDF2 rounds today', value: '600,000' },
        ]}
        simplified="The six accounts and the twelve-word list are made up and tiny, each salt is 4 bytes where a real one is 16 or more, and the slow hash runs at most 1,000 rounds where 600,000 is recommended. The SHA-256 and PBKDF2 values themselves are real."
      />

      <Card title="How the site stores its passwords" subtitle="The pretend site shop.example has six users. Its table has just been stolen.">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <Choice
            label="Stored as"
            options={SCHEME_OPTIONS}
            current={scheme}
            onChange={setScheme}
            help={`The table keeps ${info.stores}.`}
          />
          <Choice
            label="Rounds of the slow hash"
            options={ROUND_OPTIONS}
            current={rounds as '10' | '100' | '1000'}
            onChange={setRounds}
            help={scheme === 'slow' ? 'Every guess costs this many hash computations.' : 'Only used when the table is stored as a salted slow hash.'}
          />
          <TextField
            label="Farah's password"
            value={password}
            onChange={setPassword}
            maxLength={MAX_PASSWORD}
            className="w-64 max-w-full"
            help="Hers is the only one not on the attacker's list. Change it and see."
          />
        </div>
        {'error' in result && <ErrorNote>{result.error}</ErrorNote>}
        <Presets>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setScheme(preset.scheme);
                setRounds(preset.rounds);
                setPassword(preset.password);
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
            <Swatch className="bg-compare">This guess</Swatch>
            <Swatch className="bg-plain">Word to try</Swatch>
            <Swatch className="bg-violet">Salt</Swatch>
            <Swatch className="bg-cipher">Hash</Swatch>
            <Swatch className="bg-done">Password recovered</Swatch>
            <Swatch className="bg-danger">Readable by anyone</Swatch>
          </Legend>
        }
      >
        {!trace ? (
          <p className="m-0 text-base text-ink-2">Fix the password above to see the attack.</p>
        ) : (
          <div role="region" aria-label="Storing passwords, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={storageCode} pseudocode={PSEUDOCODE} line={current?.line ?? -1} />}>
              <div className="stage-grid flex min-w-0 flex-col gap-4 rounded-xl border border-line p-4">
                <WordList step={current} done={done} scheme={scheme} />
                <Machine scheme={scheme} rounds={trace.rounds} step={current} salt={salt} />
                <LeakTable rows={trace.rows} scheme={scheme} step={current} />
              </div>

              <StepNote>
                {current
                  ? current.note
                  : scheme === 'plain'
                    ? 'Press play, or step forward, to watch what a thief does with a table of plain-text passwords.'
                    : `Press play, or step forward, to watch a thief try the ${WORDS.length} most common passwords against the stolen table, stored as ${info.name}.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Guesses tried" value={(current?.guesses ?? 0).toLocaleString('en-GB')} />
                <Counter label="Hashes computed" value={(current?.hashes ?? 0).toLocaleString('en-GB')} />
                <Counter label="Hashes per guess" value={hashesPerGuess(scheme, trace.rounds).toLocaleString('en-GB')} />
                <Counter label="Accounts cracked" value={`${cracked} of ${trace.rows.length}`} />
              </CounterRow>
            </SimLayout>
          </div>
        )}
      </Card>

      <Card
        title="The same leak at the size of a real site"
        subtitle={`${formatCount(SCALE.users)} users, a list of ${formatCount(SCALE.words)} leaked passwords, and a rack of graphics cards computing ${formatCount(SCALE.hashesPerSecond)} hashes a second.`}
      >
        <TimeScale
          rows={scale}
          label={`Time to try the whole word list against every user, for each way of storing: ${scale.map((row) => `${row.label}, ${row.text}`).join('; ')}`}
        />
        <p className="mt-4 mb-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          Without salts the thief hashes each word once and compares it with a million rows at the same time. A salt forces a
          separate pass for every user. A slow hash with {formatCount(SCALE.slowRounds)} rounds multiplies each of those passes by{' '}
          {formatCount(SCALE.slowRounds)}. A person signing in waits a fraction of a second longer. The thief waits lifetimes.
        </p>
      </Card>

      <HowItWorks
        steps={[
          'A site does not need to know your password. It only needs to check that what you type is the same thing you typed last time, so it can store a hash: a fingerprint that cannot be run backwards.',
          'A thief cannot undo a hash, but can guess. They hash every word of a list of common passwords and look for the results in the stolen table. This is a dictionary attack.',
          'With a plain fast hash, equal passwords give equal hashes. One hash of "sunshine" unlocks every user who chose it, and tables of ready-made hashes can be downloaded.',
          'A salt is a random value, different for every user, that is stored beside the hash and mixed in before hashing. It is not secret. Equal passwords now give different hashes, so every guess has to be repeated for every user.',
          'A fast hash such as SHA-256 was built to be quick, which helps the thief more than the site. A password hash such as Argon2, bcrypt or PBKDF2 repeats the work thousands of times so that each guess is expensive.',
          'No way of storing saves a password that is first on the list. Salting and slowing buy time for people with good passwords, and time to tell everyone to change theirs.',
        ]}
      />
    </>
  );
}
