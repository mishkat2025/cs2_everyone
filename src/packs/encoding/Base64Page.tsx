// The Base64 page: a row of 24 bits cut into bytes on one side and into
// groups of six on the other, with the alphabet that names each group.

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
  PageHeader,
  Panel,
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { ALPHABET, MAX_BYTES, MAX_CHARS, bytesToText, decodeTrace, encodeTrace, type B64Step, type B64Trace } from './base64';
import { decodePseudocode, decodeSources, encodePseudocode, encodeSources } from './base64Code';
import { Cell, Examples, RowLabel, SvgBox, type SvgLook } from './parts';
import { base64Trace } from './trace';

type Mode = 'encode' | 'decode';

const PRESETS: { label: string; mode: Mode; text: string }[] = [
  { label: 'Man: three bytes, no padding', mode: 'encode', text: 'Man' },
  { label: 'Ma: two bytes, one =', mode: 'encode', text: 'Ma' },
  { label: 'M: one byte, two =', mode: 'encode', text: 'M' },
  { label: 'café €5: letters longer than one byte', mode: 'encode', text: 'café €5' },
  { label: 'Decode Zm9vYmFy', mode: 'decode', text: 'Zm9vYmFy' },
  { label: 'Decode /+8= (not text)', mode: 'decode', text: '/+8=' },
];

/** A pretend login header, as it would cross the network without TLS. */
const HEADER_VALUE = 'YWxpY2U6dHVsaXBzMTIz';

const NO_STEPS: B64Step[] = [];

/** What a byte looks like in a box: the character if it has one, else two hex digits. */
const byteFace = (byte: number) =>
  byte === 32 ? '␣' : byte > 32 && byte < 127 ? String.fromCharCode(byte) : byte.toString(16).padStart(2, '0').toUpperCase();

