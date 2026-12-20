// Breaking Vigenère: the ciphertext as a grid of letters that turns into
// plaintext column by column, with the evidence for each stage beside it:
// the repeats and their factors, the index of coincidence for each key
// length, and the frequency match that gives each key letter.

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
  Field,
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
import { ENGLISH_FREQUENCY } from '../../attacks/attacks';
import { letter, lettersOnly } from '../../ciphers/util';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Box, Examples, Prose } from './parts';
import { SAMPLE_CIPHER_HISTORY, SAMPLE_FERRY, SAMPLE_SHORT } from './samples';
import { attackTrace } from './trace';
import {
  ATTACK_MAX_LETTERS,
  ATTACK_MIN_LETTERS,
  ATTACK_PSEUDOCODE,
  IC_ENGLISH,
  IC_RANDOM,
  breakVigenere,
  vigenereEncrypt,
  type AttackStep,
  type AttackTrace,
} from './vigenereAttack';
import { attackSources } from './vigenereAttackCode';

/** Ciphertext is usually written in groups of five letters. */
const groups = (text: string) => (text.match(/.{1,5}/g) ?? []).join(' ');

const PRESETS: { label: string; text: string }[] = [
  { label: 'A 5-letter key', text: groups(vigenereEncrypt(SAMPLE_CIPHER_HISTORY, 'LEMON')) },
  { label: 'A 6-letter key', text: groups(vigenereEncrypt(SAMPLE_FERRY, 'WALRUS')) },
  { label: 'A 12-letter key', text: groups(vigenereEncrypt(SAMPLE_FERRY, 'NOVEMBERRAIN')) },
  { label: 'One key letter: a Caesar cipher', text: groups(vigenereEncrypt(SAMPLE_CIPHER_HISTORY, 'K')) },
  { label: 'Too short to break', text: groups(vigenereEncrypt(SAMPLE_SHORT, 'HARBOUR')) },
];

/** What the board shows before the first step. */
const START: Pick<AttackStep, 'repeatsShown' | 'votesShown' | 'icShown' | 'lengthKnown' | 'columnsSolved'> = {
  repeatsShown: 0,
  votesShown: false,
  icShown: 0,
  lengthKnown: false,
  columnsSolved: 0,
};
type Board = typeof START;

const STAGES = ['Repeated sequences', 'Index of coincidence', 'Frequencies, column by column'];

function stageOf(step?: AttackStep): number {
  if (!step) return -1;
  if (step.kind === 'repeat' || step.kind === 'no-repeats' || step.kind === 'votes') return 0;
  if (step.kind === 'ic' || step.kind === 'length') return 1;
  return 2;
}

/* ---------- the three stages, as a strip ---------- */

