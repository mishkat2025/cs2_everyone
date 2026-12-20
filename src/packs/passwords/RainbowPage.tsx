// The page for "Rainbow tables": eight chains of PINs and hashes being built,
// thinned down to their two ends, and then one stolen hash being looked up by
// walking from each column to the end of a chain.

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
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { OnOff, Presets } from './parts';
import {
  COLUMNS,
  LENGTH,
  PSEUDOCODE,
  SALT,
  SPACE,
  STARTS,
  hashText,
  pinText,
  runRainbow,
  tradeOff,
  type RainbowStep,
  type RainbowTrace,
} from './rainbow';
import { rainbowCode } from './rainbowCode';
import { rainbowTrace } from './trace';
import { formatCount } from './units';

const PRESETS: { label: string; pin: string; salted: boolean }[] = [
  { label: 'In the middle of a chain: 8734', pin: '8734', salted: false },
  { label: 'At the start of a chain: 1234', pin: '1234', salted: false },
  { label: 'A false alarm: 2333', pin: '2333', salted: false },
  { label: 'Not in the table: 0000', pin: '0000', salted: false },
  { label: 'Two PINs, one short hash: 0988', pin: '0988', salted: false },
  { label: 'The same PIN, salted: 8734', pin: '8734', salted: true },
];

/* ---------- The picture ---------- */

const LABEL_W = 78;
const PIN_W = 58;
const HASH_W = 78;
const GAP = 32;
const CELL_H = 34;
const ROW = 46;
const HEADER = 32;
const NOTE_W = 128;

const cellWidth = (column: number) => (column % 2 === 0 ? PIN_W : HASH_W);
const cellX: number[] = [];
for (let c = 0, x = LABEL_W; c < COLUMNS; c++) {
  cellX.push(x);
  x += cellWidth(c) + GAP;
}
const TABLE_RIGHT = cellX[COLUMNS - 1] + PIN_W;
const WIDTH = TABLE_RIGHT + 14 + NOTE_W;
const TABLE_BOTTOM = HEADER + STARTS.length * ROW;
const LOOKUP_TOP = TABLE_BOTTOM + 26;
const WALK_TOP = LOOKUP_TOP + 50;
const HEIGHT = WALK_TOP + LENGTH * ROW;

const COLUMN_NAMES = Array.from({ length: COLUMNS }, (_, c) =>
  c === 0 ? 'start' : c === COLUMNS - 1 ? 'end' : c % 2 === 1 ? `h${(c + 1) / 2}` : `p${c / 2}`,
);

type CellLook = 'empty' | 'gone' | 'pin' | 'hash' | 'focus' | 'found' | 'wrong';

/** One box of the picture. Hashes and PINs keep their colour; the step's focus, a find or a false alarm paints over it. */
function Cell({ x, y, column, value, look, faded }: { x: number; y: number; column: number; value: string; look: CellLook; faded?: boolean }) {
  const w = cellWidth(column);
  const solid = look === 'found' || look === 'wrong';
  const stroke =
    look === 'pin'
      ? 'var(--plain)'
      : look === 'hash'
        ? 'var(--cipher)'
        : look === 'focus'
          ? 'var(--compare)'
          : look === 'found'
            ? 'var(--done)'
            : look === 'wrong'
              ? 'var(--danger)'
              : 'var(--line-strong)';
  const fill = solid ? stroke : look === 'empty' || look === 'gone' ? 'none' : stroke;
  return (
    <g opacity={faded ? 0.45 : 1} style={{ transition: 'opacity 200ms' }}>
      <rect
        x={x}
        y={y}
        width={w}
        height={CELL_H}
        rx={3}
        fill={fill}
        fillOpacity={solid ? 1 : look === 'focus' ? 0.3 : 0.16}
        stroke={stroke}
        strokeWidth={look === 'focus' ? 2.5 : 1.5}
        strokeDasharray={look === 'empty' || look === 'gone' ? '4 4' : undefined}
        style={{ transition: 'fill 200ms, stroke 200ms' }}
      />
      {value && (
        <text
          x={x + w / 2}
          y={y + CELL_H / 2 + 5.5}
          textAnchor="middle"
          fontSize={16}
          fontWeight={600}
          className="font-mono"
          fill={solid ? 'var(--on-signal)' : 'var(--ink)'}
        >
          {value}
        </text>
      )}
    </g>
  );
}

