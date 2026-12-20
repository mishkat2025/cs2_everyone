// The JSON Web Token page: a token issued by a pretend server, perhaps edited
// on the way back, and the server's checks one at a time. The classic
// mistakes (alg none, a guessable key, no expiry check) are presets and
// switches, so the visitor can watch a forged token get in and then fail.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  Field,
  HowItWorks,
  Legend,
  PageHeader,
  PresetButton,
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
  inputClass,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { COMMON_KEYS, JWT_PSEUDOCODE, guessKey, runJwt, type JwtPhase, type JwtRun, type SignatureMode } from './jwt';
import { jwtSources } from './jwtCode';
import { Box, Examples, Prose, Row, Toggle, Verdict } from './parts';
import { jwtTrace } from './trace';

/** What the pretend server writes when alice logs in. */
export const ISSUED_HEADER = '{"alg":"HS256","typ":"JWT"}';
export const ISSUED_PAYLOAD = '{"sub":"alice","role":"user","exp":1700003600}';
const ADMIN_PAYLOAD = '{"sub":"alice","role":"admin","exp":1700003600}';
const STRONG_KEY = 'f3Zk9-Qm2x-Lw7T-p0Ha';
const NOW = 1700000000;

interface Settings {
  serverKey: string;
  sentHeader: string;
  sentPayload: string;
  signature: SignatureMode;
  guess: string;
  allowNone: boolean;
  checkExpiry: boolean;
  now: string;
}

const DEFAULTS: Settings = {
  serverKey: STRONG_KEY,
  sentHeader: ISSUED_HEADER,
  sentPayload: ISSUED_PAYLOAD,
  signature: 'issued',
  guess: 'secret',
  allowNone: false,
  checkExpiry: true,
  now: String(NOW),
};

export const PRESETS: { label: string; settings: Settings }[] = [
  { label: 'An untouched token', settings: DEFAULTS },
  { label: 'Change the role to admin', settings: { ...DEFAULTS, sentPayload: ADMIN_PAYLOAD } },
  {
    label: 'Mistake: the server accepts alg none',
    settings: { ...DEFAULTS, sentHeader: '{"alg":"none","typ":"JWT"}', sentPayload: ADMIN_PAYLOAD, signature: 'none', allowNone: true },
  },
  {
    label: 'Mistake: a key that is easy to guess',
    settings: { ...DEFAULTS, serverKey: 'secret', sentPayload: ADMIN_PAYLOAD, signature: 'resigned', guess: 'secret' },
  },
  { label: 'Mistake: no expiry check', settings: { ...DEFAULTS, now: '1700090000', checkExpiry: false } },
  { label: 'A strong key defeats the guess', settings: { ...DEFAULTS, sentPayload: ADMIN_PAYLOAD, signature: 'resigned', guess: 'secret' } },
];

type Part = 'header' | 'payload' | 'signature';
const PART_NAMES: Record<Part, string> = { header: 'Header', payload: 'Payload', signature: 'Signature' };

// Written out in full so Tailwind can see the class names.
const partClass: Record<Part, string> = {
  header: 'border-violet bg-violet-soft',
  payload: 'border-plain bg-plain-soft',
  signature: 'border-cipher bg-cipher-soft',
};
const partSwatch: Record<Part, string> = { header: 'bg-violet', payload: 'bg-plain', signature: 'bg-cipher' };

