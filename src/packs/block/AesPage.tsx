// The AES page: the key expansion into 11 round keys, then every round's
// SubBytes, ShiftRows, MixColumns and AddRoundKey on the 4 by 4 state, with
// the bytes that change lit up. A close-up works one byte (or one column)
// out in full: an S-box lookup, a MixColumns product in GF(2^8), an XOR.

import { useMemo, useState, type CSSProperties } from 'react';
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
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { stepTransition } from '../../motion';
import { Tag } from '../../structures/parts';
import {
  MIX,
  RCON,
  SBOX,
  affine,
  decryptBlock,
  mixWorking,
  roundKey,
  run,
  sboxWorking,
  xtime,
  type AesStep,
  type AesTrace,
  type FirstWordWorking,
} from './aes';
import { aesCode, aesPseudocode } from './aesCode';
import { hex2, hexOf, parseBlock, textOf, type Bytes, type Format } from './bytes';
import { ControlLabel, Examples } from './parts';
import { aesTrace } from './trace';

const PRESETS: { label: string; format: Format; key: string; block: string }[] = [
  { label: 'FIPS 197, appendix B', format: 'hex', key: '2b7e1516 28aed2a6 abf71588 09cf4f3c', block: '3243f6a8 885a308d 313198a2 e0370734' },
  { label: 'FIPS 197, appendix C.1', format: 'hex', key: '00010203 04050607 08090a0b 0c0d0e0f', block: '00112233 44556677 8899aabb ccddeeff' },
  { label: 'Text: "Two One Nine Two"', format: 'text', key: 'Thats my Kung Fu', block: 'Two One Nine Two' },
  { label: 'Change one plaintext bit', format: 'hex', key: '2b7e1516 28aed2a6 abf71588 09cf4f3c', block: '3243f6a8 885a308d 313198a2 e0370735' },
  { label: 'All zeros', format: 'hex', key: '00000000 00000000 00000000 00000000', block: '00000000 00000000 00000000 00000000' },
];

/** Hex in groups of four bytes, the way FIPS 197 prints it. */
const grouped = (bytes: Bytes) => [0, 4, 8, 12].map((i) => hexOf(bytes.slice(i, i + 4))).join(' ');

/* ---------- Boxes ---------- */

type Look = 'idle' | 'plain' | 'cipher' | 'key' | 'changed' | 'hidden' | 'now';

// Written out in full so Tailwind can see the class names.
const lookClass: Record<Look, string> = {
  idle: 'border-line-strong bg-raised text-ink',
  plain: 'border-plain bg-plain-soft text-ink',
  cipher: 'border-cipher bg-cipher-soft text-ink',
  key: 'border-key bg-key-soft text-ink',
  changed: 'border-swap bg-danger-soft text-ink',
  hidden: 'border-dashed border-line-strong text-muted',
  now: 'border-compare bg-compare text-on-signal',
};

/**
 * A byte's two hex digits. Use it with key={the same text}: a changed value is then drawn afresh, and
 * settles into its box (value-in, index.css).
 */
const Value = ({ text }: { text: string }) => (text ? <span className="value-in">{text}</span> : null);

const cellBase = 'flex items-center justify-center rounded-md border font-mono font-semibold tabular-nums transition-colors duration-200';

/** How tall a row of the state is, so the operation between two states can line up with it. */
const ROW_HEIGHT = 'h-11 sm:h-12';

// Cell sizes: the state, a round key squeezed between two states (same row height, narrower), and the key schedule.
const gridSize = {
  normal: 'h-11 w-11 text-base sm:h-12 sm:w-12 sm:text-lg',
  narrow: 'h-11 w-9 text-sm sm:h-12',
  small: 'h-8 w-9 text-sm',
};

