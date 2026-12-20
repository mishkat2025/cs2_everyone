// The page for "Password strength": the typed password as a row of boxes, the
// patterns found in it, the cheapest way to guess it worked out from the
// left, the bits as a bar of squares, and the time to try every possibility
// at three guessing speeds. Everything is worked out in the browser.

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
import { Mark, Presets, TimeScale, type TimeRow } from './parts';
import {
  CLASSES,
  KIND_NAMES,
  MAX_LENGTH,
  PSEUDOCODE,
  SPEEDS,
  classOf,
  formatBits,
  measure,
  runStrength,
  showChar,
  type Match,
  type StrengthResult,
  type StrengthStep,
} from './strength';
import { strengthCode } from './strengthCode';
import { strengthTrace } from './trace';
import { YEAR, formatDuration } from './units';

const PRESETS: { label: string; password: string }[] = [
  { label: 'A word and a year: Summer2024!', password: 'Summer2024!' },
  { label: 'Looks complex, is not: P@ssw0rd1', password: 'P@ssw0rd1' },
  { label: 'Keyboard run: qwertyuiop', password: 'qwertyuiop' },
  { label: 'Sequences: abcd1234', password: 'abcd1234' },
  { label: 'Repeats: aaaaaaaaaaaa', password: 'aaaaaaaaaaaa' },
  { label: 'Short and random: Xk#9vQ2!', password: 'Xk#9vQ2!' },
  { label: 'Passphrase: correct horse battery staple', password: 'correct horse battery staple' },
];

/** The three passwords of the comparison card. */
const COMPARED: { password: string; title: string }[] = [
  { password: 'P@ssw0rd1', title: 'Looks complex' },
  { password: 'Xk#9vQ2!', title: 'Short and truly random' },
  { password: 'correct horse battery staple', title: 'Long passphrase of four words' },
];

/* ---------- The password as boxes ---------- */

const GUTTER = 84;
const CELL = 44;
const PITCH = 50;
const BOX_TOP = 26;
const BOX_H = 50;
const LANE_TOP = BOX_TOP + BOX_H + 30;
const LANE_H = 34;

/** The words written under a pattern's bracket. */
const patternLabel = (m: Match) => `${KIND_NAMES[m.kind]}, ${formatBits(m.bits)} bits`;

/**
 * Puts each pattern in the first lane where neither its bracket nor its label
 * runs into another one. Lengths are in pixels of the picture; a character of
 * the 14px label is about 8.5 wide.
 */
function lanes(matches: Match[]): number[] {
  const ends: number[] = [];
  return matches.map((m) => {
    const left = m.start * PITCH;
    const right = Math.max(m.end * PITCH, left + patternLabel(m).length * 8.5 + 12);
    let lane = ends.findIndex((end) => end <= left);
    if (lane === -1) lane = ends.length;
    ends[lane] = right;
    return lane;
  });
}

