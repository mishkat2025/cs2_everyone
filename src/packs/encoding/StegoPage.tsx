// The steganography page: a 16 by 16 picture, the message bits going into
// the lowest bit of its colour values one at a time, and the reader pulling
// them back out.

import { useMemo, useState, type ReactNode } from 'react';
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
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Cell, Examples, RowLabel, SvgBox, byteBits, type CellTone, type SvgLook } from './parts';
import { MAX_MESSAGE, PICTURES, SIZE, VALUES, onesIn, placeOf, readByte, runStego, type PictureId, type StegoStep, type StegoTrace } from './stego';
import { stegoPseudocode, stegoSources } from './stegoCode';
import { stegoTrace } from './trace';

const PRESETS: { label: string; message: string; picture: PictureId }[] = [
  { label: 'Hi Bob in flat colours: easy to spot', message: 'Hi Bob', picture: 'sunset' },
  { label: 'Hi Bob in a noisy photo: hard to spot', message: 'Hi Bob', picture: 'noisy' },
  { label: 'A single letter', message: 'A', picture: 'checker' },
  { label: 'Meet at 9: a longer note', message: 'Meet at 9', picture: 'noisy' },
];

const NO_STEPS: StegoStep[] = [];

/** One side of a pixel in the drawings. */
const PX = 20;
const BOARD = SIZE * PX;

/** The colour of pixel number `pixel`. These are the picture's own data, not interface colours. */
const colourOf = (values: number[], pixel: number) => `rgb(${values[3 * pixel]} ${values[3 * pixel + 1]} ${values[3 * pixel + 2]})`;

const byteFace = (byte: number) => (byte === 32 ? '␣' : String.fromCharCode(byte));

