// The block cipher modes page: a message encrypted block by block in ECB,
// CBC or CTR with the chain drawn out, the famous picture test (a padlock
// encrypted in each mode), and what one flipped ciphertext bit does.

import { useEffect, useMemo, useRef, useState } from 'react';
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
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { bytesOfText, glyph, hex2, hexOf, parseHex, type Bytes } from './bytes';
import {
  IMAGE_HEIGHT,
  IMAGE_WIDTH,
  MESSAGE_MAX,
  distinctBlocks,
  encryptImage,
  flipBit,
  runChain,
  type ChainTrace,
  type FlipResult,
  type ModeId,
} from './modes';
import { modeCode, modePseudocode } from './modesCode';
import { chainTrace } from './trace';
import { Board, ControlLabel, Examples, OpBox, SvgCell, SvgLabel, Wire, XorNode, ArrowHead, type Look, type Phase } from './parts';

const MODES: { id: ModeId; label: string }[] = [
  { id: 'ecb', label: 'ECB' },
  { id: 'cbc', label: 'CBC' },
  { id: 'ctr', label: 'CTR' },
];

const DEFAULT_KEY = '2b7e1516 28aed2a6 abf71588 09cf4f3c';
const DEFAULT_IV = '00010203 04050607 08090a0b 0c0d0e0f';
const REPEATS = 'ATTACK AT DAWN!!ATTACK AT DAWN!!Bring the maps and the lamps.';

const PRESETS: { label: string; mode: ModeId; message: string }[] = [
  { label: 'ECB: two identical blocks', mode: 'ecb', message: REPEATS },
  { label: 'CBC: the same message', mode: 'cbc', message: REPEATS },
  { label: 'CTR: the same message', mode: 'ctr', message: REPEATS },
  { label: 'CBC: a short message', mode: 'cbc', message: 'Hello' },
  { label: 'CBC: exactly 16 bytes', mode: 'cbc', message: 'YELLOW SUBMARINE' },
  { label: 'CTR: no padding needed', mode: 'ctr', message: 'Meet me by the old oak at nine.' },
];

/* ---------- The chain picture ---------- */

const CELL = 22;
const BLOCK = 4 * CELL;

/** A 16-byte block as a 4 by 4 grid, read left to right and top to bottom. */
function SvgBlock({
  x,
  y,
  bytes,
  look,
  asText,
  lookOf,
  count = 16,
}: {
  x: number;
  y: number;
  bytes: Bytes;
  look: Look;
  /** Show printable bytes as characters rather than hex. */
  asText?: boolean;
  /** Overrides the look of single bytes, for example the padding. */
  lookOf?: (i: number) => Look | undefined;
  /** How many boxes to draw: 8 for the CTR nonce, which is half a block. */
  count?: number;
}) {
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const byte = bytes[i];
        const cellLook = byte === undefined ? 'hidden' : (lookOf?.(i) ?? look);
        const content = byte === undefined ? '' : asText && byte >= 32 && byte < 127 ? glyph(byte) : hex2(byte);
        return (
          <SvgCell key={i} x={x + (i % 4) * CELL} y={y + Math.floor(i / 4) * CELL} w={CELL} h={CELL} look={cellLook} size={12}>
            {content}
          </SvgCell>
        );
      })}
    </g>
  );
}

/** How wide the chain picture is: a column per block, wider in CTR, where P sits beside the XOR. */
function chainGeometry(trace: ChainTrace) {
  const ctr = trace.mode === 'ctr';
  const pitch = ctr ? 210 : 150;
  const left = 150;
  return { ctr, pitch, left, width: left + trace.plain.length * pitch };
}

/** The middle of block i's column, from 0 (left edge of the picture) to 1 (right edge). */
function chainFocus(trace: ChainTrace, block: number) {
  const { ctr, pitch, left, width } = chainGeometry(trace);
  return (left + block * pitch + (ctr ? 94 : BLOCK / 2)) / width;
}

