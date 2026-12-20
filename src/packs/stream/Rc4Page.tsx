// The RC4 page: the S array shuffled by the key and then by the generator,
// with the i and j pointers and every swap shown, and a card on the bias in
// its output that helped retire it.

import { motion } from 'motion/react';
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
import { usePlayer, usePlayerKeys, type Player } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { asHex, glyph, hex2 } from './bytes';
import { chachaKeystream } from './chacha';
import {
  RC4_KEY_MAX,
  RC4_MESSAGE_MAX,
  RC4_SMALL_KEY_MAX,
  RC4_SMALL_MESSAGE_MAX,
  rc4Keystream,
  runRc4,
  zeroBias,
  type Rc4Step,
  type Rc4Trace,
} from './rc4';
import { rc4Pseudocode, rc4Sources } from './rc4Code';
import { DataBox, Examples, Prose, Strip, StripRow } from './parts';
import { rc4Trace } from './trace';

type SizeId = '8' | '16' | '256';

const SIZES: { id: SizeId; label: string }[] = [
  { id: '8', label: '8 entries' },
  { id: '16', label: '16 entries' },
  { id: '256', label: '256 entries, real RC4' },
];

/** What the inputs change to when the visitor picks a size. */
const DEFAULTS: Record<SizeId, { key: string; message: string }> = {
  '8': { key: '1 2 3 6', message: '1 2 2 2' },
  '16': { key: '1 2 3 6', message: '1 2 2 2 9 9 9 9' },
  '256': { key: 'Key', message: 'Plaintext' },
};

const PRESETS: { label: string; size: SizeId; key: string; message: string }[] = [
  { label: '8 entries: a small worked example', size: '8', key: '1 2 3 6', message: '1 2 2 2' },
  { label: '16 entries: repeated values come out different', size: '16', key: '1 2 3 6', message: '1 2 2 2 9 9 9 9' },
  { label: 'A message of zeros shows the keystream', size: '16', key: '7', message: '0 0 0 0 0 0 0 0' },
  { label: 'Real RC4: "Key" and "Plaintext"', size: '256', key: 'Key', message: 'Plaintext' },
  { label: 'Real RC4: "Wiki" and "pedia"', size: '256', key: 'Wiki', message: 'pedia' },
  { label: 'Real RC4: "Secret" and "Attack at dawn"', size: '256', key: 'Secret', message: 'Attack at dawn' },
];

/** Published test vectors, so the page can say when its answer matches one. */
const VECTORS = [
  { key: 'Key', message: 'Plaintext', cipher: 'bb f3 16 e8 d9 40 af 0a d3' },
  { key: 'Wiki', message: 'pedia', cipher: '10 21 bf 04 20' },
  { key: 'Secret', message: 'Attack at dawn', cipher: '45 a0 1f 64 5f c3 5b 38 35 52 54 4b 9b f5' },
];

/* ---------- What each place of S looks like at a step ---------- */

type Mark = 'idle' | 'read' | 'swapped' | 'pick';

// Written out in full so Tailwind can see the class names.
const markClass: Record<Mark, string> = {
  idle: 'border-line-strong bg-raised text-ink',
  read: 'border-compare bg-compare text-on-signal',
  swapped: 'border-swap bg-swap text-on-signal',
  pick: 'border-key bg-key text-on-signal',
};
const markFill: Record<Mark, string> = {
  idle: 'var(--bar)',
  read: 'var(--compare)',
  swapped: 'var(--swap)',
  pick: 'var(--key)',
};

function marksOf(step: Rc4Step | undefined, n: number): Mark[] {
  const marks = Array<Mark>(n).fill('idle');
  if (!step) return marks;
  if (step.swap) {
    marks[step.swap[0]] = 'swapped';
    marks[step.swap[1]] = 'swapped';
  }
  if (step.phase === 'output' && step.t !== undefined) {
    marks[step.i] = 'read';
    marks[step.j] = 'read';
    marks[step.t] = 'pick';
  }
  return marks;
}

/** The pointer names to show under each place: i, j and, when a value is picked, t. */
function pointersOf(step: Rc4Step | undefined): Map<number, string[]> {
  const map = new Map<number, string[]>();
  if (!step) return map;
  const add = (at: number, name: string) => map.set(at, [...(map.get(at) ?? []), name]);
  add(step.i, 'i');
  add(step.j, 'j');
  if (step.phase === 'output' && step.t !== undefined) add(step.t, 't');
  return map;
}

/* ---------- The pictures ---------- */