export function Base64Page() {
  const [mode, setMode] = useState<Mode>('encode');
  const [text, setText] = useState('Many hands');

  const result = useMemo(() => (mode === 'encode' ? encodeTrace(text) : decodeTrace(text)), [mode, text]);
  const trace = result.ok ? result.trace : undefined;
  const steps = trace ? trace.steps : NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? base64Trace(trace) : undefined), [trace]);

  /** Switching direction carries the answer across, so the visitor can undo what they just did. */
  const switchMode = (next: Mode) => {
    if (next === mode) return;
    if (trace) setText(next === 'decode' ? trace.text : (bytesToText(trace.bytes) ?? 'Man'));
    setMode(next);
  };

  const produced = current ? current.produced : 0;

  return (
    <>
      <PageHeader
        tags={['Security', 'Encoding and hiding']}
        title="Base64"
        summary="A way to write any bytes using only 64 safe characters, so they survive places that expect text: email, web addresses, JSON. It is a change of spelling, not a lock. Anyone can turn it back."
        stats={[
          { label: 'In', value: '3 bytes' },
          { label: 'Out', value: '4 characters' },
          { label: 'Size', value: '+33%' },
          { label: 'Key', value: 'None' },
          { label: 'Standard', value: 'RFC 4648' },
        ]}
      />

      <Card title={mode === 'encode' ? 'Text to encode' : 'Base64 to decode'}>
        <div className="flex flex-wrap items-end gap-5">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Direction</span>
            <Segmented
              label="Direction"
              options={[
                { id: 'encode', label: 'Encode' },
                { id: 'decode', label: 'Decode' },
              ]}
              current={mode}
              onChange={switchMode}
            />
          </div>
          <TextField
            label={mode === 'encode' ? 'Text' : 'Base64'}
            tone={mode === 'encode' ? 'plain' : 'cipher'}
            value={text}
            onChange={setText}
            className="flex-1 basis-72"
            maxLength={60}
            placeholder={mode === 'encode' ? 'Man' : 'TWFu'}
          />
        </div>
        <p className="m-0 mt-2 text-sm text-muted">
          {mode === 'encode'
            ? `Up to ${MAX_BYTES} bytes. The text is first turned into bytes with UTF-8, the usual way to store text.`
            : `Up to ${MAX_CHARS} characters, in groups of four. Spaces are ignored.`}
        </p>
        {!result.ok && <ErrorNote>{result.error}</ErrorNote>}
        <Examples
          presets={PRESETS}
          onPick={(preset) => {
            setMode(preset.mode);
            setText(preset.text);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Bytes</Swatch>
            <Swatch className="bg-cipher">Base64 characters</Swatch>
            <Swatch className="bg-compare">Being worked on</Swatch>
            {mode === 'decode' && <Swatch className="bg-swap">Thrown away</Swatch>}
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Base64, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout
              code={
                <CodePanel
                  sources={mode === 'encode' ? encodeSources : decodeSources}
                  pseudocode={mode === 'encode' ? encodePseudocode : decodePseudocode}
                  line={current ? current.line : -1}
                />
              }
            >
              <div className="grid gap-4 lg:grid-cols-2">
                {mode === 'encode' ? (
                  <>
                    <ByteStrip trace={trace} shown={trace.bytes.length} group={current?.group ?? 0} title="Text, as bytes" />
                    <CharStrip trace={trace} shown={produced} group={-1} title="Base64 so far" />
                  </>
                ) : (
                  <>
                    <CharStrip trace={trace} shown={trace.text.length} group={current?.group ?? 0} title="Base64" />
                    <ByteStrip trace={trace} shown={produced} group={-1} title="Bytes so far" />
                  </>
                )}
              </div>

              <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-3">
                <Ribbon trace={trace} step={current} />
              </div>

              <StepNote>
                {current
                  ? current.note
                  : mode === 'encode'
                    ? 'Press play, or step forward, to watch three bytes at a time be regrouped into four characters.'
                    : 'Press play, or step forward, to watch four characters at a time be turned back into bytes.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <AlphabetGrid
                highlight={
                  current && (current.kind === 'lookup' || current.kind === 'value')
                    ? ALPHABET.indexOf(trace.groups[current.group].chars[current.slot])
                    : -1
                }
              />

              <CounterRow>
                <Counter label="Bytes" value={mode === 'encode' ? trace.bytes.length : produced} />
                <Counter label="Characters" value={mode === 'encode' ? produced : trace.text.length} />
                <Counter label="Group" value={`${(current?.group ?? 0) + 1} of ${trace.groups.length}`} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the input above to see the steps.</p>
        )}
      </Card>

      <Card title="Encoding is not encryption" subtitle="Base64 has no key, so it keeps nothing secret.">
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <p className="m-0 mb-3 max-w-[72ch] text-base leading-relaxed text-ink-2">
              A pretend web browser logs in to mail.example.com with the oldest login method on the web. It joins the
              name and the password with a colon, Base64s the result and sends it in a header. To a person it looks
              scrambled. It is not.
            </p>
            <div className="scroll-thin overflow-x-auto rounded-lg border border-line bg-sunken p-4 font-mono text-sm leading-6 text-ink-2">
              <div className="whitespace-nowrap">GET /inbox HTTP/1.1</div>
              <div className="whitespace-nowrap">Host: mail.example.com</div>
              <div className="whitespace-nowrap">
                Authorization: Basic <span className="rounded-sm border border-cipher bg-cipher-soft px-1 text-ink">{HEADER_VALUE}</span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button
                onClick={() => {
                  setMode('decode');
                  setText(HEADER_VALUE);
                }}
              >
                Decode this header step by step
              </Button>
              <span className="text-sm text-muted">Anyone who sees the request can do the same.</span>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <RowLabel>It decodes to</RowLabel>
              <span className="rounded-md border border-plain bg-plain-soft px-2 py-1 font-mono text-base font-semibold text-ink">
                {HEADER_PLAIN}
              </span>
            </div>
          </div>

          <div className="min-w-0 grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
            <Panel title="Encoding" hint="Base64, hex">
              <p className="m-0 text-sm leading-relaxed text-ink-2">
                No key. Anyone can reverse it. Its job is to carry bytes through a channel that only accepts text.
              </p>
            </Panel>
            <Panel title="Encryption" hint="AES, RSA">
              <p className="m-0 text-sm leading-relaxed text-ink-2">
                Needs a key. Without the key the output cannot be turned back. Its job is to keep data secret.
              </p>
            </Panel>
            <Panel title="The fix" hint="TLS">
              <p className="m-0 text-sm leading-relaxed text-ink-2">
                Send the request inside an encrypted connection (HTTPS), and never count Base64 as protection for a
                password, a token or a file.
              </p>
            </Panel>
          </div>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'Computers store everything as bytes, each 8 bits. Many old systems only pass on letters, digits and a few signs, and damage anything else.',
          'Base64 takes the bytes three at a time and writes their 24 bits in one row.',
          'It cuts the same row into four groups of 6 bits. Six bits make a number from 0 to 63.',
          'Each number picks one character from a fixed list of 64: A to Z, a to z, 0 to 9, + and /.',
          'If the last group has only one or two bytes, zero bits fill the gap and = signs fill the group of four, so the decoder knows how many bytes are real.',
          'Decoding runs the same table backwards. There is no key, which is why Base64 hides nothing.',
        ]}
      />
    </>
  );
}

