// The Atbash and ROT13 page: two alphabet strips with a wire from each letter
// to the letter it becomes, the message going through the cipher twice, and
// a card on why 13 is the only shift that undoes itself.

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
  PresetButton,
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { ALPHABET, letter, lettersOnly, num } from '../../ciphers/util';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { MIRROR_MAX_LETTERS, MIRROR_PSEUDOCODE, doubleShift, mirrorMapping, runMirror, type MirrorCipher, type MirrorStep, type MirrorTrace } from './mirror';
import { mirrorSources } from './mirrorCode';
import { Box, Examples, Prose, RowName } from './parts';
import { mirrorTrace } from './trace';

const PRESETS: { label: string; cipher: MirrorCipher; text: string }[] = [
  { label: 'Atbash: "hello world"', cipher: 'atbash', text: 'hello world' },
  { label: 'Atbash turns "hold" into SLOW', cipher: 'atbash', text: 'hold' },
  { label: 'Atbash writes "wizard" backwards', cipher: 'atbash', text: 'wizard' },
  { label: 'ROT13: "hello world"', cipher: 'rot13', text: 'hello world' },
  { label: 'ROT13 turns "green" into TERRA', cipher: 'rot13', text: 'green' },
  { label: 'ROT13 hides a spoiler', cipher: 'rot13', text: 'the butler did it' },
];

const NAMES: Record<MirrorCipher, string> = { atbash: 'Atbash', rot13: 'ROT13' };

/* ---------- the two alphabet strips ---------- */

const PITCH = 34;
const CELL = 30;
const WIDTH = 26 * PITCH;
const TOP = 30;
const BOTTOM = 190;
const HEIGHT = BOTTOM + CELL + 26;
/** Narrower than this the picture scrolls instead of shrinking, so its numbers stay at least 11px tall. */
const MIN_WIDTH = 720;
const centre = (place: number) => place * PITCH + PITCH / 2;

/**
 * The alphabet twice, with a wire from every letter on top to the letter it
 * becomes underneath. The wire the current step uses is drawn in yellow.
 * In the second pass the wire this same position used the first time is
 * kept in green, so the two can be seen to join the same pair of letters.
 */
