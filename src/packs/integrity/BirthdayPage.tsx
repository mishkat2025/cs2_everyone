// The birthday attack page: SHA-256 cut down to n bits, new messages hashed
// one after another, every value dropped into a picture of all 2^n possible
// values, until two land in the same place. Beside it, the chance of a match
// against the number of tries, with the 50% point marked.

import { useMemo, useState } from 'react';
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
  NumberField,
  PageHeader,
  Panel,
  PresetButton,
  SimLayout,
  StepNote,
  Swatch,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import {
  MAX_BITS,
  MAX_SEED,
  MIN_BITS,
  birthdayPseudocode,
  collisionChance,
  halfwayTries,
  runBirthday,
  valueHex,
  type BirthdayRun,
  type BirthdayStep,
} from './birthday';
import { birthdaySources } from './birthdayCode';
import { Board, Examples, Prose } from './parts';
import { birthdayTrace } from './trace';

interface Preset {
  label: string;
  bits: number;
  seed: number;
}

const PRESETS: Preset[] = [
  { label: '8 bits: found in about 20 tries', bits: 8, seed: 3 },
  { label: '12 bits: a typical run', bits: 12, seed: 22 },
  { label: '12 bits: a lucky seed', bits: 12, seed: 2026 },
  { label: '16 bits: a few hundred tries', bits: 16, seed: 10 },
  { label: '24 bits: thousands of tries', bits: 24, seed: 7 },
];

const NO_STEPS: BirthdayStep[] = [];

