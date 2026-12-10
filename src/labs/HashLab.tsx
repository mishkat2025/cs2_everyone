// SHA-256: the digest of a message, the avalanche effect, the padded block
// as a grid of bytes, and a walk through the 64 rounds that produce the digest.

import { useMemo, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { CodeCard } from '../components/CodeCard';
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
import { Stage } from '../structures/parts';
import { labCode } from './code';
import { bitDifference, hex, sha256, type Sha256Trace } from './sha256';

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

        <div className="min-w-0 space-y-5">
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
            title="Inside SHA-256, part 2: the 64 rounds"
            action={
              <Legend>
                <Swatch className="bg-violet">Newly computed</Swatch>
                <Swatch className="border border-line-strong bg-raised">Moved along</Swatch>
                <Swatch className="bg-done">Added to the hash</Swatch>
              </Legend>
            }
          >
            <Rounds trace={trace} step={player.step}>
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

function Rounds({ trace, step, children }: { trace: Sha256Trace; step: number; children: ReactNode }) {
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
    <div className="flex flex-col gap-5">
      <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
        Eight working words, a to h, start as the hash so far. Each round computes two new words (a and e) from all
        eight plus one piece of the message, and shifts the others along.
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

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Mixed in this round" hint={round ? `Round ${roundIndex + 1}` : undefined}>
          <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2">
            <dt className="text-sm text-ink-2">Message word W</dt>
            <dd className="m-0">
              <HexBox value={round?.w} className="border-plain bg-plain-soft" />
            </dd>
            <dt className="text-sm text-ink-2">Round constant K</dt>
            <dd className="m-0">
              <HexBox value={round?.k} className="border-line-strong bg-raised" />
            </dd>
          </dl>
        </Panel>

        <Panel title="The two sums">
          <dl className="m-0 grid grid-cols-1 items-center gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <dt className="font-mono text-base text-ink">T1 = h + Σ1(e) + Ch(e, f, g) + K + W</dt>
            <dd className="m-0">
              <HexBox value={round?.t1} className="border-violet bg-violet-soft" />
            </dd>
            <dt className="font-mono text-base text-ink">T2 = Σ0(a) + Maj(a, b, c)</dt>
            <dd className="m-0">
              <HexBox value={round?.t2} className="border-violet bg-violet-soft" />
            </dd>
          </dl>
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
      {value === undefined ? <span className="sr-only">Not computed yet</span> : hex(value)}
    </span>
  );
}
