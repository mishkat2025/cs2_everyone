// The Simplified DES page: the key schedule and the Feistel ladder with the
// real bits in every box, a close-up of the step being played, and a card
// showing why running the same ladder with the keys swapped decrypts.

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
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { ControlLabel, Examples, SvgCell, SvgLabel } from './parts';
import { SdesBoard } from './SdesLadder';
import { S0, S1, checkBits, checkpoints, keysThatFit, run, text, type Bits, type Detail, type SboxLookup } from './sdes';
import { sdesCode, sdesPseudocode } from './sdesCode';
import { sdesTrace } from './trace';

type Mode = 'encrypt' | 'decrypt';

const PRESETS: { label: string; key: string; block: string; mode: Mode }[] = [
  { label: 'Classic example', key: '1010000010', block: '01110010', mode: 'encrypt' },
  { label: 'Decrypt the classic answer', key: '1010000010', block: '01110111', mode: 'decrypt' },
  { label: 'Change one plaintext bit', key: '1010000010', block: '01110011', mode: 'encrypt' },
  { label: 'Change one key bit', key: '1010000011', block: '01110010', mode: 'encrypt' },
  { label: 'All zeros', key: '0000000000', block: '00000000', mode: 'encrypt' },
];

/* ---------- The close-up beside the ladder ---------- */

const W = 34;
const H = 34;
const PITCH = 40;

/** A permutation drawn as wires: each output box is joined to the input box it copies. */
function PermuteCloseUp({ detail }: { detail: Extract<Detail, { kind: 'permute' }> }) {
  const n = Math.max(detail.input.length, detail.output.length);
  // Room on the left for the longest row name, "IP inverse table".
  const left = 136;
  const width = left + n * PITCH + 10;
  const topY = 26;
  const bottomY = 132;
  const xIn = (i: number) => left + i * PITCH;
  const xOut = (i: number) => left + i * PITCH;
  return (
    <svg
      viewBox={`0 0 ${width} 196`}
      width={width}
      height={196}
      className="block max-w-none"
      role="img"
      aria-label={`${detail.name}: ${text(detail.input)} becomes ${text(detail.output)}`}
    >
      <SvgLabel x={left - 12} y={topY + 22} anchor="end">
        {detail.from}
      </SvgLabel>
      <SvgLabel x={left - 12} y={bottomY + 22} anchor="end">
        {detail.to}
      </SvgLabel>
      {detail.input.map((_, i) => (
        <SvgLabel key={`n${i}`} x={xIn(i) + W / 2} y={topY - 8} anchor="middle" mono>
          {i + 1}
        </SvgLabel>
      ))}
      {detail.table.map((from, i) => (
        <line
          key={`w${i}`}
          x1={xIn(from - 1) + W / 2}
          y1={topY + H}
          x2={xOut(i) + W / 2}
          y2={bottomY}
          stroke="var(--compare)"
          strokeWidth={1.5}
        />
      ))}
      {detail.input.map((bit, i) => (
        <SvgCell key={`i${i}`} x={xIn(i)} y={topY} w={W} h={H} look="mid" size={16}>
          {bit}
        </SvgCell>
      ))}
      {detail.output.map((bit, i) => (
        <SvgCell key={`o${i}`} x={xOut(i)} y={bottomY} w={W} h={H} look="now" size={16}>
          {bit}
        </SvgCell>
      ))}
      {detail.table.map((from, i) => (
        <SvgLabel key={`t${i}`} x={xOut(i) + W / 2} y={bottomY + H + 18} anchor="middle" mono>
          {from}
        </SvgLabel>
      ))}
      <SvgLabel x={left - 12} y={bottomY + H + 18} anchor="end">
        {detail.name} table
      </SvgLabel>
    </svg>
  );
}