/** Seconds since 1970 as a date in UTC, worked out from the number alone. */
function dateOf(time: number): string {
  const date = new Date(time * 1000);
  return Number.isNaN(date.getTime()) ? '' : `${date.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

/* ---------- A token drawn as its three coloured parts ---------- */

function TokenLine({ token, parts, changed }: { token: string; parts: Part[]; changed?: Record<Part, boolean> }) {
  const pieces = token.split('.');
  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 font-mono text-sm leading-7 break-all text-ink">
        {(['header', 'payload', 'signature'] as Part[]).map((part, i) => (
          <span key={part}>
            {i > 0 && <span className="px-0.5 font-bold text-ink">.</span>}
            {parts.includes(part) ? (
              <span className={cx('rounded-sm border-b-2 px-0.5 py-0.5 transition-colors duration-200', partClass[part])}>
                {pieces[i] === '' ? <span className="text-muted">(empty)</span> : pieces[i]}
              </span>
            ) : (
              <span className="rounded-sm border border-dashed border-line-strong px-2 text-muted">?</span>
            )}
          </span>
        ))}
      </p>
      {changed && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {(['header', 'payload', 'signature'] as Part[]).map((part) => (
            <span key={part} className="flex items-center gap-1.5 text-sm text-ink-2">
              <span className={cx('h-3 w-3 rounded-sm', partSwatch[part])} />
              {PART_NAMES[part]}
              {changed[part] ? <Tag>changed</Tag> : <span className="text-muted">as issued</span>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- A decoded JSON part, with the fields that differ from the issued token marked ---------- */

function parseObject(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function Claims({ title, text, issued, now, shown }: { title: string; text: string; issued: string; now: boolean; shown: boolean }) {
  const fields = Object.entries(parseObject(text));
  const before = parseObject(issued);
  return (
    <div className={cx('min-w-0 rounded-lg border bg-surface px-4 py-3 transition-colors duration-200', now ? 'border-compare' : 'border-line')}>
      <div className="mb-2 flex items-center gap-2">
        <span className="text-sm font-semibold text-ink">{title}</span>
        {now && <Tag>now</Tag>}
      </div>
      {shown ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 font-mono text-sm">
          {fields.length === 0 && <li className="text-muted">(no fields)</li>}
          {fields.map(([name, value]) => {
            const differs = JSON.stringify(value) !== JSON.stringify(before[name]);
            return (
              <li key={name} className={cx('flex flex-wrap items-center gap-2 rounded-sm border-l-2 px-2 py-0.5 break-all', differs ? 'border-swap bg-danger-soft' : 'border-transparent')}>
                <span className="text-ink-2">{name}:</span>
                <span className="text-ink">{JSON.stringify(value)}</span>
                {differs && <Tag>changed</Tag>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="m-0 text-sm text-muted">Not decoded yet.</p>
      )}
    </div>
  );
}

/* ---------- The server's checks as a list that fills in ---------- */

type Status = 'waiting' | 'now' | 'passed' | 'failed' | 'skipped' | 'unreached';

const statusClass: Record<Status, string> = {
  waiting: 'border-dashed border-line-strong bg-surface',
  now: 'border-compare bg-surface',
  passed: 'border-done bg-key-soft',
  failed: 'border-danger bg-danger-soft',
  skipped: 'border-dashed border-swap bg-danger-soft',
  unreached: 'border-dashed border-line bg-surface',
};
const statusWord: Record<Status, string> = {
  waiting: 'waiting',
  now: 'checking',
  passed: 'passed',
  failed: 'failed',
  skipped: 'skipped',
  unreached: 'not reached',
};

const CHECKS: { id: string; label: string; phases: JwtPhase[] }[] = [
  { id: 'split', label: 'Three parts', phases: ['split'] },
  { id: 'header', label: 'Header decodes', phases: ['header'] },
  { id: 'algorithm', label: 'Algorithm is HS256', phases: ['algorithm'] },
  { id: 'signature', label: 'Signature matches', phases: ['expected', 'compare'] },
  { id: 'payload', label: 'Payload decodes', phases: ['payload'] },
  { id: 'expiry', label: 'Not expired', phases: ['expiry'] },
  { id: 'verdict', label: 'Claims trusted', phases: ['verdict'] },
];

function checkStatuses(run: JwtRun, step: number, checkExpiry: boolean): Status[] {
  const shown = run.steps.slice(0, step);
  const current = step > 0 ? run.steps[step - 1] : undefined;
  const finished = step >= run.steps.length;
  const has = (phase: JwtPhase) => shown.some((s) => s.phase === phase);
  const noExpiry = typeof run.check.payload?.exp !== 'number';
  return CHECKS.map((item) => {
    const mine = shown.filter((s) => item.phases.includes(s.phase));
    if (mine.some((s) => s.failed)) return 'failed';
    if ((item.id === 'algorithm' || item.id === 'signature') && run.check.skippedSignature && has('algorithm')) return 'skipped';
    if (item.id === 'expiry' && has('expiry') && (!checkExpiry || noExpiry)) return 'skipped';
    if (current && item.phases.includes(current.phase)) return 'now';
    if (mine.length > 0) return 'passed';
    return finished ? 'unreached' : 'waiting';
  });
}

/* ---------- The picture ---------- */

export function JwtPicture({ run, step, checkExpiry, sentHeader, sentPayload }: { run: JwtRun; step: number; checkExpiry: boolean; sentHeader: string; sentPayload: string }) {
  const shown = run.steps.slice(0, step);
  const current = step > 0 ? run.steps[step - 1] : undefined;
  const has = (phase: JwtPhase) => shown.some((s) => s.phase === phase);
  const statuses = checkStatuses(run, step, checkExpiry);
  const { check } = run;
  const sent = check.sent;
  const expected = check.expected;
  const compared = has('compare');
  const finished = step >= run.steps.length;
  // An alg none token arrives with nothing after its last dot. The server never decodes it, so check.sent stays empty.
  const noSignature = run.sentToken.split('.')[2] === '';

  return (
    <div
      className="stage-grid flex flex-col gap-4 rounded-xl border border-line p-4"
      role="img"
      aria-label={`A JSON Web Token checked by the server. ${current ? current.note : 'Nothing has happened yet.'}`}
    >
      <Row name="Issued by the server" hint="what alice receives when she logs in" now={current?.phase === 'encode' || current?.phase === 'sign'}>
        {has('encode') ? (
          <TokenLine token={run.issuedToken} parts={has('sign') ? ['header', 'payload', 'signature'] : ['header', 'payload']} />
        ) : (
          <p className="m-0 text-sm text-muted">Not issued yet.</p>
        )}
      </Row>

      <Row name="Sent back with a request" hint={run.genuine ? 'exactly the token issued' : 'not the token issued'} now={current?.phase === 'return' || current?.phase === 'split'}>
        {has('return') ? (
          <TokenLine token={run.sentToken} parts={['header', 'payload', 'signature']} changed={run.changed} />
        ) : (
          <p className="m-0 text-sm text-muted">Nothing has come back yet.</p>
        )}
      </Row>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
        <div className="grid min-w-0 content-start gap-3 lg:grid-cols-2">
          <Claims title="Header, decoded" text={sentHeader} issued={ISSUED_HEADER} now={current?.phase === 'header' || current?.phase === 'algorithm'} shown={has('header')} />
          <Claims title="Payload, decoded" text={sentPayload} issued={ISSUED_PAYLOAD} now={current?.phase === 'payload' || current?.phase === 'expiry'} shown={has('payload')} />
        </div>
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label="The server's checks">
          {CHECKS.map((item, i) => (
            <li key={item.id} className={cx('flex items-center justify-between gap-3 rounded-md border px-3 py-1.5 transition-colors duration-200', statusClass[statuses[i]])}>
              <span className="text-sm font-medium text-ink">{item.label}</span>
              <span className="text-sm text-ink-2">{statusWord[statuses[i]]}</span>
            </li>
          ))}
        </ol>
      </div>

      <Row
        name="Signature, byte by byte"
        hint={check.skippedSignature ? 'never compared: the token said alg none' : compared ? `${check.differing ?? 0} of ${Math.max(32, sent?.length ?? 0)} positions differ` : '32 bytes of HMAC-SHA256'}
        now={current?.phase === 'expected' || current?.phase === 'compare'}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-sm text-muted">Came with the token</span>
            {has('return') && (noSignature || (sent !== undefined && sent.length === 0)) ? (
              <span className="text-sm text-ink-2">No signature at all.</span>
            ) : (
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: Math.max(32, sent?.length ?? 0) }, (_, i) => {
                  const value = sent?.[i];
                  const tone = compared ? (value !== undefined && value === expected?.[i] ? 'done' : 'danger') : 'cipher';
                  return (
                    <Box key={i} tone={tone}>
                      {has('expected') && value !== undefined ? value.toString(16).padStart(2, '0') : undefined}
                    </Box>
                  );
                })}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-sm text-muted">Worked out by the server with its key</span>
            <div className="flex flex-wrap gap-1">
              {Array.from({ length: 32 }, (_, i) => {
                const value = expected?.[i];
                const tone = compared ? (value === sent?.[i] ? 'done' : 'danger') : 'key';
                return (
                  <Box key={i} tone={tone}>
                    {has('expected') && value !== undefined ? value.toString(16).padStart(2, '0') : undefined}
                  </Box>
                );
              })}
            </div>
          </div>
        </div>
      </Row>

      {finished && (
        <Verdict
          good={check.accepted === run.shouldAccept}
          title={
            check.accepted
              ? run.shouldAccept
                ? `Accepted: ${check.reason}. That is right.`
                : `Accepted: ${check.reason}. The attacker got in.`
              : `Rejected: ${check.reason.toLowerCase()}.`
          }
        >
          {check.accepted
            ? run.shouldAccept
              ? 'The token is the one the server issued and it is still in date.'
              : 'A careful server would have turned this token away. Switch the mistake off above and play the steps again.'
            : run.shouldAccept
              ? 'The token was genuine, but the server refused it.'
              : run.genuine
                ? 'Nothing in the token was changed, but its exp time has passed. Alice has to log in again to get a new one.'
                : 'The server caught the problem. Whatever was changed, the claims in this token are not trusted.'}
        </Verdict>
      )}
    </div>
  );
}

/* ---------- The attacker's guessing card ---------- */

function KeyGuessing({ token, serverKey }: { token: string; serverKey: string }) {
  const guesses = useMemo(() => guessKey(token, COMMON_KEYS), [token]);
  const found = guesses.find((guess) => guess.match);
  return (
    <Card title="Guessing the key offline" subtitle="Anyone who holds one token can test keys on their own computer, as fast as it can compute HMAC.">
      <div className="flex flex-col gap-4">
        <Prose>
          The token the server issued contains both the signed bytes and the signature. Eve signs the first two parts with each word from a list of keys that
          turn up in tutorials and old config files, and checks whether the signature comes out the same. The server never sees any of these tries.
        </Prose>
        <div className="stage-grid rounded-xl border border-line p-4">
          <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-8" aria-label="Keys Eve tries against the token">
            {guesses.map((guess) => (
              <li
                key={guess.word}
                className={cx('flex min-w-0 flex-col gap-1 rounded-md border px-3 py-2 transition-colors duration-200', guess.match ? 'border-swap bg-danger-soft' : 'border-line-strong bg-surface')}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-sm font-semibold text-ink">{guess.word}</span>
                  {guess.match && <Tag>match</Tag>}
                </span>
                <span className="font-mono text-xs text-muted">{[...guess.start].map((byte) => byte.toString(16).padStart(2, '0')).join(' ')} ...</span>
              </li>
            ))}
          </ul>
        </div>
        <Verdict good={!found} title={found ? `The key is "${found.word}"` : 'None of the common keys fits'}>
          {found
            ? 'Eve now holds the server key. She can write any payload she likes, role admin included, and sign it so that the server accepts it. The fix is a long random key: 32 random bytes, never a word.'
            : `The server's key "${serverKey.length > 24 ? `${serverKey.slice(0, 24)}...` : serverKey}" is not on the list. A key made of 32 random bytes cannot be guessed at all: there are 2^256 of them.`}
        </Verdict>
      </div>
    </Card>
  );
}