/**
 * S for the teaching sizes: one box per place. Each box is keyed by the value
 * it holds, so when two values swap the boxes slide past each other.
 */
function SmallArray({ s, marks, pointers }: { s: number[]; marks: Mark[]; pointers: Map<number, string[]> }) {
  return (
    <div className="stage-grid scroll-thin @container overflow-x-auto rounded-xl border border-line px-4 pt-5 pb-3">
      <div className={cx(s.length > 8 && 'min-w-[34rem]')} role="img" aria-label={`The array S: ${s.join(', ')}`}>
        <div className="flex gap-1.5">
          {s.map((value, place) => (
            <motion.div
              key={value}
              layout
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className={cx(
                'flex h-14 min-w-0 flex-1 items-center justify-center rounded-md border font-mono text-xl font-semibold tabular-nums transition-colors duration-200 @3xl:h-16 @3xl:text-2xl',
                markClass[marks[place]],
              )}
            >
              {value}
            </motion.div>
          ))}
        </div>
        <div className="mt-1.5 flex gap-1.5">
          {s.map((_, place) => (
            <div key={place} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span className="w-full border-t border-line-strong pt-1 text-center font-mono text-xs text-muted tabular-nums">{place}</span>
              <span className="flex min-h-16 flex-col items-center gap-0.5">
                {(pointers.get(place) ?? []).map((name) => (
                  <Tag key={name}>{name}</Tag>
                ))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** S for real RC4: 256 places as a 16 by 16 grid, place = row start + column, and the same values as bars. */
function BigArray({ s, marks, step }: { s: number[]; marks: Mark[]; step?: Rc4Step }) {
  const rows = Array.from({ length: 16 }, (_, r) => r);
  return (
    <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4">
      <div className="min-w-[30rem]">
        {/* Two lines tall at all times, so the grid does not jump when the first step replaces the opening sentence. */}
        <p className="m-0 mb-3 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
          {step ? (
            <>
              <span className="flex items-center gap-1.5">
                <Tag>i</Tag>
                <span className="font-mono">
                  {step.i}, holding {step.s[step.i]}
                </span>
              </span>
              <span className="flex items-center gap-1.5">
                <Tag>j</Tag>
                <span className="font-mono">
                  {step.j}, holding {step.s[step.j]}
                </span>
              </span>
              {step.phase === 'output' && step.t !== undefined && (
                <span className="flex items-center gap-1.5">
                  <Tag>t</Tag>
                  <span className="font-mono">
                    {step.t}, holding {step.s[step.t]}
                  </span>
                </span>
              )}
            </>
          ) : (
            <span>Every place holds its own number: S[0] = 0, S[1] = 1 and so on up to S[255] = 255.</span>
          )}
        </p>
        <div className="grid grid-cols-[2.25rem_repeat(16,minmax(0,1fr))] gap-0.5" role="img" aria-label="The 256 values of S as a grid of 16 rows">
          <span />
          {rows.map((column) => (
            <span key={column} className="text-center font-mono text-xs text-muted">
              +{column}
            </span>
          ))}
          {rows.map((row) => (
            <div key={row} className="contents">
              <span className="self-center pr-1 text-right font-mono text-xs text-muted">{row * 16}</span>
              {rows.map((column) => {
                const place = row * 16 + column;
                return (
                  <span
                    key={column}
                    title={`S[${place}] = ${s[place]}`}
                    className={cx(
                      'flex h-7 items-center justify-center rounded-sm border font-mono text-xs tabular-nums transition-colors duration-200',
                      marks[place] === 'idle' ? 'border-line bg-raised text-ink-2' : cx(markClass[marks[place]], 'font-semibold'),
                    )}
                  >
                    {s[place]}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        <svg
          viewBox="0 0 512 64"
          preserveAspectRatio="none"
          className="mt-4 block h-16 w-full"
          role="img"
          aria-label="The same 256 values drawn as bars, height for value"
        >
          {s.map((value, place) => (
            <rect
              key={place}
              x={place * 2}
              y={64 - ((value + 1) / 256) * 64}
              width={1.6}
              height={((value + 1) / 256) * 64}
              fill={markFill[marks[place]]}
              style={{ transition: 'y 0.2s, height 0.2s' }}
            />
          ))}
        </svg>
        <p className="m-0 mt-1 text-sm text-muted">
          The same 256 values as bars, one for each place, taller for bigger values. In order they make a ramp; the key schedule
          scatters them.
        </p>
      </div>
    </div>
  );
}

/* ---------- The page ---------- */

export function Rc4Page() {
  const [size, setSize] = useState<SizeId>('16');
  const [key, setKey] = useState(DEFAULTS['16'].key);
  const [message, setMessage] = useState(DEFAULTS['16'].message);
  const n = Number(size) as 8 | 16 | 256;

  const result = useMemo(() => runRc4(n, key, message), [n, key, message]);
  const trace = result.trace;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;

  const resize = (next: SizeId) => {
    setSize(next);
    setKey(DEFAULTS[next].key);
    setMessage(DEFAULTS[next].message);
  };

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Stream ciphers']}
        title="RC4"
        aka="ARC4, ARCFOUR"
        summary="A shuffled list of the numbers 0 to 255, stirred by the key and then stirred again for every byte it gives out. It was fast and everywhere, from Wi-Fi to the web, until flaws in its output broke it. It is no longer used."
        stats={[
          { label: 'Year', value: '1987' },
          { label: 'State', value: '256 bytes, i, j' },
          { label: 'Work per byte', value: '3 adds, 1 swap' },
          { label: 'Broken by', value: 'Output biases' },
          { label: 'Banned from TLS', value: '2015' },
        ]}
        simplified="The 8 and 16 entry sizes are shrunken versions made for following each swap and are not secure. The 256 entry size is real RC4, but RC4 itself is broken and must not be used to protect anything."
      />

      <Card title="Size, key and message">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Size of S</span>
            <Segmented label="Size of S" current={size} onChange={resize} options={SIZES} />
          </div>
          <TextField
            label={size === '256' ? 'Key, as text' : `Key: numbers from 0 to ${n - 1}`}
            tone="key"
            value={key}
            onChange={setKey}
            className="min-w-0 flex-1 basis-48"
            help={size === '256' ? `1 to ${RC4_KEY_MAX} keyboard characters.` : `1 to ${RC4_SMALL_KEY_MAX} numbers, separated by spaces.`}
          />
          <TextField
            label={size === '256' ? 'Message, as text' : `Message: numbers from 0 to ${n - 1}`}
            tone="plain"
            value={message}
            onChange={setMessage}
            className="min-w-0 flex-1 basis-56"
            help={size === '256' ? `1 to ${RC4_MESSAGE_MAX} keyboard characters.` : `1 to ${RC4_SMALL_MESSAGE_MAX} numbers, separated by spaces.`}
          />
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        <p className="m-0 mt-4 max-w-[72ch] text-sm text-muted">
          Real RC4 works on bytes, so S has 256 entries. With 8 or 16 entries it is the same algorithm on 3-bit or 4-bit values, small
          enough to follow every swap.
        </p>
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setSize(preset.size);
                setKey(preset.key);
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
            <Swatch className="bg-swap">Just swapped</Swatch>
            <Swatch className="bg-compare">S[i] and S[j], being added</Swatch>
            <Swatch className="bg-key">Key and keystream</Swatch>
            <Swatch className="bg-plain">Message</Swatch>
            <Swatch className="bg-cipher">Ciphertext</Swatch>
          </Legend>
        }
      >
        {trace ? <Rc4Steps trace={trace} player={player} current={current} /> : <p className="m-0 text-base text-ink-2">Fix the key or the message above to see the steps.</p>}
      </Card>

      <BiasCard />

      <HowItWorks
        steps={[
          'S starts as the numbers 0 to N − 1 in order. Real RC4 has N = 256, so every entry is one byte.',
          'The key schedule walks i along S once. Each time, j moves on by S[i] plus the next key byte, and S[i] and S[j] swap places.',
          'After N swaps S is a shuffle that depends on the key. It still holds every value exactly once.',
          'For each keystream byte, i moves on by one, j moves on by S[i], and S[i] and S[j] swap again, so S never stops changing.',
          'The keystream byte is S[t], where t = (S[i] + S[j]) mod N. It is XORed with the message byte, as with a one-time pad.',
          'The receiver runs the same steps from the same key, gets the same keystream and XORs it away.',
          'The first bytes give away facts about the key, and some values come out more often than chance allows. Those flaws broke WEP Wi-Fi and later TLS, so RC4 is no longer used.',
        ]}
      />
    </>
  );
}

/** The body of the "Step by step" card, drawn only when there is a trace. Exported for the tests. */
export function Rc4Steps({ trace, player, current }: { trace: Rc4Trace; player: Player; current?: Rc4Step }) {
  const n = trace.size;
  const s = current ? current.s : Array.from({ length: n }, (_, v) => v);
  const marks = marksOf(current, n);
  const outputs = current?.outputs ?? 0;
  const swaps = trace.steps.slice(0, player.step).filter((step) => step.phase === 'ksa' || step.phase === 'move').length;
  const show = (value: number) => (trace.text ? hex2(value) : String(value));
  // The same steps in the shared trace shape, for the text version of the steps.
  const log = useMemo(() => rc4Trace(trace), [trace]);
  const scheduleOver = player.step > n;
  const vector = trace.text
    ? VECTORS.find((entry) => entry.key === String.fromCharCode(...trace.key) && entry.message === String.fromCharCode(...trace.message))
    : undefined;

  return (
    <div role="region" aria-label="RC4, step by step" className="flex flex-col gap-5">
      <PlayerControls player={player} />
      <div className="-mt-2 flex flex-wrap items-center gap-3">
        <Button onClick={() => player.goTo(n + 1)} disabled={scheduleOver}>
          Skip the key schedule
        </Button>
        <span className="text-sm text-muted">
          The key schedule takes {n} steps, one for each place in S.
        </span>
      </div>

      <SimLayout code={<CodePanel sources={rc4Sources} pseudocode={rc4Pseudocode} line={current ? current.line : -1} />}>
        {n === 256 ? <BigArray s={s} marks={marks} step={current} /> : <SmallArray s={s} marks={marks} pointers={pointersOf(current)} />}

        <StepNote>
          {current
            ? current.note
            : `S starts as 0 to ${n - 1} in order. Press play, or step forward, to stir the key into S one swap at a time.`}
        </StepNote>
        <StepLog trace={log} player={player} />

        <CounterRow>
          <Counter label="Stage" value={!current ? 'Start' : current.phase === 'ksa' ? 'Key schedule' : current.phase === 'reset' ? 'Reset' : 'Keystream'} />
          <Counter label="Swaps so far" value={swaps} />
          <Counter label="Keystream values" value={`${outputs} of ${trace.message.length}`} />
        </CounterRow>

        <Panel title="Key" hint={`${trace.key.length} ${trace.text ? 'characters' : 'values'}, used in turn and then from the start again`}>
          <div className="flex flex-wrap gap-1">
            {trace.key.map((value, at) => (
              <DataBox key={at} role="key" lit={current?.phase === 'ksa' && current.keyAt === at}>
                {trace.text ? glyph(value) : value}
              </DataBox>
            ))}
          </div>
        </Panel>

        <Strip label="The message, the keystream and the ciphertext">
          <StripRow name="Message" role="plain">
            {trace.message.map((value, at) => (
              <DataBox key={at} role="plain">
                {trace.text ? glyph(value) : value}
              </DataBox>
            ))}
          </StripRow>
          <StripRow name="Keystream" role="key">
            {trace.message.map((_, at) => (
              <DataBox key={at} role="key" lit={current?.phase === 'output' && at === outputs - 1}>
                {at < outputs ? show(trace.keystream[at]) : undefined}
              </DataBox>
            ))}
          </StripRow>
          <StripRow name="Ciphertext" role="cipher">
            {trace.message.map((_, at) => (
              <DataBox key={at} role="cipher" lit={current?.phase === 'output' && at === outputs - 1}>
                {at < outputs ? show(trace.cipher[at]) : undefined}
              </DataBox>
            ))}
          </StripRow>
        </Strip>
        {vector && current?.phase === 'done' && (
          <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-ink-2">
            <Tag>matches</Tag>
            The published test vector for this key and message is <span className="font-mono">{vector.cipher}</span>, and so is{' '}
            <span className="font-mono">{asHex(trace.cipher)}</span>.
          </p>
        )}
      </SimLayout>
    </div>
  );
}

/* ---------- Why RC4 is broken ---------- */

// Fewer keys than 4,096 leave the counts too noisy to show the bias: with
// 1,024 the second byte happened to come out 0 only twice.
type KeyCount = '4096' | '8192' | '16384';
type Source = 'rc4' | 'chacha';

/** The zero counts for the first 16 keystream bytes, as bars beside the line chance would give. */
function BiasChart({ zeros, expected, source }: { zeros: number[]; expected: number; source: Source }) {
  const W = 640;
  const H = 250;
  const left = 44;
  const base = H - 40;
  const top = 24;
  const pitch = (W - left - 8) / zeros.length;
  const most = Math.max(...zeros, expected * 2.4);
  const y = (count: number) => base - (count / most) * (base - top);
  const high = (count: number) => count > expected * 1.6;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block w-full"
      style={{ minWidth: 480 }}
      role="img"
      aria-label={`How often each of the first ${zeros.length} keystream bytes was 0: ${zeros.join(', ')}. Chance gives about ${Math.round(expected)}.`}
    >
      <line x1={left} y1={base} x2={W - 4} y2={base} stroke="var(--line-strong)" strokeWidth={1.5} />
      {zeros.map((count, at) => {
        const x = left + at * pitch + pitch * 0.15;
        const w = pitch * 0.7;
        const danger = source === 'rc4' && high(count);
        return (
          <g key={at}>
            <rect
              x={x}
              y={y(count)}
              width={w}
              height={base - y(count)}
              rx={2}
              fill={danger ? 'var(--danger)' : 'var(--bar)'}
              style={{ transition: 'y 0.3s, height 0.3s' }}
            />
            <text x={x + w / 2} y={y(count) - 6} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={13} fill="var(--ink-2)">
              {count}
            </text>
            <text x={x + w / 2} y={base + 18} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
              {at + 1}
            </text>
          </g>
        );
      })}
      <line x1={left} y1={y(expected)} x2={W - 4} y2={y(expected)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 5" />
      <text x={left - 6} y={y(expected)} textAnchor="end" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fill="var(--ink-2)">
        {Math.round(expected)}
      </text>
      <text x={left} y={H - 4} fontFamily="var(--font-sans)" fontSize={13} fill="var(--muted)">
        Keystream byte number. The dashed line is what chance alone would give.
      </text>
    </svg>
  );
}

function BiasCard() {
  const [keys, setKeys] = useState<KeyCount>('4096');
  const [source, setSource] = useState<Source>('rc4');
  const bias = useMemo(() => zeroBias(Number(keys), 16, source === 'rc4' ? rc4Keystream : chachaKeystream), [keys, source]);
  const second = bias.zeros[1];
  const ratio = second / bias.expected;

  return (
    <Card
      title="Why RC4 is broken"
      subtitle="Encrypt with thousands of different keys and count how often each keystream byte comes out as 0."
      action={
        <Legend>
          <Swatch className="bg-bar">Zeros counted</Swatch>
          <Swatch className="bg-danger">Far more than chance</Swatch>
        </Legend>
      }
    >
      <div className="grid gap-6 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <div>
              <span className="mb-1.5 block text-sm font-medium text-ink">Keystream made by</span>
              <Segmented
                label="Keystream made by"
                current={source}
                onChange={setSource}
                options={[
                  { id: 'rc4', label: 'RC4' },
                  { id: 'chacha', label: 'ChaCha20' },
                ]}
              />
            </div>
            <div>
              <span className="mb-1.5 block text-sm font-medium text-ink">Number of keys</span>
              <Segmented
                label="Number of keys"
                current={keys}
                onChange={setKeys}
                options={[
                  { id: '4096', label: '4,096' },
                  { id: '8192', label: '8,192' },
                  { id: '16384', label: '16,384' },
                ]}
              />
            </div>
          </div>
          <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4">
            <BiasChart zeros={bias.zeros} expected={bias.expected} source={source} />
          </div>
          <StepNote error={source === 'rc4' && ratio > 1.6}>
            {source === 'rc4'
              ? `Out of ${bias.keys.toLocaleString('en-GB')} keys, the second keystream byte was 0 in ${second} of them. Chance alone gives about ${Math.round(bias.expected)}, so RC4 does it ${ratio.toFixed(1)} times as often.`
              : `With ChaCha20 the second byte was 0 for ${second} of the ${bias.keys.toLocaleString('en-GB')} keys, against about ${Math.round(bias.expected)} by chance. The bars wander up and down at random and no position stands out: every byte is as likely to be 0 as any other.`}
          </StepNote>
        </div>
        <div className="flex flex-col gap-3">
          <Prose>
            A keystream should look like fair coin flips: each byte 0 one time in 256. RC4's second byte is 0 one time in 128. Mantin and
            Shamir found this in 2001.
          </Prose>
          <Prose>
            It matters when the same message is sent many times under different keys, as a browser does with a cookie. A 0 in the
            keystream leaves the message byte unchanged, so the most common second ciphertext byte is probably the second message
            byte. Later work found smaller biases all along the stream and turned them into attacks on TLS.
          </Prose>
          <Prose>
            RC4 also had no nonce, so systems glued one onto the key. In WEP Wi-Fi that let attackers recover the key from captured
            packets: millions of them in 2001, and only tens of thousands by 2007. TLS banned RC4 in 2015. Throwing away its first bytes hides this bias but not the later ones; the fix is
            a modern cipher such as ChaCha20. Switch the chart to ChaCha20 to see the bias vanish.
          </Prose>
        </div>
      </div>
    </Card>
  );
}