/** Two rows of bits and their XOR, lined up column by column. */
function XorCloseUp({ detail }: { detail: Extract<Detail, { kind: 'xor' }> }) {
  const left = 110;
  const width = left + detail.a.length * PITCH + 10;
  const rows: { name: string; bits: Bits; look: 'mid' | 'key' | 'now' }[] = [
    { name: detail.aName, bits: detail.a, look: 'mid' },
    { name: detail.bName, bits: detail.b, look: /^K\d$/.test(detail.bName) ? 'key' : 'mid' },
    { name: detail.outName, bits: detail.out, look: 'now' },
  ];
  return (
    <svg
      viewBox={`0 0 ${width} 156`}
      width={width}
      height={156}
      className="block max-w-none"
      role="img"
      aria-label={`${text(detail.a)} XOR ${text(detail.b)} = ${text(detail.out)}`}
    >
      {rows.map((row, r) => {
        const y = 8 + r * 50 + (r === 2 ? 6 : 0);
        return (
          <g key={row.name}>
            <SvgLabel x={left - 12} y={y + 22} anchor="end">
              {row.name}
            </SvgLabel>
            {row.bits.map((bit, i) => (
              <SvgCell key={i} x={left + i * PITCH} y={y} w={W} h={H} look={row.look} size={16}>
                {bit}
              </SvgCell>
            ))}
          </g>
        );
      })}
      <line x1={left} y1={103.5} x2={left + detail.a.length * PITCH - 6} y2={103.5} stroke="var(--line-strong)" strokeWidth={1.5} />
      <SvgLabel x={left - 12} y={98} anchor="end" mono>
        XOR
      </SvgLabel>
    </svg>
  );
}