const HEADER_PLAIN = (() => {
  const decoded = decodeTrace(HEADER_VALUE);
  return decoded.ok ? (bytesToText(decoded.trace.bytes) ?? '') : '';
})();

/** The bytes of the message in a row, with the group being worked on underlined. */
function ByteStrip({ trace, shown, group, title }: { trace: B64Trace; shown: number; group: number; title: string }) {
  return (
    <div className="min-w-0">
      <RowLabel>{title}</RowLabel>
      <div className="mt-1.5 flex flex-wrap gap-x-1 gap-y-2">
        {trace.bytes.map((byte, index) => (
          <span
            key={index}
            className={cx(
              'inline-flex flex-col items-center gap-0.5 border-b-[3px] pb-1 transition-colors duration-200',
              Math.floor(index / 3) === group ? 'border-accent' : 'border-transparent',
            )}
          >
            <Cell tone={index < shown ? 'plain' : 'empty'}>{index < shown ? byteFace(byte) : ''}</Cell>
            <span className="font-mono text-xs text-muted">{index < shown ? byte : ''}&nbsp;</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** The Base64 characters in a row, with the group being worked on underlined. */
function CharStrip({ trace, shown, group, title }: { trace: B64Trace; shown: number; group: number; title: string }) {
  return (
    <div className="min-w-0">
      <RowLabel>{title}</RowLabel>
      <div className="mt-1.5 flex flex-wrap gap-x-1 gap-y-2">
        {[...trace.text].map((ch, index) => (
          <span
            key={index}
            className={cx(
              'inline-flex flex-col items-center gap-0.5 border-b-[3px] pb-1 transition-colors duration-200',
              Math.floor(index / 4) === group ? 'border-accent' : 'border-transparent',
            )}
          >
            <Cell tone={index >= shown ? 'empty' : ch === '=' ? 'idle' : 'cipher'}>{index < shown ? ch : ''}</Cell>
            <span className="font-mono text-xs text-muted">&nbsp;</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** How each part of the ribbon looks at one step. */
interface RibbonLooks {
  bytes: SvgLook[];
  bits: SvgLook[];
  sextets: SvgLook[];
  chars: SvgLook[];
}

function ribbonLooks(trace: B64Trace, step: B64Step | undefined): RibbonLooks {
  const group = trace.groups[step?.group ?? 0];
  const have = group.bytes.length;
  const kind = step?.kind;
  const slot = step?.slot ?? 0;
  const three = [0, 1, 2];
  const four = [0, 1, 2, 3];
  const all = Array.from({ length: 24 }, (_, i) => i);

  if (trace.mode === 'encode') {
    const resolved = kind === 'lookup' ? slot : kind === 'equals' || kind === 'done' ? 4 : -1;
    return {
      bytes: three.map((j) => (j >= have ? 'none' : kind === 'take' ? 'current' : 'plain')),
      bits: all.map((i) => {
        if (i >= group.usedBits) return 'none';
        if (!kind) return 'hidden';
        if (i >= group.dataBits) return kind === 'take' ? 'hidden' : kind === 'fill' ? 'current' : 'idle';
        return kind === 'lookup' && Math.floor(i / 6) === slot ? 'current' : 'plain';
      }),
      sextets: four.map((k) => (k > have ? 'none' : k < resolved || resolved === 4 ? 'idle' : k === resolved ? 'current' : 'hidden')),
      chars: four.map((k) => {
        if (k > have) return kind === 'equals' ? 'current' : kind === 'done' ? 'idle' : 'hidden';
        return k <= resolved || resolved === 4 ? 'cipher' : 'hidden';
      }),
    };
  }

  const real = group.usedBits / 6;
  const valued = kind === 'value' ? slot : kind === 'drop' || kind === 'byte' || kind === 'done' ? 4 : -1;
  const made = kind === 'byte' ? slot : kind === 'done' ? 3 : -1;
  return {
    chars: four.map((k) => {
      if (group.chars[k] === '=') return kind === 'take' ? 'current' : 'idle';
      return kind === 'take' || (kind === 'value' && k === slot) ? 'current' : 'cipher';
    }),
    sextets: four.map((k) => (k >= real ? 'none' : valued === 4 || k < valued ? 'idle' : k === valued ? 'current' : 'hidden')),
    bits: all.map((i) => {
      if (i >= group.usedBits) return 'none';
      if (valued < 0) return 'hidden';
      if (kind === 'value') return Math.floor(i / 6) > slot ? 'hidden' : Math.floor(i / 6) === slot ? 'current' : 'idle';
      if (i >= group.dataBits) return kind === 'drop' ? 'changed' : 'none';
      return kind === 'byte' && Math.floor(i / 8) === slot ? 'current' : 'plain';
    }),
    bytes: three.map((j) => (j >= have ? 'none' : made === 3 || j < made ? 'plain' : j === made ? 'current' : 'hidden')),
  };
}

const W = 880;
const PITCH = 34;
const LEFT = (W - 24 * PITCH) / 2;

/** Where each row sits. Decoding turns the picture upside down so the input is always on top. */
const LAYOUT = {
  encode: { bytesY: 26, bitsY: 86, sextY: 136, charY: 190, top: 'Three bytes, 8 bits each', bottom: 'Four characters, 6 bits each' },
  decode: { charY: 26, sextY: 80, bitsY: 132, bytesY: 182, top: 'Four characters, 6 bits each', bottom: 'Three bytes, 8 bits each' },
};

/** The 24 bits of one group, with the bytes they come from and the characters they become. */
export function Ribbon({ trace, step }: { trace: B64Trace; step: B64Step | undefined }) {
  const group = trace.groups[step?.group ?? 0];
  const looks = ribbonLooks(trace, step);
  const at = LAYOUT[trace.mode];
  const encode = trace.mode === 'encode';
  const row = group.bits.join('');
  // The brackets join the bit row to the row of boxes on each side of it.
  const bracket = (x: number, width: number, fromY: number, toY: number) => `M ${x} ${fromY} V ${toY} H ${x + width} V ${fromY}`;
  const bitsTop = at.bitsY;
  const bitsBottom = at.bitsY + 30;

  return (
    <svg
      viewBox={`0 0 ${W} 250`}
      className="w-full min-w-[720px]"
      role="img"
      aria-label={`Group ${(step?.group ?? 0) + 1}: ${group.bytes.length} bytes on one side, the characters ${group.chars.join(' ')} on the other, joined by a row of 24 bits.`}
    >
      <text x={LEFT + 2} y={14} fontSize={13} fill="var(--muted)" fontFamily="var(--font-sans)">
        {at.top}
      </text>
      <text x={LEFT + 2} y={244} fontSize={13} fill="var(--muted)" fontFamily="var(--font-sans)">
        {at.bottom}
      </text>

      {/* The bytes: each spans eight bit cells. */}
      {[0, 1, 2].map((j) => {
        const x = LEFT + j * 8 * PITCH + 2;
        const byte = group.bytes[j];
        const visible = looks.bytes[j] !== 'hidden' && looks.bytes[j] !== 'none';
        return (
          <g key={`byte-${j}`}>
            <SvgBox
              x={x}
              y={at.bytesY}
              w={8 * PITCH - 4}
              h={40}
              look={looks.bytes[j]}
              text={looks.bytes[j] === 'none' ? 'no byte' : visible ? `${byteFace(byte)}  =  ${byte}` : undefined}
            />
            <path
              d={encode ? bracket(x, 8 * PITCH - 4, bitsTop - 4, bitsTop - 12) : bracket(x, 8 * PITCH - 4, bitsBottom + 4, bitsBottom + 12)}
              fill="none"
              stroke={looks.bytes[j] === 'none' ? 'var(--line-strong)' : 'var(--plain)'}
              strokeWidth={1.5}
            />
          </g>
        );
      })}

      {/* The 24 bits. */}
      {group.bits.map((bit, i) => (
        <SvgBox
          key={`bit-${i}`}
          x={LEFT + i * PITCH + 2}
          y={at.bitsY}
          w={PITCH - 4}
          h={30}
          look={looks.bits[i]}
          text={looks.bits[i] === 'hidden' || (looks.bits[i] === 'none' && i >= group.usedBits) ? undefined : String(bit)}
        />
      ))}

      {/* The groups of six, each with its number, and the character that number picks. */}
      {[0, 1, 2, 3].map((k) => {
        const x = LEFT + k * 6 * PITCH + 2;
        const look = looks.sextets[k];
        const six = row.slice(6 * k, 6 * k + 6);
        const charLook = looks.chars[k];
        const middle = x + (6 * PITCH - 4) / 2;
        return (
          <g key={`six-${k}`}>
            <path
              d={encode ? bracket(x, 6 * PITCH - 4, bitsBottom + 4, bitsBottom + 12) : bracket(x, 6 * PITCH - 4, bitsTop - 4, bitsTop - 12)}
              fill="none"
              stroke={look === 'none' ? 'var(--line-strong)' : 'var(--cipher)'}
              strokeWidth={1.5}
            />
            <SvgBox
              x={x + 30}
              y={at.sextY}
              w={6 * PITCH - 64}
              h={34}
              look={look}
              text={look === 'none' ? 'no bits' : look === 'hidden' ? undefined : `${six}  =  ${parseInt(six, 2)}`}
            />
            <line
              x1={middle}
              x2={middle}
              y1={encode ? at.sextY + 34 : at.charY + 40}
              y2={encode ? at.charY : at.sextY}
              stroke="var(--line-strong)"
              strokeWidth={1.5}
            />
            <SvgBox
              x={middle - 22}
              y={at.charY}
              w={44}
              h={40}
              look={charLook}
              fontSize={20}
              text={charLook === 'hidden' ? undefined : group.chars[k]}
            />
          </g>
        );
      })}
    </svg>
  );
}

/** All 64 characters with their numbers. The one being looked up is lit. */
function AlphabetGrid({ highlight }: { highlight: number }) {
  return (
    <Panel title="The Base64 alphabet" hint="64 characters, numbered 0 to 63">
      <div className="grid grid-cols-8 gap-1 sm:grid-cols-16" role="img" aria-label="The 64 Base64 characters in order: A to Z, a to z, 0 to 9, plus and slash.">
        {[...ALPHABET].map((ch, index) => (
          <span
            key={ch}
            className={cx(
              'flex flex-col items-center rounded-md border py-0.5 transition-colors duration-200',
              index === highlight ? 'border-compare bg-compare text-on-signal' : 'border-line bg-surface text-ink',
            )}
          >
            <span className={cx('font-mono text-xs', index === highlight ? 'text-on-signal' : 'text-muted')}>{index}</span>
            <span className="font-mono text-base leading-5 font-semibold">{ch}</span>
          </span>
        ))}
      </div>
    </Panel>
  );
}