export function ChainPicture({ trace, step }: { trace: ChainTrace; step: number }) {
  const current = step > 0 ? trace.steps[step - 1] : undefined;
  const padded = step >= 1;
  const n = trace.plain.length;
  const { ctr, pitch, left, width } = chainGeometry(trace);
  const height = ctr ? 470 : 368;
  const colX = (i: number) => left + i * pitch;
  const messageLength = trace.message.length;

  /** How far block i has got: how many of its steps have been played. */
  const progress = (i: number) => trace.steps.slice(0, step).filter((s) => s.block === i).length;
  const perBlock = trace.mode === 'ecb' ? 1 : 2;
  const isNow = (i: number, kind: string) => current?.block === i && current.kind === kind;
  const phase = (i: number, kind: string, doneAt: number): Phase => (isNow(i, kind) ? 'active' : progress(i) >= doneAt ? 'done' : 'waiting');

  // In ECB, a ciphertext block that repeats an earlier one is labelled.
  const twinOf = trace.cipher.map((c, i) => trace.cipher.findIndex((d, j) => j < i && hexOf(d) === hexOf(c)));

  const plainLook = (i: number) => (index: number): Look | undefined => {
    const at = 16 * i + index;
    if (at < messageLength) return undefined;
    // The padding bytes: not there before the padding step, lit during it.
    if (!padded) return 'hidden';
    return current?.kind === 'pad' ? 'now' : undefined;
  };

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      // Never smaller than its natural size (the board scrolls instead), and never blown up much beyond it.
      style={{ minWidth: `${width}px`, maxWidth: `${Math.round(width * 1.25)}px` }}
      role="img"
      aria-label={`${trace.mode.toUpperCase()} encryption of ${n} ${n === 1 ? 'block' : 'blocks'}, step ${step} of ${trace.steps.length}`}
    >
      {/* The IV (CBC) or nonce (CTR) at the left. ECB has nothing there. */}
      {trace.mode === 'cbc' && (
        <g>
          <SvgLabel x={20} y={90}>
            IV
          </SvgLabel>
          <SvgBlock x={20} y={96} bytes={trace.iv} look="violet" />
          <Wire points={[[20 + BLOCK, 140], [colX(0) + BLOCK / 2 - 10, 140]]} lit={isNow(0, 'xor')} />
        </g>
      )}
      {ctr && (
        <g>
          <SvgLabel x={20} y={18}>
            Nonce
          </SvgLabel>
          <SvgBlock x={20} y={24} bytes={trace.iv.slice(0, 8)} look="violet" count={8} />
        </g>
      )}
      {trace.mode === 'ecb' && (
        <text x={20} y={180} fontFamily="var(--font-sans)" fontSize={13} fill="var(--muted)">
          <tspan x={20}>No IV: every</tspan>
          <tspan x={20} dy={17}>block stands</tspan>
          <tspan x={20} dy={17}>alone</tspan>
        </text>
      )}

      {trace.plain.map((block, i) => {
        const x = colX(i);
        const mid = x + BLOCK / 2;
        if (!ctr) {
          // ECB and CBC: P at the top, (CBC: XOR), AES, C at the bottom.
          const aesY = 190;
          const cY = 250;
          const cipherShown = progress(i) >= perBlock;
          return (
            <g key={i}>
              <SvgLabel x={x} y={16} strong>{`P${i + 1}`}</SvgLabel>
              <SvgBlock x={x} y={22} bytes={block} look="plain" asText lookOf={plainLook(i)} />
              {trace.mode === 'cbc' ? (
                <>
                  <Wire points={[[mid, 22 + BLOCK], [mid, 130]]} lit={isNow(i, 'xor')} />
                  <XorNode cx={mid} cy={140} phase={phase(i, 'xor', 1)} />
                  <Wire points={[[mid, 150], [mid, aesY]]} lit={isNow(i, 'encrypt')} />
                </>
              ) : (
                <Wire points={[[mid, 22 + BLOCK], [mid, aesY]]} lit={isNow(i, 'encrypt')} />
              )}
              <ArrowHead x={mid} y={aesY} direction="down" lit={isNow(i, 'encrypt')} />
              <OpBox cx={mid} cy={aesY + 15} w={BLOCK} h={30} phase={phase(i, 'encrypt', perBlock)}>
                AES
              </OpBox>
              {/* The key goes into every AES box. */}
              <rect x={x - 26.5} y={aesY + 5.5} width={18} height={20} rx={2} fill="var(--key)" fillOpacity={0.24} stroke="var(--key)" />
              <text x={x - 17.5} y={aesY + 20} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={12} fontWeight={700} fill="var(--ink)">
                K
              </text>
              <line x1={x - 8} y1={aesY + 15} x2={x} y2={aesY + 15} stroke="var(--key)" strokeWidth={1.5} />
              <Wire points={[[mid, aesY + 30], [mid, cY]]} lit={isNow(i, 'encrypt')} />
              <SvgBlock x={x} y={cY} bytes={cipherShown ? trace.cipher[i] : []} look={isNow(i, 'encrypt') ? 'now' : 'cipher'} />
              <SvgLabel x={x} y={cY + BLOCK + 18} strong>{`C${i + 1}`}</SvgLabel>
              {trace.mode === 'ecb' && cipherShown && twinOf[i] >= 0 && (
                <SvgLabel x={x + 26} y={cY + BLOCK + 18}>{`same as C${twinOf[i] + 1}`}</SvgLabel>
              )}
              {/* CBC: this ciphertext block is XORed into the next plaintext block. */}
              {trace.mode === 'cbc' && i < n - 1 && (
                <Wire
                  points={[[x + BLOCK, cY + BLOCK / 2], [x + BLOCK + 31, cY + BLOCK / 2], [x + BLOCK + 31, 140], [colX(i + 1) + BLOCK / 2 - 10, 140]]}
                  lit={isNow(i + 1, 'xor')}
                  dashed={!cipherShown}
                />
              )}
            </g>
          );
        }
        // CTR: counter, AES, keystream, then the XOR with P beside it.
        const aesY = 140;
        const ksY = 200;
        const xorY = 318;
        const cY = 350;
        const streamShown = progress(i) >= 1;
        const cipherShown = progress(i) >= 2;
        const counter = trace.aesIn[i];
        return (
          <g key={i}>
            <SvgLabel x={x} y={16} strong>{`Counter ${i + 1}`}</SvgLabel>
            <SvgBlock x={x} y={22} bytes={counter} look="violet" lookOf={(j) => (j >= 8 && isNow(i, 'keystream') ? 'now' : undefined)} />
            <Wire points={[[mid, 22 + BLOCK], [mid, aesY]]} lit={isNow(i, 'keystream')} />
            <ArrowHead x={mid} y={aesY} direction="down" lit={isNow(i, 'keystream')} />
            <OpBox cx={mid} cy={aesY + 15} w={BLOCK} h={30} phase={phase(i, 'keystream', 1)}>
              AES
            </OpBox>
            <rect x={x - 26.5} y={aesY + 5.5} width={18} height={20} rx={2} fill="var(--key)" fillOpacity={0.24} stroke="var(--key)" />
            <text x={x - 17.5} y={aesY + 20} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={12} fontWeight={700} fill="var(--ink)">
              K
            </text>
            <line x1={x - 8} y1={aesY + 15} x2={x} y2={aesY + 15} stroke="var(--key)" strokeWidth={1.5} />
            <Wire points={[[mid, aesY + 30], [mid, ksY]]} lit={isNow(i, 'keystream')} />
            <SvgLabel x={x} y={ksY - 4}>Keystream</SvgLabel>
            <SvgBlock
              x={x}
              y={ksY + 2}
              bytes={streamShown ? trace.aesOut[i] : []}
              look={isNow(i, 'keystream') ? 'now' : 'mid'}
              lookOf={(j) => (streamShown && j >= block.length ? 'hidden' : undefined)}
            />
            <Wire points={[[mid, ksY + 2 + BLOCK], [mid, xorY - 10]]} lit={isNow(i, 'xor')} />
            <XorNode cx={mid} cy={xorY} phase={phase(i, 'xor', 2)} />
            <SvgLabel x={x + 100} y={xorY - BLOCK / 2 - 6} strong>{`P${i + 1}`}</SvgLabel>
            <SvgBlock x={x + 100} y={xorY - BLOCK / 2} bytes={block} look="plain" asText />
            <Wire points={[[x + 100, xorY], [mid + 10, xorY]]} lit={isNow(i, 'xor')} />
            <Wire points={[[mid, xorY + 10], [mid, cY]]} lit={isNow(i, 'xor')} />
            <SvgBlock x={x} y={cY} bytes={cipherShown ? trace.cipher[i] : []} look={isNow(i, 'xor') ? 'now' : 'cipher'} />
            <SvgLabel x={x} y={cY + BLOCK + 18} strong>{`C${i + 1}`}</SvgLabel>
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- The picture test ---------- */

/** Turns a colour token into numbers by painting one pixel with it. */
function rgbOf(ctx: CanvasRenderingContext2D, color: string): [number, number, number] {
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = color.trim();
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

/**
 * One byte per pixel, drawn as a shade between the board colour (0) and the
 * ink colour (255). Drawn in an effect, and again if the theme changes.
 */
function PixelCanvas({ bytes, label }: { bytes: Bytes; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const draw = () => {
      const style = getComputedStyle(canvas);
      const ink = rgbOf(ctx, style.getPropertyValue('--ink'));
      const back = rgbOf(ctx, style.getPropertyValue('--sunken'));
      const image = ctx.createImageData(IMAGE_WIDTH, IMAGE_HEIGHT);
      for (let i = 0; i < IMAGE_WIDTH * IMAGE_HEIGHT; i++) {
        const a = (bytes[i] ?? 0) / 255;
        for (let k = 0; k < 3; k++) image.data[4 * i + k] = Math.round(back[k] + (ink[k] - back[k]) * a);
        image.data[4 * i + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
    };
    draw();
    const observer = new MutationObserver(draw);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    return () => observer.disconnect();
  }, [bytes]);
  return (
    <canvas
      ref={ref}
      width={IMAGE_WIDTH}
      height={IMAGE_HEIGHT}
      role="img"
      aria-label={label}
      className="block h-auto w-full rounded-md border border-line bg-sunken"
      style={{ imageRendering: 'pixelated', aspectRatio: `${IMAGE_WIDTH} / ${IMAGE_HEIGHT}` }}
    />
  );
}

function PictureTest({ keyBytes, iv }: { keyBytes: Bytes; iv: Bytes }) {
  const keyHex = hexOf(keyBytes);
  const ivHex = hexOf(iv);
  // The hex strings stand for the bytes, so the images are only encrypted again when they change.
  const images = useMemo(() => encryptImage(parseHex(keyHex, 'key').bytes!, parseHex(ivHex, 'iv').bytes!), [keyHex, ivHex]);
  const panels: { id: 'plain' | ModeId; title: string; hint: string }[] = [
    { id: 'plain', title: 'The picture', hint: 'one byte per pixel' },
    { id: 'ecb', title: 'Encrypted with ECB', hint: 'the padlock still shows' },
    { id: 'cbc', title: 'Encrypted with CBC', hint: 'noise' },
    { id: 'ctr', title: 'Encrypted with CTR', hint: 'noise' },
  ];
  return (
    <Card title="The picture test" subtitle={`A ${IMAGE_WIDTH} by ${IMAGE_HEIGHT} picture, 512 blocks of 16 pixels, encrypted with the key and IV above`}>
      <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {panels.map((panel) => (
          <figure key={panel.id} className="m-0 flex min-w-0 flex-col gap-2">
            <div className="stage-grid rounded-xl border border-line p-3">
              <PixelCanvas bytes={images[panel.id]} label={`${panel.title}: ${panel.hint}`} />
            </div>
            <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
              <span className="font-semibold text-ink">{panel.title}</span>
              <span className="text-muted">
                {distinctBlocks(images[panel.id])} different blocks of 512
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="m-0 mt-5 max-w-[72ch] text-base leading-relaxed text-ink-2">
        Each row of the picture is 128 pixels, so 8 blocks. Every block of 16 background pixels is the same, so ECB turns
        each one into the same 16 bytes: the background becomes one repeated stripe pattern, the padlock body another,
        and the outline is plain to see. The picture has only a few different blocks, and so does its ECB version. CBC
        mixes in the block before, and CTR a counter, so every block comes out different and the picture is gone.
      </p>
    </Card>
  );
}

/* ---------- One flipped bit ---------- */

function FlipPanel({ result, block }: { result: FlipResult; block: number }) {
  const name = { ecb: 'ECB', cbc: 'CBC', ctr: 'CTR' }[result.mode];
  return (
    <Panel title={name} hint={result.paddingOk ? undefined : 'padding now invalid'}>
      <div className="scroll-thin flex flex-col gap-2 overflow-x-auto pb-1">
        {result.after.map((plain, i) => {
          const bits = result.changedBits[i];
          return (
            <div key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="w-8 shrink-0 font-mono text-sm text-ink-2">P{i + 1}</span>
              <span className="flex shrink-0 gap-0.5" role="img" aria-label={`Block ${i + 1}: ${bits} bits changed`}>
                {Array.from({ length: 16 }, (_, j) => {
                  const byte = plain[j];
                  if (byte === undefined) return <span key={j} className="h-7 w-5" />;
                  const changed = byte !== result.before[i][j];
                  return (
                    <span
                      key={j}
                      className={cx(
                        'flex h-7 w-5 items-center justify-center rounded-sm border font-mono text-xs transition-colors duration-200',
                        changed ? 'border-swap bg-danger-soft text-ink' : 'border-line bg-raised text-ink-2',
                      )}
                    >
                      {glyph(byte)}
                    </span>
                  );
                })}
              </span>
              <span className={cx('text-sm', bits ? 'text-ink' : 'text-muted')}>
                {bits === 0 ? 'unchanged' : `${bits} ${bits === 1 ? 'bit' : 'bits'} changed`}
                {i === block && bits > 0 ? ' (the flipped block)' : ''}
              </span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function FlipCard({ keyBytes, iv, message }: { keyBytes: Bytes; iv: Bytes; message: Bytes }) {
  const blocks = Math.max(1, Math.ceil((message.length + 1) / 16));
  const [block, setBlock] = useState('0');
  const [byte, setByte] = useState('5');
  const b = Math.min(Number(block), blocks - 1);
  // CTR has no padding, so its last block may be shorter: keep the flip inside the message there.
  const results = (['ecb', 'cbc', 'ctr'] as ModeId[]).map((mode) => {
    const length = mode === 'ctr' ? message.length : blocks * 16;
    const at = Math.min(16 * b + Number(byte), length - 1);
    return { mode, block: Math.floor(at / 16), result: flipBit(mode, keyBytes, iv, message, Math.floor(at / 16), at % 16, 7) };
  });
  return (
    <Card title="Flip one ciphertext bit" subtitle="An attacker changes one bit on the way. What does the receiver decrypt?">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <SelectField
          label="Ciphertext block"
          value={String(b)}
          onChange={setBlock}
          options={Array.from({ length: blocks }, (_, i) => ({ id: String(i), label: `C${i + 1}` }))}
        />
        <SelectField
          label="Byte in the block"
          value={byte}
          onChange={setByte}
          options={Array.from({ length: 16 }, (_, i) => ({ id: String(i), label: `Byte ${i + 1}` }))}
        />
        <p className="m-0 max-w-[60ch] pb-2 text-sm text-muted">The lowest bit of that byte is flipped, then each mode decrypts.</p>
      </div>
      <div className="mt-5 grid gap-4 2xl:grid-cols-3">
        {results.map((entry) => (
          <FlipPanel key={entry.mode} result={entry.result} block={entry.block} />
        ))}
      </div>
      <p className="m-0 mt-5 max-w-[72ch] text-base leading-relaxed text-ink-2">
        ECB: the flipped block decrypts to noise and nothing else changes. CBC: the flipped block turns to noise, and the
        same bit flips in the next block, because that block is XORed with this ciphertext. CTR: only the one bit flips,
        right where it was flipped. None of the three notices the change, and CBC and CTR even let an attacker choose
        which bit flips. That is why real systems add a message authentication code, and why CBC padding can be attacked.
      </p>
    </Card>
  );
}

/* ---------- The page ---------- */

export function ModesPage() {
  const [mode, setMode] = useState<ModeId>('cbc');
  const [message, setMessage] = useState(REPEATS);
  const [keyText, setKeyText] = useState(DEFAULT_KEY);
  const [ivText, setIvText] = useState(DEFAULT_IV);

  const key = parseHex(keyText, 'key', 16);
  const iv = parseHex(ivText, 'IV', 16);
  const messageBytes = useMemo(() => bytesOfText(message), [message]);
  const messageError =
    message.length === 0
      ? 'Type a message to encrypt.'
      : messageBytes.length > MESSAGE_MAX
        ? `The message is ${messageBytes.length} bytes. Keep it to ${MESSAGE_MAX} bytes so that, with its padding, it fits in four blocks.`
        : undefined;
  const error = key.error ?? iv.error ?? messageError;
  const keyHex = key.bytes ? hexOf(key.bytes) : '';
  const ivHex = iv.bytes ? hexOf(iv.bytes) : '';

  const trace = useMemo(
    () => (error ? undefined : runChain(mode, parseHex(keyHex, 'key').bytes!, parseHex(ivHex, 'iv').bytes!, messageBytes)),
    [error, mode, keyHex, ivHex, messageBytes],
  );
  const steps = trace?.steps ?? [];
  const log = useMemo(() => (trace ? chainTrace(trace) : undefined), [trace]);
  const player = usePlayer(steps.length, trace);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const blocksDone = trace ? new Set(steps.slice(0, player.step).filter((s) => s.kind === (mode === 'ctr' ? 'xor' : 'encrypt')).map((s) => s.block)).size : 0;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Block ciphers']}
        title="Block cipher modes"
        aka="Modes of operation: ECB, CBC, CTR"
        summary="A block cipher scrambles exactly 16 bytes. A mode says how to use it on a longer message, and the wrong mode gives the message away even when the cipher is perfect."
        stats={[
          { label: 'Block', value: '16 bytes' },
          { label: 'Cipher here', value: 'AES-128' },
          { label: 'Standard', value: 'NIST SP 800-38A' },
          { label: 'Never use', value: 'ECB' },
        ]}
        simplified="The key and IV here are fixed example values you can edit, and the step-by-step message is kept to four blocks. None of these modes detects tampering: real systems use a fresh random IV or a never-repeated nonce for every message, and an authenticated mode such as GCM."
      />

      <Card title="Message, key and IV">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <ControlLabel label="Mode">
            <Segmented label="Mode" options={MODES} current={mode} onChange={setMode} />
          </ControlLabel>
          <TextField
            label={`Message (up to ${MESSAGE_MAX} characters)`}
            value={message}
            onChange={setMessage}
            tone="plain"
            maxLength={MESSAGE_MAX + 8}
            className="w-full max-w-xl"
          />
          <TextField label="Key (16 bytes as hex)" value={keyText} onChange={setKeyText} tone="key" maxLength={48} className="w-full max-w-sm" />
          <TextField
            label="IV (16 bytes as hex)"
            value={ivText}
            onChange={setIvText}
            maxLength={48}
            className="w-full max-w-sm"
            help={mode === 'ecb' ? 'ECB does not use it.' : mode === 'ctr' ? 'CTR uses the first 8 bytes as the nonce.' : 'A fresh random IV goes with every message.'}
          />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setMode(preset.mode);
                setMessage(preset.message);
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
            <Swatch className="bg-violet">IV, nonce or counter</Swatch>
            <Swatch className="bg-bar">Keystream</Swatch>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-cipher">Ciphertext</Swatch>
          </Legend>
        }
      >
        {!trace ? (
          <StepNote error>Fix the input above to see the steps.</StepNote>
        ) : (
          <div role="region" aria-label="Block cipher modes, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={modeCode[mode]} pseudocode={modePseudocode[mode]} line={current?.line ?? -1} />}>
              <Board follow={current && current.block >= 0 ? chainFocus(trace, current.block) : player.step === 0 ? 0 : undefined}>
                <ChainPicture trace={trace} step={player.step} />
              </Board>
              <StepNote>
                {current ? (
                  <>
                    <span className="font-semibold">{current.title}.</span> {current.note}
                  </>
                ) : (
                  `Press play or step forward to encrypt the message in ${mode.toUpperCase()} mode, one block at a time.`
                )}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Message" value={`${trace.message.length} bytes`} />
                <Counter label="Padding" value={mode === 'ctr' ? 'none' : `${trace.padding} bytes`} />
                <Counter label="Blocks encrypted" value={`${blocksDone} of ${trace.plain.length}`} />
              </CounterRow>
              {player.step === steps.length && (
                <p className="m-0 flex flex-wrap items-center gap-2 text-base text-ink-2">
                  <Tag>ciphertext</Tag>
                  <span className="font-mono break-all text-ink">{hexOf(trace.cipher.flat(), ' ')}</span>
                </p>
              )}
            </SimLayout>
          </div>
        )}
      </Card>

      {key.bytes && iv.bytes && <PictureTest keyBytes={key.bytes} iv={iv.bytes} />}
      {key.bytes && iv.bytes && !messageError && <FlipCard keyBytes={key.bytes} iv={iv.bytes} message={messageBytes} />}

      <HowItWorks
        steps={[
          'A block cipher like AES turns 16 bytes into 16 bytes with a key. A longer message is cut into blocks, and the mode decides how they are joined.',
          'ECB encrypts each block on its own. Equal plaintext blocks give equal ciphertext blocks, so patterns in the message show through.',
          'CBC XORs each plaintext block with the ciphertext block before it (the first with a random IV) before encrypting. Equal blocks no longer look equal.',
          'ECB and CBC need whole blocks, so the message is padded. PKCS#7 adds n bytes of value n, and the receiver checks and removes them.',
          'CTR encrypts a counter instead of the message and XORs the result in, like a stream cipher. It needs no padding, but a nonce must never be used twice with the same key.',
          'None of these modes notices tampering. Real systems use an authenticated mode such as GCM, or add a MAC.',
        ]}
      />
    </>
  );
}