/** The arrow between two neighbouring boxes: orange for a hash, violet for a reduction. */
function Link({ column, y, dim }: { column: number; y: number; dim: boolean }) {
  const x1 = cellX[column] + cellWidth(column) + 3;
  const x2 = cellX[column + 1] - 4;
  const mid = y + CELL_H / 2;
  const colour = column % 2 === 0 ? 'var(--cipher)' : 'var(--violet)';
  return (
    <g opacity={dim ? 0.3 : 1}>
      <line x1={x1} y1={mid} x2={x2 - 5} y2={mid} stroke={colour} strokeWidth={2} strokeDasharray={dim ? '3 3' : undefined} />
      <path d={`M${x2 - 7} ${mid - 5}L${x2} ${mid}L${x2 - 7} ${mid + 5}Z`} fill={colour} />
    </g>
  );
}

/** A word at the right-hand end of a row, so that colour is never the only clue. */
function RowNote({ y, text, tone }: { y: number; text: string; tone: 'good' | 'bad' | 'now' | 'quiet' }) {
  const fill = tone === 'good' ? 'var(--done)' : tone === 'bad' ? 'var(--danger)' : tone === 'now' ? 'var(--compare)' : 'none';
  const width = Math.min(NOTE_W, 16 + text.length * 8.5);
  return (
    <g>
      <rect
        x={TABLE_RIGHT + 14}
        y={y + 6}
        width={width}
        height={CELL_H - 12}
        rx={3}
        fill={fill}
        stroke={tone === 'quiet' ? 'var(--line-strong)' : fill}
      />
      <text
        x={TABLE_RIGHT + 14 + width / 2}
        y={y + CELL_H / 2 + 4.5}
        textAnchor="middle"
        fontSize={14}
        fontWeight={600}
        className="font-mono"
        fill={tone === 'quiet' ? 'var(--ink-2)' : 'var(--on-signal)'}
      >
        {text}
      </text>
    </g>
  );
}

function tableLook(trace: RainbowTrace, step: RainbowStep | undefined, row: number, column: number): { look: CellLook; value: string } {
  const built = step ? column < step.shown[row] : false;
  if (!built) return { look: 'empty', value: '' };
  const raw = trace.chains[row][column];
  const value = column % 2 === 0 ? pinText(raw) : hashText(raw);
  const rebuilt = step?.rebuilt?.chain === row ? step.rebuilt : null;
  const kept = column === 0 || column === COLUMNS - 1;
  if (step?.forgotten && !kept && !(rebuilt && column <= rebuilt.upTo)) return { look: 'gone', value: '' };
  if (rebuilt && column === rebuilt.upTo) return { look: rebuilt.verdict === 'found' ? 'found' : 'wrong', value };
  if (rebuilt?.verdict === 'found' && column === rebuilt.upTo - 1) return { look: 'found', value };
  if (step?.focus.some(([r, c]) => r === row && c === column)) return { look: 'focus', value };
  return { look: column % 2 === 0 ? 'pin' : 'hash', value };
}