function AlphabetWires({ cipher, step }: { cipher: MirrorCipher; step?: MirrorStep }) {
  const mapping = mirrorMapping(cipher);
  const active = step?.kind === 'letter' ? step : undefined;
  const second = active?.pass === 2;
  // Plaintext is written in small letters and ciphertext in capitals, as on the rest of the site.
  const topCase = (ch: string) => (second ? ch.toUpperCase() : ch);
  const bottomCase = (ch: string) => (second ? ch : ch.toUpperCase());
  const inFill = second ? 'var(--cipher)' : 'var(--plain)';
  const outFill = second ? 'var(--plain)' : 'var(--cipher)';

  return (
    <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full"
        style={{ minWidth: MIN_WIDTH }}
        role="img"
        aria-label={
          active
            ? `${NAMES[cipher]} sends ${letter(active.from)} to ${letter(active.to)}`
            : `The alphabet above itself, with a line from each letter to the letter ${NAMES[cipher]} turns it into`
        }
      >
        {/* All 26 wires, faint: the whole rule at a glance. */}
        {mapping.map((to, from) => (
          <line
            key={from}
            x1={centre(from)}
            y1={TOP + CELL}
            x2={centre(to)}
            y2={BOTTOM}
            stroke="var(--line-strong)"
            strokeWidth={1}
          />
        ))}
        {/* The wire the first pass used for this position. */}
        {active && second && (
          <line
            x1={centre(active.to)}
            y1={TOP + CELL}
            x2={centre(active.from)}
            y2={BOTTOM}
            stroke="var(--done)"
            strokeWidth={3}
            strokeDasharray="6 5"
          />
        )}
        {active && (
          <line x1={centre(active.from)} y1={TOP + CELL} x2={centre(active.to)} y2={BOTTOM} stroke="var(--compare)" strokeWidth={4} strokeLinecap="round" />
        )}

        {ALPHABET.split('').map((ch, place) => {
          const isIn = active?.from === place;
          const isOut = active?.to === place;
          const x = place * PITCH + (PITCH - CELL) / 2;
          return (
            <g key={ch} fontFamily="var(--font-mono)" textAnchor="middle">
              <text x={centre(place)} y={TOP - 10} fontSize={14} fill={isIn ? 'var(--ink)' : 'var(--muted)'} fontWeight={isIn ? 700 : 400}>
                {place}
              </text>
              <rect
                x={x}
                y={TOP}
                width={CELL}
                height={CELL}
                rx={3}
                fill={isIn ? inFill : 'var(--raised)'}
                stroke={isIn ? inFill : 'var(--line-strong)'}
                style={{ transition: 'fill 0.2s' }}
              />
              <text x={centre(place)} y={TOP + CELL / 2} dominantBaseline="central" fontSize={16} fontWeight={700} fill={isIn ? 'var(--on-signal)' : 'var(--ink-2)'}>
                {topCase(ch)}
              </text>
              <rect
                x={x}
                y={BOTTOM}
                width={CELL}
                height={CELL}
                rx={3}
                fill={isOut ? outFill : 'var(--raised)'}
                stroke={isOut ? outFill : 'var(--line-strong)'}
                style={{ transition: 'fill 0.2s' }}
              />
              <text x={centre(place)} y={BOTTOM + CELL / 2} dominantBaseline="central" fontSize={16} fontWeight={700} fill={isOut ? 'var(--on-signal)' : 'var(--ink-2)'}>
                {bottomCase(ch)}
              </text>
              <text x={centre(place)} y={BOTTOM + CELL + 20} fontSize={14} fill={isOut ? 'var(--ink)' : 'var(--muted)'} fontWeight={isOut ? 700 : 400}>
                {place}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ---------- the message, once and twice through ---------- */

function Passes({ trace, step }: { trace: MirrorTrace; step?: MirrorStep }) {
  const done1 = step?.done1 ?? 0;
  const done2 = step?.done2 ?? 0;
  const at = step?.kind === 'letter' ? step.index : -1;
  const letters = trace.input.split('');
  const name = 'w-36 shrink-0';
  return (
    <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4" role="group" aria-label="The message before the cipher, after one pass and after two passes">
      <div className="flex w-max flex-col gap-1.5">
        <div className="flex items-center gap-1">
          <span className={name}>
            <RowName role="plain">Message</RowName>
          </span>
          {letters.map((ch, i) => (
            <Box key={i} role="plain" filled size="sm" lit={step?.pass === 1 && i === at}>
              {ch}
            </Box>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <span className={name}>
            <RowName role="cipher">After one pass</RowName>
          </span>
          {letters.map((_, i) => (
            <Box key={i} role="cipher" filled size="sm" lit={i === at}>
              {i < done1 ? trace.output[i] : undefined}
            </Box>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <span className={name}>
            <RowName role="plain">After two passes</RowName>
          </span>
          {letters.map((_, i) => (
            <Box key={i} role="plain" filled size="sm" lit={step?.pass === 2 && i === at}>
              {i < done2 ? trace.back[i] : undefined}
            </Box>
          ))}
        </div>
      </div>
    </div>
  );
}

export function MirrorPage() {
  const [cipher, setCipher] = useState<MirrorCipher>('atbash');
  const [text, setText] = useState('hello world');

  const result = useMemo(() => runMirror(text, cipher), [text, cipher]);
  const trace = result.trace;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as the player, written out as text.
  const log = useMemo(() => (trace ? mirrorTrace('atbash', trace) : undefined), [trace]);

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Monoalphabetic substitution']}
        title="Atbash and ROT13"
        summary="Two ciphers with no key that undo themselves. Atbash swaps each letter with its mirror image in the alphabet, and ROT13 moves each letter 13 places. Run either one twice and the message is back."
        stats={[
          { label: 'Key', value: 'None' },
          { label: 'To decrypt', value: 'Encrypt again' },
          { label: 'Atbash', value: 'About 500 BC' },
          { label: 'ROT13', value: '1980s' },
          { label: 'Secrecy', value: 'None' },
        ]}
      />

      <Card title="Cipher and message">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Cipher</span>
            <Segmented
              label="Cipher"
              current={cipher}
              onChange={setCipher}
              options={[
                { id: 'atbash', label: 'Atbash' },
                { id: 'rot13', label: 'ROT13' },
              ]}
            />
          </div>
          <TextField
            label="Message"
            tone="plain"
            value={text}
            onChange={setText}
            className="min-w-0 flex-1 basis-72"
            help={`Up to ${MIRROR_MAX_LETTERS} letters. Spaces and punctuation are dropped.`}
          />
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setCipher(preset.cipher);
                setText(preset.text);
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
            <Swatch className="bg-compare">Wire in use</Swatch>
            <Swatch className="bg-done">Wire used on the first pass</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label={`${NAMES[cipher]}, step by step`} className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout code={<CodePanel sources={mirrorSources} pseudocode={MIRROR_PSEUDOCODE} line={current ? current.line : -1} />}>
              <AlphabetWires cipher={cipher} step={current} />
              <Passes trace={trace} step={current} />

              <StepNote>
                {current
                  ? current.note
                  : cipher === 'atbash'
                    ? 'Press play, or step forward. Every wire joins a letter to its mirror image, so the wires all cross in the middle.'
                    : 'Press play, or step forward. Every wire moves a letter 13 places on. Wires from the second half would run off the end, so they wrap round to the start: that is why half of them lean the other way.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Pass" value={current ? current.pass : 1} />
                <Counter label="Letters, first pass" value={`${current?.done1 ?? 0} of ${trace.input.length}`} />
                <Counter label="Letters, second pass" value={`${current?.done2 ?? 0} of ${trace.input.length}`} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Type a message above to see the steps.</p>
        )}
      </Card>

      <ShiftTwice message={trace?.input ?? 'hello'} />

      <HowItWorks
        steps={[
          'Number the alphabet from a = 0 to z = 25.',
          'Atbash sends the letter at place p to place 25 − p: a swaps with z, b with y, c with x. Mirroring twice puts every letter back.',
          'ROT13 sends the letter at place p to place (p + 13) mod 26. Two moves of 13 make 26, a full turn, so every letter is back where it started.',
          'Because each cipher is its own inverse, one routine both hides and reveals a message. There is nothing to remember and no key to share.',
          'That also means there is nothing to find out: anyone who knows the name of the cipher can read the message. ROT13 is used to hide spoilers and puzzle answers from a careless glance, not to keep secrets.',
        ]}
      />
    </>
  );
}

/** Shifts the message by a chosen amount, twice, to show that only 13 (and 0) bring it back. */
function ShiftTwice({ message }: { message: string }) {
  const [shift, setShift] = useState(7);
  const input = lettersOnly(message).slice(0, MIRROR_MAX_LETTERS);
  const once = input.split('').map((ch) => letter(num(ch) + shift));
  const twice = once.map((ch) => letter(num(ch) + shift));
  const back = doubleShift(shift) === 0;

  return (
    <Card
      title="Why 13, and not some other shift"
      subtitle="Shift the message by any amount, then shift the result by the same amount again."
      action={
        <Legend>
          <Swatch className="bg-done">Brings the message back</Swatch>
          <Swatch className="bg-compare">The shift chosen</Swatch>
        </Legend>
      }
      bodyClassName="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
    >
      <div className="flex min-w-0 flex-col gap-4">
        <label className="flex flex-wrap items-center gap-3 text-sm font-medium text-ink">
          Shift
          <input
            type="range"
            min={0}
            max={25}
            value={shift}
            onChange={(event) => setShift(Number(event.target.value))}
            className="h-9 min-w-40 flex-1 accent-(--accent)"
          />
          <span className="w-8 font-mono text-base tabular-nums">{shift}</span>
        </label>
        <div className="scroll-thin overflow-x-auto pb-1">
          <div
            className="grid w-max grid-cols-[auto_repeat(26,1.75rem)] items-center gap-1"
            role="img"
            aria-label="For each shift from 0 to 25, where a letter ends up after shifting twice"
          >
            <span className="pr-2 text-sm text-ink-2">Shift k</span>
            {Array.from({ length: 26 }, (_, k) => (
              <span
                key={k}
                className={cx(
                  'flex h-7 w-7 items-center justify-center rounded-md border font-mono text-sm font-semibold transition-colors duration-200',
                  doubleShift(k) === 0 ? 'border-done bg-done text-on-signal' : 'border-line-strong bg-raised text-ink',
                  k === shift && 'outline-2 outline-offset-1 outline-compare',
                )}
              >
                {k}
              </span>
            ))}
            <span className="pr-2 text-sm text-ink-2">2k mod 26</span>
            {Array.from({ length: 26 }, (_, k) => (
              <span key={k} className={cx('text-center font-mono text-sm tabular-nums', k === shift ? 'font-bold text-ink' : 'text-muted')}>
                {doubleShift(k)}
              </span>
            ))}
          </div>
        </div>
        <Prose>
          Shifting by k twice is one shift by 2k. The message comes back only when 2k is a multiple of 26, and that
          happens for k = 0, which hides nothing, and k = 13. Atbash is not a shift at all: it is the{' '}
          <a href="#affine" className="text-accent-ink underline underline-offset-2">
            affine cipher
          </a>{' '}
          with both keys set to 25.
        </Prose>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4" role="group" aria-label="The message shifted once and twice">
          <div className="flex w-max flex-col gap-1.5">
            {[
              { name: 'Message', role: 'plain' as const, letters: input.split('') },
              { name: `Shifted by ${shift}`, role: 'cipher' as const, letters: once.map((ch) => ch.toUpperCase()) },
              { name: `Shifted by ${shift} again`, role: back ? ('plain' as const) : ('cipher' as const), letters: back ? twice : twice.map((ch) => ch.toUpperCase()) },
            ].map((row) => (
              <div key={row.name} className="flex items-center gap-1">
                <span className="w-40 shrink-0">
                  <RowName role={row.role}>{row.name}</RowName>
                </span>
                {row.letters.map((ch, i) => (
                  <Box key={i} role={row.role} filled size="sm">
                    {ch}
                  </Box>
                ))}
              </div>
            ))}
          </div>
        </div>
        <StepNote error={!back}>
          {shift === 0
            ? 'A shift of 0 brings the message back because it never changed it.'
            : back
              ? 'Two shifts of 13 make 26, a full turn of the alphabet. The message is back, so one routine encrypts and decrypts.'
              : `Two shifts of ${shift} make one shift of ${doubleShift(shift)}, so the message does not come back. To decrypt, the receiver must shift by ${26 - shift} instead.`}
        </StepNote>
      </div>
    </Card>
  );
}