/** One S-box as a 4 by 4 table: the outer bits pick the row, the inner bits the column. */
function SboxTable({ name, box, look }: { name: string; box: number[][]; look: SboxLookup }) {
  const two = (n: number) => n.toString(2).padStart(2, '0');
  const cell = 'flex h-9 w-11 items-center justify-center rounded-sm border font-mono text-sm transition-colors duration-200';
  return (
    <div className="min-w-0">
      <p className="m-0 mb-2 text-sm text-ink-2">
        {name} gets <span className="font-mono text-ink">{text(look.input)}</span>: row{' '}
        <span className="font-mono text-ink">
          {look.input[0]}
          {look.input[3]}
        </span>
        , column{' '}
        <span className="font-mono text-ink">
          {look.input[1]}
          {look.input[2]}
        </span>
        , answer <span className="font-mono text-ink">{two(look.value)}</span>
      </p>
      <div className="inline-grid grid-cols-[auto_repeat(4,auto)] gap-1" role="img" aria-label={`${name}, row ${look.row}, column ${look.column}: ${look.value}`}>
        <span />
        {[0, 1, 2, 3].map((c) => (
          <span key={c} className={cx(cell, 'border-transparent text-muted', c === look.column && 'border-cyan bg-cyan-soft text-ink')}>
            {two(c)}
          </span>
        ))}
        {box.map((row, r) => (
          <div key={r} className="contents">
            <span className={cx(cell, 'border-transparent text-muted', r === look.row && 'border-violet bg-violet-soft text-ink')}>{two(r)}</span>
            {row.map((value, c) => {
              const hit = r === look.row && c === look.column;
              const inLine = r === look.row || c === look.column;
              return (
                <span
                  key={c}
                  className={cx(
                    cell,
                    hit
                      ? 'border-compare bg-compare font-semibold text-on-signal'
                      : inLine
                        ? 'border-line-strong bg-raised text-ink'
                        : 'border-line bg-sunken text-muted',
                  )}
                >
                  {two(value)}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CloseUp({ detail }: { detail?: Detail }) {
  if (!detail) {
    return (
      <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
        Each step is drawn here up close: a permutation as wires from the old order to the new, an XOR column by column,
        and an S-box as the table the bits are looked up in.
      </p>
    );
  }
  if (detail.kind === 'permute') return <PermuteCloseUp detail={detail} />;
  if (detail.kind === 'xor') return <XorCloseUp detail={detail} />;
  return (
    <div className="flex flex-wrap gap-x-10 gap-y-5">
      <SboxTable name="S0" box={S0} look={detail.s0} />
      <SboxTable name="S1" box={S1} look={detail.s1} />
    </div>
  );
}

/* ---------- Why decryption works ---------- */

function BitRow({ bits, tone, label }: { bits: Bits; tone: 'plain' | 'cipher' | 'mid'; label: string }) {
  const toneClass = { plain: 'border-plain bg-plain-soft', cipher: 'border-cipher bg-cipher-soft', mid: 'border-line-strong bg-raised' }[tone];
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="w-40 shrink-0 text-sm text-ink-2">{label}</span>
      <span className="flex gap-1" role="img" aria-label={`${label}: ${text(bits)}`}>
        {bits.map((bit, i) => (
          <span
            key={i}
            className={cx('flex h-8 w-7 items-center justify-center rounded-sm border font-mono text-sm font-semibold text-ink', toneClass, i === 4 && 'ml-2')}
          >
            {bit}
          </span>
        ))}
      </span>
    </div>
  );
}

function MirrorCard({ keyBits, block, mode }: { keyBits: string; block: string; mode: Mode }) {
  // Always show encryption on the left and decryption of its answer on the right.
  const plain = mode === 'encrypt' ? block : text(run(keyBits, block, 'decrypt').output);
  const forward = run(keyBits, plain, 'encrypt');
  const backward = run(keyBits, text(forward.output), 'decrypt');
  const there = checkpoints(forward);
  const back = checkpoints(backward);
  const names = ['After IP', 'After round 1', 'After the swap', 'After round 2'];
  return (
    <Card title="Why the same ladder decrypts" subtitle="Encrypt on the left, then decrypt the answer on the right">
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title={`Encrypt ${plain} with K1 then K2`}>
          <div className="flex flex-col gap-2">
            <BitRow bits={forward.input} tone="plain" label="Plaintext" />
            {there.map((bits, i) => (
              <BitRow key={names[i]} bits={bits} tone="mid" label={names[i]} />
            ))}
            <BitRow bits={forward.output} tone="cipher" label="Ciphertext" />
          </div>
        </Panel>
        <Panel title={`Decrypt ${text(forward.output)} with K2 then K1`}>
          <div className="flex flex-col gap-2">
            <BitRow bits={backward.input} tone="cipher" label="Ciphertext" />
            {back.map((bits, i) => (
              <BitRow key={names[i]} bits={bits} tone="mid" label={names[i]} />
            ))}
            <BitRow bits={backward.output} tone="plain" label="Plaintext" />
          </div>
        </Panel>
      </div>
      <p className="m-0 mt-5 max-w-[72ch] text-base leading-relaxed text-ink-2">
        Read the right column from the bottom up: it passes through the same four values as the left column, in the
        opposite order. A round only XORs F(R) into L and leaves R alone, so running it again with the same key XORs the
        same F(R) in a second time and cancels it. F itself never has to be undone, which is why S-DES (and DES) can use
        S-boxes that cannot be inverted.
      </p>
    </Card>
  );
}

/* ---------- The page ---------- */

export function SdesPage() {
  const [keyText, setKeyText] = useState('1010000010');
  const [blockText, setBlockText] = useState('01110010');
  const [mode, setMode] = useState<Mode>('encrypt');

  const keyError = checkBits(keyText, 10, 'key');
  const blockError = checkBits(blockText, 8, mode === 'encrypt' ? 'plaintext' : 'ciphertext');
  const error = keyError ?? blockError;
  const keyClean = keyText.replace(/\s+/g, '');
  const blockClean = blockText.replace(/\s+/g, '');

  const trace = useMemo(() => (error ? undefined : run(keyClean, blockClean, mode)), [error, keyClean, blockClean, mode]);
  const fits = useMemo(() => {
    if (!trace) return [];
    const [plain, cipher] = mode === 'encrypt' ? [trace.input, trace.output] : [trace.output, trace.input];
    return keysThatFit(plain, cipher);
  }, [trace, mode]);

  const steps = trace?.steps ?? [];
  const log = useMemo(() => (trace ? sdesTrace(trace) : undefined), [trace]);
  const player = usePlayer(steps.length, trace);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const inName = mode === 'encrypt' ? 'plaintext' : 'ciphertext';
  const outName = mode === 'encrypt' ? 'ciphertext' : 'plaintext';

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Block ciphers']}
        title="Simplified DES"
        aka="S-DES"
        summary="A small version of DES, made for learning, with a 10-bit key and an 8-bit block. It has every part of the real cipher: permutations, a key schedule, S-boxes and a two-round Feistel ladder."
        stats={[
          { label: 'Key', value: '10 bits' },
          { label: 'Block', value: '8 bits' },
          { label: 'Rounds', value: '2' },
          { label: 'Published', value: '1996' },
          { label: 'Broken by', value: 'Trying 1,024 keys' },
        ]}
        simplified="S-DES is a teaching cipher, not a real one: its 10-bit key has only 1,024 values, its block is 8 bits and it has two rounds, so it is not secure and is broken by trying every key. Real DES uses a 56-bit key, 64-bit blocks and 16 rounds, and is itself no longer safe."
      />

      <Card title="Key and block">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <TextField label="Key (10 bits)" value={keyText} onChange={setKeyText} tone="key" maxLength={14} className="w-56" />
          <TextField
            label={`${mode === 'encrypt' ? 'Plaintext' : 'Ciphertext'} (8 bits)`}
            value={blockText}
            onChange={setBlockText}
            tone={mode === 'encrypt' ? 'plain' : 'cipher'}
            maxLength={12}
            className="w-48"
          />
          <ControlLabel label="Direction">
            <Segmented
              label="Direction"
              options={[
                { id: 'encrypt', label: 'Encrypt' },
                { id: 'decrypt', label: 'Decrypt' },
              ]}
              current={mode}
              onChange={setMode}
            />
          </ControlLabel>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setKeyText(preset.key);
                setBlockText(preset.block);
                setMode(preset.mode);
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
            <Swatch className="bg-cipher">Ciphertext</Swatch>
            <Swatch className="bg-key">Key bits</Swatch>
            <Swatch className="bg-bar">Bits in between</Swatch>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-violet">Row bits</Swatch>
            <Swatch className="bg-cyan">Column bits</Swatch>
          </Legend>
        }
      >
        {!trace ? (
          <StepNote error>Fix the key or the block above to see the steps.</StepNote>
        ) : (
          <div role="region" aria-label="Simplified DES, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={sdesCode} pseudocode={sdesPseudocode} line={current?.line ?? -1} />}>
              <SdesBoard trace={trace} step={player.step} />
              <StepNote>
                {current ? (
                  <>
                    <span className="font-semibold">{current.title}.</span> {current.note}
                  </>
                ) : (
                  `Press play or step forward. First the key schedule makes two round keys, then the ${inName} ${text(trace.input)} climbs down the ladder.`
                )}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <Panel title={current ? `Close-up: ${current.title[0].toLowerCase()}${current.title.slice(1)}` : 'Close-up'}>
                {/* Drawn at its natural size, with room kept for the tallest close-up so the counters below stay still. */}
                <div className="scroll-thin min-h-56 overflow-x-auto">
                  <CloseUp detail={current?.detail} />
                </div>
              </Panel>
              <CounterRow>
                <Counter label="K1" value={player.step >= 3 ? text(trace.k1) : '?'} />
                <Counter label="K2" value={player.step >= 5 ? text(trace.k2) : '?'} />
                <Counter label={outName[0].toUpperCase() + outName.slice(1)} value={player.step >= steps.length ? text(trace.output) : '?'} />
              </CounterRow>
            </SimLayout>
          </div>
        )}
      </Card>

      {trace && <MirrorCard keyBits={keyClean} block={blockClean} mode={mode} />}

      {trace && (
        <Card title="Break it: try every key" subtitle="A 10-bit key has only 1,024 values">
          <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
            An attacker who knows one plaintext and its ciphertext can simply try all 1,024 keys, which takes a computer
            far less than a millisecond. For the pair{' '}
            <span className="font-mono text-ink">
              {text(mode === 'encrypt' ? trace.input : trace.output)} and {text(mode === 'encrypt' ? trace.output : trace.input)}
            </span>
            , {fits.length} {fits.length === 1 ? 'key fits' : 'keys fit'}. The block is so short that several keys can
            give the same answer, so a second pair is needed to pick the right one. Real DES has a 56-bit key, and was
            broken the same way in 1998 by a machine built for the job.
          </p>
          <ul className="m-0 mt-4 flex list-none flex-wrap gap-2 p-0" aria-label="Keys that fit">
            {fits.map((k) => {
              const bits = k.toString(2).padStart(10, '0');
              const yours = bits === keyClean;
              return (
                <li
                  key={k}
                  className={cx(
                    'rounded-md border px-2.5 py-1.5 font-mono text-sm text-ink',
                    yours ? 'border-key bg-key-soft' : 'border-line-strong bg-raised',
                  )}
                >
                  {bits}
                  {yours && <span className="ml-2 font-sans text-ink-2">your key</span>}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <HowItWorks
        steps={[
          'The key schedule shuffles the 10-bit key with P10, rotates its two halves, and picks 8 bits with P8 to make K1. Two more rotations and P8 again make K2.',
          'The block is shuffled by the initial permutation IP and cut into a left half L and a right half R of 4 bits each.',
          'A round works out F(R, K): it stretches R to 8 bits, XORs it with the round key, looks the result up in two small S-boxes, and shuffles the 4 answer bits with P4.',
          'The round XORs F into L and leaves R as it was. That is a Feistel round: one half changes, using a function of the other half.',
          'The halves swap, a second round runs with K2, and the inverse of IP gives the ciphertext.',
          'Decrypting is the same ladder with K2 used first and K1 second, because XORing the same F(R) twice cancels out.',
        ]}
      />
    </>
  );
}
