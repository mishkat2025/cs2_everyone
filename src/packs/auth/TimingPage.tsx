// The timing attack page: an attacker times a token check for every hex
// digit, the tallest bar gives the next digit away, and the secret falls one
// byte at a time. A switch turns on the constant-time comparison, and every
// bar comes out the same height.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Label,
  Legend,
  PageHeader,
  PresetButton,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Box, Examples, Prose, Row, Toggle, Verdict, type BoxTone } from './parts';
import { ALPHABET, CONSTANT_PSEUDOCODE, LEAKY_PSEUDOCODE, MAX_LENGTH, runTiming, type TimingStep, type TimingTrace } from './timing';
import { constantSources, leakySources } from './timingCode';
import { timingTrace } from './trace';

export const PRESETS = [
  { label: 'A four-digit token: c0de', secret: 'c0de', constantTime: false },
  { label: 'The same token, constant-time check', secret: 'c0de', constantTime: true },
  { label: 'A short token: 7a', secret: '7a', constantTime: false },
  { label: 'A six-digit token: beef42', secret: 'beef42', constantTime: false },
  { label: 'Every digit last in the list: ffff', secret: 'ffff', constantTime: false },
];

const number = (value: number) => value.toLocaleString('en-GB');

/* ---------- The bar chart: one bar per digit tried at this position ---------- */

const WIDTH = 800;
const HEIGHT = 290;
const LEFT = 46;
const RIGHT = 10;
const BASE = 240;
const TOP = 30;
const SLOT = (WIDTH - LEFT - RIGHT) / ALPHABET.length;
const BAR = SLOT * 0.64;

function barFill(step: TimingStep | undefined, digit: string): string {
  if (!step) return 'var(--bar)';
  if ((step.kind === 'pick' || step.kind === 'found') && step.candidate === digit) return 'var(--done)';
  if (step.kind === 'try' && step.candidate === digit) return 'var(--compare)';
  return 'var(--bar)';
}