export function StegoPage() {
  const [message, setMessage] = useState('Hi Bob');
  const [picture, setPicture] = useState<PictureId>('sunset');

  const result = useMemo(() => runStego(message, picture), [message, picture]);
  const trace = result.ok ? result.trace : undefined;
  const steps = trace ? trace.steps : NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? stegoTrace(trace) : undefined), [trace]);

  const written = current ? current.written : 0;
  const read = current ? current.read : 0;
  const reading = current?.kind === 'length' || current?.kind === 'read' || current?.kind === 'done';

  // The picture as it is at this step: the first `written` values carry message bits.
  const now = useMemo(() => (trace ? trace.cover.map((value, i) => (i < written ? trace.stego[i] : value)) : []), [trace, written]);
  const changedSoFar = trace ? now.filter((value, i) => value !== trace.cover[i]).length : 0;

  // Which colour values the step is looking at.
  const hotFrom = current && current.at >= 0 ? current.at : -1;
  const hotTo = hotFrom < 0 ? -1 : current!.kind === 'write' ? hotFrom + 1 : hotFrom + 8;
  const hotPixels = hotFrom < 0 ? [] : unique(range(hotFrom, hotTo).map((i) => Math.floor(i / 3)));

  return (
    <>
      <PageHeader
        tags={['Security', 'Encoding and hiding']}
        title="Steganography"
        aka="LSB hiding"
        summary="Hiding a message inside something ordinary, here a picture, so that nobody suspects there is a message at all. Encryption makes a message unreadable. Steganography makes it unnoticed."
        stats={[
          { label: 'Hides in', value: 'Lowest bits' },
          { label: 'Change per value', value: '0 or 1' },
          { label: 'Room here', value: `${VALUES / 8 - 1} letters` },
          { label: 'Key', value: 'None' },
          { label: 'Found by', value: 'Statistics' },
        ]}
        simplified="The picture is a 16 by 16 grid made in code, and the message is at most 10 plain characters with a one-byte length in front, written into the colour values in order from the first. Real photographs have far more pixels to hide in."
      />

      <Card title="Message and picture">
        <div className="flex flex-wrap items-start gap-5">
          <TextField
            label="Message to hide"
            tone="plain"
            value={message}
            onChange={setMessage}
            className="flex-1 basis-64"
            maxLength={40}
            placeholder="Hi Bob"
            help={`Up to ${MAX_MESSAGE} characters. Each one is 8 bits.`}
          />
          <SelectField label="Picture to hide it in" value={picture} onChange={setPicture} options={PICTURES} help="Made in code, 16 by 16 pixels." />
        </div>
        {!result.ok && <ErrorNote>{result.error}</ErrorNote>}
        <Examples
          presets={PRESETS}
          onPick={(preset) => {
            setMessage(preset.message);
            setPicture(preset.picture);
          }}
        />
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Waiting</Swatch>
            <Swatch className="bg-compare">Being worked on</Swatch>
            <Swatch className="bg-cipher">Carries a hidden bit</Swatch>
            <Swatch className="bg-swap">Value changed</Swatch>
            <Swatch className="bg-done">Read back</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Steganography, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={stegoSources} pseudocode={stegoPseudocode} line={current ? current.line : -1} />}>
              <div className="grid gap-4 lg:grid-cols-2">
                <DataStrip trace={trace} step={current} />
                <ReadStrip trace={trace} read={read} active={current?.kind === 'length' || current?.kind === 'read'} />
              </div>

              <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-3">
                {reading && current ? (
                  <ReadLens trace={trace} start={current.at >= 0 ? current.at : 8 * (trace.bytes.length - 1)} />
                ) : (
                  <WriteLens trace={trace} step={current} />
                )}
              </div>

              <StepNote>
                {current
                  ? current.note
                  : 'Press play, or step forward, to watch each bit of the message replace the lowest bit of one colour value.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <div className="grid gap-4 sm:grid-cols-3">
                <Figure caption="Original picture">
                  <PixelGrid values={trace.cover} marks={hotPixels} label="The original picture, 16 by 16 pixels." />
                </Figure>
                <Figure caption={written > 0 ? `With ${written} hidden ${written === 1 ? 'bit' : 'bits'}` : 'With the message'}>
                  <PixelGrid values={now} marks={hotPixels} label="The same picture with the message bits written into it so far." />
                </Figure>
                <Figure caption="Lowest bit of every colour value">
                  <BitPlane values={now} carried={written} hotFrom={hotFrom} hotTo={hotTo} readTo={reading ? 8 * read : 0} label="The lowest bit of each red, green and blue value, drawn as three stripes per pixel. A filled stripe is a 1." />
                </Figure>
              </div>

              <CounterRow>
                <Counter label="Bits hidden" value={`${written} of ${trace.bits.length}`} />
                <Counter label="Values changed" value={changedSoFar} />
                <Counter label="Biggest change" value={changedSoFar > 0 ? 1 : 0} />
                <Counter label="Letters read back" value={Math.max(0, read - 1)} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the input above to see the steps.</p>
        )}
      </Card>

      {trace && <DetectionCard trace={trace} />}

      <HowItWorks
        steps={[
          'A picture is a grid of pixels. Each pixel stores three numbers from 0 to 255: how much red, green and blue it has.',
          'The lowest bit of such a number changes it by at most 1. A shift from 200 to 201 is far too small for an eye to notice.',
          'So the sender writes the message as bits and puts one bit into the lowest bit of each colour value, in order. About half the values already end in the right bit and do not change at all.',
          'The reader takes the lowest bit of the same values in the same order and joins them, eight at a time, back into letters. A length in front says where to stop.',
          'Nothing here is secret except the fact that a message exists. If the message itself must stay private, encrypt it first and then hide the result.',
          'Hidden data is found with statistics: the lowest bits of a clean picture follow the picture, while a message looks like random noise. Saving as JPEG or resizing usually destroys the message.',
        ]}
      />
    </>
  );
}

const range = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
const unique = (items: number[]) => [...new Set(items)];

function Figure({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className="m-0 min-w-0">
      <div className="overflow-hidden rounded-lg border border-line bg-sunken">{children}</div>
      <figcaption className="mt-1.5 text-sm text-ink-2">{caption}</figcaption>
    </figure>
  );
}

/** A picture drawn as a grid of squares, with the pixels being worked on outlined. */
function PixelGrid({ values, marks, label }: { values: number[]; marks: number[]; label: string }) {
  return (
    <svg viewBox={`0 0 ${BOARD} ${BOARD}`} className="block w-full" role="img" aria-label={label} shapeRendering="crispEdges">
      {range(0, SIZE * SIZE).map((pixel) => (
        <rect
          key={pixel}
          x={(pixel % SIZE) * PX}
          y={Math.floor(pixel / SIZE) * PX}
          width={PX}
          height={PX}
          fill={colourOf(values, pixel)}
          stroke="var(--sunken)"
          strokeWidth={0.5}
        />
      ))}
      {marks.map((pixel) => (
        <rect
          key={`mark-${pixel}`}
          x={(pixel % SIZE) * PX + 1}
          y={Math.floor(pixel / SIZE) * PX + 1}
          width={PX - 2}
          height={PX - 2}
          fill="none"
          stroke="var(--compare)"
          strokeWidth={2.5}
        />
      ))}
    </svg>
  );
}

/**
 * The lowest bit of every colour value: three stripes per pixel, one each for
 * red, green and blue. A filled stripe is a 1. Values that carry message bits
 * are drawn in the output colour, so the hidden data shows up as a patch.
 */