function RainbowPicture({ trace, step }: { trace: RainbowTrace; step: RainbowStep | undefined }) {
  const lookup = step?.phase === 'lookup';
  const walks = step?.walks ?? [];
  const label = step
    ? `${STARTS.length} chains of ${LENGTH} links${step.forgotten ? ', with only their first and last PIN kept' : ''}. ${
        walks.length > 0 ? `${walks.length} lookup walks so far.` : ''
      }`
    : `${STARTS.length} empty chains of ${LENGTH} links, waiting to be built.`;

  return (
    <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-3">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full min-w-[56rem]" role="img" aria-label={label}>
        {/* Column names, and the step each arrow stands for. */}
        {COLUMN_NAMES.map((name, c) => (
          <text key={name} x={cellX[c] + cellWidth(c) / 2} y={20} textAnchor="middle" fontSize={14} fill="var(--muted)" className="font-mono">
            {name}
          </text>
        ))}
        {COLUMN_NAMES.slice(0, -1).map((_, c) => (
          <text
            key={`arrow-${c}`}
            x={cellX[c] + cellWidth(c) + GAP / 2}
            y={20}
            textAnchor="middle"
            fontSize={14}
            fontWeight={700}
            fill="var(--ink-2)"
            className="font-mono"
          >
            {c % 2 === 0 ? 'H' : `R${(c + 1) / 2}`}
          </text>
        ))}

        {/* The table. */}
        {trace.chains.map((_, row) => {
          const y = HEADER + row * ROW;
          const looks = Array.from({ length: COLUMNS }, (_, c) => tableLook(trace, step, row, c));
          const rebuilt = step?.rebuilt?.chain === row ? step.rebuilt : null;
          return (
            <g key={row}>
              <text x={0} y={y + CELL_H / 2 + 5} fontSize={15} fill="var(--ink-2)">
                chain {row + 1}
              </text>
              {looks.slice(0, -1).map((cell, c) =>
                cell.look !== 'empty' && looks[c + 1].look !== 'empty' ? (
                  <Link key={c} column={c} y={y} dim={cell.look === 'gone' || looks[c + 1].look === 'gone'} />
                ) : null,
              )}
              {looks.map((cell, c) => (
                <Cell key={c} x={cellX[c]} y={y} column={c} value={cell.value} look={cell.look} />
              ))}
              {rebuilt && <RowNote y={y} text={rebuilt.verdict === 'found' ? 'found' : 'false alarm'} tone={rebuilt.verdict === 'found' ? 'good' : 'bad'} />}
              {!rebuilt && lookup && step?.focus.some(([r, c]) => r === row && c === COLUMNS - 1) && <RowNote y={y} text="same end" tone="now" />}
            </g>
          );
        })}

        {/* The lookup: the stolen hash, then one walk for every column it might be in. */}
        <line x1={0} x2={WIDTH} y1={TABLE_BOTTOM + 8} y2={TABLE_BOTTOM + 8} stroke="var(--line)" />
        {lookup ? (
          <g>
            <text x={0} y={LOOKUP_TOP + 22} fontSize={15} fill="var(--ink-2)">
              stolen hash{trace.salted ? `, salted with "${SALT}"` : ''}
            </text>
            <Cell x={cellX[3]} y={LOOKUP_TOP} column={1} value={hashText(trace.target)} look="hash" />
          </g>
        ) : (
          <text x={0} y={LOOKUP_TOP + 22} fontSize={15} fill="var(--muted)">
            The lookup of a stolen hash will appear here.
          </text>
        )}
        {walks.map((walk, w) => {
          const y = WALK_TOP + w * ROW;
          const first = 2 * walk.k + 1;
          const latest = w === walks.length - 1;
          const faded = !latest || step?.rebuilt !== null;
          const endColumn = COLUMNS - 1;
          return (
            <g key={walk.k}>
              <text x={0} y={y + CELL_H / 2 + 5} fontSize={15} fill="var(--ink-2)">
                if in h{walk.k + 1}
              </text>
              <g opacity={faded ? 0.5 : 1}>
                {walk.cells.slice(0, -1).map((_, j) => (
                  <Link key={j} column={first + j} y={y} dim={false} />
                ))}
              </g>
              {walk.cells.map((value, j) => {
                const column = first + j;
                const end = column === endColumn;
                const look: CellLook = latest && end && walk.matches.length > 0 && !step?.rebuilt ? 'focus' : column % 2 === 0 ? 'pin' : 'hash';
                return (
                  <Cell
                    key={column}
                    x={cellX[column]}
                    y={y}
                    column={column}
                    value={column % 2 === 0 ? pinText(value) : hashText(value)}
                    look={look}
                    faded={faded}
                  />
                );
              })}
              <RowNote
                y={y}
                text={walk.matches.length > 0 ? `= chain ${walk.matches.map((c) => c + 1).join(', ')}` : 'no chain'}
                tone={walk.matches.length > 0 && latest && !step?.rebuilt ? 'now' : 'quiet'}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ---------- The trade at full size ---------- */

const TRADE_MAX = 1e6;
const logWidth = (value: number) => `${value <= 1 ? 0 : Math.min(100, (Math.log10(value) / Math.log10(TRADE_MAX)) * 100).toFixed(1)}%`;

function TradeBars() {
  const rows = useMemo(() => tradeOff(), []);
  return (
    <div className="stage-grid flex min-w-0 flex-col gap-3 rounded-xl border border-line p-4">
      {rows.map((row) => (
        <div key={row.length} className="grid items-center gap-x-5 gap-y-2 rounded-lg border border-line bg-surface px-4 py-3 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-ink">
              {row.length === 1 ? 'No chains: every PIN and its hash' : `Chains of ${formatCount(row.length)} links`}
            </div>
            <div className="text-sm text-muted">
              covers {Math.round((row.covered / SPACE) * 100)}% of PINs, {formatCount(row.buildHashes)} hashes to build
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
              <span className="text-sm text-ink-2">Rows kept</span>
              <div className="relative h-6 rounded-md border border-line bg-sunken">
                <span className="absolute inset-y-1 left-0 min-w-1 rounded-sm bg-violet" style={{ width: logWidth(row.chains) }} />
                <span className="absolute inset-y-0 right-2 flex items-center font-mono text-sm font-semibold text-ink">{formatCount(row.chains)}</span>
              </div>
            </div>
            <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
              <span className="text-sm text-ink-2">Lookup hashes</span>
              <div className="relative h-6 rounded-md border border-line bg-sunken">
                <span className="absolute inset-y-1 left-0 min-w-1 rounded-sm bg-cyan" style={{ width: logWidth(row.walkHashes) }} />
                <span className="absolute inset-y-0 right-2 flex items-center font-mono text-sm font-semibold text-ink">
                  {row.walkHashes === 0 ? 'none' : `up to ${formatCount(row.walkHashes)}`}
                </span>
              </div>
            </div>
          </div>
        </div>
      ))}
      <p className="m-0 text-sm text-muted">Both bars use a log scale: each tenth of the bar is ten times the last, up to a million.</p>
    </div>
  );
}

/* ---------- The page ---------- */

export function RainbowPage() {
  const [pin, setPin] = useState('8734');
  const [salted, setSalted] = useState(false);

  const result = useMemo(() => runRainbow(pin, salted), [pin, salted]);
  const trace = 'error' in result ? undefined : result;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? rainbowTrace(trace) : undefined), [trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const kept = current?.forgotten ? STARTS.length * 2 : (current?.shown.reduce((sum, count) => sum + count, 0) ?? 0);

  return (
    <>
      <PageHeader
        tags={['Security', 'Passwords']}
        title="Rainbow tables"
        summary="A thief who has stolen unsalted password hashes can look them up in a table worked out in advance. A rainbow table keeps such a table small by storing only the two ends of long chains of hashes."
        stats={[
          { label: 'Invented', value: '2003, Oechslin' },
          { label: 'Trades', value: 'memory for time' },
          { label: 'PINs here', value: '10,000' },
          { label: 'Hash here', value: '3 bytes of SHA-256' },
          { label: 'Beaten by', value: 'a salt' },
        ]}
        simplified="The table here covers four-digit PINs with a hash cut down to 3 bytes of SHA-256, in 8 chains of 4 links; real tables cover passwords of up to about ten characters and take hundreds of gigabytes. The salt is a fixed two letters, where a careful site gives each user a random 16-byte salt."
      />

      <Card title="The stolen hash" subtitle="Pick the PIN behind the hash the thief has stolen. The thief only ever sees the hash.">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <TextField
            label="The user's PIN"
            value={pin}
            onChange={setPin}
            maxLength={8}
            className="w-44"
            help="Four digits, from 0000 to 9999."
          />
          <OnOff
            label={`Salt the hash with "${SALT}"`}
            on={salted}
            onChange={setSalted}
            help="The site hashes the salt and the PIN together, as a careful site would."
          />
        </div>
        {'error' in result && <ErrorNote>{result.error}</ErrorNote>}
        <Presets>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setPin(preset.pin);
                setSalted(preset.salted);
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
            <Swatch className="bg-plain">PIN</Swatch>
            <Swatch className="bg-cipher">Hash, H</Swatch>
            <Swatch className="bg-violet">Reduce, R</Swatch>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-done">Found</Swatch>
            <Swatch className="bg-danger">False alarm</Swatch>
            <Swatch className="border border-dashed border-line-strong">Thrown away</Swatch>
          </Legend>
        }
      >
        {!trace ? (
          <p className="m-0 text-base text-ink-2">Fix the PIN above to build the table and look its hash up.</p>
        ) : (
          <div role="region" aria-label="Rainbow tables, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={rainbowCode} pseudocode={PSEUDOCODE} line={current?.line ?? -1} />}>
              <RainbowPicture trace={trace} step={current} />
              <StepNote>
                {current
                  ? current.note
                  : `Press play, or step forward, to build a table of ${STARTS.length} chains and then look up the stolen hash ${hashText(trace.target)}.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Hashes to build" value={current?.buildHashes ?? 0} />
                <Counter label="Values kept" value={kept} />
                <Counter label="Hashes to look up" value={current?.lookupHashes ?? 0} />
                <Counter label="False alarms" value={current?.falseAlarms ?? 0} />
                <Counter label="PIN found" value={current?.found != null ? pinText(current.found) : 'not yet'} />
              </CounterRow>
            </SimLayout>
          </div>
        )}
      </Card>

      <Card
        title="The trade: memory against time"
        subtitle="Real tables for all 10,000 PINs, built here with longer and longer chains. Each took 10,000 or 20,000 hashes to build."
        action={
          <Legend>
            <Swatch className="bg-violet">Memory</Swatch>
            <Swatch className="bg-cyan">Time per lookup</Swatch>
          </Legend>
        }
      >
        <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
          <TradeBars />
          <div className="max-w-[72ch] space-y-3 text-base leading-relaxed text-ink-2">
            <p className="m-0">
              Ten times longer chains need ten times fewer rows, but a lookup walks from every column, so its cost grows with the
              square of the length. Chains also run into each other, so no table covers every PIN.
            </p>
            <p className="m-0">
              Real tables cover passwords of up to about ten characters, take hundreds of gigabytes, and are shared online. They
              only work on hashes without a salt: with a random 16-byte salt per user, a thief would need a separate table for
              each of 2^128 salts.
            </p>
          </div>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'A hash cannot be run backwards, but a thief can hash every possible password once and keep a list of the answers. With that list, cracking a stolen hash is a lookup.',
          'The list is huge, so a rainbow table stores chains instead. A chain hashes a password, turns the hash into another password with a reduction R, hashes that, and so on.',
          'Only the first and last password of each chain are kept. Everything in between can be worked out again from the start.',
          'To look up a stolen hash, the thief assumes it sits in the last column, then the one before, and so on, each time walking to the end of a chain. If the walk ends on a stored end, that chain is rebuilt from its start to find the password.',
          'Sometimes the walk reaches a stored end even though the hash is not in that chain, because two different values reduced to the same PIN. Rebuilding the chain shows it is a false alarm.',
          'Each column uses a different reduction, which stops chains that meet from merging for good. Those colours of reduction gave the rainbow its name.',
          'A salt defeats the whole idea: the table was built for bare passwords, and building one per salt costs more than simply guessing.',
        ]}
      />
    </>
  );
}
