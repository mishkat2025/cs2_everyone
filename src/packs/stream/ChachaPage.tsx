// The ChaCha20 page: the 4 by 4 grid of words coloured by where each one
// comes from, the quarter round line by line with its bits, the column and
// diagonal rounds, the final addition and the 64 keystream bytes; then a card
// on why it runs 20 rounds.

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
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys, type Player } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { asHex, glyph, hex2, hex8, randomBytes } from './bytes';
import {
  CHACHA_MESSAGE_MAX,
  COLUMNS,
  DIAGONALS,
  ORIGIN,
  avalanche,
  readChachaInput,
  runChacha,
  wordBytes,
  type ChachaStep,
  type ChachaTrace,
  type LineDetail,
  type Origin,
} from './chacha';
import { chachaPseudocode, chachaSources } from './chachaCode';
import { Examples, Prose } from './parts';
import { chachaTrace } from './trace';

const spaced = (bytes: number[]) => asHex(bytes);
const RFC_KEY = spaced(Array.from({ length: 32 }, (_, i) => i));
const NONCE_232 = '00 00 00 09 00 00 00 4a 00 00 00 00';
const NONCE_242 = '00 00 00 00 00 00 00 4a 00 00 00 00';
const SUNSCREEN = "Ladies and Gentlemen of the class of '99: If I could offer you only one tip for the future, sunscreen would be it.";

const PRESETS = [
  { label: 'RFC 8439 section 2.3.2: one block', key: RFC_KEY, nonce: NONCE_232, counter: '1', message: 'Attack at dawn' },
  { label: 'RFC 8439 section 2.4.2: the sunscreen message', key: RFC_KEY, nonce: NONCE_242, counter: '1', message: SUNSCREEN },
  { label: 'All zeros in, noise out', key: spaced(Array(32).fill(0)), nonce: spaced(Array(12).fill(0)), counter: '0', message: '' },
  { label: 'Same key and nonce, next counter', key: RFC_KEY, nonce: NONCE_232, counter: '2', message: 'Attack at dawn' },
  { label: 'Change one bit of the key', key: spaced([1, ...Array.from({ length: 31 }, (_, i) => i + 1)]), nonce: NONCE_232, counter: '1', message: 'Attack at dawn' },
];

/** Published answers from RFC 8439, so the page can say when it reproduces one. */
const VECTORS: { section: string; key: string; nonce: string; counter: number; message?: string; block?: string; cipher?: string }[] = [
  {
    section: 'section 2.3.2',
    key: RFC_KEY,
    nonce: NONCE_232,
    counter: 1,
    block:
      '10 f1 e7 e4 d1 3b 59 15 50 0f dd 1f a3 20 71 c4 c7 d1 f4 c7 33 c0 68 03 04 22 aa 9a c3 d4 6c 4e d2 82 64 46 07 9f aa 09 14 c2 d7 05 d9 8b 02 a2 b5 12 9c d1 de 16 4e b9 cb d0 83 e8 a2 50 3c 4e',
  },
  {
    section: 'appendix A.1, test vector 1',
    key: spaced(Array(32).fill(0)),
    nonce: spaced(Array(12).fill(0)),
    counter: 0,
    block:
      '76 b8 e0 ad a0 f1 3d 90 40 5d 6a e5 53 86 bd 28 bd d2 19 b8 a0 8d ed 1a a8 36 ef cc 8b 77 0d c7 da 41 59 7c 51 57 48 8d 77 24 e0 3f b8 d8 4a 37 6a 43 b8 f4 15 18 a1 1c c3 87 b6 69 b2 ee 65 86',
  },
  {
    section: 'section 2.4.2',
    key: RFC_KEY,
    nonce: NONCE_242,
    counter: 1,
    message: SUNSCREEN,
    cipher:
      '6e 2e 35 9a 25 68 f9 80 41 ba 07 28 dd 0d 69 81 e9 7e 7a ec 1d 43 60 c2 0a 27 af cc fd 9f ae 0b f9 1b 65 c5 52 47 33 ab 8f 59 3d ab cd 62 b3 57 16 39 d6 24 e6 51 52 ab 8f 53 0c 35 9f 08 61 d8 07 ca 0d bf 50 0d 6a 61 56 a3 8e 08 8a 22 b6 5e 52 bc 51 4d 16 cc f8 06 81 8c e9 1a b7 79 37 36 5a f9 0b bf 74 a3 5b e6 b4 0b 8e ed f2 78 5e 42 87 4d',
  },
];