function BitPlane({
  values,
  carried,
  hotFrom,
  hotTo,
  readTo,
  label,
}: {
  values: number[];
  /** The first `carried` values hold message bits. */
  carried: number;
  hotFrom: number;
  hotTo: number;
  /** The first `readTo` values have been read back. */
  readTo: number;
  label: string;
}) {
  const stripe = PX / 3;
  return (
    <svg viewBox={`0 0 ${BOARD} ${BOARD}`} className="block w-full" role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={BOARD} height={BOARD} fill="var(--sunken)" />
      {values.map((value, i) => {
        const bit = value & 1;
        const hot = i >= hotFrom && i < hotTo;
        const special = hot || i < carried;
        if (!bit && !special) return null;
        const pixel = Math.floor(i / 3);
        const fill = hot ? 'var(--compare)' : i < readTo ? 'var(--done)' : i < carried ? 'var(--cipher)' : 'var(--ink-2)';
        return (
          <rect
            key={i}
            x={(pixel % SIZE) * PX + (i % 3) * stripe}
            y={Math.floor(pixel / SIZE) * PX}
            width={stripe}
            height={PX}
            fill={fill}
            fillOpacity={bit ? (special ? 1 : 0.8) : 0.28}
          />
        );
      })}
      {range(1, SIZE).map((k) => (
        <g key={k} stroke="var(--line)" strokeWidth={0.5}>
          <line x1={k * PX} x2={k * PX} y1={0} y2={BOARD} />
          <line y1={k * PX} y2={k * PX} x1={0} x2={BOARD} />
        </g>
      ))}
    </svg>
  );
}