function StageStrip({ stage }: { stage: number }) {
  return (
    <ol className="relative isolate m-0 grid list-none gap-2 p-0 sm:grid-cols-3" aria-label="The three stages of the attack">
      {/* Marks the stage the attack is in now. It carries the yellow border and tint, so that stage's own border is clear. */}
      <GlideBand as="li" watch={stage} className="rounded-lg border border-compare bg-compare/15" />
      {STAGES.map((name, i) => (
        <li
          key={name}
          aria-current={i === stage ? 'step' : undefined}
          data-now={i === stage ? '' : undefined}
          className={cx(
            'flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors duration-200',
            i === stage ? 'border-transparent text-ink' : i < stage ? 'border-done text-ink-2' : 'border-line text-muted',
          )}
        >
          <span
            className={cx(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-sm font-bold',
              i === stage ? 'bg-compare text-on-signal' : i < stage ? 'bg-done text-on-signal' : 'bg-raised text-ink-2',
            )}
          >
            {i + 1}
          </span>
          <span className="min-w-0">
            {name}
            {i < stage && <span className="sr-only"> (done)</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

/* ---------- the ciphertext grid ---------- */

const PER_ROW = 24;
/** Each row of letters is h-6 (24px) tall with a 2px gap: used to reserve the grid's height. */
const ROW_PX = 26;

function TextGrid({ trace, step, board }: { trace: AttackTrace; step?: AttackStep; board: Board }) {
  const { text, length } = trace;
  const known = board.lengthKnown;
  // Once the key length is known, each row holds a whole number of key lengths, so the columns line up.
  const perRowKnown = Math.floor(PER_ROW / length) * length;
  const perRow = known ? perRowKnown : PER_ROW;
  // The rows get shorter once the length is known. Reserve the taller of the two layouts so nothing below jumps.
  const mostRows = Math.max(Math.ceil(text.length / PER_ROW), Math.ceil(text.length / perRowKnown));
  const repeat = step?.kind === 'repeat' && step.repeat !== undefined ? trace.shown[step.repeat] : undefined;
  const icAt = step?.kind === 'ic' && step.at !== undefined && step.at > 1 ? step.at : 0;
  const column = step?.kind === 'column' && step.at !== undefined ? step.at : -1;
  const solved = board.columnsSolved;
  const inRepeat = (i: number) =>
    repeat !== undefined &&
    ((i >= repeat.first && i < repeat.first + repeat.sequence.length) || (i >= repeat.second && i < repeat.second + repeat.sequence.length));

  const rows: number[] = [];
  for (let start = 0; start < text.length; start += perRow) rows.push(start);

  const label = repeat
    ? `The ciphertext, with ${repeat.sequence} marked at letters ${repeat.first + 1} and ${repeat.second + 1}`
    : column >= 0
      ? `The ciphertext written in rows of ${perRow}, with column ${column + 1} of ${length} marked`
      : `The ciphertext, ${text.length} letters, with ${solved} of ${known ? length : '?'} columns decrypted`;

  const caption =
    icAt > 0
      ? `Marked: column 1 of ${icAt}, the letters 1, ${1 + icAt}, ${1 + 2 * icAt} and so on.`
      : column >= 0 && length === 1
        ? 'Marked: every letter. A key of one letter makes a single column, so this is a Caesar cipher.'
        : column >= 0
        ? `Marked: column ${column + 1}, the letters ${column + 1}, ${column + 1 + length}, ${column + 1 + 2 * length} and so on. Each row holds ${perRow / length} turns of the key, so the column runs straight down.`
        : known && length === 1
          ? 'A key of one letter: every letter was shifted by the same amount, as in a Caesar cipher.'
          : known
            ? `Rows of ${perRow} letters: ${perRow / length === 1 ? 'one turn' : `${perRow / length} turns`} of the ${length}-letter key, so each column of the key runs straight down.`
            : `The ciphertext in rows of ${perRow} letters.`;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-3" role="img" aria-label={`${label}. ${caption}`}>
        <div className="flex w-max flex-col gap-0.5" style={{ minHeight: mostRows * ROW_PX - 2 }}>
          {rows.map((start) => (
            <div key={start} className="flex items-center gap-0.5">
              <span className="w-9 shrink-0 pr-1.5 text-right font-mono text-xs text-muted tabular-nums">{start + 1}</span>
              {text
                .slice(start, start + perRow)
                .split('')
                .map((ch, k) => {
                  const i = start + k;
                  const col = known ? i % length : -1;
                  const isSolved = known && col < solved;
                  const now = inRepeat(i) || (column >= 0 && col === column);
                  const marked = icAt > 0 && i % icAt === 0;
                  return (
                    <span
                      key={k}
                      className={cx(
                        'flex h-6 w-5 shrink-0 items-center justify-center rounded-sm font-mono text-sm font-semibold transition-colors duration-200',
                        now
                          ? 'bg-compare text-on-signal'
                          : marked
                            ? 'bg-compare/30 text-ink'
                            : isSolved
                              ? 'bg-plain-soft text-ink'
                              : 'bg-cipher-soft text-ink-2',
                      )}
                    >
                      {isSolved && !now ? trace.plaintext[i] : ch}
                    </span>
                  );
                })}
            </div>
          ))}
        </div>
      </div>
      {/* Room for two lines, so the note underneath stays put as the caption changes. */}
      <p className="m-0 min-h-10 max-w-[72ch] text-sm text-muted">{caption}</p>
    </div>
  );
}

/* ---------- stage 1: repeats and their factors ---------- */

function RepeatsPanel({ trace, step, board }: { trace: AttackTrace; step?: AttackStep; board: Board }) {
  const lengths = Array.from({ length: trace.maxKey - 1 }, (_, i) => i + 2);
  const current = step?.kind === 'repeat' ? step.repeat : undefined;
  const topVotes = Math.max(1, ...trace.votes);
  const columns = { gridTemplateColumns: `minmax(7rem, auto) 6.5rem 4.5rem repeat(${lengths.length}, 2rem)` };

  return (
    <Panel title="Stage 1: repeated sequences" hint="Kasiski examination">
      {trace.shown.length === 0 ? (
        <p className="m-0 text-sm text-muted">No sequence of three or more letters appears twice in this text.</p>
      ) : (
        <div className="scroll-thin overflow-x-auto">
          <div className="relative isolate grid w-max items-center gap-x-1 gap-y-1" style={columns} role="table" aria-label="Each repeat, the distance between its copies, and the key lengths that divide it">
            {/* Marks the repeat being looked at now. */}
            <GlideBand watch={`${current}:${trace.shown.length}`} className="rounded-sm bg-compare/30" />
            <div role="row" className="contents">
              <span role="columnheader" className="text-sm text-muted">
                Repeat
              </span>
              <span role="columnheader" className="text-sm text-muted">
                At letters
              </span>
              <span role="columnheader" className="text-sm text-muted">
                Distance
              </span>
              {lengths.map((size) => (
                <span key={size} role="columnheader" className="text-center font-mono text-sm text-muted">
                  {size}
                </span>
              ))}
            </div>
            {/* Every row is drawn from the start, empty until its step, so the panel keeps its height. */}
            {trace.shown.map((repeat, r) => {
              const found = r < board.repeatsShown;
              return (
                <div key={`${repeat.first}-${repeat.second}`} role="row" className="contents">
                  <span role="cell" data-now={r === current ? '' : undefined} className="h-6 truncate rounded-sm px-1 font-mono text-sm leading-6 font-semibold text-ink">
                    {found ? repeat.sequence : ''}
                  </span>
                  <span role="cell" className="font-mono text-sm text-ink-2 tabular-nums">
                    {found ? `${repeat.first + 1}, ${repeat.second + 1}` : ''}
                  </span>
                  <span role="cell" className="font-mono text-sm text-ink tabular-nums">
                    {found ? repeat.distance : ''}
                  </span>
                  {lengths.map((size) => {
                    const divides = found && repeat.distance % size === 0;
                    return (
                      <span
                        key={size}
                        role="cell"
                        aria-label={found ? (divides ? `${size} divides ${repeat.distance}` : `${size} does not divide ${repeat.distance}`) : undefined}
                        className={cx(
                          'flex h-6 items-center justify-center rounded-sm border font-mono text-xs transition-colors duration-200',
                          divides ? (r === current ? 'border-compare bg-compare text-on-signal' : 'border-violet bg-violet-soft text-ink') : 'border-line text-muted',
                        )}
                      >
                        {divides ? size : ''}
                      </span>
                    );
                  })}
                </div>
              );
            })}
            <div role="row" className="contents">
              <span role="cell" className="col-span-3 self-end pb-1 text-sm text-ink-2">
                {board.votesShown ? `How many of all ${trace.repeats.length} distances each length divides` : 'The count for each length comes after the repeats.'}
              </span>
              {lengths.map((size) => {
                const picked = trace.kasiski === size;
                return (
                  <span key={size} role="cell" className="flex h-20 flex-col items-center justify-end gap-0.5 pt-2">
                    {board.votesShown && (
                      <>
                        <span className="font-mono text-xs text-ink-2 tabular-nums">{trace.votes[size]}</span>
                        <span
                          className={cx('w-5 rounded-t-sm transition-colors duration-200', picked ? 'bg-done' : 'bg-bar')}
                          style={{ height: `${(trace.votes[size] / topVotes) * 44}px` }}
                        />
                      </>
                    )}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ---------- stage 2: index of coincidence for each length ---------- */

/** The two charts sit side by side when there is room. Below this width they scroll rather than shrink their text. */
const CHART_MIN_WIDTH = 400;
const IC_W = 540;
const IC_H = 270;
const PLOT = { left: 60, right: IC_W - 12, top: 24, bottom: IC_H - 36 };

function IcChart({ trace, step, board }: { trace: AttackTrace; step?: AttackStep; board: Board }) {
  const { maxKey, ic, length, cutoff } = trace;
  const yMax = Math.max(0.085, trace.best * 1.1);
  const yOf = (value: number) => PLOT.bottom - (value / yMax) * (PLOT.bottom - PLOT.top);
  const slot = (PLOT.right - PLOT.left) / maxKey;
  const xOf = (size: number) => PLOT.left + (size - 0.5) * slot;
  const barWidth = Math.min(30, slot * 0.62);
  const current = step?.kind === 'ic' ? step.at : undefined;
  const lines = [
    { value: IC_ENGLISH, label: 'English', stroke: 'var(--plain)' },
    { value: IC_RANDOM, label: 'Random letters', stroke: 'var(--muted)' },
  ];

  return (
    <Panel title="Stage 2: index of coincidence" hint="average over the columns">
      <div className="scroll-thin overflow-x-auto">
        <svg
          viewBox={`0 0 ${IC_W} ${IC_H}`}
          className="w-full"
          style={{ minWidth: CHART_MIN_WIDTH }}
          role="img"
          aria-label={`The average index of coincidence for key lengths 1 to ${maxKey}. ${board.icShown} of ${maxKey} measured.${board.lengthKnown ? ` Length ${length} is chosen.` : ''}`}
        >
          <line x1={PLOT.left} y1={PLOT.bottom} x2={PLOT.right} y2={PLOT.bottom} stroke="var(--line-strong)" />
          {lines.map((line) => (
            <g key={line.label}>
              <line x1={PLOT.left} y1={yOf(line.value)} x2={PLOT.right} y2={yOf(line.value)} stroke={line.stroke} strokeDasharray="6 5" strokeWidth={1.5} />
              <text x={PLOT.left - 6} y={yOf(line.value)} textAnchor="end" dominantBaseline="central" fontSize={15} fill="var(--ink-2)" fontFamily="var(--font-mono)">
                {line.value.toFixed(3)}
              </text>
            </g>
          ))}
          {board.lengthKnown && <line x1={PLOT.left} y1={yOf(cutoff)} x2={PLOT.right} y2={yOf(cutoff)} stroke="var(--done)" strokeWidth={1.5} />}
          {Array.from({ length: maxKey }, (_, i) => i + 1).map((size) => {
            const shown = size <= board.icShown;
            const now = size === current;
            const chosen = board.lengthKnown && size === length;
            const fill = now ? 'var(--compare)' : chosen ? 'var(--done)' : 'var(--bar)';
            return (
              <g key={size}>
                {shown && (
                  <rect
                    x={xOf(size) - barWidth / 2}
                    y={yOf(ic[size])}
                    width={barWidth}
                    height={PLOT.bottom - yOf(ic[size])}
                    rx={2}
                    fill={fill}
                    style={{ transition: 'fill 0.2s' }}
                  />
                )}
                {shown && (now || chosen) && (
                  <text x={xOf(size)} y={yOf(ic[size]) - 6} textAnchor="middle" fontSize={15} fontWeight={700} fill="var(--ink)" fontFamily="var(--font-mono)">
                    {ic[size].toFixed(3)}
                  </text>
                )}
                <text x={xOf(size)} y={PLOT.bottom + 19} textAnchor="middle" fontSize={15} fill={now || chosen ? 'var(--ink)' : 'var(--muted)'} fontWeight={now || chosen ? 700 : 400} fontFamily="var(--font-mono)">
                  {size}
                </text>
              </g>
            );
          })}
          <text x={(PLOT.left + PLOT.right) / 2} y={IC_H - 2} textAnchor="middle" fontSize={15} fill="var(--muted)">
            Key length tried
          </text>
        </svg>
      </div>
      <div className="mt-2">
        <Legend>
          <Swatch className="bg-plain">English, dashed: 0.067</Swatch>
          <Swatch className="bg-muted">Random letters, dashed: 0.038</Swatch>
          <Swatch className="bg-done">90% of the best{board.lengthKnown ? `: ${cutoff.toFixed(3)}` : ''}</Swatch>
        </Legend>
      </div>
    </Panel>
  );
}

/* ---------- stage 3: the frequency match for one column ---------- */

const COL_W = 540;
const ROW_H = 74;
const LEFT = 112;
const COL_H = 3 * (ROW_H + 30) + 6;

function ColumnChart({ trace, step, board }: { trace: AttackTrace; step?: AttackStep; board: Board }) {
  const index = step?.kind === 'column' && step.at !== undefined ? step.at : board.columnsSolved > 0 ? board.columnsSolved - 1 : -1;
  const col = index >= 0 ? trace.columns[index] : undefined;
  const slot = (COL_W - LEFT - 8) / 26;
  const xOf = (i: number) => LEFT + (i + 0.5) * slot;
  const width = slot * 0.66;

  const keyRow = (
    <div className="mb-3 flex min-h-7 flex-wrap items-center gap-1.5">
      <span className="mr-1 text-sm text-ink-2">Key</span>
      {Array.from({ length: board.lengthKnown ? trace.length : 0 }, (_, i) => (
        <Box key={i} role="key" filled size="sm" lit={i === index && step?.kind === 'column'}>
          {i < board.columnsSolved ? letter(trace.columns[i].shift).toUpperCase() : undefined}
        </Box>
      ))}
      {!board.lengthKnown && <span className="text-sm text-muted">length not known yet</span>}
    </div>
  );

  // The column's letter counts after undoing the chosen shift: what its plaintext letters would be.
  const shifted = col ? Array.from({ length: 26 }, (_, p) => (col.counts[(p + col.shift) % 26] / col.letters.length) * 100) : undefined;
  const top = Math.max(13, ...(shifted ?? []));
  // English is known before the attack starts. The two column rows stay empty until a column is solved.
  const rows: { name: string[]; values?: number[]; max: number; fill: (i: number) => string; labels: (i: number) => string }[] = [
    { name: ['English'], values: ENGLISH_FREQUENCY, max: top, fill: () => 'var(--plain)', labels: (i) => letter(i) },
    { name: [col ? `Column ${index + 1}` : 'A column', 'shifted back'], values: shifted, max: top, fill: () => 'var(--cipher)', labels: (i) => letter(i) },
    {
      name: ['Distance for', 'each key letter'],
      values: col?.chi,
      max: col ? Math.max(...col.chi) : 1,
      fill: (i) => (i === col?.shift ? 'var(--done)' : 'var(--bar)'),
      labels: (i) => letter(i).toUpperCase(),
    },
  ];

  return (
    <Panel title="Stage 3: one column at a time" hint="frequency attack">
      {keyRow}
      <div className="scroll-thin overflow-x-auto">
        <svg
          viewBox={`0 0 ${COL_W} ${COL_H}`}
          className="w-full"
          style={{ minWidth: CHART_MIN_WIDTH }}
          role="img"
          aria-label={
            col
              ? `Column ${index + 1}: its letter counts, shifted back by ${col.shift}, line up with English. Key letter ${letter(col.shift).toUpperCase()} has the smallest distance.`
              : 'The letter counts of English. The rows for a column fill in once the key length is known.'
          }
        >
          {rows.map((row, r) => {
            const base = r * (ROW_H + 30) + ROW_H + 4;
            const picked = (i: number) => r === 2 && col !== undefined && i === col.shift;
            return (
              <g key={r}>
                <text x={0} y={base - ROW_H + 12} fontSize={15} fill="var(--ink-2)">
                  {row.name.map((part, k) => (
                    <tspan key={part} x={0} dy={k === 0 ? 0 : 18}>
                      {part}
                    </tspan>
                  ))}
                </text>
                <line x1={LEFT} y1={base} x2={COL_W - 8} y2={base} stroke="var(--line-strong)" />
                {row.values ? (
                  row.values.map((value, i) => {
                    const h = (value / row.max) * ROW_H;
                    return (
                      <rect key={i} x={xOf(i) - width / 2} y={base - h} width={width} height={h} rx={1.5} fill={row.fill(i)} style={{ transition: 'fill 0.2s' }} />
                    );
                  })
                ) : (
                  <text x={(LEFT + COL_W - 8) / 2} y={base - ROW_H / 2} textAnchor="middle" dominantBaseline="central" fontSize={15} fill="var(--muted)">
                    Drawn once a column is solved
                  </text>
                )}
                {Array.from({ length: 26 }, (_, i) => (
                  <text
                    key={i}
                    x={xOf(i)}
                    y={base + 17}
                    textAnchor="middle"
                    fontSize={15}
                    fontFamily="var(--font-mono)"
                    fill={picked(i) ? 'var(--ink)' : 'var(--muted)'}
                    fontWeight={picked(i) ? 700 : 400}
                  >
                    {row.labels(i)}
                  </text>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="m-0 mt-1 min-h-10 text-sm text-muted">
        {col
          ? `Shorter is better in the last row. Shifting back by ${letter(col.shift).toUpperCase()} = ${col.shift} makes the column's counts line up with English.`
          : 'For each of the 26 possible key letters, the last row will show how far the shifted column is from English. Shorter is better.'}
      </p>
    </Panel>
  );
}

/* ---------- the page ---------- */

export function VigenereAttackPage() {
  const [ciphertext, setCiphertext] = useState(PRESETS[0].text);
  const [plain, setPlain] = useState('');
  const [keyword, setKeyword] = useState('');
  const [makeError, setMakeError] = useState<string>();

  const result = useMemo(() => breakVigenere(ciphertext), [ciphertext]);
  const trace = result.trace;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const board: Board = current ?? START;
  // The same steps as the player, written out as text.
  const log = useMemo(() => (trace ? attackTrace('vigenere-attack', trace) : undefined), [trace]);
  const letterCount = lettersOnly(ciphertext).length;

  const make = () => {
    if (lettersOnly(plain).length === 0) return setMakeError('Type some English to encrypt first.');
    if (lettersOnly(keyword).length === 0) return setMakeError('Type a keyword with at least one letter.');
    setMakeError(undefined);
    setCiphertext(groups(vigenereEncrypt(plain, keyword)));
  };

  const keySoFar = trace && board.lengthKnown ? trace.columns.map((col, i) => (i < board.columnsSolved ? letter(col.shift).toUpperCase() : '_')).join('') : '?';

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Breaking ciphers']}
        title="Breaking Vigenère"
        summary="For three hundred years the Vigenère cipher was called unbreakable. Its weakness is that the keyword repeats: find the key length, and the ciphertext falls apart into Caesar ciphers that letter counting solves."
        simplified="The attack tries key lengths up to 12 only and reads at most 600 letters, and it assumes the message is ordinary English. A longer key, a short text or a message that is not English can make it fail."
        stats={[
          { label: 'Attack', value: 'Ciphertext only' },
          { label: 'Kasiski test', value: '1863' },
          { label: 'Index of coincidence', value: '1922' },
          { label: 'Needs', value: 'A few hundred letters' },
        ]}
      />

      <Card title="Ciphertext to break">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Field
            label="Ciphertext"
            tone="cipher"
            help={`${letterCount} letters. Paste ${ATTACK_MIN_LETTERS} to ${ATTACK_MAX_LETTERS} letters of Vigenère ciphertext of English. Spaces and punctuation are ignored.`}
          >
            <textarea
              value={ciphertext}
              onChange={(event) => setCiphertext(event.target.value)}
              rows={6}
              maxLength={4000}
              spellCheck={false}
              autoComplete="off"
              className="block w-full rounded-lg border border-line-strong bg-sunken p-3 font-mono text-sm leading-relaxed text-ink placeholder:text-muted"
            />
          </Field>
          <div className="flex min-w-0 flex-col gap-3">
            <span className="text-sm font-medium text-ink">Or make your own</span>
            <Field label="English text" tone="plain">
              <textarea
                value={plain}
                onChange={(event) => setPlain(event.target.value)}
                rows={3}
                maxLength={4000}
                spellCheck={false}
                autoComplete="off"
                placeholder="A paragraph or two of ordinary English"
                className="block w-full rounded-lg border border-line-strong bg-sunken p-3 font-mono text-sm text-ink placeholder:text-muted"
              />
            </Field>
            <div className="flex flex-wrap items-end gap-3">
              <TextField label="Keyword" tone="key" value={keyword} onChange={setKeyword} placeholder="for example CASTLE" className="min-w-0 flex-1 basis-40" />
              <Button onClick={make}>Encrypt and use as ciphertext</Button>
            </div>
            {makeError && <ErrorNote>{makeError}</ErrorNote>}
          </div>
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        {trace?.truncated && (
          <p className="m-0 mt-3 text-sm text-muted">Only the first {ATTACK_MAX_LETTERS} letters are used, so the picture stays readable.</p>
        )}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton key={preset.label} onClick={() => setCiphertext(preset.text)}>
              {preset.label}
            </PresetButton>
          ))}
        </Examples>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-cipher">Ciphertext</Swatch>
            <Swatch className="bg-plain">Decrypted</Swatch>
            <Swatch className="bg-compare">Looking at now</Swatch>
            <Swatch className="bg-violet">Length that divides</Swatch>
            <Swatch className="bg-done">Chosen</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Breaking Vigenère, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout code={<CodePanel sources={attackSources} pseudocode={ATTACK_PSEUDOCODE} line={current ? current.line : -1} />}>
              <StageStrip stage={stageOf(current)} />
              <TextGrid trace={trace} step={current} board={board} />
              <StepNote error={current?.error}>
                {current
                  ? current.note
                  : 'Press play, or step forward. The attack never sees the key. It looks for repeats, measures how lumpy the letter counts are for each possible key length, then solves each column like a Caesar cipher.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <RepeatsPanel trace={trace} step={current} board={board} />
              {/* Side by side once the picture column is wide enough, so both charts are in view with the note. */}
              <div className="@container min-w-0">
                <div className="grid gap-4 @4xl:grid-cols-2">
                  <IcChart trace={trace} step={current} board={board} />
                  <ColumnChart trace={trace} step={current} board={board} />
                </div>
              </div>
              <CounterRow>
                <Counter label="Letters" value={trace.text.length} />
                <Counter label="Repeats found" value={board.votesShown ? trace.repeats.length : '?'} />
                <Counter label="Key length" value={board.lengthKnown ? trace.length : '?'} />
                <Counter label="Key so far" value={keySoFar} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Paste a longer ciphertext above to see the attack.</p>
        )}
      </Card>

      <Card title="Why it works, and what stops it" bodyClassName="grid gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h3 className="m-0 text-base font-semibold text-ink">The key repeats</h3>
          <Prose>
            Every letter in one column was shifted by the same key letter, so each column is a Caesar cipher with the
            letter counts of English, only slid along. The repeats and the index of coincidence both measure the same
            thing: how often the key comes round again.
          </Prose>
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="m-0 text-base font-semibold text-ink">What stops it</h3>
          <Prose>
            A longer key leaves fewer letters in each column, and the counts get too noisy to read: try the short text
            above. A key of random letters as long as the message, used only once, leaves one letter per column and
            nothing to count. That is the one-time pad, and no amount of ciphertext breaks it.
          </Prose>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'Look for groups of three or more letters that appear twice. When the same word meets the same part of the key, it makes the same ciphertext, so the distance between the copies is a multiple of the key length.',
          'Count which lengths divide those distances. This is the Kasiski examination. It points to a length, but small numbers such as 2 and 3 divide many distances by chance.',
          "For each possible length, cut the text into that many columns and measure each column's index of coincidence: the chance that two letters picked from it are the same. English scores about 0.067 and random letters 0.038.",
          'The right length gives columns as lumpy as English, and so do its multiples. Take the shortest length that comes close to the best score.',
          'Each column is now a Caesar cipher. Try all 26 shifts and keep the one whose letter counts are closest to English: that shift is one letter of the key.',
          'Put the key letters together and decrypt. If the result reads as English, the attack has worked.',
        ]}
      />
    </>
  );
}