/* ---------- The page ---------- */

export function JwtPage() {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const set = <K extends keyof Settings>(name: K, value: Settings[K]) => setSettings((old) => ({ ...old, [name]: value }));
  const { serverKey, sentHeader, sentPayload, signature, guess, allowNone, checkExpiry } = settings;
  const now = settings.now.trim() === '' ? NaN : Number(settings.now);

  const result = useMemo(
    () =>
      runJwt({
        issuedHeader: ISSUED_HEADER,
        issuedPayload: ISSUED_PAYLOAD,
        serverKey,
        sentHeader,
        sentPayload,
        signature,
        guessKey: guess,
        allowNone,
        checkExpiry,
        now,
      }),
    [serverKey, sentHeader, sentPayload, signature, guess, allowNone, checkExpiry, now],
  );
  const run = 'run' in result ? result.run : undefined;
  const error = 'error' in result ? result.error : undefined;
  const steps = run?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const compared = current !== undefined && steps.slice(0, player.step).some((s) => s.phase === 'compare');
  const log = useMemo(() => (run ? jwtTrace(run) : undefined), [run]);

  return (
    <>
      <PageHeader
        tags={['Security', 'Authentication']}
        title="JSON Web Tokens"
        aka="JWT, bearer tokens"
        summary="After you log in, many web services hand you a token that says who you are. The server keeps no copy: it trusts the token because of the signature on the end. Change one letter of the payload and the signature no longer fits."
        simplified="The tokens and signatures are real HS256, but the server is pretend. It checks only the algorithm, the signature and exp, and tells you how many signature bytes differ so you can see them. A real server answers only yes or no, and can also check claims such as nbf, iss and aud."
        stats={[
          { label: 'Parts', value: '3' },
          { label: 'Signature', value: 'HMAC-SHA256' },
          { label: 'Encoding', value: 'Base64url' },
          { label: 'Standard', value: 'RFC 7519' },
          { label: 'Year', value: '2015' },
        ]}
      />

      <Card title="The token and the server" subtitle="The server issues alice a token with the role user. Edit what comes back, and choose how careful the server is.">
        <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2 2xl:grid-cols-4">
          <TextField label="Header that comes back" tone="plain" value={sentHeader} onChange={(value) => set('sentHeader', value)} className="lg:col-span-1 2xl:col-span-2" />
          <TextField
            label="Payload that comes back"
            tone="plain"
            value={sentPayload}
            onChange={(value) => set('sentPayload', value)}
            className="lg:col-span-1 2xl:col-span-2"
            help='Try changing "user" to "admin".'
          />
          <TextField label="Server key" tone="key" value={serverKey} onChange={(value) => set('serverKey', value)} help="Only the server knows it." />
          <Field label="Server clock, in seconds since 1970" help={Number.isFinite(now) && now >= 0 ? dateOf(now) : undefined}>
            <input type="number" min={0} value={settings.now} onChange={(event) => set('now', event.target.value)} className={cx(inputClass, 'w-full min-w-0')} />
          </Field>
          <div className="min-w-0 2xl:col-span-2">
            <span className="mb-1.5 block text-sm font-medium text-ink">Signature on the token that comes back</span>
            {/* Short labels, so that the three choices still fit side by side on a phone. */}
            <Segmented
              label="Signature on the token that comes back"
              options={[
                { id: 'issued', label: 'As issued' },
                { id: 'none', label: 'None' },
                { id: 'resigned', label: 'Guessed key' },
              ]}
              current={signature}
              onChange={(value) => set('signature', value)}
            />
          </div>
          {signature === 'resigned' && (
            <TextField label="Key the attacker signs with" tone="key" value={guess} onChange={(value) => set('guess', value)} help="A guess at the server key." />
          )}
        </div>
        <div className="mt-5 flex flex-wrap gap-x-8 gap-y-4 border-t border-line pt-4">
          <Toggle
            label="Server accepts alg none"
            on={allowNone}
            onChange={(on) => set('allowNone', on)}
            offLabel="No, HS256 only"
            onLabel="Yes"
            help="The mistake: letting the token say it needs no signature."
          />
          <Toggle label="Server checks exp" on={checkExpiry} onChange={(on) => set('checkExpiry', on)} offLabel="No" onLabel="Yes" help="exp is the time the token stops being valid." />
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}

        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton key={preset.label} onClick={() => setSettings(preset.settings)}>
              {preset.label}
            </PresetButton>
          ))}
        </Examples>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-violet">Header</Swatch>
            <Swatch className="bg-plain">Payload</Swatch>
            <Swatch className="bg-cipher">Signature sent</Swatch>
            <Swatch className="bg-key">Server key and its signature</Swatch>
            <Swatch className="bg-compare">Checked now</Swatch>
            <Swatch className="bg-done">Matches, passed</Swatch>
            <Swatch className="bg-danger">Changed, differs or failed</Swatch>
          </Legend>
        }
      >
        {run ? (
          <div role="region" aria-label="JSON Web Tokens, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={jwtSources} pseudocode={JWT_PSEUDOCODE} line={current ? current.line : -1} />}>
              <JwtPicture run={run} step={player.step} checkExpiry={checkExpiry} sentHeader={sentHeader} sentPayload={sentPayload} />
              <StepNote error={current?.failed}>
                {current ? current.note : 'Press play, or step forward, to watch the server issue a token and then check the one that comes back.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Token length" value={run.sentToken.length} />
                <Counter label="Parts changed" value={steps.slice(0, player.step).some((s) => s.phase === 'return') ? Object.values(run.changed).filter(Boolean).length : '?'} />
                <Counter label="Signature bytes that differ" value={compared ? (run.check.differing ?? 0) : '?'} />
                <Counter label="Verdict" value={player.step >= steps.length ? (run.check.accepted ? 'accepted' : 'rejected') : '?'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <Prose>Fix the input above to see the steps.</Prose>
        )}
      </Card>

      {run && <KeyGuessing token={run.issuedToken} serverKey={serverKey} />}

      <HowItWorks
        steps={[
          'A token is three pieces of text joined by dots: a header saying how it is signed, a payload of claims such as the user name and role, and a signature.',
          'The first two pieces are only Base64url, a way to write bytes with letters and digits. Anyone can decode them and read the claims, so never put secrets in a payload.',
          'The signature is HMAC-SHA256 of the first two pieces under a key only the server knows. Without the key nobody can make a signature that fits.',
          'On every request the server works the signature out again and compares it with the one sent. Any change to the header or payload gives a completely different signature.',
          'Three mistakes undo all this: trusting a header that says alg none, choosing a key that can be guessed, and forgetting to check the exp time.',
          'A careful server fixes the algorithm itself, uses a long random key, and rejects tokens past their exp time.',
        ]}
      />
    </>
  );
}