export function BirthdayPage() {
  const [bitsText, setBitsText] = useState(String(PRESETS[1].bits));
  const [seedText, setSeedText] = useState(String(PRESETS[1].seed));
  const bits = Number(bitsText);
  const seed = Number(seedText);

  const result = useMemo(
    () => (bitsText.trim() === '' || seedText.trim() === '' ? { error: 'Type a hash size and a seed.' } : runBirthday(bits, seed)),
    [bits, seed, bitsText, seedText],
  );
  const run = result.run;
  const steps = run?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (run ? birthdayTrace(run) : undefined), [run]);

  const at = player.step;
  const current = at > 0 ? steps[at - 1] : undefined;
  const tries = current?.tries ?? 0;
  const found = current?.kind === 'found' || current?.kind === 'check';

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Breaking ciphers']}
        title="Birthday attack"
        aka="birthday paradox, generic collision search"
        summary="Hash many random messages and keep every result. Two of them share a hash far sooner than you would guess: after about 2^(n/2) tries for an n-bit hash, not 2^n."
        stats={[
          { label: '50% point', value: '1.18 x 2^(n/2)' },
          { label: 'Strength left', value: 'n/2 bits' },
          { label: 'SHA-256 collision', value: 'about 2^128 tries' },
          { label: '23 people', value: 'even odds of a shared birthday' },
        ]}
        simplified="SHA-256 is cut down to its first 8 to 24 bits so a collision turns up in seconds. A hash that short is not secure; full SHA-256 would need about 2^128 tries."
      />

      <Card title="Hash size and seed">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <NumberField
            label="Hash size in bits"
            value={bitsText}
            onChange={setBitsText}
            tone="cipher"
            help={`Keep the first n bits of SHA-256. ${MIN_BITS} to ${MAX_BITS}.`}
          />
          <NumberField
            label="Seed"
            value={seedText}
            onChange={setSeedText}
            tone="plain"
            help={`Picks the messages. 1 to ${MAX_SEED.toLocaleString('en-GB')}.`}
          />
          <div className="pt-7">
            <Button onClick={() => setSeedText(String(Number.isInteger(seed) && seed >= 1 && seed < MAX_SEED ? seed + 1 : 1))}>
              Try the next seed
            </Button>
          </div>
        </div>
        <p className="mt-4 mb-0 max-w-[72ch] text-sm text-ink-2">
          Each message is "m-" and eight hex digits from a seeded generator, so they are all different and the same seed always
          repeats the same run. A real attacker would vary the wording of two documents instead.
        </p>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setBitsText(String(preset.bits));
                setSeedText(String(preset.seed));
              }}
            >
              {preset.label}
            </PresetButton>
          ))}
        </Examples>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-cipher">A value already tried</Swatch>
            <Swatch className="bg-compare">Tried in this step</Swatch>
            <Swatch className="bg-danger">Collision</Swatch>
            <Swatch className="bg-plain">Chance of a match</Swatch>
          </Legend>
        }
      >
        {!run ? (
          <Prose>Fix the hash size or the seed above and the hunt appears here.</Prose>
        ) : (
          <div role="region" aria-label="Birthday attack, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={birthdaySources} pseudocode={birthdayPseudocode} line={current?.line ?? -1} />}>
              <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-1 min-[1800px]:grid-cols-2">
                <Board>
                  <p className="m-0 mb-2 text-sm text-ink-2">
                    All {run.space.toLocaleString('en-GB')} possible values, one square each, in rows of{' '}
                    {(2 ** Math.ceil(run.bits / 2)).toLocaleString('en-GB')}
                  </p>
                  <HashSpace run={run} tries={tries} from={current?.from ?? 0} found={found} />
                  {run.bits > 14 && (
                    <p className="m-0 mt-2 text-sm text-muted">
                      The squares are drawn larger than their true size so they can be seen. Squares that touch are not a match: only
                      the marked pair share a value.
                    </p>
                  )}
                </Board>
                <div className="flex min-w-0 flex-col gap-4">
                  <Board>
                    <p className="m-0 mb-2 text-sm text-ink-2">Chance of at least one match after a number of tries</p>
                    <div className="scroll-thin overflow-x-auto">
                      <ChanceCurve run={run} tries={tries} found={found} />
                    </div>
                  </Board>
                  <Panel title="Latest tries" hint={`hash = first ${run.bits} bits, in hex`}>
                    <LatestTries run={run} tries={tries} from={current?.from ?? 0} found={found} />
                  </Panel>
                </div>
              </div>

              <StepNote>
                {current
                  ? current.note
                  : `Press play, or step forward, to start hashing messages and watch for two with the same ${run.bits}-bit value.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              {current?.kind === 'check' && (
                <Panel title="The two full hashes" hint={`the first ${run.bits} bits agree`}>
                  <FullHashes run={run} />
                </Panel>
              )}

              <CounterRow>
                <Counter label="Tries so far" value={tries.toLocaleString('en-GB')} />
                <Counter label="Possible values" value={run.space.toLocaleString('en-GB')} />
                <Counter label="Chance of a match by now" value={`${(collisionChance(tries, run.space) * 100).toFixed(1)}%`} />
                <Counter label="50% point" value={`${run.halfway} tries`} />
              </CounterRow>
            </SimLayout>
          </div>
        )}
      </Card>

      <Card title="Why this halves the strength of a hash">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,72ch)_minmax(20rem,1fr)]">
          <div className="flex flex-col gap-3">
            <Prose>
              To find a message that matches one given hash, every try is a fresh lottery ticket with a 1 in 2^n chance. That takes
              about 2^n tries. A collision is easier: any two tries may match each other. After k tries there are about k x k / 2
              pairs to compare, and that passes 2^n when k reaches about 2^(n/2).
            </Prose>
            <Prose>
              So an n-bit hash gives only n/2 bits of protection against collisions. A 128-bit hash such as MD5 falls to about 2^64
              tries even with no flaw in its design. That is why new systems use hashes of 256 bits or more: 2^128 tries is far beyond
              any computer.
            </Prose>
            <Prose>
              Why a collision matters: someone gets you to sign the harmless one of two documents with the same hash, then shows the
              signature on the other one. The signature covers the hash, so it fits both.
            </Prose>
          </div>
          <StrengthTable />
        </div>
      </Card>

      <HowItWorks
        steps={[
          'Cut SHA-256 down to its first n bits, so there are only 2^n possible values and a match turns up quickly.',
          'Make a new message, hash it and look the value up in a table of everything seen so far.',
          'If the value is new, store it with its message and carry on. If it is already there, the stored message and the new one are a collision.',
          'The chance of a match grows with the number of pairs, not the number of tries. Half of all runs succeed within about 1.18 x 2^(n/2) tries.',
          'This is the birthday paradox: in a room of 23 people there is a better than even chance that two share a birthday, though there are 365 days.',
          'A hash meant to resist collisions must therefore be twice as long as the security wanted: 256 bits for 128 bits of strength.',
        ]}
      />
    </>
  );
}

const SPACE_W = 640;

/** Every possible value as a square in a grid; every try so far fills its square. */
function HashSpace({ run, tries, from, found }: { run: BirthdayRun; tries: number; from: number; found: boolean }) {
  const colBits = Math.ceil(run.bits / 2);
  const cols = 2 ** colBits;
  const rows = 2 ** (run.bits - colBits);
  const cell = SPACE_W / cols;
  const height = rows * cell;
  // Tiny squares are drawn at least 5 units wide, so they stay visible.
  const dot = cell >= 8 ? cell * 0.8 : Math.max(cell, 5);
  const place = (value: number) => {
    const x = (value % cols) * cell + cell / 2 - dot / 2;
    const y = Math.floor(value / cols) * cell + cell / 2 - dot / 2;
    return [x, y];
  };
  const squares = (start: number, end: number) => {
    let d = '';
    for (let i = start; i < end; i++) {
      const [x, y] = place(run.tries[i].value);
      d += `M${x.toFixed(2)} ${y.toFixed(2)}h${dot.toFixed(2)}v${dot.toFixed(2)}h${(-dot).toFixed(2)}z`;
    }
    return d;
  };
  const old = squares(0, Math.min(from, tries));
  const fresh = found ? '' : squares(from, tries);
  const [hx, hy] = place(run.tries[run.second].value);
  const ring = Math.max(dot + 10, 18);

  return (
    <svg
      viewBox={`-12 -12 ${SPACE_W + 24} ${height + 24}`}
      className="block w-full"
      style={{ maxWidth: 720 }}
      role="img"
      aria-label={`A grid of all ${run.space} possible ${run.bits}-bit values, with ${tries} tries filled in${found ? ' and the collision marked' : ''}.`}
    >
      <rect x={0} y={0} width={SPACE_W} height={height} fill="var(--sunken)" stroke="var(--line-strong)" strokeWidth={1} />
      {cell >= 8 &&
        Array.from({ length: cols - 1 }, (_, i) => (
          <line key={`c${i}`} x1={(i + 1) * cell} y1={0} x2={(i + 1) * cell} y2={height} stroke="var(--line)" strokeWidth={0.5} />
        ))}
      {cell >= 8 &&
        Array.from({ length: rows - 1 }, (_, i) => (
          <line key={`r${i}`} x1={0} y1={(i + 1) * cell} x2={SPACE_W} y2={(i + 1) * cell} stroke="var(--line)" strokeWidth={0.5} />
        ))}
      <path d={old} fill="var(--cipher)" />
      <path d={fresh} fill="var(--compare)" />
      {found && (
        <g>
          <rect x={hx} y={hy} width={dot} height={dot} fill="var(--danger)" />
          <rect
            x={hx + dot / 2 - ring / 2}
            y={hy + dot / 2 - ring / 2}
            width={ring}
            height={ring}
            fill="none"
            stroke="var(--danger)"
            strokeWidth={3}
          />
        </g>
      )}
    </svg>
  );
}

const CW = 600;
const CH = 250;
const LEFT = 52;
const BOTTOM = 40;

/** The chance of a match against the number of tries, with the 50% point and the tries so far marked. */
function ChanceCurve({ run, tries, found }: { run: BirthdayRun; tries: number; found: boolean }) {
  const maxK = Math.max(Math.ceil(3 * Math.sqrt(run.space)), Math.ceil((run.tries.length + 1) * 1.1));
  const points = useMemo(() => {
    const list: [number, number][] = [];
    let logNone = 0;
    let k = 1;
    const stride = Math.max(1, Math.floor(maxK / 120));
    for (; k <= maxK; k++) {
      if (k % stride === 0 || k === 1) list.push([k, 1 - Math.exp(logNone)]);
      logNone += Math.log1p(-Math.min(k / run.space, 1));
    }
    return list;
  }, [maxK, run.space]);
  const x = (k: number) => LEFT + (k / maxK) * (CW - LEFT - 12);
  const y = (p: number) => 12 + (1 - p) * (CH - BOTTOM - 12);
  const line = points.map(([k, p], i) => `${i === 0 ? 'M' : 'L'}${x(k).toFixed(1)} ${y(p).toFixed(1)}`).join('');
  const half = run.halfway;
  const total = run.tries.length;

  return (
    <svg
      viewBox={`0 0 ${CW} ${CH}`}
      className="block w-full"
      style={{ minWidth: 480 }}
      role="img"
      aria-label={`Chance of a match rises from 0 to 1. It passes 50% at ${half} tries. ${tries} tries made so far.`}
    >
      {/* Axes and the 50% guide lines. */}
      <line x1={LEFT} y1={y(0)} x2={CW - 12} y2={y(0)} stroke="var(--line-strong)" strokeWidth={1.5} />
      <line x1={LEFT} y1={y(0)} x2={LEFT} y2={y(1)} stroke="var(--line-strong)" strokeWidth={1.5} />
      <line x1={LEFT} y1={y(0.5)} x2={x(half)} y2={y(0.5)} stroke="var(--line-strong)" strokeDasharray="5 4" />
      <line x1={x(half)} y1={y(0.5)} x2={x(half)} y2={y(0)} stroke="var(--line-strong)" strokeDasharray="5 4" />
      {[0, 0.5, 1].map((p) => (
        <text key={p} x={LEFT - 8} y={y(p)} textAnchor="end" dominantBaseline="central" fontSize={15} fontFamily="var(--font-mono)" className="fill-muted">
          {p * 100}%
        </text>
      ))}
      <text x={LEFT} y={CH - 12} fontSize={15} fontFamily="var(--font-mono)" className="fill-muted">
        0
      </text>
      <text x={x(half)} y={CH - 12} textAnchor="middle" fontSize={15} fontFamily="var(--font-mono)" className="fill-ink-2">
        {half}
      </text>
      <text x={CW - 12} y={CH - 12} textAnchor="end" fontSize={15} fontFamily="var(--font-mono)" className="fill-muted">
        {maxK} tries
      </text>

      <path d={line} fill="none" stroke="var(--plain)" strokeWidth={3} strokeLinejoin="round" />

      {tries > 0 && (
        <line
          x1={x(tries)}
          y1={y(0)}
          x2={x(tries)}
          y2={y(1)}
          stroke={found ? 'var(--danger)' : 'var(--compare)'}
          strokeWidth={2.5}
          style={{ transition: 'stroke 0.2s' }}
        />
      )}
      {found && <rect x={x(total) - 6} y={y(collisionChance(total, run.space)) - 6} width={12} height={12} fill="var(--danger)" />}
    </svg>
  );
}

/** The last few tries as rows: number, message and value. */
function LatestTries({ run, tries, from, found }: { run: BirthdayRun; tries: number; from: number; found: boolean }) {
  // The box keeps the height of the fullest list (six tries and the earlier half of the pair), so nothing below it jumps while playing.
  if (tries === 0)
    return (
      <div className="min-h-[16.5rem]">
        <p className="m-0 text-sm text-ink-2">No messages hashed yet.</p>
      </div>
    );
  const shown = Array.from({ length: Math.min(6, tries) }, (_, i) => tries - 1 - i);
  // At the collision, the earlier message of the pair is shown too, wherever it is.
  if (found && !shown.includes(run.first)) shown.push(run.first);
  return (
    <ol className="m-0 flex min-h-[16.5rem] list-none flex-col gap-1 p-0">
      {shown.map((index, row) => {
        const t = run.tries[index];
        const pair = found && (index === run.first || index === run.second);
        const fresh = !found && index >= from;
        return (
          <li key={index} className="flex flex-col">
            {found && row === shown.length - 1 && index === run.first && shown.length > 6 && (
              <span className="py-0.5 pl-2 text-sm text-muted">earlier</span>
            )}
            <span
              className={cx(
                'flex flex-wrap items-center gap-x-3 rounded-md border px-2 py-1 font-mono text-sm text-ink transition-colors duration-200',
                pair ? 'border-danger bg-danger-soft' : fresh ? 'border-compare bg-raised' : 'border-line bg-surface',
              )}
            >
              <span className="w-14 text-ink-2">#{index + 1}</span>
              <span className="flex-1">{t.message}</span>
              <span className="font-semibold">{valueHex(t.value, run.bits)}</span>
              {pair && <Tag>same value</Tag>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The two colliding messages with their full SHA-256 hashes; the shared first bits are marked. */
function FullHashes({ run }: { run: BirthdayRun }) {
  // Hex digits that lie wholly inside the first n bits.
  const shared = Math.floor(run.bits / 4);
  return (
    <div className="scroll-thin flex flex-col gap-2 overflow-x-auto">
      {[run.first, run.second].map((index, i) => (
        <div key={index} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="w-28 font-mono text-sm text-ink-2">{run.tries[index].message}</span>
          <span className="font-mono text-sm break-all text-ink">
            <span className="rounded-sm bg-danger px-0.5 text-on-signal">{(i === 0 ? run.fullFirst : run.fullSecond).slice(0, shared)}</span>
            {(i === 0 ? run.fullFirst : run.fullSecond).slice(shared)}
          </span>
        </div>
      ))}
      {run.bits % 4 !== 0 && (
        <p className="m-0 text-sm text-muted">
          {run.bits} bits is not a whole number of hex digits: the next digit shares its top {run.bits % 4} bits too.
        </p>
      )}
    </div>
  );
}

/** Tries needed to match one given hash and to find any collision, for some real hash sizes. */
function StrengthTable() {
  const rows = [
    { name: '12-bit toy (this page)', bits: 12 },
    { name: '24-bit toy (this page)', bits: 24 },
    { name: 'MD5', bits: 128 },
    { name: 'SHA-1', bits: 160 },
    { name: 'SHA-256', bits: 256 },
  ];
  return (
    <div className="scroll-thin overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-line-strong text-left text-ink-2">
            <th className="py-2 pr-4 font-semibold">Hash</th>
            <th className="py-2 pr-4 font-semibold">Match one given hash</th>
            <th className="py-2 font-semibold">Find any collision</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className="border-b border-line">
              <td className="py-2 pr-4 text-ink">{row.name}</td>
              <td className="py-2 pr-4 font-mono text-ink-2">
                2^{row.bits}
                {row.bits <= 24 ? ` = ${(2 ** row.bits).toLocaleString('en-GB')}` : ''}
              </td>
              <td className="py-2 font-mono text-ink">
                2^{row.bits / 2}
                {row.bits <= 24 ? `, half of all runs by ${halfwayTries(2 ** row.bits).toLocaleString('en-GB')}` : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 mb-0 max-w-[72ch] text-sm text-muted">
        MD5 and SHA-1 are broken even faster than this, by flaws in their design: a SHA-1 collision was made public in 2017.
      </p>
    </div>
  );
}