/** The RFC section this trace reproduces, if any: its keystream block or its ciphertext. */
function matchingVector(trace: ChachaTrace): string | undefined {
  const message = String.fromCharCode(...trace.message);
  const found = VECTORS.find(
    (v) =>
      v.key === spaced(trace.key) &&
      v.nonce === spaced(trace.nonce) &&
      v.counter === trace.counter &&
      (v.cipher ? v.message === message && v.cipher === asHex(trace.cipher) : v.block === asHex(trace.block)),
  );
  return found?.section;
}

/* ---------- Colours ---------- */

// Written out in full so Tailwind can see the class names.
const originCell: Record<Origin, string> = {
  constant: 'border-line-strong bg-raised',
  key: 'border-key bg-key-soft',
  counter: 'border-violet bg-violet-soft',
  nonce: 'border-cyan bg-cyan-soft',
};
const originDot: Record<Origin, string> = {
  constant: 'bg-bar',
  key: 'bg-key',
  counter: 'bg-violet',
  nonce: 'bg-cyan',
};

type CellLook = 'origin' | 'idle' | 'read' | 'changed' | 'out';
const lookClass: Record<Exclude<CellLook, 'origin'>, string> = {
  idle: 'border-line-strong bg-raised',
  read: 'border-compare bg-compare/15',
  changed: 'border-swap bg-swap/20',
  out: 'border-key bg-key-soft',
};

/* ---------- The 4 by 4 grid ---------- */

/** How each word should look at this step, and the small label it carries (a, b, c, d or q1 to q4). */
function cellsOf(step: ChachaStep | undefined): { look: CellLook; tag?: string }[] {
  return Array.from({ length: 16 }, (_, k) => {
    if (!step) return { look: 'origin' as const };
    if (step.kind === 'add' || step.kind === 'bytes' || step.kind === 'xor') return { look: 'out' as const };
    if (step.kind === 'round') {
      const groups = step.round % 2 === 1 ? COLUMNS : DIAGONALS;
      const q = groups.findIndex((g) => g.includes(k));
      return { look: step.changed.includes(k) ? ('changed' as const) : ('idle' as const), tag: `q${q + 1}` };
    }
    const at = step.places.indexOf(k);
    if (at < 0) return { look: 'idle' as const };
    const tag = 'abcd'[at];
    if (step.changed.includes(k)) return { look: 'changed' as const, tag };
    // One line of a quarter round reads only one word besides the two it changes; the fourth keeps its tag but is not lit.
    if (step.kind === 'line' && step.detail && k !== step.detail.y) return { look: 'idle' as const, tag };
    return { look: 'read' as const, tag };
  });
}

