// The one-time pad page: the message, the pad and the result as rows of
// bits, then two cards on why it cannot be broken and why a pad must never
// be used twice.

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
import { Tag } from '../../structures/parts';
import { asHex, asText, bitsOf, codesOf, glyph, hex2, isPrintable, randomBytes, xorBytes } from './bytes';
import { OTP_MAX, REUSE_MAX, padFor, padReuse, runOtp, type OtpStep } from './otp';
import { otpPseudocode, otpSources } from './otpCode';
import { BitBox, ByteBlock, DataBox, Examples, Gap, Prose, RowName, Strip, StripRow } from './parts';
import { otpTrace } from './trace';

const DEFAULT_PAD = 'a7 3c f0 15 9e';
/** What HELLO becomes under the default pad. Used by the example that reaches it from another message. */
const HELLO_CIPHER = xorBytes(codesOf('HELLO'), [0xa7, 0x3c, 0xf0, 0x15, 0x9e]);

const PRESETS = [
  { label: 'HELLO with a random pad', message: 'HELLO', pad: DEFAULT_PAD },
  { label: 'WORLD, same ciphertext', message: 'WORLD', pad: asHex(padFor('WORLD', HELLO_CIPHER)) },
  { label: 'A pad of zeros hides nothing', message: 'HELLO', pad: '00 00 00 00 00' },
  { label: 'A pad of ones flips every bit', message: 'Hi there', pad: 'ff ff ff ff ff ff ff ff' },
];