/** The 4 by 4 state (or a round key). Byte i sits in row i mod 4, column i div 4. */
function ByteGrid({
  label,
  bytes,
  looks,
  selected,
  onSelect,
  size = 'normal',
}: {
  label: string;
  bytes: Bytes;
  looks: Look[];
  selected?: number;
  onSelect?: (index: number) => void;
  size?: keyof typeof gridSize;
}) {
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-1.5">
      <figcaption className="text-sm text-ink-2">{label}</figcaption>
      <div className="flex flex-col gap-1">
        {[0, 1, 2, 3].map((r) => (
          <div key={r} className="flex items-center gap-1">
            {[0, 1, 2, 3].map((c) => {
              const i = r + 4 * c;
              const look = looks[i];
              const content = look === 'hidden' ? '' : hex2(bytes[i]);
              const className = cx(cellBase, gridSize[size], lookClass[look], selected === i && 'outline-2 outline-offset-2 outline-compare');
              return onSelect ? (
                <button
                  key={c}
                  type="button"
                  onClick={() => onSelect(i)}
                  aria-label={`${label}, row ${r}, column ${c}: ${content || 'not known yet'}`}
                  aria-pressed={selected === i}
                  className={className}
                >
                  <Value key={content} text={content} />
                </button>
              ) : (
                <span key={c} className={className}>
                  <Value key={content} text={content} />
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </figure>
  );
}

/** The 16 bytes in a line, numbered, as they arrive or leave. */
function ByteStrip({ label, bytes, look, selected }: { label: string; bytes: Bytes; look: Look; selected?: number }) {
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-1.5">
      <figcaption className="text-sm text-ink-2">{label}</figcaption>
      <ol className="m-0 flex list-none flex-wrap gap-1 p-0">
        {bytes.map((byte, i) => (
          <li key={i} className="flex flex-col items-center gap-0.5">
            <span className={cx(cellBase, 'h-9 w-9 text-sm', lookClass[look], selected === i && 'outline-2 outline-offset-2 outline-compare')}>
              <Value key={hex2(byte)} text={hex2(byte)} />
            </span>
            <span className="font-mono text-xs text-muted">{i}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

const allLooks = (look: Look): Look[] => Array<Look>(16).fill(look);

/* ---------- The rounds rail ---------- */

const OPS: { kind: AesStep['kind']; name: string }[] = [
  { kind: 'sub', name: 'SubBytes' },
  { kind: 'shift', name: 'ShiftRows' },
  { kind: 'mix', name: 'MixColumns' },
  { kind: 'add', name: 'AddRoundKey' },
];

/** Whether a step belongs to the key expansion rather than to the rounds. */
const isKeyKind = (kind: AesStep['kind']) =>
  kind === 'key-start' || kind === 'rot-word' || kind === 'sub-word' || kind === 'rcon' || kind === 'word-xor' || kind === 'key-rest' || kind === 'round-key';

function RoundRail({ step }: { step?: AesStep }) {
  const keyPhase = !step || isKeyKind(step.kind);
  const round = step && !keyPhase ? step.round : -1;
  const items = [{ id: 'key', label: 'Key' }, ...Array.from({ length: 11 }, (_, r) => ({ id: String(r), label: String(r) }))];
  return (
    <div className="flex flex-col gap-2">
      <ol className="m-0 flex list-none flex-wrap gap-1 p-0" aria-label="Where AES is">
        {items.map((item, index) => {
          const current = item.id === 'key' ? keyPhase && !!step : Number(item.id) === round;
          const passed = item.id === 'key' ? !keyPhase : Number(item.id) < round;
          return (
            <li
              key={item.id}
              aria-current={current ? 'step' : undefined}
              className={cx(
                'flex h-9 items-center justify-center rounded-md border px-2 font-mono text-sm font-semibold transition-colors duration-200',
                index === 0 ? 'min-w-14 font-sans' : 'min-w-9',
                current ? 'border-accent bg-accent text-on-accent' : passed ? 'border-line-strong bg-raised text-ink' : 'border-line text-muted',
              )}
            >
              {item.label}
            </li>
          );
        })}
      </ol>
      <p className="m-0 flex flex-wrap items-center gap-1.5 text-sm text-ink-2">
        <span className="mr-1">{keyPhase ? 'Key expansion' : `Round ${round}:`}</span>
        {!keyPhase &&
          OPS.map((op) => {
            const skipped = (round === 0 && op.kind !== 'add') || (round === 10 && op.kind === 'mix');
            const current = step?.kind === op.kind;
            return (
              <span
                key={op.kind}
                className={cx(
                  'rounded-md border px-2 py-0.5 font-mono text-sm transition-colors duration-200',
                  current ? 'border-accent bg-accent-soft text-ink' : skipped ? 'border-dashed border-line text-muted line-through' : 'border-line-strong text-ink-2',
                )}
              >
                {op.name}
              </span>
            );
          })}
      </p>
    </div>
  );
}

/* ---------- The key expansion picture ---------- */

/** RotWord, SubWord, Rcon and the XOR with w0, one column per stage. Stages appear as they are played. */
function WordChain({ w, stage }: { w: FirstWordWorking; stage: number }) {
  const columns: { label: string; bytes: Bytes; look: Look; op?: string; shown: boolean }[] = [
    { label: 'w3', bytes: w.previous, look: 'key', shown: true },
    { label: 'RotWord', bytes: w.rotated, look: stage === 1 ? 'now' : 'idle', op: 'turn', shown: stage >= 1 },
    { label: 'SubWord', bytes: w.substituted, look: stage === 2 ? 'now' : 'idle', op: 'S-box', shown: stage >= 2 },
    { label: 'Rcon[1]', bytes: w.rcon, look: 'idle', op: 'XOR', shown: stage >= 3 },
    { label: 'Result', bytes: w.withRcon, look: stage === 3 ? 'now' : 'idle', op: '=', shown: stage >= 3 },
    { label: 'w0', bytes: w.back, look: 'key', op: 'XOR', shown: stage >= 4 },
    { label: 'w4', bytes: w.result, look: stage === 4 ? 'now' : 'key', op: '=', shown: stage >= 4 },
  ];
  return (
    <div className="scroll-thin overflow-x-auto">
      <div className="flex min-w-max items-end gap-2" role="img" aria-label="How word 4 of the key expansion is made">
        {columns.map((column) => (
          <div key={column.label} className="flex items-end gap-2">
            {column.op && <span className="mb-16 w-10 text-center font-mono text-xs text-muted">{column.shown ? column.op : ''}</span>}
            <div className="flex flex-col items-center gap-1">
              <span className="text-sm text-ink-2">{column.label}</span>
              {column.bytes.map((byte, i) => (
                <span key={i} className={cx(cellBase, 'h-9 w-10 text-sm', lookClass[column.shown ? column.look : 'hidden'])}>
                  <Value key={column.shown ? hex2(byte) : ''} text={column.shown ? hex2(byte) : ''} />
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** All 11 round keys. Words not worked out yet are empty; the words made in this step are lit. */
function KeySchedule({ trace, step }: { trace: AesTrace; step: AesStep }) {
  const before = trace.steps[trace.steps.indexOf(step) - 1]?.words ?? 0;
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-4 gap-y-4">
      {Array.from({ length: 11 }, (_, r) => {
        const looks = Array.from({ length: 16 }, (_, i): Look => {
          const word = 4 * r + Math.floor(i / 4);
          if (word >= step.words) return 'hidden';
          return word >= before ? 'now' : 'key';
        });
        return <ByteGrid key={r} label={`Round key ${r}`} bytes={roundKey(trace.words, r)} looks={looks} size="small" />;
      })}
    </div>
  );
}

/* ---------- The state picture ---------- */

function StatePicture({ trace, step, selected, onSelect }: { trace: AesTrace; step: AesStep; selected: number; onSelect: (i: number) => void }) {
  const changed = step.after.map((byte, i): Look => (byte !== step.before[i] ? 'changed' : 'idle'));
  if (step.kind === 'load') {
    return (
      <div className="flex flex-wrap items-center gap-6">
        <ByteStrip label="Plaintext bytes" bytes={trace.input} look="plain" selected={selected} />
        <ByteGrid label="State" bytes={step.after} looks={allLooks('plain')} selected={selected} onSelect={onSelect} />
      </div>
    );
  }
  if (step.kind === 'output') {
    return (
      <div className="flex flex-wrap items-center gap-6">
        <ByteGrid label="State after round 10" bytes={step.after} looks={allLooks('cipher')} selected={selected} onSelect={onSelect} />
        <ByteStrip label="Ciphertext bytes" bytes={trace.output} look="cipher" selected={selected} />
      </div>
    );
  }
  const beforeLooks = allLooks(step.round === 0 ? 'plain' : 'idle');
  // Every operation gets the same three slots, the same size, so nothing moves between steps.
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-5">
      <ByteGrid label="State before" bytes={step.before} looks={beforeLooks} selected={selected} onSelect={onSelect} />
      <div className="w-40 shrink-0">
        {step.kind === 'add' ? (
          <ByteGrid
            label={`XOR round key ${step.round}`}
            bytes={roundKey(trace.words, step.round)}
            looks={allLooks('key')}
            selected={selected}
            onSelect={onSelect}
            size="narrow"
          />
        ) : (
          <OperationRows kind={step.kind} />
        )}
      </div>
      <ByteGrid
        label="State after"
        bytes={step.after}
        looks={step.kind === 'add' && step.round === 10 ? allLooks('cipher') : changed}
        selected={selected}
        onSelect={onSelect}
      />
    </div>
  );
}

/** The middle slot for SubBytes, ShiftRows and MixColumns: what happens, lined up with the rows of the state. */
function OperationRows({ kind }: { kind: AesStep['kind'] }) {
  const name = kind === 'sub' ? 'SubBytes' : kind === 'shift' ? 'ShiftRows' : 'MixColumns';
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold text-ink">{name}</span>
      {kind === 'shift' ? (
        <div className="flex flex-col gap-1">
          {['row 0 stays', 'row 1: 1 left', 'row 2: 2 left', 'row 3: 3 left'].map((text) => (
            <span key={text} className={cx('flex items-center justify-center rounded-md border border-dashed border-line-strong text-sm text-ink-2', ROW_HEIGHT)}>
              {text}
            </span>
          ))}
        </div>
      ) : (
        <span className="flex h-[11.75rem] items-center justify-center rounded-md border border-dashed border-line-strong px-3 text-center text-sm text-ink-2 sm:h-[12.75rem]">
          {kind === 'sub' ? 'Each byte is swapped for its S-box entry' : 'Each column is multiplied by a fixed matrix'}
        </span>
      )}
    </div>
  );
}

/** What the board shows for a step: the bytes before anything happens, the key expansion, or the state. */
export function AesBoard({ trace, step, selected, onSelect }: { trace: AesTrace; step?: AesStep; selected: number; onSelect: (i: number) => void }) {
  if (!step) {
    return (
      <div key="start" className="panel-in flex flex-wrap items-start gap-6">
        <ByteStrip label="Key bytes" bytes={trace.key} look="key" />
        <ByteStrip label="Plaintext bytes" bytes={trace.input} look="plain" />
      </div>
    );
  }
  if (isKeyKind(step.kind)) {
    // 0 before word 4 is started, 1 to 4 while it is made, 5 once it is finished. The chain stays in place for
    // the whole key expansion, filled in as far as it has got, so the round keys under it never jump.
    const making = ['rot-word', 'sub-word', 'rcon', 'word-xor'].indexOf(step.kind) + 1;
    const stage = making > 0 ? making : step.kind === 'key-start' ? 0 : 5;
    return (
      <div key="key" className="panel-in flex flex-col gap-5">
        <WordChain w={trace.firstWord} stage={stage} />
        <KeySchedule trace={trace} step={step} />
      </div>
    );
  }
  return (
    <div key="state" className="panel-in">
      <StatePicture trace={trace} step={step} selected={selected} onSelect={onSelect} />
    </div>
  );
}

/* ---------- Close-ups ---------- */

const bin8 = (byte: number) => byte.toString(2).padStart(8, '0');

/** Rows of bits with names, for showing an XOR or the affine step bit by bit. */
function BitRows({ rows }: { rows: { name: string; byte: number; total?: boolean }[] }) {
  return (
    <div className="inline-grid grid-cols-[auto_auto_auto] items-center gap-x-4 gap-y-1 font-mono text-sm">
      {rows.map((row) => (
        <div key={row.name} className={cx('contents', row.total ? 'text-ink' : 'text-ink-2')}>
          <span className={cx('font-sans text-sm', row.total && 'border-t border-line-strong pt-1')}>{row.name}</span>
          <span className={cx(row.total && 'border-t border-line-strong pt-1 font-semibold')}>{bin8(row.byte)}</span>
          <span className={cx(row.total && 'border-t border-line-strong pt-1 font-semibold')}>{hex2(row.byte)}</span>
        </div>
      ))}
    </div>
  );
}

const rotl8 = (x: number, n: number) => ((x << n) | (x >> (8 - n))) & 0xff;

function SboxCloseUp({ input, after }: { input: number; after: string }) {
  const look = sboxWorking(input);
  const inv = look.inverse;
  const digits = [...'0123456789abcdef'];
  const cell = 'flex h-7 w-8 items-center justify-center rounded-sm font-mono text-xs';
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
        S-box[<span className="font-mono text-ink">{hex2(input)}</span>]: the first hex digit{' '}
        <span className="font-mono text-ink">{digits[look.row]}</span> picks the row and the second digit{' '}
        <span className="font-mono text-ink">{digits[look.column]}</span> picks the column. The answer is{' '}
        <span className="font-mono text-ink">{hex2(look.output)}</span>. {after}
      </p>
      <div className="scroll-thin overflow-x-auto">
        <div className="inline-grid grid-cols-[repeat(17,auto)] gap-px" role="img" aria-label={`The AES S-box, row ${digits[look.row]}, column ${digits[look.column]}: ${hex2(look.output)}`}>
          <span />
          {digits.map((d, c) => (
            <span key={d} className={cx(cell, 'border', c === look.column ? 'border-cyan bg-cyan-soft text-ink' : 'border-transparent text-muted')}>
              {d}
            </span>
          ))}
          {digits.map((d, r) => (
            <div key={d} className="contents">
              <span className={cx(cell, 'border', r === look.row ? 'border-violet bg-violet-soft text-ink' : 'border-transparent text-muted')}>{d}</span>
              {digits.map((_, c) => {
                const hit = r === look.row && c === look.column;
                const line = r === look.row || c === look.column;
                return (
                  <span
                    key={c}
                    className={cx(cell, hit ? 'bg-compare font-semibold text-on-signal' : line ? 'bg-raised text-ink' : 'text-muted')}
                  >
                    {hex2(SBOX[16 * r + c])}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          Where the table comes from: first take the inverse of the byte in GF(2^8), the number that multiplies with it
          to give 01.{' '}
          {input === 0 ? (
            <>00 has no inverse, so it stays 00.</>
          ) : (
            <>
              The inverse of <span className="font-mono text-ink">{hex2(input)}</span> is{' '}
              <span className="font-mono text-ink">{hex2(inv)}</span>.
            </>
          )}{' '}
          Then XOR it with four turned copies of itself and with 63:
        </p>
        <BitRows
          rows={[
            { name: 'Inverse b', byte: inv },
            { name: 'b turned left 1', byte: rotl8(inv, 1) },
            { name: 'b turned left 2', byte: rotl8(inv, 2) },
            { name: 'b turned left 3', byte: rotl8(inv, 3) },
            { name: 'b turned left 4', byte: rotl8(inv, 4) },
            { name: 'Constant 63', byte: 0x63 },
            { name: 'XOR of all six', byte: affine(inv), total: true },
          ]}
        />
      </div>
    </div>
  );
}

function MixCloseUp({ column, columnIndex }: { column: Bytes; columnIndex: number }) {
  const work = mixWorking(column);
  const box = 'flex h-9 w-10 items-center justify-center rounded-md border font-mono text-sm font-semibold';
  // The first term with a 2 in it, worked out bit by bit.
  const example = work.terms[0][0];
  const carried = (example.byte & 0x80) !== 0;
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
        Column {columnIndex} times the fixed matrix. Adding is XOR, and multiplying is done in GF(2^8): multiplying by 1
        keeps the byte, by 2 doubles it, and by 3 doubles it and XORs the byte back in. Pick a byte in another column to
        see that column.
      </p>
      <div className="scroll-thin overflow-x-auto">
        <div className="flex min-w-max items-center gap-3" role="img" aria-label={`MixColumns of column ${hexOf(column, ' ')} gives ${hexOf(work.out, ' ')}`}>
          <div className="grid grid-cols-4 gap-1">
            {MIX.flat().map((coef, i) => (
              <span key={i} className={cx(box, 'border-line-strong bg-raised text-ink')}>
                {coef}
              </span>
            ))}
          </div>
          <span className="font-mono text-muted">times</span>
          <div className="grid gap-1">
            {column.map((byte, i) => (
              <span key={i} className={cx(box, 'border-line-strong bg-raised text-ink')}>
                {hex2(byte)}
              </span>
            ))}
          </div>
          <span className="font-mono text-muted">=</span>
          <div className="grid gap-1">
            {work.out.map((byte, i) => (
              <span key={i} className={cx(box, 'border-swap bg-danger-soft text-ink')}>
                {hex2(byte)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <ol className="m-0 flex list-none flex-col gap-1.5 p-0 font-mono text-sm text-ink-2">
        {work.terms.map((row, r) => (
          <li key={r} className="flex flex-wrap gap-x-2">
            <span className="text-ink">row {r}:</span>
            <span>{row.map((t) => `${t.coef}·${hex2(t.byte)}`).join(' XOR ')}</span>
            <span>=</span>
            <span>{row.map((t) => hex2(t.product)).join(' XOR ')}</span>
            <span>=</span>
            <span className="font-semibold text-ink">{hex2(work.out[r])}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2">
        <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          Doubling <span className="font-mono text-ink">{hex2(example.byte)}</span>: shift every bit one place left.{' '}
          {carried
            ? 'A 1 falls off the top, so XOR with 1b to bring the answer back inside a byte.'
            : 'Nothing falls off the top, so that is the answer.'}
        </p>
        <BitRows
          rows={[
            { name: hex2(example.byte), byte: example.byte },
            { name: 'Shifted left', byte: (example.byte << 1) & 0xff },
            ...(carried ? [{ name: 'XOR 1b', byte: 0x1b }] : []),
            { name: `2·${hex2(example.byte)}`, byte: xtime(example.byte), total: true },
          ]}
        />
      </div>
    </div>
  );
}

export function CloseUp({ trace, step, selected }: { trace: AesTrace; step?: AesStep; selected: number }) {
  if (!step) {
    return (
      <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
        Each step is worked out here for one byte: an S-box lookup, a MixColumns product, or an XOR. Pick a byte in the
        state to choose which one.
      </p>
    );
  }
  const r = selected % 4;
  const c = Math.floor(selected / 4);
  const w = trace.firstWord;
  switch (step.kind) {
    case 'key-start':
      return (
        <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          A word is 4 bytes, one column of a round key. The key {grouped(trace.key)} gives w0 to w3, and 40 more words
          follow, four for each of the 10 rounds.
        </p>
      );
    case 'rot-word':
      return (
        <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          RotWord turns <span className="font-mono text-ink">{hexOf(w.previous, ' ')}</span> into{' '}
          <span className="font-mono text-ink">{hexOf(w.rotated, ' ')}</span>: the top byte moves to the bottom.
        </p>
      );
    case 'sub-word':
      return <SboxCloseUp input={w.rotated[0]} after="SubWord looks up the other three bytes the same way." />;
    case 'rcon':
    case 'round-key':
      return (
        <div className="flex flex-col gap-3">
          <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
            The round constants: each is the one before doubled in GF(2^8). After 80 the doubling carries out of the byte,
            so 1b is XORed in, which is why 1b and 36 follow.
          </p>
          <ol className="m-0 flex list-none flex-wrap gap-1 p-0">
            {RCON.map((value, i) => {
              const current = step.kind === 'rcon' ? i === 0 : i === step.words / 4 - 2;
              return (
                <li key={i} className="flex flex-col items-center gap-0.5">
                  <span className={cx(cellBase, 'h-9 w-10 text-sm', current ? lookClass.now : lookClass.idle)}>{hex2(value)}</span>
                  <span className="font-mono text-xs text-muted">{i + 1}</span>
                </li>
              );
            })}
          </ol>
        </div>
      );
    case 'word-xor':
      return <BitRows rows={[{ name: 'Result byte 0', byte: w.withRcon[0] }, { name: 'w0 byte 0', byte: w.back[0] }, { name: 'w4 byte 0', byte: w.result[0], total: true }]} />;
    case 'key-rest':
      return (
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0 font-mono text-sm text-ink-2">
          {[5, 6, 7].map((i) => (
            <li key={i}>
              w{i} = w{i - 1} XOR w{i - 4} = {hexOf(trace.words[i - 1])} XOR {hexOf(trace.words[i - 4])} ={' '}
              <span className="font-semibold text-ink">{hexOf(trace.words[i])}</span>
            </li>
          ))}
        </ol>
      );
    case 'load':
      return (
        <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          Byte {selected} of the input goes to row {r}, column {c}: row = byte mod 4 and column = byte div 4.
        </p>
      );
    case 'sub':
      return <SboxCloseUp input={step.before[selected]} after="Pick another byte in the state to look it up." />;
    case 'shift':
      return (
        <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          The byte now at row {r}, column {c} came from column {(c + r) % 4} of the same row: row {r} turns left by {r}{' '}
          {r === 1 ? 'place' : 'places'}, and bytes that fall off the left come back on the right.{' '}
          {r === 0 ? 'Row 0 does not move.' : ''}
        </p>
      );
    case 'mix':
      return <MixCloseUp column={step.before.slice(4 * c, 4 * c + 4)} columnIndex={c} />;
    case 'add': {
      const k = roundKey(trace.words, step.round)[selected];
      return (
        <div className="flex flex-col gap-3">
          <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
            Row {r}, column {c}: the state byte XOR the round key byte. A 1 in the key flips the bit above it.
          </p>
          <BitRows
            rows={[
              { name: 'State', byte: step.before[selected] },
              { name: `Round key ${step.round}`, byte: k },
              { name: 'XOR', byte: step.after[selected], total: true },
            ]}
          />
        </div>
      );
    }
    case 'output':
      return (
        <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          Ciphertext: <span className="font-mono text-ink">{grouped(trace.output)}</span>. Decrypting runs the inverse
          steps in the opposite order (InvShiftRows, InvSubBytes, AddRoundKey, InvMixColumns) and gives back{' '}
          <span className="font-mono text-ink">{grouped(decryptBlock(trace.key, trace.output))}</span>.
        </p>
      );
  }
}

/* ---------- Avalanche ---------- */

/** How many bits differ between the states of two runs, after each round. */
function Avalanche({ trace, flipped }: { trace: AesTrace; flipped: AesTrace }) {
  const ends = (t: AesTrace) => t.steps.filter((s) => s.kind === 'add').map((s) => s.after);
  const a = ends(trace);
  const b = ends(flipped);
  const counts = a.map((state, round) => state.reduce((sum, byte, i) => sum + popcount(byte ^ b[round][i]), 0));
  const height = 140;
  return (
    <Card title="Avalanche: one bit in, half the bits out" subtitle="Your plaintext against the same plaintext with its first bit flipped">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] xl:items-end">
        <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4">
          <svg viewBox={`0 0 ${11 * 56 + 40} ${height + 50}`} className="w-full min-w-[656px]" role="img" aria-label={`Bits that differ after each round: ${counts.join(', ')}`}>
            <line x1={36} x2={11 * 56 + 36} y1={10 + height - (64 / 128) * height} y2={10 + height - (64 / 128) * height} stroke="var(--line-strong)" strokeDasharray="4 4" />
            <text x={32} y={14 + height - (64 / 128) * height} textAnchor="end" fontFamily="var(--font-mono)" fontSize={12} fill="var(--muted)">
              64
            </text>
            <text x={32} y={14} textAnchor="end" fontFamily="var(--font-mono)" fontSize={12} fill="var(--muted)">
              128
            </text>
            {counts.map((count, round) => {
              const h = (count / 128) * height;
              const x = 44 + round * 56;
              return (
                <g key={round}>
                  <rect x={x} y={10 + height - h} width={40} height={Math.max(h, 1)} rx={2} fill="var(--swap)" fillOpacity={0.8} />
                  <text x={x + 20} y={4 + height - h} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={13} fill="var(--ink)">
                    {count}
                  </text>
                  <text x={x + 20} y={height + 32} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
                    {round}
                  </text>
                </g>
              );
            })}
            <text x={44} y={height + 48} fontFamily="var(--font-sans)" fontSize={12} fill="var(--muted)">
              Round
            </text>
          </svg>
        </div>
        <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          After round 0 the two states differ in one bit, as the plaintexts did. SubBytes spreads that change inside a
          byte, ShiftRows and MixColumns spread it across columns, and after two rounds about half of the 128 bits
          differ. From then on the two runs look unrelated, which is what a good cipher should do. Final difference:{' '}
          <span className="font-mono text-ink">{counts[10]}</span> bits.
        </p>
      </div>
    </Card>
  );
}

function popcount(x: number) {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
}

/* ---------- The page ---------- */

export function AesPage() {
  const [format, setFormat] = useState<Format>('hex');
  const [keyText, setKeyText] = useState(PRESETS[0].key);
  const [blockText, setBlockText] = useState(PRESETS[0].block);
  const [selected, setSelected] = useState(0);

  const key = parseBlock(keyText, format, 'key');
  const block = parseBlock(blockText, format, 'plaintext');
  const error = key.error ?? block.error;
  const keyHex = key.bytes ? hexOf(key.bytes) : '';
  const blockHex = block.bytes ? hexOf(block.bytes) : '';

  const traces = useMemo(() => {
    if (!keyHex || !blockHex) return undefined;
    const k = key.bytes!;
    const b = block.bytes!;
    const flipped = [b[0] ^ 0x80, ...b.slice(1)];
    return { trace: run(k, b), flipped: run(k, flipped) };
    // The hex strings stand for the bytes, so the trace is only rebuilt when they change.
  }, [keyHex, blockHex]);
  const trace = traces?.trace;

  const steps = trace?.steps ?? [];
  const log = useMemo(() => (trace ? aesTrace(trace) : undefined), [trace]);
  const player = usePlayer(steps.length, trace);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const isKeyStep = current ? isKeyKind(current.kind) : false;

  const changeFormat = (next: Format) => {
    if (next === format) return;
    // Carry the current bytes over to the other way of typing them, where that can be done.
    const convert = (parsed: typeof key, fallback: string) => {
      if (!parsed.bytes) return fallback;
      if (next === 'hex') return grouped(parsed.bytes);
      const trimmed = [...parsed.bytes];
      while (trimmed.length && trimmed[trimmed.length - 1] === 0) trimmed.pop();
      return trimmed.length && trimmed.every((b) => b >= 32 && b < 127) ? String.fromCharCode(...trimmed) : fallback;
    };
    setKeyText(convert(key, next === 'hex' ? PRESETS[0].key : 'Thats my Kung Fu'));
    setBlockText(convert(block, next === 'hex' ? PRESETS[0].block : 'Two One Nine Two'));
    setFormat(next);
  };

  const changedCount = current && !isKeyStep ? current.after.filter((byte, i) => byte !== current.before[i]).length : 0;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Block ciphers']}
        title="AES"
        aka="Advanced Encryption Standard, Rijndael"
        summary="The block cipher that protects most of the world's traffic. It scrambles 16 bytes at a time through 10 rounds of byte substitution, row shifting, column mixing and key mixing."
        stats={[
          { label: 'Block', value: '128 bits' },
          { label: 'Key here', value: '128 bits' },
          { label: 'Rounds', value: '10' },
          { label: 'Standard', value: 'FIPS 197, 2001' },
          { label: 'Best attack', value: 'None practical' },
        ]}
        simplified="This is real AES-128, but on one 16-byte block only: there is no mode of operation, and short text is filled with zero bytes rather than real padding. Encrypting a whole message safely also needs a mode, a fresh IV and authentication (see Block cipher modes)."
      />

      <Card title="Key and plaintext">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <ControlLabel label="Type them as">
            <Segmented
              label="Type the key and plaintext as"
              options={[
                { id: 'hex', label: 'Hex' },
                { id: 'text', label: 'Text' },
              ]}
              current={format}
              onChange={changeFormat}
            />
          </ControlLabel>
          <TextField
            label={format === 'hex' ? 'Key (16 bytes as hex)' : 'Key (up to 16 characters)'}
            value={keyText}
            onChange={setKeyText}
            tone="key"
            maxLength={format === 'hex' ? 48 : 16}
            className="w-full max-w-md"
            help={key.padded ? `Filled up with ${key.padded} zero bytes to make 16.` : undefined}
          />
          <TextField
            label={format === 'hex' ? 'Plaintext (16 bytes as hex)' : 'Plaintext (up to 16 characters)'}
            value={blockText}
            onChange={setBlockText}
            tone="plain"
            maxLength={format === 'hex' ? 48 : 16}
            className="w-full max-w-md"
            help={block.padded ? `Filled up with ${block.padded} zero bytes to make 16.` : undefined}
          />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setFormat(preset.format);
                setKeyText(preset.key);
                setBlockText(preset.block);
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
            <Swatch className="bg-plain">Plaintext</Swatch>
            <Swatch className="bg-key">Key</Swatch>
            <Swatch className="bg-swap">Changed by this step</Swatch>
            <Swatch className="bg-compare">Picked or just made</Swatch>
            <Swatch className="bg-cipher">Ciphertext</Swatch>
            <Swatch className="bg-violet">S-box row</Swatch>
            <Swatch className="bg-cyan">S-box column</Swatch>
          </Legend>
        }
      >
        {!trace ? (
          <StepNote error>Fix the key or the plaintext above to see the steps.</StepNote>
        ) : (
          <div role="region" aria-label="AES, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={aesCode} pseudocode={aesPseudocode} line={current?.line ?? -1} />}>
              <RoundRail step={current} />
              <div
                // How long a changed value takes to settle, tied to the playback speed.
                style={{ '--step-transition': stepTransition(1000 / player.speed) + 'ms' } as CSSProperties}
                className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-4 sm:p-5"
              >
                <AesBoard trace={trace} step={current} selected={selected} onSelect={setSelected} />
              </div>
              <StepNote>
                {current ? (
                  <>
                    <span className="font-semibold">{current.title}.</span> {current.note}
                  </>
                ) : (
                  'Press play or step forward. First the key is stretched into 11 round keys, then the plaintext goes through 10 rounds.'
                )}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Round keys ready" value={current ? Math.floor(current.words / 4) : 0} />
                <Counter label="Round" value={current && !isKeyStep ? current.round : '-'} />
                <Counter label="Bytes changed" value={current && !isKeyStep ? changedCount : '-'} />
              </CounterRow>
              <Panel title="Close-up" hint={current && !isKeyStep ? `Row ${selected % 4}, column ${Math.floor(selected / 4)}` : undefined}>
                <CloseUp trace={trace} step={current} selected={selected} />
              </Panel>
              {player.step === steps.length && (
                <p className="m-0 flex flex-wrap items-center gap-2 text-base text-ink-2">
                  <Tag>ciphertext</Tag>
                  <span className="font-mono text-ink">{grouped(trace.output)}</span>
                  <span className="text-muted">as text: {textOf(trace.output)}</span>
                </p>
              )}
            </SimLayout>
          </div>
        )}
      </Card>

      {traces && <Avalanche trace={traces.trace} flipped={traces.flipped} />}

      <HowItWorks
        steps={[
          'The 16-byte block is written into a 4 by 4 grid of bytes called the state, column by column.',
          'The key is stretched into 11 round keys. Each word is the word before it XOR the word four back, and every fourth word is first turned, put through the S-box and XORed with a round constant.',
          'SubBytes replaces every byte using the S-box, a fixed table built from inverses in GF(2^8). It is the part that is not linear.',
          'ShiftRows turns row r left by r places, and MixColumns multiplies each column by a fixed matrix. Together they spread every byte over the whole block within two rounds.',
          'AddRoundKey XORs in a round key. It comes first, then after every round, so nothing can be undone without the key.',
          'After 10 rounds (the last one without MixColumns) the state is the ciphertext. Decryption runs the inverse of each step in the opposite order.',
        ]}
      />
    </>
  );
}