/** The bytes to hide: the length, then the letters, with the bits of the byte being written underneath. */
function DataStrip({ trace, step }: { trace: StegoTrace; step: StegoStep | undefined }) {
  const written = step ? step.written : 0;
  const writing = step?.kind === 'write';
  const byteNow = writing ? step.at >> 3 : written >= trace.bits.length ? -1 : 0;
  const shown = byteNow < 0 ? trace.bytes.length - 1 : byteNow;
  return (
    <div className="min-w-0">
      <RowLabel>Data to hide: the length, then the letters</RowLabel>
      <div className="mt-1.5 flex flex-wrap gap-x-1 gap-y-2">
        {trace.bytes.map((byte, index) => {
          const tone: CellTone = writing && index === byteNow ? 'current' : 8 * (index + 1) <= written ? 'cipher' : 'plain';
          return (
            <span key={index} className="inline-flex flex-col items-center gap-0.5">
              <Cell tone={tone}>{index === 0 ? byte : byteFace(byte)}</Cell>
              <span className="font-mono text-xs text-muted">{index === 0 ? 'len' : byte}</span>
            </span>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm text-ink-2">
          Bits of {shown === 0 ? `the length ${trace.bytes[0]}` : `"${byteFace(trace.bytes[shown])}" (${trace.bytes[shown]})`}
        </span>
        <span className="flex gap-0.5">
          {[...byteBits(trace.bytes[shown])].map((bit, j) => {
            const index = 8 * shown + j;
            const tone: CellTone = writing && index === step.at ? 'current' : index < written ? 'cipher' : 'plain';
            return (
              <Cell key={j} size="sm" tone={tone}>
                {bit}
              </Cell>
            );
          })}
        </span>
      </div>
    </div>
  );
}

/** What the reader has pulled back out of the picture so far. */
function ReadStrip({ trace, read, active }: { trace: StegoTrace; read: number; active: boolean }) {
  return (
    <div className="min-w-0">
      <RowLabel>Read back from the new picture</RowLabel>
      <div className="mt-1.5 flex flex-wrap gap-x-1 gap-y-2">
        {trace.bytes.map((byte, index) => {
          const known = index < read;
          const tone: CellTone = !known ? 'empty' : active && index === read - 1 ? 'current' : 'done';
          return (
            <span key={index} className="inline-flex flex-col items-center gap-0.5">
              <Cell tone={tone}>{known ? (index === 0 ? byte : byteFace(byte)) : ''}</Cell>
              <span className="font-mono text-xs text-muted">{index === 0 ? 'len' : known ? byte : ' '}</span>
            </span>
          );
        })}
      </div>
      <p className="m-0 mt-2 text-sm text-muted">The reader never sees the original picture, only the new one.</p>
    </div>
  );
}

const LENS_W = 820;

/** One pixel up close: its three colour values as bits, before and after a message bit goes in. */
export function WriteLens({ trace, step }: { trace: StegoTrace; step: StegoStep | undefined }) {
  const writing = step?.kind === 'write';
  const total = trace.bits.length;
  // Values below `done` already carry their bit. `at` is the one being written now.
  const at = writing ? step.at : -1;
  const done = !step || step.kind === 'prepare' ? 0 : writing ? step.at : total;
  const pixel = writing ? Math.floor(step.at / 3) : done > 0 ? Math.floor((total - 1) / 3) : 0;
  const where = placeOf(3 * pixel);
  const after = trace.cover.map((value, i) => (i <= Math.max(at, done - 1) && i < total ? trace.stego[i] : value));

  return (
    <svg
      viewBox={`0 0 ${LENS_W} 214`}
      className="w-full min-w-[700px]"
      role="img"
      aria-label={`The pixel in row ${where.row}, column ${where.column}, with its red, green and blue values written as bits before and after hiding.`}
    >
      <text x={20} y={20} fontSize={13} fill="var(--muted)" fontFamily="var(--font-sans)">
        Pixel in row {where.row}, column {where.column}
      </text>
      <text x={300} y={20} fontSize={13} fill="var(--muted)" fontFamily="var(--font-sans)">
        Before
      </text>
      <text x={556} y={20} fontSize={13} fill="var(--muted)" fontFamily="var(--font-sans)">
        After
      </text>

      {/* The pixel itself, before and after. The two squares are meant to look the same. */}
      {[trace.cover, after].map((values, side) => (
        <g key={side}>
          <rect x={20 + side * 80} y={62} width={64} height={64} fill={colourOf(values, pixel)} stroke="var(--line-strong)" strokeWidth={1.25} />
          <text x={52 + side * 80} y={144} textAnchor="middle" fontSize={13} fill="var(--muted)" fontFamily="var(--font-sans)">
            {side === 0 ? 'before' : 'after'}
          </text>
          <text x={52 + side * 80} y={162} textAnchor="middle" fontSize={12} fill="var(--ink-2)" fontFamily="var(--font-mono)">
            {values.slice(3 * pixel, 3 * pixel + 3).join(' ')}
          </text>
        </g>
      ))}

      {[0, 1, 2].map((c) => {
        const v = 3 * pixel + c;
        const y = 36 + c * 56;
        const before = byteBits(trace.cover[v]);
        const settled = v < done && v < total;
        const isNow = v === at;
        const shown = settled || isNow;
        const flipped = trace.stego[v] !== trace.cover[v];
        const afterBits = byteBits(trace.stego[v]);
        return (
          <g key={c}>
            <text x={196} y={y + 17} dominantBaseline="central" fontSize={14} fill="var(--ink-2)" fontFamily="var(--font-sans)">
              {placeOf(v).channel}
            </text>
            <text x={290} y={y + 17} textAnchor="end" dominantBaseline="central" fontSize={15} fontWeight={600} fill="var(--ink)" fontFamily="var(--font-mono)">
              {trace.cover[v]}
            </text>
            {[...before].map((bit, k) => (
              <SvgBox key={`b${k}`} x={300 + k * 26} y={y} w={24} h={34} look={k === 7 ? 'plain' : 'idle'} text={bit} />
            ))}
            <path d={`M 516 ${y + 17} H 544 M 538 ${y + 12} L 545 ${y + 17} L 538 ${y + 22}`} fill="none" stroke={isNow ? 'var(--compare)' : 'var(--line-strong)'} strokeWidth={1.5} />
            {isNow && (
              <text x={530} y={y + 5} textAnchor="middle" fontSize={12} fill="var(--ink-2)" fontFamily="var(--font-mono)">
                bit {trace.bits[v]}
              </text>
            )}
            {[...afterBits].map((bit, k) => {
              let look: SvgLook = 'hidden';
              if (shown) look = k < 7 ? 'idle' : isNow ? (flipped ? 'changed' : 'current') : 'cipher';
              return <SvgBox key={`a${k}`} x={556 + k * 26} y={y} w={24} h={34} look={look} text={shown ? bit : undefined} />;
            })}
            {shown && (
              <text x={772} y={y + 17} dominantBaseline="central" fontSize={15} fontWeight={600} fill="var(--ink)" fontFamily="var(--font-mono)">
                {trace.stego[v]}
              </text>
            )}
          </g>
        );
      })}

      <text x={300} y={206} fontSize={13} fill="var(--muted)" fontFamily="var(--font-sans)">
        Only the last box of each row can change. The other seven bits are copied across.
      </text>
    </svg>
  );
}

/** Eight colour values side by side, their lowest bits joined into one byte. */
export function ReadLens({ trace, start }: { trace: StegoTrace; start: number }) {
  const byte = readByte(trace.stego, start);
  const isLength = start === 0;
  return (
    <svg
      viewBox={`0 0 ${LENS_W} 214`}
      className="w-full min-w-[700px]"
      role="img"
      aria-label={`Colour values ${start + 1} to ${start + 8} of the new picture. Their lowest bits join into ${byteBits(byte)}, which is ${byte}.`}
    >
      {range(0, 8).map((k) => {
        const v = start + k;
        const where = placeOf(v);
        const cx = 70 + k * 94;
        const bits = byteBits(trace.stego[v]);
        return (
          <g key={k}>
            <text x={cx} y={14} textAnchor="middle" fontSize={12} fill="var(--muted)" fontFamily="var(--font-sans)">
              row {where.row}, col {where.column}
            </text>
            <text x={cx} y={30} textAnchor="middle" fontSize={12} fill="var(--muted)" fontFamily="var(--font-sans)">
              {where.channel}
            </text>
            <SvgBox x={cx - 30} y={40} w={60} h={30} look="idle" text={String(trace.stego[v])} />
            <text x={cx + 8} y={100} textAnchor="end" dominantBaseline="central" fontSize={14} fill="var(--muted)" fontFamily="var(--font-mono)">
              {bits.slice(0, 7)}
            </text>
            <SvgBox x={cx + 12} y={85} w={22} h={30} look="current" text={bits[7]} />
            <line x1={cx + 23} x2={cx + 23} y1={117} y2={148} stroke="var(--line-strong)" strokeWidth={1.5} />
            <SvgBox x={cx + 12} y={150} w={22} h={30} look="done" text={bits[7]} />
          </g>
        );
      })}
      <text x={40} y={204} fontSize={14} fill="var(--ink)" fontFamily="var(--font-mono)">
        {byteBits(byte)} = {byte}
        {isLength ? `, the number of letters that follow` : `, the code for ${byte === 32 ? 'a space' : `"${String.fromCharCode(byte)}"`}`}
      </text>
    </svg>
  );
}

/** How the hiding is noticed: the lowest bits before and after, side by side, and what to do about it. */
function DetectionCard({ trace }: { trace: StegoTrace }) {
  const used = trace.bits.length;
  const before = onesIn(trace.cover, used);
  const after = onesIn(trace.stego, used);
  return (
    <Card title="How hidden data is found" subtitle="Looking for hidden messages is called steganalysis.">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="grid min-w-0 grid-cols-2 gap-3">
          <Figure caption="Lowest bits, clean picture">
            <BitPlane values={trace.cover} carried={0} hotFrom={-1} hotTo={-1} readTo={0} label="The lowest bits of the clean picture." />
          </Figure>
          <Figure caption="Lowest bits, with the message">
            <BitPlane values={trace.stego} carried={used} hotFrom={-1} hotTo={-1} readTo={0} label="The lowest bits of the picture that carries the message. The values that hold message bits are coloured." />
          </Figure>
        </div>
        <div className="min-w-0">
          <p className="m-0 mb-3 max-w-[72ch] text-base leading-relaxed text-ink-2">
            The two pictures look the same, but their lowest bits do not. In the first {used} colour values of the clean picture,{' '}
            <span className="font-mono text-ink">{before}</span> end in 1. With the message inside, <span className="font-mono text-ink">{after}</span> do. Text turned
            into bits has no pattern, so it shows up as a patch of static. In flat colours that patch stands out. In a noisy photograph the
            lowest bits are already static, and the patch is much harder to see.
          </p>
          <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]">
            <Panel title="Encryption" hint="AES">
              <p className="m-0 text-sm leading-relaxed text-ink-2">
                Everyone can see that a message exists. Nobody can read it without the key.
              </p>
            </Panel>
            <Panel title="Steganography" hint="This page">
              <p className="m-0 text-sm leading-relaxed text-ink-2">
                Nobody is meant to notice a message. Anyone who does notice can read it, because there is no key.
              </p>
            </Panel>
            <Panel title="Both together" hint="The safe way">
              <p className="m-0 text-sm leading-relaxed text-ink-2">
                Encrypt first, then hide the result. If the hiding is found, the finder still holds only unreadable bytes.
              </p>
            </Panel>
          </div>
          <p className="m-0 mt-3 max-w-[72ch] text-sm leading-relaxed text-muted">
            Defenders compare a file with its original when they have it, test whether the lowest bits are more random than the
            picture explains, and re-save uploads as JPEG, which rewrites the lowest bits and wipes the message.
          </p>
        </div>
      </div>
    </Card>
  );
}