function StateGrid({ state, step }: { state: number[]; step?: ChachaStep }) {
  const cells = cellsOf(step);
  const bytes = step?.kind === 'bytes' || step?.kind === 'xor';
  return (
    <div className="stage-grid scroll-thin @container overflow-x-auto rounded-xl border border-line p-4">
      {/* At the narrowest a cell has just room for eight hex digits, so the gaps and padding only grow when the board does. */}
      <div className="grid min-w-[22rem] grid-cols-4 gap-1 @lg:gap-2" role="img" aria-label={`The 16 words of the state: ${state.map(hex8).join(' ')}`}>
        {state.map((word, k) => {
          const { look, tag } = cells[k];
          return (
            <div
              key={k}
              className={cx(
                'min-w-0 rounded-lg border-2 px-1.5 py-1.5 transition-colors duration-200 @lg:px-2 @xl:px-3 @xl:py-2',
                look === 'origin' ? originCell[ORIGIN[k]] : lookClass[look],
              )}
            >
              <div className="flex min-h-5 items-center justify-between gap-1">
                <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
                  <span aria-hidden="true" className={cx('h-2.5 w-2.5 shrink-0 rounded-sm', originDot[ORIGIN[k]])} />
                  <span className="truncate">
                    {k} {ORIGIN[k]}
                  </span>
                </span>
                {tag && <Tag>{tag}</Tag>}
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-ink tabular-nums @lg:text-base @3xl:text-lg">{hex8(word)}</div>
              {bytes && (
                <div className="mt-1 flex flex-wrap gap-x-1.5 font-mono text-xs text-ink-2" aria-label="its four bytes, lowest first">
                  {wordBytes(word).map((byte, b) => (
                    <span key={b}>{hex2(byte)}</span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- The working of one line ---------- */

type BitTone = 'plain' | 'swap';
const bitOn: Record<BitTone | 'violet', string> = { plain: 'bg-plain', swap: 'bg-swap', violet: 'bg-violet' };
const bitOff: Record<BitTone | 'violet', string> = { plain: 'bg-plain/20', swap: 'bg-swap/20', violet: 'bg-violet/25' };

/**
 * A 32-bit word as squares, highest bit on the left: solid for 1, pale for 0,
 * in groups of four under each hex digit. `wrapped` picks out bits that a
 * rotation carried round from one end to the other.
 */
function BitRow({ name, word, tone, wrapped }: { name: string; word: number; tone: BitTone; wrapped?: (bit: number) => boolean }) {
  const digits = hex8(word);
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-baseline gap-2 text-sm text-ink-2">
        <span className="font-mono">{name}</span>
        <span className="font-mono font-semibold text-ink">{digits}</span>
      </span>
      <span className="flex gap-1.5" role="img" aria-label={`${name} in bits: ${(word >>> 0).toString(2).padStart(32, '0')}`}>
        {Array.from({ length: 8 }, (_, nibble) => (
          <span key={nibble} className="flex gap-px">
            {Array.from({ length: 4 }, (_, b) => {
              const bit = nibble * 4 + b;
              const on = (word >>> (31 - bit)) & 1;
              const shade = wrapped?.(bit) ? 'violet' : tone;
              return <span key={b} className={cx('h-4 w-2.5 rounded-sm transition-colors duration-200', on ? bitOn[shade] : bitOff[shade])} />;
            })}
          </span>
        ))}
      </span>
    </div>
  );
}

function LineWorking({ detail }: { detail: LineDetail }) {
  const { xName: x, yName: y, zName: z, r } = detail;
  const carry = detail.xBefore + detail.y0 > 0xffffffff;
  return (
    <Panel title="This line of the quarter round" hint={`${x} += ${y}, ${z} ^= ${x}, ${z} <<<= ${r}`}>
      {/* The bit rows use their own colours, so they get their own key. */}
      <div className="mb-3">
        <Legend>
          <Swatch className="bg-plain">Bits going in</Swatch>
          <Swatch className="bg-swap">Bits that come out</Swatch>
          <Swatch className="bg-violet">Bits the rotation carries round</Swatch>
        </Legend>
      </div>
      <div className="scroll-thin overflow-x-auto">
        <div className="flex w-max flex-col gap-4">
          <div>
            <p className="m-0 mb-1 text-sm font-semibold text-ink-2">
              1. Add {y} into {x}
            </p>
            <p className="m-0 font-mono text-sm text-ink">
              {hex8(detail.xBefore)} + {hex8(detail.y0)} = {hex8(detail.xAfter)}
            </p>
            <p className="m-0 mt-1 text-sm text-muted">
              {carry ? 'The sum needs 33 bits, so the carry out of the top is dropped.' : 'The sum fits in 32 bits.'}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <p className="m-0 text-sm font-semibold text-ink-2">
              2. XOR {x} into {z}: 1 where the bits differ
            </p>
            <BitRow name={z} word={detail.zBefore} tone="plain" />
            <BitRow name={x} word={detail.xAfter} tone="plain" />
            <BitRow name={`${z} XOR ${x}`} word={detail.zXor} tone="swap" />
          </div>
          <div className="flex flex-col gap-2">
            <p className="m-0 text-sm font-semibold text-ink-2">
              3. Rotate {z} left by {r}: the {r} bits that leave on the left come back on the right
            </p>
            <BitRow name="before" word={detail.zXor} tone="swap" wrapped={(bit) => bit < r} />
            <BitRow name="after" word={detail.zAfter} tone="swap" wrapped={(bit) => bit >= 32 - r} />
          </div>
        </div>
      </div>
    </Panel>
  );
}

/** Which four words each quarter round of the current round uses, with the current one picked out. */
function QuarterList({ step }: { step: ChachaStep }) {
  const groups = step.round % 2 === 1 ? COLUMNS : DIAGONALS;
  return (
    <Panel title={`Round ${step.round}: a ${step.round % 2 === 1 ? 'column' : 'diagonal'} round`} hint="the words each quarter round uses">
      <div className="flex flex-wrap gap-2">
        {groups.map((places, q) => {
          const on = step.kind === 'round' || step.quarter === q;
          return (
            <span
              key={q}
              className={cx(
                'flex items-center gap-2 rounded-md border px-2.5 py-1.5 font-mono text-sm text-ink transition-colors duration-200',
                on ? 'border-compare bg-compare/15' : 'border-line',
              )}
            >
              <span className="text-muted">q{q + 1}</span>
              QR({places.join(', ')})
            </span>
          );
        })}
      </div>
    </Panel>
  );
}

/** The starting state, shown again for the addition. */
function AddWorking({ trace }: { trace: ChachaTrace }) {
  return (
    <Panel title="Adding the starting state back" hint="word by word, dropping carries">
      <div className="scroll-thin overflow-x-auto">
        <table className="w-max border-collapse font-mono text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-4 pb-1 font-sans font-medium">Word</th>
              <th className="pr-4 pb-1 font-sans font-medium">After 20 rounds</th>
              <th className="pr-4 pb-1 font-sans font-medium">Start</th>
              <th className="pb-1 font-sans font-medium">Sum</th>
            </tr>
          </thead>
          <tbody>
            {trace.final.map((word, k) => (
              <tr key={k}>
                <td className="pr-4 text-muted">{k}</td>
                <td className="pr-4 text-ink-2">{hex8(trace.scrambled[k])}</td>
                <td className="pr-4 text-ink-2">+ {hex8(trace.start[k])}</td>
                <td className="font-semibold text-ink">= {hex8(word)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** The starting state's four constants spell a phrase when read as text. */
function StartWorking({ trace }: { trace: ChachaTrace }) {
  const text = trace.start.slice(0, 4).map((word) => String.fromCharCode(...wordBytes(word)));
  return (
    <Panel title="The starting state" hint="before any round">
      <Prose>
        Words 0 to 3 are fixed constants. Read as bytes, lowest first, they spell "{text.join('')}". Words 4 to 11 are the key,
        word 12 is the block counter ({trace.counter}) and words 13 to 15 are the nonce. Each word takes 4 bytes lowest first, so key
        bytes {asHex(trace.key.slice(0, 4))} make word 4: {hex8(trace.start[4])}.
      </Prose>
    </Panel>
  );
}

/** The message, the keystream and the ciphertext, 16 bytes to a block of three rows. */
function XorGrid({ trace, shown }: { trace: ChachaTrace; shown: boolean }) {
  const chunks = Array.from({ length: Math.ceil(trace.message.length / 16) }, (_, c) => c * 16);
  const rows: { name: string; role: string; value: (i: number) => string | undefined }[] = [
    { name: 'Message', role: 'border-plain bg-plain-soft', value: (i) => glyph(trace.message[i]) },
    { name: 'Keystream', role: 'border-key bg-key-soft', value: (i) => (shown ? hex2(trace.keystream[i]) : undefined) },
    { name: 'Ciphertext', role: 'border-cipher bg-cipher-soft', value: (i) => (shown ? hex2(trace.cipher[i]) : undefined) },
  ];
  return (
    <Panel title="Message XOR keystream" hint={`${trace.message.length} bytes`}>
      <div className="scroll-thin overflow-x-auto">
        <div className="flex w-max flex-col gap-3">
          {chunks.map((from) => (
            <div key={from} className="flex flex-col gap-0.5">
              <span className="text-xs text-muted">
                Bytes {from + 1} to {Math.min(from + 16, trace.message.length)}
                {from >= 64 ? `, from the block with counter ${trace.counter + Math.floor(from / 64)}` : ''}
              </span>
              {rows.map((row) => (
                <div key={row.name} className="flex items-center gap-0.5">
                  <span className="w-22 shrink-0 text-xs text-ink-2">{row.name}</span>
                  {trace.message.slice(from, from + 16).map((_, k) => {
                    const value = row.value(from + k);
                    return (
                      <span
                        key={k}
                        className={cx(
                          'flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border font-mono text-xs text-ink transition-colors duration-200',
                          value === undefined ? 'border-dashed border-line-strong' : row.role,
                        )}
                      >
                        {value}
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}

/* ---------- The page ---------- */

export function ChachaPage() {
  const [key, setKey] = useState(PRESETS[0].key);
  const [nonce, setNonce] = useState(PRESETS[0].nonce);
  const [counter, setCounter] = useState(PRESETS[0].counter);
  const [message, setMessage] = useState(PRESETS[0].message);

  const result = useMemo(() => runChacha(key, nonce, counter, message), [key, nonce, counter, message]);
  const trace = result.trace;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Stream ciphers']}
        title="ChaCha20"
        summary="A 4 by 4 grid of 32-bit words, filled with the key, a counter and a nonce, then stirred by 20 rounds of add, XOR and rotate. Each grid gives 64 bytes of keystream. TLS 1.3 offers it beside AES, and the WireGuard VPN uses it."
        stats={[
          { label: 'Key', value: '256 bits' },
          { label: 'Nonce', value: '96 bits' },
          { label: 'Block', value: '64 bytes' },
          { label: 'Rounds', value: '20' },
          { label: 'Year', value: '2008' },
        ]}
        simplified="The steps show one 64-byte block of the real cipher, and the message is kept to 128 characters. It encrypts only: nothing here checks whether a ciphertext was changed, which real systems add with a separate authentication step."
      />

      <Card title="Key, nonce, counter and message">
        <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <TextField label="Key: 32 bytes in hex" tone="key" value={key} onChange={setKey} help="64 hex digits. Spaces and colons are ignored." />
            <div>
              <Button onClick={() => setKey(spaced(randomBytes(32)))}>New random key</Button>
            </div>
          </div>
          <TextField
            label="Nonce: 12 bytes in hex"
            value={nonce}
            onChange={setNonce}
            help="A number used once. Never send two messages with the same key and nonce."
          />
          <TextField label="Block counter" value={counter} onChange={setCounter} help="Which 64-byte block of keystream to make. Usually 0 or 1." />
          <TextField
            label="Message"
            tone="plain"
            value={message}
            onChange={setMessage}
            help={`Up to ${CHACHA_MESSAGE_MAX} keyboard characters, or leave it empty to see only the keystream.`}
          />
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setKey(preset.key);
                setNonce(preset.nonce);
                setCounter(preset.counter);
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
            <Swatch className="bg-bar">Constant</Swatch>
            <Swatch className="bg-key">Key and keystream</Swatch>
            <Swatch className="bg-violet">Counter</Swatch>
            <Swatch className="bg-cyan">Nonce</Swatch>
            <Swatch className="bg-compare">Read this step</Swatch>
            <Swatch className="bg-swap">Changed this step</Swatch>
            <Swatch className="bg-plain">Message</Swatch>
            <Swatch className="bg-cipher">Ciphertext</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <ChachaSteps trace={trace} player={player} current={current} />
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the inputs above to see the steps.</p>
        )}
      </Card>

      <RoundsCard keyText={key} nonceText={nonce} counterText={counter} />

      <HowItWorks
        steps={[
          'Fill a 4 by 4 grid of 32-bit words: four fixed constants, the 256-bit key as eight words, a block counter, and a 96-bit nonce, a number used only once with this key.',
          'A quarter round takes four words a, b, c and d and runs four lines. Each line adds one word into another, XORs the sum into a third, and rotates that word left.',
          'Add, XOR and rotate are all a processor needs, and they take the same time whatever the values, so ChaCha20 is fast and leaks nothing through timing.',
          'A column round runs a quarter round down each column. A diagonal round runs one along each diagonal, so every word soon depends on all the others. Twenty rounds alternate between the two.',
          'The starting grid is added back word by word. Without it the rounds could be run backwards from the output to the key.',
          'The 16 words are written out lowest byte first: 64 bytes of keystream, XORed with the message. The next 64 bytes use the counter plus one.',
          'Never reuse a key and nonce together: the keystream would repeat, and XORing the two ciphertexts would cancel it, exactly as with a reused one-time pad.',
        ]}
      />
    </>
  );
}

/** The body of the "Step by step" card, drawn only when there is a trace. Exported for the tests. */
export function ChachaSteps({ trace, player, current }: { trace: ChachaTrace; player: Player; current?: ChachaStep }) {
  const state = current ? current.state : trace.start;
  const qrDone = !current
    ? 0
    : current.kind === 'line'
      ? current.quarter! + (current.line === 5 ? 1 : 0)
      : current.kind === 'quarter'
        ? 4 + current.quarter! + 1
        : current.kind === 'round'
          ? current.round * 4
          : 80;
  const vector = matchingVector(trace);
  // The same steps in the shared trace shape, for the text version of the steps.
  const log = useMemo(() => chachaTrace(trace), [trace]);
  const output = current?.kind === 'bytes' || current?.kind === 'xor';
  const addAt = trace.steps.findIndex((step) => step.kind === 'add') + 1;

  return (
    <div role="region" aria-label="ChaCha20, step by step" className="flex flex-col gap-5">
      <PlayerControls player={player} />
      <div className="-mt-2 flex flex-wrap items-center gap-3">
        <Button onClick={() => player.goTo(addAt)} disabled={player.step >= addAt}>
          Skip to the final addition
        </Button>
        <span className="text-sm text-muted">Round 1 goes line by line, round 2 a quarter round at a time, then a whole round per step.</span>
      </div>

      <SimLayout code={<CodePanel sources={chachaSources} pseudocode={chachaPseudocode} line={current ? current.line : -1} />}>
        <StateGrid state={state} step={current} />

        <StepNote>
          {current
            ? current.note
            : 'This is the starting state: four constants, eight words of key, the block counter and three words of nonce. Press play, or step forward, to run round 1 one line at a time.'}
        </StepNote>
        <StepLog trace={log} player={player} />

        <CounterRow>
          <Counter label="Round" value={current && current.kind !== 'add' && current.kind !== 'bytes' && current.kind !== 'xor' ? `${current.round} of 20` : current ? 'Done' : '0 of 20'} />
          <Counter label="Quarter rounds" value={`${qrDone} of 80`} />
          <Counter label="Words changed" value={current?.changed.length ?? 0} />
          <Counter label="Keystream bytes" value={output ? 64 : 0} />
        </CounterRow>

        {!current && <StartWorking trace={trace} />}
        {current?.kind === 'line' && current.detail && <LineWorking detail={current.detail} />}
        {(current?.kind === 'quarter' || current?.kind === 'round') && <QuarterList step={current} />}
        {current?.kind === 'add' && <AddWorking trace={trace} />}
        {output && (
          <Panel title="The keystream block" hint="64 bytes, word 0 first">
            <div className="flex flex-wrap gap-1 font-mono text-sm">
              {trace.block.map((byte, i) => (
                <span key={i} className={cx('rounded-sm border border-key bg-key-soft px-1 text-ink', i % 4 === 0 && i > 0 && 'ml-1.5')}>
                  {hex2(byte)}
                </span>
              ))}
            </div>
            {vector && (
              <p className="m-0 mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-2">
                <Tag>matches</Tag>
                This is the answer printed in RFC 8439, {vector}.
              </p>
            )}
          </Panel>
        )}

        {trace.message.length > 0 && <XorGrid trace={trace} shown={current?.kind === 'xor'} />}
      </SimLayout>
    </div>
  );
}

/* ---------- Why 20 rounds ---------- */

/** Bars for how many of the 512 state bits differ after each round, with a line at half. */
function SpreadChart({ counts, picked }: { counts: number[]; picked: number }) {
  const W = 660;
  const H = 230;
  const left = 40;
  const base = H - 36;
  const top = 18;
  const pitch = (W - left - 6) / counts.length;
  const y = (count: number) => base - (count / 512) * (base - top);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block w-full"
      style={{ minWidth: 480 }}
      role="img"
      aria-label={`Bits that differ after each round: ${counts.join(', ')} out of 512`}
    >
      <line x1={left} y1={base} x2={W - 4} y2={base} stroke="var(--line-strong)" strokeWidth={1.5} />
      {counts.map((count, r) => {
        const x = left + r * pitch + pitch * 0.15;
        const w = pitch * 0.7;
        return (
          <g key={r}>
            <rect
              x={x}
              y={y(count)}
              width={w}
              height={Math.max(1, base - y(count))}
              rx={2}
              fill={r === picked ? 'var(--compare)' : 'var(--swap)'}
              style={{ transition: 'y 0.3s, height 0.3s, fill 0.2s' }}
            />
            <text x={x + w / 2} y={base + 17} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
              {r}
            </text>
          </g>
        );
      })}
      <line x1={left} y1={y(256)} x2={W - 4} y2={y(256)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 5" />
      <text x={left - 6} y={y(256)} textAnchor="end" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fill="var(--ink-2)">
        256
      </text>
      <text x={left - 6} y={base} textAnchor="end" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
        0
      </text>
      <text x={left} y={H - 2} fontFamily="var(--font-sans)" fontSize={13} fill="var(--muted)">
        Round number. The dashed line is half of the 512 bits, what two unrelated grids would share.
      </text>
    </svg>
  );
}

/** The 512 bits of the two grids after one round: a square for each, filled where they differ. */
function DifferenceMap({ real, flipped }: { real: number[]; flipped: number[] }) {
  return (
    <div className="flex flex-col gap-1" role="img" aria-label="Where the two grids differ, word by word and bit by bit">
      {real.map((word, k) => {
        const diff = (word ^ flipped[k]) >>> 0;
        return (
          <div key={k} className="flex items-center gap-2">
            <span className="w-6 shrink-0 text-right font-mono text-xs text-muted">{k}</span>
            <span className="flex gap-1">
              {Array.from({ length: 8 }, (_, nibble) => (
                <span key={nibble} className="flex gap-px">
                  {Array.from({ length: 4 }, (_, b) => {
                    const on = (diff >>> (31 - (nibble * 4 + b))) & 1;
                    return <span key={b} className={cx('h-3 w-2.5 rounded-sm transition-colors duration-200', on ? 'bg-swap' : 'bg-bar/40')} />;
                  })}
                </span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const RFC_BYTES = Array.from({ length: 32 }, (_, i) => i);
const RFC_NONCE = [0, 0, 0, 9, 0, 0, 0, 0x4a, 0, 0, 0, 0];

function RoundsCard({ keyText, nonceText, counterText }: { keyText: string; nonceText: string; counterText: string }) {
  const [bitText, setBitText] = useState('0');
  const [picked, setPicked] = useState(2);
  // Use the key, nonce and counter typed above when they are valid, otherwise the RFC example.
  const base = useMemo(() => {
    const input = readChachaInput(keyText, nonceText, counterText, '');
    return 'error' in input ? { key: RFC_BYTES, nonce: RFC_NONCE, counter: 1 } : input;
  }, [keyText, nonceText, counterText]);
  const bit = Number(bitText);
  const bitOk = /^\d+$/.test(bitText.trim()) && bit >= 0 && bit <= 255;
  const spread = useMemo(() => (bitOk ? avalanche(base.key, base.counter, base.nonce, bit) : undefined), [base, bit, bitOk]);

  return (
    <Card
      title="Why 20 rounds"
      subtitle="Start two grids whose keys differ in a single bit, and count the bits where they differ after each round."
      action={
        <Legend>
          <Swatch className="bg-swap">Bits that differ</Swatch>
          <Swatch className="bg-compare">Round shown in the map</Swatch>
        </Legend>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <NumberField label="Key bit to flip" value={bitText} onChange={setBitText} help="0 to 255. Bit 0 is the lowest bit of the first key byte." />
          <label className="flex min-w-60 flex-1 flex-col gap-1.5 text-sm font-medium text-ink">
            Round to show in the map
            <span className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={20}
                value={picked}
                onChange={(event) => setPicked(Number(event.target.value))}
                className="h-9 min-w-24 flex-1 accent-(--accent)"
              />
              <span className="w-8 font-mono text-ink-2 tabular-nums">{picked}</span>
            </span>
          </label>
        </div>
        {!bitOk && <ErrorNote>Type a whole number from 0 to 255 for the key bit to flip.</ErrorNote>}
        {spread && (
          <div className="grid gap-6 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4">
                <SpreadChart counts={spread.counts} picked={picked} />
              </div>
              <StepNote>
                {`After round ${picked}, ${spread.counts[picked]} of the 512 bits differ. ${
                  picked === 0
                    ? 'Only the flipped key bit itself.'
                    : spread.counts[picked] < 160
                      ? 'The change has not spread far yet: an attacker could still follow it.'
                      : 'That is close to half, as if the two grids had nothing in common.'
                }`}
              </StepNote>
              <Prose>
                One flipped bit reaches about half of all 512 bits within three or four rounds. ChaCha20 runs 20. The best known attacks
                get through 7 rounds, and even those need far more work than anyone can do, so the other 13 are a safety margin.
              </Prose>
            </div>
            <Panel title={`Where the grids differ after round ${picked}`} hint="one row per word, 32 bits each">
              <div className="scroll-thin overflow-x-auto">
                <DifferenceMap real={spread.real[picked]} flipped={spread.flipped[picked]} />
              </div>
            </Panel>
          </div>
        )}
      </div>
    </Card>
  );
}