function PasswordPicture({ trace, step }: { trace: StrengthResult; step: StrengthStep | undefined }) {
  const { chars, matches } = trace;
  const n = chars.length;
  const laneOf = useMemo(() => lanes(matches), [matches]);
  const laneCount = matches.length === 0 ? 0 : Math.max(...laneOf) + 1;
  const bestTop = LANE_TOP + Math.max(1, laneCount) * LANE_H + 14;
  const splitTop = bestTop + 48;
  const height = splitTop + 46;
  const width = GUTTER + Math.max(n, 8) * PITCH + 16;
  const x = (i: number) => GUTTER + i * PITCH;
  const focus = new Set(step?.focus ?? []);
  const counted = new Set(step?.classes ?? []);
  const shown = step?.patternsShown ?? 0;
  const segments = step?.segments ?? null;

  const label = `The password as ${n} boxes${shown > 0 ? `, with ${shown} ${shown === 1 ? 'pattern' : 'patterns'} marked` : ''}${
    step?.bits != null ? `. Estimate ${formatBits(step.bits)} bits.` : '.'
  }`;

  return (
    <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        style={{ minWidth: `${Math.round(width * 0.85)}px`, maxWidth: `${Math.round(width * 1.5)}px` }}
        role="img"
        aria-label={label}
      >
        <text x={0} y={BOX_TOP + BOX_H / 2 + 5} fontSize={15} fill="var(--ink-2)">
          password
        </text>
        {chars.map((ch, i) => {
          const set = CLASSES.find((entry) => entry.id === classOf(ch))!;
          const lit = focus.has(i);
          const inSet = counted.has(set.id);
          return (
            <g key={i}>
              <text x={x(i) + CELL / 2} y={BOX_TOP - 9} textAnchor="middle" fontSize={14} fill="var(--muted)" className="font-mono">
                {i + 1}
              </text>
              <rect
                x={x(i)}
                y={BOX_TOP}
                width={CELL}
                height={BOX_H}
                rx={4}
                fill={lit ? 'var(--compare)' : 'var(--plain)'}
                fillOpacity={lit ? 0.32 : 0.14}
                stroke={lit ? 'var(--compare)' : 'var(--plain)'}
                strokeWidth={lit ? 2.5 : 1.5}
                style={{ transition: 'fill 200ms, stroke 200ms' }}
              />
              <text x={x(i) + CELL / 2} y={BOX_TOP + 31} textAnchor="middle" fontSize={22} fontWeight={600} fill="var(--ink)" className="font-mono">
                {showChar(ch)}
              </text>
              {/* Which set the character comes from, once that set has been counted. */}
              <text
                x={x(i) + CELL / 2}
                y={BOX_TOP + BOX_H + 18}
                textAnchor="middle"
                fontSize={14}
                fill={inSet ? 'var(--ink-2)' : 'transparent'}
                className="font-mono"
                style={{ transition: 'fill 200ms' }}
              >
                {set.glyph}
              </text>
            </g>
          );
        })}

        {/* The patterns, each as a bracket under its characters. */}
        <text x={0} y={LANE_TOP + 20} fontSize={15} fill="var(--ink-2)">
          patterns
        </text>
        {shown === 0 && (
          <text x={GUTTER} y={LANE_TOP + 20} fontSize={14} fill="var(--muted)">
            {step && step.line >= 4 ? 'none found' : 'not looked for yet'}
          </text>
        )}
        {matches.slice(0, shown).map((m, k) => {
          const current = step?.currentPattern === k;
          const y = LANE_TOP + laneOf[k] * LANE_H;
          const colour = current ? 'var(--compare)' : 'var(--danger)';
          const x1 = x(m.start) + 2;
          const x2 = x(m.end - 1) + CELL - 2;
          return (
            <g key={`${m.start}-${m.end}-${m.kind}`}>
              <path d={`M${x1} ${y + 2}V${y + 10}H${x2}V${y + 2}`} fill="none" stroke={colour} strokeWidth={current ? 3 : 2} />
              <text x={x1} y={y + 27} fontSize={14} fill="var(--ink)" className="font-mono">
                {patternLabel(m)}
              </text>
            </g>
          );
        })}

        {/* best[i] under character i: the fewest bits for the first i characters. */}
        <text x={0} y={bestTop + 22} fontSize={15} fill="var(--ink-2)">
          best[i]
        </text>
        {chars.map((_, i) => {
          const value = step?.best[i + 1] ?? null;
          const now = step?.at === i + 1;
          return (
            <g key={i}>
              <rect
                x={x(i)}
                y={bestTop}
                width={CELL}
                height={32}
                rx={3}
                fill={now ? 'var(--compare)' : 'none'}
                fillOpacity={0.32}
                stroke={now ? 'var(--compare)' : 'var(--line-strong)'}
                strokeDasharray={value === null ? '3 3' : undefined}
                strokeWidth={now ? 2.5 : 1}
              />
              {value !== null && (
                <text x={x(i) + CELL / 2} y={bestTop + 21} textAnchor="middle" fontSize={14} fontWeight={600} fill="var(--ink)" className="font-mono">
                  {formatBits(value)}
                </text>
              )}
            </g>
          );
        })}

        {/* The cheapest split, once it is known. */}
        <text x={0} y={splitTop + 22} fontSize={15} fill="var(--ink-2)">
          cheapest
        </text>
        {segments ? (
          segments.map((segment) => (
            <g key={segment.start}>
              <rect
                x={x(segment.start)}
                y={splitTop}
                width={x(segment.end - 1) + CELL - x(segment.start)}
                height={34}
                rx={3}
                fill={segment.match ? 'var(--danger)' : 'var(--done)'}
                fillOpacity={0.2}
                stroke={segment.match ? 'var(--danger)' : 'var(--done)'}
                strokeWidth={1.5}
              />
              <text
                x={(x(segment.start) + x(segment.end - 1) + CELL) / 2}
                y={splitTop + 22}
                textAnchor="middle"
                fontSize={14}
                fontWeight={600}
                fill="var(--ink)"
                className="font-mono"
              >
                {segment.match ? KIND_NAMES[segment.match.kind] : formatBits(segment.bits)}
              </text>
            </g>
          ))
        ) : (
          <text x={GUTTER} y={splitTop + 22} fontSize={14} fill="var(--muted)">
            worked out at the end
          </text>
        )}
      </svg>
    </div>
  );
}

/* ---------- Bits as squares ---------- */

/** The bar shows at most this many squares; anything above is written as a number. */
const MAX_SQUARES = 128;

type SquareLook = 'empty' | 'naive' | 'working' | 'kept' | 'lost';

