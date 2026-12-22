// SHA-256: the digest of a message, the avalanche effect, and then the inside of it in order: the whole
// journey in five steps, the padded block as a grid of bytes, the 64 words the block is stretched into, and
// a walk through the 64 rounds that produce the digest.

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { CodeCard } from '../components/CodeCard';
import { StepLog } from '../components/StepLog';
import { PlayerControls } from '../components/PlayerControls';
import {
  Card,
  Counter,
  CounterRow,
  Field,
  HowItWorks,
  Label,
  Legend,
  PageHeader,
  Panel,
  PresetButton,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../components/ui';
import { usePlayer, usePlayerKeys } from '../hooks/usePlayer';
import { stepTransition } from '../motion';
import { Stage } from '../structures/parts';
import { labCode } from './code';
import { bitDifference, hex, sha256, type Sha256Trace } from './sha256';
import { sha256StepTrace } from './trace';

/** Ready-made pairs of messages: the first is hashed and padded, the second is compared with it. */
const PRESETS = [
  { label: 'One letter changed', message: 'hello', other: 'hellp' },
  { label: 'One capital letter', message: 'hello', other: 'Hello' },
  { label: 'Empty message', message: '', other: ' ' },
  {
    label: 'Long enough for two blocks',
    message: 'The quick brown fox jumps over the lazy dog, then takes a long nap.',
    other: 'The quick brown fox jumps over the lazy cog, then takes a long nap.',
  },
];

const WORD_NAMES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

/** Where each working word gets its new value from in a round. Only a and e are computed. */
const WORD_SOURCES = ['T1 + T2', 'old a', 'old b', 'old c', 'd + T1', 'old e', 'old f', 'old g'];
const isComputed = (index: number) => index === 0 || index === 4;

/** The digest as its eight 32-bit words, one box each, so it wraps cleanly on small screens. */
function Digest({ words, compareTo, wide }: { words: number[]; compareTo?: number[]; wide?: boolean }) {
  return (
    <p
      className={cx(
        'm-0 grid grid-cols-2 gap-1.5 font-mono text-base text-ink sm:grid-cols-4 sm:text-lg',
        wide && '2xl:grid-cols-8',
      )}
    >
      {words.map((word, i) => {
        const digits = hex(word).split('');
        const other = compareTo ? hex(compareTo[i]) : undefined;
        return (
          <span key={i} className="rounded-md border border-line-strong bg-raised px-1 py-1.5 text-center">
            {digits.map((digit, j) => (
              <span key={j} className={other && other[j] !== digit ? 'bg-swap font-semibold text-on-signal' : undefined}>
                {digit}
              </span>
            ))}
          </span>
        );
      })}
    </p>
  );
}

export function HashLab() {
  const [message, setMessage] = useState('hello');
  const [other, setOther] = useState('hellp');

  const trace = useMemo(() => sha256(message), [message]);
  const otherTrace = useMemo(() => sha256(other), [other]);
  const difference = bitDifference(trace.words, otherTrace.words);

  // The rounds as text: one sentence per round, made from the same trace the player steps through.
  const log = useMemo(() => sha256StepTrace(message, trace), [message, trace]);
  const player = usePlayer(trace.blocks.length * 64, trace);
  usePlayerKeys(player);

  // Step 1 is round 1 of block 1, step 65 is round 1 of block 2, and so on.
  const blockIndex = player.step === 0 ? 0 : Math.floor((player.step - 1) / 64);
  const blockCount = trace.blocks.length;
  const { messageLength } = trace.padded;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Hashes and integrity', 'SHA-2 family']}
        title="SHA-256 hashing"
        summary="A hash function turns a message of any length into a fixed-size fingerprint. It has no key and cannot be run backwards. SHA-256 always gives 256 bits, shown here as 64 hex digits."
      />

      <div className="grid grid-cols-1 gap-5">
        <Card title="Message and digest">
          <div className="grid gap-x-8 gap-y-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <div className="min-w-0">
              <Field
                label="Message"
                tone="plain"
                help="Every character is hashed, including spaces and capital letters. Try an empty message, or a very long one: the digest stays the same length."
              >
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  rows={3}
                  maxLength={200}
                  spellCheck={false}
                  autoComplete="off"
                  className="block w-full rounded-lg border border-line-strong bg-sunken p-3 font-mono text-base text-ink"
                />
              </Field>
              <div className="mt-6 border-t border-line pt-5">
                <Label>Examples</Label>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((preset) => (
                    <PresetButton
                      key={preset.label}
                      onClick={() => {
                        setMessage(preset.message);
                        setOther(preset.other);
                      }}
                    >
                      {preset.label}
                    </PresetButton>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-4">
              <Panel title="SHA-256 digest" hint="64 hex digits">
                <Digest words={trace.words} />
              </Panel>
              <CounterRow>
                <Counter label={messageLength === 1 ? 'Byte in' : 'Bytes in'} value={messageLength} />
                <Counter label="Bytes out (always)" value={32} />
                <Counter label={blockCount === 1 ? 'Block of 64 bytes' : 'Blocks of 64 bytes'} value={blockCount} />
              </CounterRow>
            </div>
          </div>
        </Card>

        <CodeCard sources={labCode['sha-256']} subtitle="SHA-256 written out in full: padding, the message schedule and the 64 rounds." />

        {/* order-last puts this card at the bottom of the page, after the pictures. */}
        <div className="order-last min-w-0">
          <HowItWorks
            steps={[
              'The same message always gives the same digest.',
              "Changing any part of the message changes about half of the digest's bits.",
              'From a digest, there is no practical way to find a message that produces it.',
              'Nobody has found two different messages with the same SHA-256 digest.',
              'Inside, the message is padded, cut into 512-bit blocks, and each block is mixed into eight 32-bit words over 64 rounds.',
            ]}
          />
        </div>

        {/* --step-transition: how long a changed value takes to settle, tied to the playback speed. */}
        <div className="min-w-0 space-y-5" style={{ '--step-transition': stepTransition(1000 / player.speed) + 'ms' } as CSSProperties}>
          <Card
            title="Avalanche effect: change one letter"
            action={
              <Legend>
                <Swatch className="bg-swap">Changed</Swatch>
                <Swatch className="border border-line-strong bg-raised">Same</Swatch>
              </Legend>
            }
          >
            <div className="flex flex-col gap-5">
              <TextField
                label="Second message"
                tone="plain"
                value={other}
                onChange={setOther}
                maxLength={200}
                className="max-w-3xl"
                help="Its digest is compared with the digest of the message at the top of the page."
              />

              <Stage>
                <div className="flex flex-col gap-5">
                  <div>
                    <Label>Digest of the first message</Label>
                    <Digest words={trace.words} wide />
                  </div>
                  <div>
                    <Label>Digest of the second message (changed digits are marked)</Label>
                    <Digest words={otherTrace.words} compareTo={trace.words} wide />
                  </div>
                  <div>
                    <Label>The 256 bits of the second digest: a lit square is a bit that differs from the first</Label>
                    {/* 256 bits, 32 per row on a wide screen: one row for each word of the digest. */}
                    <div
                      className="grid w-full max-w-6xl grid-cols-16 gap-0.5 sm:grid-cols-32 sm:gap-1"
                      role="img"
                      aria-label={`${difference.count} of 256 digest bits differ between the two messages`}
                    >
                      {difference.changed.map((changed, i) => (
                        <span
                          key={i}
                          className={cx(
                            'flex aspect-square items-center justify-center rounded-sm font-mono text-xs font-semibold transition-colors duration-300',
                            changed ? 'bg-swap text-on-signal' : 'border border-line-strong bg-raised text-muted',
                          )}
                        >
                          {/* The bit itself, once the squares are big enough to hold a digit. */}
                          <span className="hidden xl:inline">{(otherTrace.words[i >> 5] >>> (31 - (i & 31))) & 1}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </Stage>

              <CounterRow>
                <Counter label="Bits that differ" value={`${difference.count} of 256`} />
                <Counter label="Share of the digest" value={`${Math.round((difference.count / 256) * 100)}%`} />
              </CounterRow>

              <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
                {message === other
                  ? 'The two messages are identical, so the digests are too.'
                  : 'A good hash spreads every small change across the whole digest. About half the bits flipping is what a random result would look like.'}
              </p>
            </div>
          </Card>

          <Card title="Inside SHA-256: the whole journey" subtitle="Five steps turn any message into 64 hex digits. The cards below show each one.">
            <Journey trace={trace} step={player.step} />
          </Card>

          <Card
            title="Inside SHA-256, part 1: padding"
            action={
              <Legend>
                <Swatch className="bg-plain">Message</Swatch>
                <Swatch className="bg-key">Marker</Swatch>
                <Swatch className="border border-line-strong bg-surface">Zeros</Swatch>
                <Swatch className="bg-cipher">Length</Swatch>
              </Legend>
            }
          >
            <PaddedBlocks trace={trace} current={blockIndex} />
          </Card>

          <Card
            title="Inside SHA-256, part 2: stretching the block into 64 words"
            action={
              <Legend>
                <Swatch className="bg-plain">Straight from the block</Swatch>
                <Swatch className="border border-line-strong bg-raised">Made from earlier words</Swatch>
                <Swatch className="bg-compare">Used in this round</Swatch>
              </Legend>
            }
          >
            <Schedule trace={trace} step={player.step} />
          </Card>

          <Card
            title="Inside SHA-256, part 3: the 64 rounds"
            action={
              <Legend>
                <Swatch className="bg-violet">Newly computed</Swatch>
                <Swatch className="border border-line-strong bg-raised">Moved along</Swatch>
                <Swatch className="bg-done">Added to the hash</Swatch>
              </Legend>
            }
          >
            <Rounds trace={trace} step={player.step} log={<StepLog trace={log} player={player} />}>
              <PlayerControls player={player} />
            </Rounds>
          </Card>
        </div>
      </div>
    </>
  );
}

/** The padded message, 64 bytes to a block, each byte a square coloured by what it is. */
function PaddedBlocks({ trace, current }: { trace: Sha256Trace; current: number }) {
  const { bytes, messageLength } = trace.padded;
  const blockCount = trace.blocks.length;
  const zeros = bytes.length - messageLength - 9;
  // A single block has the full width to itself, so its squares are big enough for larger type.
  const roomy = blockCount === 1;

  const byteClass = (position: number) => {
    if (position < messageLength) return 'border-plain bg-plain-soft text-ink';
    if (position === messageLength) return 'border-key bg-key-soft text-ink';
    if (position >= bytes.length - 8) return 'border-cipher bg-cipher-soft text-ink';
    return 'border-line bg-surface text-muted';
  };
  /** The character a message byte stands for, when it is a plain printable one. */
  const character = (position: number) => {
    const byte = bytes[position];
    return position < messageLength && byte > 0x20 && byte < 0x7f ? String.fromCharCode(byte) : '';
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
        The message bytes are followed by a marker byte (80), zeros, and the message length in bits, so the total is a
        multiple of 64 bytes.
      </p>

      <Stage>
        {/* One block gets the whole width. Two or more sit side by side on a very wide screen. */}
        <div className={cx('grid gap-6', blockCount > 1 && '2xl:grid-cols-2')}>
          {trace.blocks.map((_, block) => (
            <section key={block} className={cx('min-w-0', blockCount === 1 && 'max-w-6xl')}>
              <h3 className="m-0 mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink-2">
                Block {block + 1} of {blockCount}
                {blockCount > 1 && block === current && (
                  <span className="rounded-sm bg-accent px-1.5 text-sm leading-6 font-semibold text-on-accent">
                    In the rounds below
                  </span>
                )}
              </h3>
              <div
                className="grid grid-cols-8 gap-1 font-mono sm:grid-cols-16 xl:gap-1.5"
                role="group"
                aria-label={`Block ${block + 1} of the padded message as 64 bytes in hex`}
              >
                {Array.from(bytes.slice(block * 64, block * 64 + 64), (byte, i) => (
                  // Square once there is room, and never shorter than the two lines it holds.
                  <span
                    key={i}
                    className={cx(
                      'flex aspect-square min-h-12 flex-col items-center justify-center rounded-md border leading-none',
                      byteClass(block * 64 + i),
                    )}
                  >
                    <span className={cx('text-sm font-semibold', roomy && 'xl:text-base')}>
                      {byte.toString(16).padStart(2, '0')}
                    </span>
                    <span className={cx('mt-1 h-3 text-xs text-ink-2', roomy && 'xl:h-3.5 xl:text-sm')}>
                      {character(block * 64 + i)}
                    </span>
                  </span>
                ))}
              </div>
            </section>
          ))}
        </div>
      </Stage>

      <CounterRow>
        <Counter label="Message bytes" value={messageLength} />
        <Counter label="Marker byte" value={1} />
        <Counter label="Zero bytes" value={zeros} />
        <Counter label="Length field" value={`${messageLength * 8} bits`} />
        <Counter label="Total bytes" value={bytes.length} />
      </CounterRow>
    </div>
  );
}

// Written out in full so Tailwind can see the class names.
const wordBox =
  'flex h-11 items-center justify-center rounded-lg border px-2 font-mono text-sm font-semibold whitespace-nowrap 2xl:text-lg';
const rowHead = 'pr-2 text-left font-sans text-sm font-semibold whitespace-nowrap text-ink-2';

function Rounds({
  trace,
  step,
  log,
  children,
}: {
  trace: Sha256Trace;
  step: number;
  /** Every round as a sentence, shown under the explanation of the current one. */
  log: ReactNode;
  children: ReactNode;
}) {
  const blockCount = trace.blocks.length;
  // Step 1 is round 1 of block 1, step 65 is round 1 of block 2, and so on.
  const blockIndex = step === 0 ? 0 : Math.floor((step - 1) / 64);
  const roundIndex = step === 0 ? -1 : (step - 1) % 64;
  const block = trace.blocks[blockIndex];
  const round = roundIndex >= 0 ? block.rounds[roundIndex] : undefined;
  const blockDone = roundIndex === 63;
  const allDone = blockDone && blockIndex === blockCount - 1;

  // Before the first round, the eight words are the hash so far.
  const before = round ? round.before : block.hashBefore;

  return (
    <div role="region" aria-label="SHA-256 rounds, step by step" className="flex flex-col gap-5">
      <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
        Picture eight boxes in a row, named a to h, each holding one 32-bit number. They start as the hash so far.
        Every round does the same three things. First it stirs the boxes together with one word of the message (W,
        from part 2) and one fixed number (K) to make two fresh values, T1 and T2. Then every box passes its number
        to the box on its right (the number in h has been used, and is dropped). Last, a gets T1 + T2, and T1 is
        added to the number that has just arrived in e. After 64 rounds every bit of the message has been stirred
        into every box many times. Then the boxes are added to the hash so far, and from that result there is no
        practical way to work back to the message.
      </p>

      {children}

      <CounterRow>
        <Counter label="Block" value={`${blockIndex + 1} of ${blockCount}`} />
        <Counter label="Round" value={`${roundIndex + 1} of 64`} />
      </CounterRow>

      <Stage>
        <div className="scroll-thin overflow-x-auto pb-1">
          <table className="w-full min-w-[52rem] border-separate border-spacing-x-1.5 border-spacing-y-2">
            <caption className="sr-only">The eight working words before and after this round</caption>
            <thead>
              <tr>
                {/* As narrow as its text, so the eight words share the rest of the width. */}
                <td className="w-px" />
                {WORD_NAMES.map((name) => (
                  <th key={name} scope="col" className="text-center font-mono text-xl font-bold text-ink">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className={rowHead}>
                  Before
                </th>
                {before.map((word, i) => (
                  <td key={i}>
                    <span className={cx(wordBox, 'border-line-strong bg-surface text-ink-2')}>{hex(word)}</span>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className={rowHead}>
                  After
                </th>
                {WORD_NAMES.map((name, i) => (
                  <td key={name}>
                    {round ? (
                      <span
                        className={cx(
                          wordBox,
                          'overflow-hidden text-ink',
                          isComputed(i) ? 'border-violet bg-violet-soft' : 'border-line-strong bg-raised',
                        )}
                      >
                        {/* a and e drop in, newly computed. The rest slide in from their left neighbour. */}
                        <motion.span
                          key={step}
                          initial={{ opacity: 0, x: isComputed(i) ? 0 : -32, y: isComputed(i) ? -12 : 0 }}
                          animate={{ opacity: 1, x: 0, y: 0 }}
                          transition={{ duration: 0.2 }}
                        >
                          {hex(round.after[i])}
                        </motion.span>
                      </span>
                    ) : (
                      <span className={cx(wordBox, 'border-dashed border-line-strong')} />
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className={rowHead}>
                  Comes from
                </th>
                {WORD_SOURCES.map((source, i) => (
                  <td key={i} className={cx('text-center font-mono text-sm', isComputed(i) ? 'font-semibold text-ink' : 'text-muted')}>
                    {source}
                  </td>
                ))}
              </tr>
              {round && blockDone && (
                <>
                  <tr>
                    <th scope="row" className={cx(rowHead, 'pt-4')}>
                      Hash so far
                    </th>
                    {block.hashBefore.map((word, i) => (
                      <td key={i} className="pt-4">
                        <span className={cx(wordBox, 'border-line-strong bg-surface text-ink-2')}>{hex(word)}</span>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row" className={rowHead}>
                      {allDone ? 'Digest' : 'New hash'}
                    </th>
                    {block.hashAfter.map((word, i) => (
                      <td key={i}>
                        <span className={cx(wordBox, 'border-done bg-done text-on-signal')}>{hex(word)}</span>
                      </td>
                    ))}
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </Stage>

      <StepNote>
        {round ? (
          <>
            <span className="font-semibold">
              Block {blockIndex + 1}, round {roundIndex + 1} of 64.
            </span>{' '}
            The new a is T1 + T2 = <span className="font-mono">{hex(round.after[0])}</span> and the new e is d + T1 ={' '}
            <span className="font-mono">{hex(round.after[4])}</span>. The other six words each move one place to the
            right.
            {blockDone &&
              (allDone
                ? ' Last round done. Adding a to h to the hash so far gives the digest.'
                : ' Block done. a to h are added to the hash so far, and the next block starts from this.')}
          </>
        ) : (
          `Press play, or step forward, to watch the eight words change round by round. Try a faster speed: there are ${blockCount * 64} rounds.`
        )}
      </StepNote>

      {log}

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Mixed in this round" hint={round ? `Round ${roundIndex + 1}` : undefined}>
          <dl className="m-0 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2">
            <dt className="text-sm text-ink-2">Message word {round ? 'W' + roundIndex : 'W'} (from part 2)</dt>
            <dd className="m-0">
              <HexBox value={round?.w} className="border-plain bg-plain-soft" />
            </dd>
            <dt className="text-sm text-ink-2">Round constant {round ? 'K' + roundIndex : 'K'} (the same for every message)</dt>
            <dd className="m-0">
              <HexBox value={round?.k} className="border-line-strong bg-raised" />
            </dd>
          </dl>
        </Panel>

        <Panel title="The two sums, worked out" hint="A sum keeps only its last 32 bits">
          <div className="flex flex-col gap-5">
            <Sum
              formula="T1 = h + Σ1(e) + Ch(e, f, g) + K + W"
              name="T1"
              total={round?.t1}
              parts={[
                { symbol: 'h', meaning: 'the number in the last box', value: round?.before[7] },
                { symbol: 'Σ1(e)', meaning: 'e with its bits rotated by 6, 11 and 25 places, the three results XORed', value: round?.sigma1 },
                { symbol: 'Ch(e, f, g)', meaning: 'choose: where e has a 1 take that bit from f, where it has a 0 take it from g', value: round?.choice },
                { symbol: 'K', meaning: "this round's fixed number", value: round?.k },
                { symbol: 'W', meaning: "this round's word of the message", value: round?.w },
              ]}
            />
            <Sum
              formula="T2 = Σ0(a) + Maj(a, b, c)"
              name="T2"
              total={round?.t2}
              parts={[
                { symbol: 'Σ0(a)', meaning: 'a with its bits rotated by 2, 13 and 22 places, the three results XORed', value: round?.sigma0 },
                { symbol: 'Maj(a, b, c)', meaning: 'majority: each bit is whatever at least two of a, b and c have there', value: round?.majority },
              ]}
            />
          </div>
          <ul className="m-0 mt-3 list-none space-y-1 border-t border-line p-0 pt-3 font-mono text-base text-ink-2">
            <li>new a = T1 + T2</li>
            <li>new e = d + T1</li>
            <li>b, c, d, f, g, h take the old a, b, c, e, f, g</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}

/** A 32-bit word as eight hex digits in a box. Empty and dashed until there is a value. */
function HexBox({ value, className }: { value: number | undefined; className: string }) {
  return (
    <span
      className={cx(
        'inline-flex h-10 min-w-28 items-center justify-center rounded-lg border px-3 font-mono text-base font-semibold text-ink',
        value === undefined ? 'border-dashed border-line-strong' : className,
      )}
    >
      {value === undefined ? (
        <span className="sr-only">Not computed yet</span>
      ) : (
        // The key makes a changed value settle into the box (value-in, index.css).
        <span key={value} className="value-in">
          {hex(value)}
        </span>
      )}
    </span>
  );
}

/** One of the two sums of a round, term by term: what each term is, in words, and its value this round. */
function Sum({
  formula,
  name,
  total,
  parts,
}: {
  formula: string;
  name: string;
  total: number | undefined;
  parts: { symbol: string; meaning: string; value: number | undefined }[];
}) {
  return (
    <div className="@container">
      <p className="m-0 mb-2 font-mono text-base text-ink">{formula}</p>
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 @min-[27rem]:grid-cols-[auto_minmax(0,1fr)_auto]">
        {parts.map((part, i) => (
          <div key={part.symbol} className="contents">
            <dt className="font-mono text-sm font-semibold whitespace-nowrap text-ink">
              <span aria-hidden="true" className="inline-block w-4 text-muted">
                {i === 0 ? '' : '+'}
              </span>
              {part.symbol}
            </dt>
            <dd className="m-0 text-sm leading-snug text-ink-2">{part.meaning}</dd>
            <dd className="col-span-2 m-0 mb-1 @min-[27rem]:col-span-1 @min-[27rem]:mb-0">
              <HexBox value={part.value} className="border-line-strong bg-raised" />
            </dd>
          </div>
        ))}
        <div className="contents">
          <dt className="border-t border-line pt-2 font-mono text-sm font-semibold whitespace-nowrap text-ink">
            <span aria-hidden="true" className="inline-block w-4 text-muted">
              =
            </span>
            {name}
          </dt>
          <dd className="m-0 border-t border-line pt-2 text-sm leading-snug text-ink-2">all of them added together</dd>
          <dd className="col-span-2 m-0 @min-[27rem]:col-span-1 @min-[27rem]:border-t @min-[27rem]:border-line @min-[27rem]:pt-2">
            <HexBox value={total} className="border-violet bg-violet-soft" />
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** The five steps from message to digest, in plain words, with the one being played marked. */
function Journey({ trace, step }: { trace: Sha256Trace; step: number }) {
  const blockCount = trace.blocks.length;
  const { messageLength } = trace.padded;
  const roundIndex = step === 0 ? -1 : (step - 1) % 64;
  // Steps 1 to 3 are done before the first round. Playing is step 4, and the last round of a block ends in step 5.
  const now = step === 0 ? 0 : roundIndex === 63 ? 5 : 4;
  const stages = [
    {
      title: 'Turn the message into bytes',
      text: 'Every character becomes one or more numbers from 0 to 255.',
      fact: messageLength === 1 ? '1 byte' : messageLength + ' bytes',
    },
    {
      title: 'Pad it',
      text: 'A marker, zeros and the length are added so it fills whole blocks of 64 bytes (part 1).',
      fact: blockCount === 1 ? '1 block' : blockCount + ' blocks',
    },
    {
      title: 'Stretch each block',
      text: 'A block is cut into 16 words of 4 bytes, and 48 more are made from them: one word for each round (part 2).',
      fact: '64 words a block',
    },
    {
      title: 'Mix for 64 rounds',
      text: 'Eight working numbers are stirred together with one of those words in every round (part 3).',
      fact: blockCount * 64 + ' rounds',
    },
    {
      title: 'Add to the hash',
      text: 'The eight numbers are added to the hash so far. After the last block, that is the digest.',
      fact: '64 hex digits',
    },
  ];
  return (
    <div className="flex flex-col gap-4">
      <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        {stages.map((stage, i) => {
          const current = now === i + 1;
          return (
            <li
              key={stage.title}
              aria-current={current ? 'step' : undefined}
              className={cx(
                'flex flex-col gap-1.5 rounded-xl border p-4 transition-colors duration-(--duration-fast)',
                current ? 'border-accent bg-accent-soft' : 'border-line bg-sunken',
              )}
            >
              <span className="flex items-center gap-2">
                <span
                  className={cx(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-sm font-bold',
                    current ? 'bg-accent text-on-accent' : 'bg-raised text-ink-2',
                  )}
                >
                  {i + 1}
                </span>
                <span className="text-base leading-snug font-bold text-ink">{stage.title}</span>
              </span>
              <span className="text-sm leading-snug text-ink-2">{stage.text}</span>
              <span className="mt-auto pt-1 font-mono text-sm text-ink">
                {stage.fact}
                {current && <span className="ml-2 rounded-sm bg-accent px-1.5 font-sans text-xs leading-5 font-semibold text-on-accent">Happening now</span>}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
        Nothing here is secret and there is no key: anyone who follows these five steps on the same message gets the
        same digest. What makes it a fingerprint is step 4, where the mixing is so thorough that changing one
        character of the message changes about half of the result.
      </p>
    </div>
  );
}

/** The 64 words a block is stretched into. The word the current round uses is lit, and so are the four it was made from. */
function Schedule({ trace, step }: { trace: Sha256Trace; step: number }) {
  const blockCount = trace.blocks.length;
  const blockIndex = step === 0 ? 0 : Math.floor((step - 1) / 64);
  const t = step === 0 ? -1 : (step - 1) % 64;
  const words = trace.blocks[blockIndex].schedule;
  // A word after the first 16 is made from these four earlier ones.
  const sources = t >= 16 ? [t - 16, t - 15, t - 7, t - 2] : [];
  const blockBytes = Array.from(trace.padded.bytes.slice(blockIndex * 64 + 4 * Math.max(t, 0), blockIndex * 64 + 4 * Math.max(t, 0) + 4), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join(' ');

  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
        A block has 64 bytes, which is only 16 words of 4 bytes, but there are 64 rounds and each needs a word. So the
        16 words are stretched into 64. The first 16 are the block itself. Every later word is made from four earlier
        ones, so each piece of the message goes on to shape many rounds, not just one.
      </p>

      <Stage>
        <h3 className="m-0 mb-2 text-sm font-semibold text-ink-2">
          The 64 words of block {blockIndex + 1} of {blockCount}
        </h3>
        <ol
          className="m-0 grid list-none grid-cols-3 gap-1 p-0 font-mono min-[360px]:grid-cols-4 sm:grid-cols-8 xl:gap-1.5"
          aria-label={'The 64 words made from block ' + (blockIndex + 1)}
        >
          {words.map((word, i) => {
            const current = i === t;
            const source = sources.includes(i);
            return (
              <li
                key={i}
                aria-current={current ? 'step' : undefined}
                className={cx(
                  'flex flex-col items-center rounded-md border px-1 py-1 leading-tight transition-colors duration-(--duration-fast)',
                  current
                    ? 'border-compare bg-compare text-on-signal'
                    : i < 16
                      ? 'border-plain bg-plain-soft text-ink'
                      : 'border-line-strong bg-raised text-ink',
                  // The four words the current one was made from: a dashed outline, so it is not colour alone.
                  source && 'outline-2 outline-offset-1 outline-compare outline-dashed',
                )}
              >
                <span className={cx('text-xs', current ? 'font-bold' : 'text-ink-2')}>
                  W{i}
                  {source && <span className="sr-only"> (used to make the current word)</span>}
                </span>
                <span className="text-xs font-semibold sm:text-sm">{hex(word)}</span>
              </li>
            );
          })}
        </ol>
      </Stage>

      <StepNote>
        {t < 0 ? (
          'Round 1 uses W0, round 2 uses W1, and so on to W63. Press play in part 3 and watch the lit word move along.'
        ) : t < 16 ? (
          <>
            <span className="font-semibold">
              Round {t + 1} uses W{t}.
            </span>{' '}
            It comes straight from the block: bytes {4 * t} to {4 * t + 3} (<span className="font-mono">{blockBytes}</span>) read as
            one number.
          </>
        ) : (
          <>
            <span className="font-semibold">
              Round {t + 1} uses W{t}.
            </span>{' '}
            It is not in the block. It is made from the four words with dashed outlines:{' '}
            <span className="font-mono">
              W{t} = σ1(W{t - 2}) + W{t - 7} + σ0(W{t - 15}) + W{t - 16}
            </span>
            . σ0 and σ1 scramble a word by rotating and shifting its bits. Those two scrambled words and the other two,
            unchanged, are added, and the sum keeps only its last 32 bits.
          </>
        )}
      </StepNote>
    </div>
  );
}