function BarChart({ trace, step }: { trace: TimingTrace; step: TimingStep | undefined }) {
  const n = trace.secret.length;
  const costs = step?.costs ?? ALPHABET.split('').map(() => null);
  const y = (value: number) => BASE - ((BASE - TOP) * value) / n;
  const label = step
    ? `Time taken for each digit at byte ${step.position}: ${ALPHABET.split('')
        .map((digit, i) => (costs[i] === null ? `${digit} not tried` : `${digit} ${costs[i]}`))
        .join(', ')}.`
    : 'No guesses have been timed yet.';
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full" role="img" aria-label={label}>
      {/* Grid lines, one per possible number of comparisons. */}
      {Array.from({ length: n + 1 }, (_, value) => (
        <g key={value}>
          <line x1={LEFT} x2={WIDTH - RIGHT} y1={y(value)} y2={y(value)} stroke={value === 0 ? 'var(--line-strong)' : 'var(--line)'} strokeWidth={1} />
          <text x={LEFT - 10} y={y(value) + 5} textAnchor="end" fontSize={14} fill="var(--muted)" fontFamily="var(--font-mono)">
            {value}
          </text>
        </g>
      ))}
      <text x={LEFT} y={16} fontSize={14} fill="var(--ink-2)">
        Byte comparisons before the answer
      </text>
      {ALPHABET.split('').map((digit, i) => {
        const cost = costs[i];
        const x = LEFT + i * SLOT + (SLOT - BAR) / 2;
        return (
          <g key={digit}>
            {cost === null ? (
              <rect x={x} y={BASE - 6} width={BAR} height={6} fill="none" stroke="var(--line-strong)" strokeDasharray="3 3" rx={2} />
            ) : (
              <>
                <rect x={x} y={y(cost)} width={BAR} height={BASE - y(cost)} fill={barFill(step, digit)} rx={2} style={{ transition: 'y 200ms, height 200ms, fill 200ms' }} />
                <text x={x + BAR / 2} y={y(cost) - 7} textAnchor="middle" fontSize={14} fill="var(--ink)" fontFamily="var(--font-mono)">
                  {cost}
                </text>
              </>
            )}
            <text x={x + BAR / 2} y={BASE + 24} textAnchor="middle" fontSize={17} fontWeight={600} fill={cost === null ? 'var(--muted)' : 'var(--ink)'} fontFamily="var(--font-mono)">
              {digit}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ---------- The picture: the secret, the guess, and the bars ---------- */

const markTone: Record<string, BoxTone> = { same: 'done', different: 'danger', skipped: 'bar' };
const markWord: Record<string, string> = { same: 'same', different: 'differs', skipped: 'not looked at' };

function guessHint(step: TimingStep | undefined): string {
  if (!step) return 'nothing sent yet';
  if (step.kind === 'try') return `trying ${step.candidate} at byte ${step.position}`;
  if (step.kind === 'pick') return `the last guess at byte ${step.position}`;
  if (step.kind === 'found') return 'the server said yes';
  return 'no digit stands out';
}

export function TimingPicture({ trace, step }: { trace: TimingTrace; step: TimingStep | undefined }) {
  const n = trace.secret.length;
  const known = step?.known ?? '';
  const guessLabel = step ? `The guess ${step.guess}: ${step.check.marks.map((mark, i) => `byte ${i} ${markWord[mark]}`).join(', ')}.` : 'No guess sent yet.';
  return (
    <div className="stage-grid flex flex-col gap-4 rounded-xl border border-line p-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Row name="Server's secret" hint="hidden from the attacker">
          <div className="flex flex-wrap gap-1">
            {[...trace.secret].map((digit, i) => (
              <Box key={i} tone={i < known.length ? 'done' : 'key'} index={i}>
                {digit}
              </Box>
            ))}
          </div>
        </Row>
        <Row name="Guess sent" hint={guessHint(step)} now={step?.kind === 'try'}>
          <div className="flex flex-wrap gap-1" role="img" aria-label={guessLabel}>
            {Array.from({ length: n }, (_, i) => {
              const mark = step?.check.marks[i];
              return (
                <Box key={i} tone={mark ? markTone[mark] : 'empty'} index={i} struck={mark === 'skipped'}>
                  {step ? step.guess[i] : undefined}
                </Box>
              );
            })}
          </div>
        </Row>
        <Row name="Attacker knows" hint={`${known.length} of ${n} bytes`} now={step?.kind === 'pick' || step?.kind === 'found'}>
          <div className="flex flex-wrap gap-1">
            {Array.from({ length: n }, (_, i) => (
              <Box key={i} tone="done" index={i}>
                {i < known.length ? known[i] : undefined}
              </Box>
            ))}
          </div>
        </Row>
      </div>
      <div className="scroll-thin overflow-x-auto">
        <div className="min-w-[40rem]">
          <BarChart trace={trace} step={step} />
        </div>
      </div>
    </div>
  );
}

/* ---------- The page ---------- */

export function TimingPage() {
  const [secret, setSecret] = useState(PRESETS[0].secret);
  const [constantTime, setConstantTime] = useState(false);

  const result = useMemo(() => runTiming(secret, constantTime), [secret, constantTime]);
  const trace = 'trace' in result ? result.trace : undefined;
  const error = 'error' in result ? result.error : undefined;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const finished = trace !== undefined && player.step >= steps.length;
  const log = useMemo(() => (trace ? timingTrace(trace) : undefined), [trace]);

  return (
    <>
      <PageHeader
        tags={['Security', 'Authentication']}
        title="Timing attack"
        aka="side-channel attack on a comparison"
        summary="A server checks a secret token one byte at a time and stops at the first byte that is wrong. So a guess that starts right takes a little longer to refuse, and an attacker who times the answers can read the secret off a stopwatch."
        simplified="Time here is the number of byte comparisons, with no network noise, and the token is at most 8 hex digits. A real attacker measures tiny differences in time and repeats each guess thousands of times to average out the noise."
        stats={[
          { label: 'Leaky check', value: '16 guesses a byte' },
          { label: 'Constant time', value: '16^n guesses' },
          { label: 'Measured here', value: 'comparisons' },
          { label: 'First described', value: '1996' },
        ]}
      />

      <Card title="Secret and server" subtitle="Time is simulated: it is the number of byte comparisons the server makes before it answers, so every run is the same.">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
          <TextField
            label="The server's secret token"
            tone="key"
            value={secret}
            onChange={setSecret}
            maxLength={24}
            className="min-w-0 basis-64"
            help={`2 to ${MAX_LENGTH} hex digits: 0 to 9 and a to f.`}
          />
          <Toggle
            label="How the server compares"
            on={constantTime}
            onChange={setConstantTime}
            offLabel="Stops early"
            onLabel="Constant time"
            help="The defence: always look at every byte before answering."
          />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setSecret(preset.secret);
                setConstantTime(preset.constantTime);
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
            <Swatch className="bg-key">Secret</Swatch>
            <Swatch className="bg-compare">Digit timed now</Swatch>
            <Swatch className="bg-done">Same, or worked out</Swatch>
            <Swatch className="bg-danger">First difference</Swatch>
            <Swatch className="bg-bar">Other digits</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Timing attack, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout
              code={
                <CodePanel
                  sources={constantTime ? constantSources : leakySources}
                  pseudocode={constantTime ? CONSTANT_PSEUDOCODE : LEAKY_PSEUDOCODE}
                  line={current ? current.line : -1}
                />
              }
            >
              <TimingPicture trace={trace} step={current} />
              <StepNote>
                {current
                  ? current.note
                  : `Press play to watch the attacker try every hex digit at byte 0, from 0 to f, and time how long the server takes to say no. The ${trace.secret.length - 1} places after it are filled with "-", which never matches.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Guesses sent" value={current ? current.guesses : 0} />
                <Counter label="Simulated time so far" value={current ? number(current.comparisons) : 0} />
                <Counter label="Bytes worked out" value={`${current?.known.length ?? 0} of ${trace.secret.length}`} />
                <Counter label="Guessing blindly, at worst" value={number(trace.bruteForce)} />
              </CounterRow>
              {finished && (
                <Verdict
                  good={trace.recovered === null}
                  title={trace.recovered === null ? 'The attack learns nothing' : `The secret ${trace.recovered} fell in ${trace.guesses} guesses`}
                >
                  {trace.recovered === null
                    ? `Every guess took ${trace.secret.length} comparisons, so the bars carry no information. The attacker is back to trying all ${number(trace.bruteForce)} tokens.`
                    : `Blind guessing could take ${number(trace.bruteForce)} tries. The leak cut that to at most 16 for each byte. Turn on the constant-time check and play again.`}
                </Verdict>
              )}
            </SimLayout>
          </div>
        ) : (
          <Prose>Fix the secret above to see the steps.</Prose>
        )}
      </Card>

      <Card title="The leaky check and the fix" subtitle="The only change: the fixed version never leaves the loop early, so it does the same work for every guess.">
        <div className="grid gap-5 xl:grid-cols-2">
          <div className="min-w-0">
            <Label>Leaky: stops at the first difference</Label>
            <CodePanel sources={leakySources} line={-1} />
          </div>
          <div className="min-w-0">
            <Label>Fixed: constant time</Label>
            <CodePanel sources={constantSources} line={-1} />
          </div>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'The server compares the token it was sent with its secret, one byte at a time, and says no at the first byte that differs.',
          'A guess whose first byte is wrong is refused after one comparison. A guess whose first byte is right needs two. That tiny difference is the leak.',
          'The attacker tries all sixteen hex digits in the first place and times each answer. The slowest one is the right digit.',
          'With that digit fixed, the attacker moves on to the next place. Each place costs at most sixteen guesses, so the work grows with the length, not with 16 to the power of the length.',
          'Real networks are noisy, so a real attacker repeats each guess thousands of times and averages. The leak survives the averaging.',
          'The fix is a constant-time comparison: XOR every pair of bytes, OR the results together and only look at the total at the end. Libraries provide one, such as hmac.compare_digest in Python.',
        ]}
      />
    </>
  );
}