const squareClass: Record<SquareLook, string> = {
  empty: 'border border-line bg-sunken',
  naive: 'border border-plain bg-plain',
  working: 'border border-compare bg-compare',
  kept: 'border border-done bg-done',
  lost: 'border border-danger bg-danger-soft',
};

/**
 * One square per bit. Blue squares are the naive count, the yellow ones the
 * cheapest guess worked out so far, green the final estimate and pink-red
 * the bits that patterns took away.
 */
export function BitSquares({
  naive,
  bits,
  working,
  label,
  capacity,
}: {
  naive: number | null;
  bits: number | null;
  working: number | null;
  label: string;
  /** The naive count the run will reach, so that the bar takes its full size from step 0 and does not jump. */
  capacity?: number;
}) {
  const total = Math.ceil(naive ?? 0);
  const room = Math.ceil(capacity ?? naive ?? 0);
  const squares = Array.from({ length: Math.max(Math.min(room, MAX_SQUARES), 64) }, (_, i): SquareLook => {
    if (i >= total) return 'empty';
    if (bits !== null) return i < Math.round(bits) ? 'kept' : 'lost';
    if (working !== null) return i < Math.round(working) ? 'working' : 'naive';
    return 'naive';
  });
  return (
    <div className="min-w-0" role="img" aria-label={label}>
      <div className="grid grid-cols-[repeat(32,minmax(0,1fr))] gap-[3px]">
        {squares.map((look, i) => (
          <span key={i} className={cx('aspect-square rounded-sm transition-colors duration-200', squareClass[look])} />
        ))}
      </div>
      {/* Space for the note is kept while it is still empty, so the layout stays still. */}
      {room > MAX_SQUARES && (
        <p className={cx('m-0 mt-1.5 font-mono text-sm text-muted', total <= MAX_SQUARES && 'invisible')}>
          +{Math.max(total - MAX_SQUARES, 0)} more squares not drawn
        </p>
      )}
    </div>
  );
}

/* ---------- The page ---------- */

const timeRows = (seconds: number[], shown: number, current: number | null): TimeRow[] =>
  SPEEDS.map((speed, k) => {
    const falls = seconds[k] < YEAR;
    return {
      key: speed.id,
      label: speed.label,
      sub: speed.sub,
      seconds: seconds[k],
      text: formatDuration(seconds[k]),
      tone: falls ? 'bad' : 'good',
      mark: { tone: falls ? 'bad' : 'good', text: falls ? 'falls within a year' : 'holds' },
      hidden: k >= shown,
      current: current === k,
    };
  });

function Comparison() {
  const results = useMemo(() => COMPARED.map((entry) => ({ ...entry, result: measure(entry.password) })), []);
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      {results.map(({ password, title, result }) => {
        if ('error' in result) return null;
        const fast = result.seconds[1];
        const falls = fast < YEAR;
        return (
          <div key={password} className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-sunken p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="m-0 text-base font-semibold text-ink">{title}</h3>
              <Mark tone={falls ? 'bad' : 'good'}>{falls ? 'falls' : 'holds'}</Mark>
            </div>
            <p className="m-0 font-mono text-lg font-semibold break-all text-ink">{password}</p>
            <dl className="m-0 grid grid-cols-3 gap-3">
              <Counter label="Length" value={result.chars.length} />
              <Counter label="Naive bits" value={formatBits(result.naive)} />
              <Counter label="Estimate" value={formatBits(result.bits)} />
            </dl>
            <BitSquares
              naive={result.naive}
              bits={result.bits}
              working={null}
              label={`${formatBits(result.bits)} of ${formatBits(result.naive)} naive bits remain`}
            />
            <p className="m-0 text-sm text-ink-2">
              Stolen fast hash: every possibility in <span className="font-mono font-semibold text-ink">{formatDuration(fast)}</span>.
            </p>
          </div>
        );
      })}
    </div>
  );
}