/** The four cases of XOR, with the one the current step uses picked out. */
function XorRule({ step }: { step?: OtpStep & { m: number; k: number } }) {
  const cases = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ];
  return (
    <Panel title="The XOR rule" hint="1 when the two bits differ">
      {/* Four cases side by side when the panel is wide enough, otherwise two rows of two. */}
      <div className="@container">
        <div className="grid w-max grid-cols-2 gap-2 @xl:grid-cols-4">
          {cases.map(([m, k]) => {
            const on = step?.kind === 'bit' && step.m === m && step.k === k;
            return (
              <div
                key={`${m}${k}`}
                className={cx(
                  'flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 transition-colors duration-200',
                  on ? 'border-compare bg-accent-soft' : 'border-line',
                )}
              >
                <BitBox role="plain" bit={m} />
                <BitBox role="key" bit={k} />
                <span className="px-0.5 font-mono text-sm text-muted">=</span>
                <BitBox role="cipher" bit={m ^ k} />
              </div>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}

export function OneTimePadPage() {
  const [message, setMessage] = useState('HELLO');
  const [pad, setPad] = useState(DEFAULT_PAD);

  const result = useMemo(() => runOtp(message, pad), [message, pad]);
  const trace = result.trace;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps in the shared trace shape, for the text version of the steps.
  const log = useMemo(() => (trace ? otpTrace(trace) : undefined), [trace]);

  const bitsDone = steps.slice(0, player.step).filter((step) => step.kind === 'bit').length;
  const rule =
    current && trace
      ? { ...current, m: bitsOf(trace.message[current.byte])[current.bit], k: bitsOf(trace.pad[current.byte])[current.bit] }
      : undefined;

  /** How many result bits of byte i are on show at the current step. */
  const shownBits = (i: number) => {
    if (!current) return 0;
    if (current.kind !== 'bit') return i <= current.byte ? 8 : 0;
    return i < current.byte ? 8 : i === current.byte ? current.bit + 1 : 0;
  };

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Stream ciphers']}
        title="One-time pad"
        aka="Vernam cipher"
        summary="Each bit of the message is XORed with one bit of a random pad that is as long as the message and never used again. Done properly it cannot be broken, and it shows the idea every stream cipher copies."
        stats={[
          { label: 'Key length', value: '= message' },
          { label: 'Work per bit', value: '1 XOR' },
          { label: 'Secrecy', value: 'Perfect' },
          { label: 'Broken by', value: 'Reusing the pad' },
          { label: 'Year', value: '1917' },
        ]}
        simplified="The message is kept to 10 characters and the pad is shown on screen, so it is not secret. A real pad needs truly random bits, shared in secret beforehand and destroyed after one use."
      />

      <Card title="Message and pad">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Message"
            tone="plain"
            value={message}
            onChange={setMessage}
            className="min-w-0 flex-1 basis-56"
            help={`Up to ${OTP_MAX} keyboard characters. Each one is 8 bits.`}
          />
          <TextField
            label="Pad, as hex bytes"
            tone="key"
            value={pad}
            onChange={setPad}
            className="min-w-0 flex-[2] basis-72"
            help="Two hex digits for each character of the message. Extra bytes are left unused."
          />
          <div className="pt-7">
            <Button onClick={() => setPad(asHex(randomBytes(Math.max(1, Math.min(message.length, OTP_MAX)))))}>New random pad</Button>
          </div>
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setMessage(preset.message);
                setPad(preset.pad);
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
            <Swatch className="bg-plain">Message</Swatch>
            <Swatch className="bg-key">Pad</Swatch>
            <Swatch className="bg-cipher">Ciphertext</Swatch>
            <Swatch className="bg-compare">Bit being worked on</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="One-time pad, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout code={<CodePanel sources={otpSources} pseudocode={otpPseudocode} line={current ? current.line : -1} />}>
              <div
                className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4"
                role="group"
                aria-label="The bits of the message, the pad and the ciphertext"
              >
                <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1">
                  <RowName role="plain">Top row: message bits</RowName>
                  <RowName role="key">Middle row: pad bits</RowName>
                  <RowName role="cipher">Bottom row: message XOR pad</RowName>
                </div>
                <div className="flex flex-wrap gap-3">
                  {trace.message.map((byte, i) => (
                    <ByteBlock
                      key={i}
                      index={i}
                      message={byte}
                      pad={trace.pad[i]}
                      cipher={trace.cipher[i]}
                      shown={shownBits(i)}
                      lit={current?.kind === 'bit' && current.byte === i ? current.bit : -1}
                      current={current !== undefined && current.kind !== 'done' && current.byte === i}
                    />
                  ))}
                </div>
              </div>

              <StepNote>
                {current
                  ? current.note
                  : 'Press play, or step forward, to XOR the message with the pad one bit at a time. A solid square is a 1 and a pale square is a 0.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <div className="flex flex-col gap-4">
                <XorRule step={rule} />
                <Panel title="Ciphertext so far" hint="as hex bytes">
                  <div className="flex flex-wrap gap-1">
                    {trace.cipher.map((byte, i) => (
                      <DataBox key={i} role="cipher">
                        {current && i < current.bytesDone ? hex2(byte) : undefined}
                      </DataBox>
                    ))}
                  </div>
                </Panel>
              </div>

              <CounterRow>
                <Counter label="Bits XORed" value={bitsDone} />
                <Counter label="Bytes finished" value={current?.bytesDone ?? 0} />
                <Counter label="Message bits left" value={trace.message.length * 8 - bitsDone} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the message or the pad above to see the steps.</p>
        )}
      </Card>

      {trace && <AnyMessageFits cipher={trace.cipher} />}

      <PadReuse />

      <HowItWorks
        steps={[
          'Write the message as bits. A keyboard character is one byte, which is 8 bits.',
          'Make a pad of truly random bits, exactly as long as the message. The sender and the receiver each hold a copy and nobody else does.',
          'XOR each message bit with its pad bit: the result is 1 when the two bits differ and 0 when they match. That row of bits is the ciphertext.',
          'To decrypt, XOR the ciphertext with the same pad. XORing twice with the same bit changes nothing, so the message comes back.',
          'Without the pad, every message of that length is equally likely, so no amount of computing breaks it. This is called perfect secrecy.',
          'The price is the pad: it must be as long as everything you ever send, shared in secret beforehand, and destroyed after one use. Stream ciphers such as ChaCha20 replace it with a long keystream grown from a short key.',
        ]}
      />
    </>
  );
}

/** Shows that the same ciphertext fits any message of the same length, each with its own pad. */
function AnyMessageFits({ cipher }: { cipher: number[] }) {
  const [guess, setGuess] = useState('WORLD');
  const bad = [...guess].find((ch) => ch.length > 1 || !isPrintable(ch.charCodeAt(0)));
  // A guess that is too short is filled out with spaces, and one that is too long is cut.
  const fitted = codesOf(guess.padEnd(cipher.length, ' ').slice(0, cipher.length));
  const needed = xorBytes(fitted, cipher);

  return (
    <Card title="Why it cannot be broken" subtitle="An attacker who holds only the ciphertext can make it say anything.">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <TextField
            label="A message the attacker guesses"
            tone="plain"
            value={guess}
            onChange={setGuess}
            maxLength={OTP_MAX}
            help={`The ciphertext has ${cipher.length} bytes, so the guess is cut or filled with spaces to ${cipher.length} characters.`}
          />
          {bad !== undefined && <ErrorNote>"{bad}" is not a plain keyboard character. Use letters, digits, spaces and punctuation.</ErrorNote>}
          <Prose>
            For every guess there is exactly one pad that turns it into this ciphertext. All pads are equally likely, so
            every guess is equally likely too. The ciphertext gives away the length of the message and nothing else.
          </Prose>
        </div>
        {bad === undefined && (
          <div className="flex min-w-0 flex-col gap-3">
            <Strip label="The ciphertext, a guessed message, and the pad that would connect them">
              <StripRow name="Ciphertext" role="cipher">
                {cipher.map((byte, i) => (
                  <DataBox key={i} role="cipher">
                    {hex2(byte)}
                  </DataBox>
                ))}
              </StripRow>
              <StripRow name="Guessed message" role="plain">
                {fitted.map((byte, i) => (
                  <DataBox key={i} role="plain">
                    {glyph(byte)}
                  </DataBox>
                ))}
              </StripRow>
              <StripRow name="Pad that would fit" role="key">
                {needed.map((byte, i) => (
                  <DataBox key={i} role="key">
                    {hex2(byte)}
                  </DataBox>
                ))}
              </StripRow>
            </Strip>
            <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink">
              If the pad had been <span className="font-mono">{asHex(needed)}</span>, this same ciphertext would mean "
              <span className="font-mono">{asText(fitted)}</span>". Nothing lets the attacker tell that pad from the real one.
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}

const REUSE_PRESETS = [
  { label: 'Guess "attack"', first: 'attack at dawn', second: 'defend at dusk', guess: 'attack' },
  { label: 'Guess " at "', first: 'attack at dawn', second: 'retreat at ten', guess: ' at ' },
  { label: 'Nearly the same message', first: 'pay Bob 100', second: 'pay Bob 900', guess: 'pay ' },
  { label: 'A wrong guess', first: 'attack at dawn', second: 'defend at dusk', guess: 'money' },
];

/** The two-time pad: XOR two ciphertexts made with one pad, then slide a guessed word along. */
function PadReuse() {
  const [first, setFirst] = useState('attack at dawn');
  const [second, setSecond] = useState('defend at dusk');
  const [guess, setGuess] = useState('attack');
  const [pads, setPads] = useState<'same' | 'fresh'>('same');
  const [wanted, setWanted] = useState(0);

  const result = useMemo(() => padReuse(first, second, guess, pads === 'fresh'), [first, second, guess, pads]);
  const reuse = result.reuse;
  const last = reuse ? reuse.tries.length - 1 : 0;
  const at = Math.min(wanted, last);
  const attempt = reuse?.tries[at];
  const zeros = reuse ? reuse.mixed.filter((byte) => byte === 0).length : 0;
  const hits = reuse ? reuse.tries.filter((entry) => entry.readable).length : 0;
  const real = reuse ? reuse.tries.filter((entry) => entry.reveals !== undefined).length : 0;

  /** What the current position of the guess shows, in words. */
  const verdict = () => {
    if (!reuse || !attempt) return '';
    const said = `"${asText(reuse.crib)}" at position ${at} uncovers "${asText(attempt.bytes)}"`;
    if (pads === 'fresh') {
      return `Each message has its own pad, so the pads do not cancel and C1 XOR C2 is noise. ${said}${
        attempt.readable ? ', which is letters only by luck' : ''
      }. Even a guess that really is in one of the messages uncovers only noise.`;
    }
    if (attempt.reveals !== undefined) {
      return `${said}, and that really is part of message ${attempt.reveals}. The guess matched message ${3 - attempt.reveals} here, so the pad cancelled and the other message shows through.`;
    }
    const echo = attempt.bytes.every((byte, i) => byte === reuse.crib[i]);
    if (echo) {
      return `${said}: the guess comes back unchanged. The two messages agree here, so C1 XOR C2 is 00 and says nothing about whether the guess is right.`;
    }
    if (attempt.readable) {
      return `${said}. It is all letters and spaces, so it could be text, but it is not part of either message. Gibberish passes that test too, so the attacker judges each candidate by eye and tests a promising one with more guesses around it.`;
    }
    return `${said}, which is not text. The guess is wrong or sits in the wrong place: slide it along.`;
  };

  return (
    <Card
      title="Why a pad must never be used twice"
      subtitle="Two messages, one pad. The attacker sees only the two ciphertexts."
      action={
        <Legend>
          <Swatch className="bg-plain">Secret messages</Swatch>
          <Swatch className="bg-cipher">What the attacker sees</Swatch>
          <Swatch className="bg-danger">Leaked</Swatch>
          <Swatch className="bg-compare">The guess</Swatch>
          <Swatch className="bg-done">Really part of the other message</Swatch>
        </Legend>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField label="First message" tone="plain" value={first} onChange={setFirst} maxLength={REUSE_MAX} className="min-w-0 flex-1 basis-56" />
          <TextField label="Second message" tone="plain" value={second} onChange={setSecond} maxLength={REUSE_MAX} className="min-w-0 flex-1 basis-56" />
          <TextField
            label="Word the attacker guesses"
            value={guess}
            onChange={setGuess}
            maxLength={REUSE_MAX}
            className="min-w-0 basis-48"
            help="A word likely to be in one of the messages."
          />
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Pad for the second message</span>
            <Segmented
              label="Pad for the second message"
              current={pads}
              onChange={setPads}
              options={[
                { id: 'same', label: 'The same pad again' },
                { id: 'fresh', label: 'A fresh pad' },
              ]}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {REUSE_PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setFirst(preset.first);
                setSecond(preset.second);
                setGuess(preset.guess);
                setWanted(0);
              }}
            >
              {preset.label}
            </PresetButton>
          ))}
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}

        {reuse && attempt && (
          <>
            <Strip label="Two ciphertexts XORed together, with the guessed word slid underneath">
              <StripRow name="Position">
                {reuse.m1.map((_, i) => (
                  <span key={i} className="w-8 shrink-0 text-center font-mono text-xs text-muted">
                    {i}
                  </span>
                ))}
              </StripRow>
              <StripRow name="Message 1" role="plain">
                {reuse.m1.map((byte, i) => (
                  <DataBox key={i} role="plain">
                    {glyph(byte)}
                  </DataBox>
                ))}
              </StripRow>
              <StripRow name="Message 2" role="plain">
                {reuse.m2.map((byte, i) => (
                  <DataBox key={i} role="plain">
                    {glyph(byte)}
                  </DataBox>
                ))}
              </StripRow>
              <StripRow name="Ciphertext 1" role="cipher">
                {reuse.c1.map((byte, i) => (
                  <DataBox key={i} role="cipher">
                    {hex2(byte)}
                  </DataBox>
                ))}
              </StripRow>
              <StripRow name="Ciphertext 2" role="cipher">
                {reuse.c2.map((byte, i) => (
                  <DataBox key={i} role="cipher">
                    {hex2(byte)}
                  </DataBox>
                ))}
              </StripRow>
              <StripRow name="C1 XOR C2">
                {reuse.mixed.map((byte, i) => (
                  <span
                    key={i}
                    className={cx(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border font-mono text-sm font-semibold text-ink transition-colors duration-200',
                      byte === 0 ? 'border-danger bg-danger-soft' : 'border-line-strong bg-raised',
                    )}
                  >
                    {hex2(byte)}
                  </span>
                ))}
              </StripRow>
              <StripRow name="Guess, slid along">
                {reuse.m1.map((_, i) => {
                  const inside = i >= at && i < at + reuse.crib.length;
                  return inside ? (
                    <span
                      key={i}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-compare bg-compare font-mono text-sm font-semibold text-on-signal"
                    >
                      {glyph(reuse.crib[i - at])}
                    </span>
                  ) : (
                    <Gap key={i} />
                  );
                })}
              </StripRow>
              <StripRow name="What it uncovers">
                {reuse.m1.map((_, i) => {
                  const inside = i >= at && i < at + reuse.crib.length;
                  return inside ? (
                    <span
                      key={i}
                      className={cx(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border font-mono text-sm font-semibold transition-colors duration-200',
                        attempt.reveals !== undefined ? 'border-done bg-done text-on-signal' : 'border-line-strong bg-raised text-ink-2',
                      )}
                    >
                      {glyph(attempt.bytes[i - at])}
                    </span>
                  ) : (
                    <Gap key={i} />
                  );
                })}
              </StripRow>
            </Strip>

            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => setWanted(Math.max(0, at - 1))} disabled={at === 0}>
                Slide guess left
              </Button>
              <Button onClick={() => setWanted(Math.min(last, at + 1))} disabled={at === last}>
                Slide guess right
              </Button>
              <label className="flex min-w-48 flex-1 items-center gap-3 text-sm text-ink-2">
                Position of the guess
                <input
                  type="range"
                  min={0}
                  max={last}
                  value={at}
                  disabled={last === 0}
                  onChange={(event) => setWanted(Number(event.target.value))}
                  className="h-9 min-w-24 flex-1 accent-(--accent)"
                />
                <span className="font-mono tabular-nums">{at}</span>
              </label>
            </div>

            <StepNote error={pads === 'same' && attempt.reveals !== undefined}>{verdict()}</StepNote>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <Panel title="The guess at every position" hint={`${real} real, ${hits} with only letters and spaces`}>
                <div className="flex flex-wrap gap-2">
                  {reuse.tries.map((entry) => (
                    <PresetButton key={entry.at} onClick={() => setWanted(entry.at)}>
                      <span className="flex items-center gap-2 font-mono">
                        <span className="text-muted">{entry.at}</span>
                        <span className={entry.at === at ? 'text-ink' : undefined}>{asText(entry.bytes)}</span>
                        {entry.reveals !== undefined ? <Tag>real</Tag> : entry.readable ? <Tag>letters</Tag> : null}
                      </span>
                    </PresetButton>
                  ))}
                </div>
              </Panel>
              <CounterRow>
                <Counter label="Bytes compared" value={reuse.mixed.length} />
                <Counter label="Bytes that are 00" value={zeros} />
                <Counter label="Letters and spaces only" value={hits} />
                <Counter label="Real pieces found" value={real} />
              </CounterRow>
            </div>

            <Prose>
              {pads === 'same'
                ? `With one pad for both, C1 XOR C2 = (M1 XOR pad) XOR (M2 XOR pad). The pad appears twice and cancels, leaving M1 XOR M2. A 00 means the two messages have the same character there${
                    zeros > 0 ? `, which happens ${zeros} ${zeros === 1 ? 'time' : 'times'} here` : ''
                  }. XOR a correct guess for one message into it and the other message appears. Now choose "A fresh pad" and watch the same attack fail.`
                : 'This is the rule being followed: one pad, one message. C1 XOR C2 still contains both pads, so it is as random as they are. The attacker can slide guesses all day and learn nothing.'}
            </Prose>
          </>
        )}
      </div>
    </Card>
  );
}