export function StrengthPage() {
  const [password, setPassword] = useState('Summer2024!');

  const result = useMemo(() => runStrength(password), [password]);
  const trace = 'error' in result ? undefined : result;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? strengthTrace(trace) : undefined), [trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const timesShown = current?.timesShown ?? 0;
  const timeNow = current && current.line === 10 ? timesShown - 1 : null;

  return (
    <>
      <PageHeader
        tags={['Security', 'Passwords']}
        title="Password strength"
        summary="How strong a password is depends on how many guesses it takes to find it. Length and a big alphabet raise the count; words, keyboard runs, sequences and years cut it down, because attackers try those first."
        stats={[
          { label: 'Printable characters', value: '95' },
          { label: 'Bits per random one', value: '6.6' },
          { label: 'Each extra bit', value: 'doubles the work' },
          { label: 'Fast hash guessing', value: '10^10 a second' },
        ]}
        simplified="This page knows only a few hundred words and leaked passwords, where real checkers such as zxcvbn use lists of millions, so its estimate is kinder than a real attacker would be."
      />

      <Card title="The password to measure" subtitle="Everything is worked out in this page. Nothing you type is sent anywhere or saved.">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <TextField
            label="Password"
            value={password}
            onChange={setPassword}
            maxLength={MAX_LENGTH * 2}
            className="w-full max-w-[28rem]"
            help={`Up to ${MAX_LENGTH} characters. Even so, do not type a password you really use.`}
          />
        </div>
        {'error' in result && <ErrorNote>{result.error}</ErrorNote>}
        <Presets>
          {PRESETS.map((preset) => (
            <PresetButton key={preset.label} onClick={() => setPassword(preset.password)}>
              {preset.label}
            </PresetButton>
          ))}
        </Presets>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Character, naive bits</Swatch>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-danger">Pattern, bits lost</Swatch>
            <Swatch className="bg-done">Random part, bits kept</Swatch>
          </Legend>
        }
      >
        {!trace ? (
          <p className="m-0 text-base text-ink-2">Type a password above to see it measured.</p>
        ) : (
          <div role="region" aria-label="Password strength, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={strengthCode} pseudocode={PSEUDOCODE} line={current?.line ?? -1} />}>
              <PasswordPicture trace={trace} step={current} />
              <StepNote>
                {current
                  ? current.note
                  : `Press play, or step forward, to count the characters of "${password}", find the patterns an attacker would try first, and work out how long it would hold.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Length" value={current ? trace.chars.length : '?'} />
                <Counter label="Alphabet" value={current && current.alphabet > 0 ? current.alphabet : '?'} />
                <Counter label="Naive bits" value={current?.naive != null ? formatBits(current.naive) : '?'} />
                <Counter label="Estimate" value={current?.bits != null ? formatBits(current.bits) : '?'} />
              </CounterRow>
              <div className="rounded-xl border border-line p-4">
                <h3 className="m-0 mb-3 text-sm font-semibold text-ink-2">Bits of entropy, one square per bit</h3>
                <BitSquares
                  naive={current?.naive ?? null}
                  bits={current?.bits ?? null}
                  working={current?.at != null ? (current.best[current.at] ?? null) : null}
                  capacity={trace.naive}
                  label={
                    current?.bits != null
                      ? `${formatBits(current.bits)} bits kept of ${formatBits(trace.naive)}`
                      : current?.naive != null
                        ? `${formatBits(current.naive)} naive bits`
                        : 'No bits counted yet'
                  }
                />
              </div>
              <TimeScale
                rows={timeRows(trace.seconds, timesShown, timeNow)}
                label={`Time to try every possibility: ${SPEEDS.map((speed, k) => `${speed.label}, ${k < timesShown ? formatDuration(trace.seconds[k]) : 'not shown yet'}`).join('; ')}`}
              />
            </SimLayout>
          </div>
        )}
      </Card>

      <Card
        title="Short and complex, or long and plain"
        subtitle="Three passwords measured the same way. Rules like 'one capital, one digit, one symbol' produce the first kind."
      >
        <Comparison />
        <p className="mt-4 mb-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          Swapping letters for look-alike symbols fools people, not attackers: their tools try those swaps automatically. Eight
          truly random characters hold out for millions of years against a website that slows guessers down, but a thief with a stolen fast
          hash tries them all in about a week, and they are hard to remember. Four ordinary words are long, easy to type, and
          stronger still, as long as you pick them at random and not as a phrase someone else might use. A password manager that
          makes long random passwords beats all three.
        </p>
      </Card>

      <HowItWorks
        steps={[
          'An attacker cannot see your password, only try guesses. Strength is the number of guesses needed, written in bits: n bits means 2^n guesses, so every extra bit doubles the work.',
          'The naive count assumes every character was picked at random. It multiplies the length by log2 of the alphabet: 26 for lowercase, 52 with capitals, 62 with digits, 95 with symbols.',
          'People do not pick at random. Attackers try leaked passwords, dictionary words with capitals and look-alike symbols, keyboard runs, sequences, repeats and years first, so those parts cost only a few bits.',
          'The estimate splits the password into the cheapest pieces, working from left to right: best[i] is the fewest bits for the first i characters, either one more random character or a whole pattern ending there.',
          'The time to try every possibility is 2^bits divided by the guessing speed. A website can slow guessers down; a thief with stolen hashes guesses as fast as their hardware allows, unless the site used a slow hash.',
          'Real checkers such as zxcvbn work the same way with lists of millions of passwords and words. This page knows only a few hundred, so it is kinder than a real attacker would be.',
        ]}
      />
    </>
  );
}
