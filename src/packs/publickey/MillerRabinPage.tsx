// The Miller-Rabin page: the split of n − 1, then the chain of squarings for
// each witness with its verdict, and a card that runs the Fermat test and
// Miller-Rabin with every base to show how many of them lie.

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
  PresetButton,
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { isPrime } from '../../labs/numberTheory';
import { Stage, Tag } from '../../structures/parts';
import {
  MAX_N,
  parseWitnesses,
  runMillerRabin,
  surveyBases,
  type BaseKind,
  type MrStep,
  type MrTrace,
  type WitnessRun,
} from './millerRabin';
import { millerRabinCode, millerRabinPseudocode } from './millerRabinCode';
import { Examples, IntField, PowLadder } from './shared';
import { millerRabinTrace } from './trace';
import { attempt, readInt } from './util';

const PRESETS = [
  { label: 'Carmichael number 561', n: '561', witnesses: '50, 2, 3' },
  { label: 'A prime: 97', n: '97', witnesses: '2, 3, 5' },
  { label: 'Base 2 lies about 2047', n: '2047', witnesses: '2, 3' },
  { label: 'Every witness lies: 1373653', n: '1373653', witnesses: '2, 3' },
  { label: '2, 3 and 5 lie about 25326001', n: '25326001', witnesses: '2, 3, 5, 7' },
  { label: 'A large prime: 49999991', n: '49999991', witnesses: '2, 3, 5, 7' },
];

const NO_STEPS: MrStep[] = [];

// Written out in full so Tailwind can see the class names.
const cell = {
  waiting: 'border-dashed border-line-strong text-muted',
  known: 'border-line-strong bg-raised text-ink',
  current: 'border-compare bg-compare text-on-signal',
  good: 'border-done bg-done text-on-signal',
  bad: 'border-danger bg-danger text-on-signal',
  input: 'border-plain bg-plain-soft text-ink',
  odd: 'border-cyan bg-cyan-soft text-ink',
};
const boxBase =
  'flex h-11 min-w-16 items-center justify-center rounded-lg border px-3 font-mono text-base font-semibold tabular-nums transition-colors duration-200';

export function MillerRabinPage() {
  const [n, setN] = useState('561');
  const [witnessText, setWitnessText] = useState('50, 2, 3');

  const { result: trace, error } = useMemo(
    () => attempt(() => runMillerRabin(readInt(n), parseWitnesses(witnessText))),
    [n, witnessText],
  );
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as text, for the list under the explanation.
  const log = useMemo(() => (trace ? millerRabinTrace(trace) : undefined), [trace]);

  const pickRandom = () => {
    const N = readInt(n);
    if (!Number.isInteger(N) || N < 7) return;
    const chosen = new Set<number>();
    while (chosen.size < 3) chosen.add(2 + Math.floor(Math.random() * (N - 3)));
    setWitnessText([...chosen].join(', '));
  };

  const run = current && current.witness >= 0 ? trace?.runs[current.witness] : undefined;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Number theory']}
        title="Miller-Rabin primality test"
        summary="A fast way to decide whether a large number is prime without factoring it. Each witness that passes makes a wrong answer at least four times less likely; a witness that fails proves the number composite."
        stats={[
          { label: 'Published', value: '1976, 1980' },
          { label: 'Wrong per witness', value: '≤ 1 in 4' },
          { label: 'Running time', value: 'O(k log³ n)' },
          { label: 'Used in', value: 'RSA key generation' },
        ]}
        simplified="n stays at or below 50 000 000 so that every square is worked out exactly in the browser, and you choose at most six witnesses. Key generation runs the same test on numbers of 1024 bits or more, with many random witnesses."
      />

      <Card title="Number and witnesses" subtitle="A witness is a number a between 2 and n − 2 used to test n.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <IntField label="Odd number n" value={n} onChange={setN} tone="plain" help={`From 5 to ${MAX_N.toLocaleString('en-GB')}.`} />
          <TextField
            label="Witnesses"
            value={witnessText}
            onChange={setWitnessText}
            help="Up to six, separated by commas."
            className="min-w-52 flex-1 basis-60 sm:max-w-sm"
          />
          <div className="flex items-end self-stretch pb-7">
            <Button onClick={pickRandom}>Pick three random witnesses</Button>
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setN(preset.n);
                setWitnessText(preset.witnesses);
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
            <Swatch className="bg-plain">n − 1, halved</Swatch>
            <Swatch className="bg-cyan">d, the odd part</Swatch>
            <Swatch className="bg-compare">Being worked out</Swatch>
            <Swatch className="bg-done">Behaves like a prime</Swatch>
            <Swatch className="bg-danger">Proof of composite, or a liar</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Miller-Rabin primality test, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={millerRabinCode} pseudocode={millerRabinPseudocode} line={current?.line ?? -1} />}>
              <Stage>
                <div className="flex flex-col gap-5">
                  <Halving trace={trace} current={current} />
                  <div className="flex flex-col gap-3">
                    {trace.runs.map((witness, index) => (
                      <WitnessRow key={witness.a} trace={trace} run={witness} index={index} current={current} />
                    ))}
                    {trace.unused.map((a) => (
                      <UnusedRow key={a} a={a} shown={current?.phase === 'verdict'} />
                    ))}
                  </div>
                </div>
              </Stage>
              <StepNote error={current?.phase === 'verdict' && !isPrime(trace.n) && trace.result === 'probably prime'}>
                {current
                  ? current.note
                  : `Is ${trace.n} prime? The test first writes n − 1 as a power of 2 times an odd number, then lets each witness square its way towards n − 1. Press play, or step forward.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="s, halvings" value={current ? (current.halvings > trace.s ? trace.s : '?') : '?'} />
                <Counter label="d, odd part" value={current && current.halvings > trace.s ? trace.d : '?'} />
                <Counter label="Witnesses tried" value={`${current ? current.witness + 1 : 0} of ${trace.runs.length + trace.unused.length}`} />
                <Counter
                  label="Verdict"
                  value={<span className="font-sans text-lg">{current?.phase === 'verdict' ? (trace.result === 'composite' ? 'Composite' : 'Probably prime') : '?'}</span>}
                />
              </CounterRow>
              {run && (
                <PowLadder name={`x = ${run.a}^${trace.d} mod ${trace.n}`} trace={run.pow} rows={run.pow.rows.length} />
              )}
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the number or the witnesses above to see the steps.</p>
        )}
      </Card>

      <FermatCard />

      <HowItWorks
        steps={[
          'Fermat noticed that for a prime n, a^(n−1) mod n = 1 for every a from 1 to n − 1. If some a gives anything else, n is certainly composite.',
          'Miller-Rabin looks closer. Write n − 1 = 2^s × d with d odd. Then a^(n−1) is a^d squared s times, and the test looks at every number on the way.',
          'Modulo a prime, the only numbers whose square is 1 are 1 and n − 1. So for a prime the chain is either 1 from the start, or reaches n − 1 before it becomes 1.',
          'If the chain becomes 1 straight after a number that is not ±1, or never reaches n − 1, n is composite for certain, and a is called a witness.',
          'A composite n can still fool some values of a, called strong liars. At most a quarter of them lie, so k random witnesses are all wrong with chance at most 1 in 4^k.',
          'Key generation tries random odd numbers of 1024 bits or more and keeps the first that passes about 40 witnesses. For n below 3 215 031 751, the witnesses 2, 3, 5 and 7 are already enough for a certain answer.',
        ]}
      />
    </>
  );
}

/* ---------- pieces of the picture ---------- */

/** n − 1 halved until it is odd. */
function Halving({ trace, current }: { trace: MrTrace; current?: MrStep }) {
  const shown = current?.halvings ?? 0;
  return (
    <div className="min-w-0">
      <h3 className="m-0 mb-2 text-sm font-semibold text-ink-2">
        n − 1 = {trace.n - 1}, halved until it is odd
      </h3>
      <div className="scroll-thin overflow-x-auto pb-1">
        <div className="flex w-max items-end gap-2">
          {trace.halves.map((value, index) => {
            const isD = index === trace.halves.length - 1;
            const visible = index < shown;
            const now = current?.phase === 'split' && index === shown - 1;
            return (
              <div key={index} className="flex items-end gap-2">
                {index > 0 && <span className="pb-3 font-mono text-sm text-muted">÷ 2</span>}
                <div>
                  <div className="mb-1 flex min-h-5 items-center gap-1.5 font-mono text-sm text-ink-2">
                    {index === 0 ? 'n − 1' : `÷ 2^${index}`}
                    {isD && visible && <Tag>d</Tag>}
                  </div>
                  <span className={cx(boxBase, !visible ? cell.waiting : now ? cell.current : isD ? cell.odd : cell.input)}>
                    {visible ? value : ''}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** The exponent of the r-th value in a witness's chain, as text: d × 2^r. */
const exponentLabel = (a: number, d: number, r: number) => `${a}^${d * 2 ** r}`;

/** One witness: a^d, then each square, then what it says. */
function WitnessRow({ trace, run, index, current }: { trace: MrTrace; run: WitnessRun; index: number; current?: MrStep }) {
  const active = current !== undefined && current.witness === index;
  const done = current !== undefined && current.witness > index;
  const shown = done ? run.chain.length : active ? current.shown : 0;
  const decided = done || (active && current.decided);
  const final = current?.phase === 'verdict';
  // A witness that passes for a composite n is a strong liar. That is only known for sure at the end.
  const liar = final && !run.proves && !isPrime(trace.n);
  const verdict = !decided ? undefined : run.proves ? 'proves composite' : liar ? 'strong liar' : 'passes';
  const fermat = (run.chain.at(-1)! * run.chain.at(-1)!) % trace.n;

  return (
    <div
      className={cx(
        'min-w-0 rounded-lg border bg-surface px-4 py-3 transition-colors duration-200',
        active && !decided ? 'border-compare' : 'border-line',
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="m-0 font-mono text-base font-bold text-ink">a = {run.a}</h3>
        {verdict && <Tag>{verdict}</Tag>}
      </div>
      <div className="scroll-thin overflow-x-auto pb-1">
        <div className="flex w-max items-end gap-2">
          {Array.from({ length: trace.s }, (_, r) => {
            const visible = r < shown;
            const value = run.chain[r];
            const isCurrent = active && !current.decided && r === shown - 1;
            const lastOfChain = r === run.chain.length - 1;
            const good = value === trace.n - 1 || (r === 0 && value === 1);
            const bad = decided && run.proves && lastOfChain;
            return (
              <div key={r} className="flex items-end gap-2">
                {r > 0 && <span className="pb-3 font-mono text-sm text-muted">²</span>}
                <div>
                  <div className="mb-1 flex min-h-5 items-center gap-1.5 font-mono text-sm text-ink-2">
                    {exponentLabel(run.a, trace.d, r)}
                    {visible && value === trace.n - 1 && <Tag>−1</Tag>}
                  </div>
                  <span
                    className={cx(
                      boxBase,
                      !visible
                        ? cell.waiting
                        : isCurrent
                          ? cell.current
                          : bad || (liar && good)
                            ? cell.bad
                            : good
                              ? cell.good
                              : cell.known,
                    )}
                  >
                    {visible ? value : ''}
                  </span>
                </div>
              </div>
            );
          })}
          {/* What the Fermat test would see: one more square gives a^(n−1). */}
          <div className="ml-3 border-l border-line pl-4">
            <div className="mb-1 flex min-h-5 items-center font-sans text-sm text-muted">
              Fermat: {run.a}^{trace.n - 1}
            </div>
            <span className={cx(boxBase, decided ? cell.known : cell.waiting)}>
              {decided ? (run.chain.length === trace.s ? fermat : 1) : ''}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A witness that was not needed, because an earlier one proved n composite. */
function UnusedRow({ a, shown }: { a: number; shown: boolean }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-dashed border-line-strong px-4 py-3">
      <h3 className="m-0 font-mono text-base font-bold text-muted">a = {a}</h3>
      {shown ? <Tag>not needed</Tag> : <span className="text-sm text-muted">Waiting its turn.</span>}
    </div>
  );
}

/* ---------- Fermat against Miller-Rabin ---------- */

const SURVEY_OPTIONS = [
  { id: '561', label: '561 = 3 × 11 × 17 (Carmichael)' },
  { id: '1105', label: '1105 = 5 × 13 × 17 (Carmichael)' },
  { id: '1729', label: '1729 = 7 × 13 × 19 (Carmichael)' },
  { id: '2465', label: '2465 = 5 × 17 × 29 (Carmichael)' },
  { id: '2821', label: '2821 = 7 × 13 × 31 (Carmichael)' },
  { id: '341', label: '341 = 11 × 31 (fools Fermat with base 2)' },
  { id: '2047', label: '2047 = 23 × 89 (fools both with base 2)' },
  { id: '221', label: '221 = 13 × 17 (ordinary composite)' },
];

/** Every base from 2 to n − 2 as a square. `fooled` says which kinds count as lying for this test. */
function BaseGrid({ kinds, fooled, label }: { kinds: BaseKind[]; fooled: (kind: BaseKind) => boolean; label: string }) {
  // Wider rows for the biggest n, so the grid does not grow taller than a screen.
  const columns = kinds.length > 1500 ? 60 : 40;
  const size = 10;
  const rows = Math.ceil(kinds.length / columns);
  return (
    <svg viewBox={`0 0 ${columns * size} ${rows * size}`} className="block w-full" role="img" aria-label={label}>
      {kinds.map((kind, index) => (
        <rect
          key={index}
          x={(index % columns) * size + 0.75}
          y={Math.floor(index / columns) * size + 0.75}
          width={size - 1.5}
          height={size - 1.5}
          rx={1}
          fill={kind === 'factor' ? 'var(--violet)' : fooled(kind) ? 'var(--danger)' : 'var(--done)'}
        />
      ))}
    </svg>
  );
}

function FermatCard() {
  const [choice, setChoice] = useState('561');
  const survey = useMemo(() => surveyBases(Number(choice)), [choice]);
  const total = survey.kinds.length;
  const fermatLiars = survey.counts['fermat-liar'] + survey.counts['strong-liar'];
  const strongLiars = survey.counts['strong-liar'];
  const percent = (count: number) => `${((100 * count) / total).toFixed(count * 1000 < total ? 2 : 1)}%`;

  return (
    <Card
      title="Fermat test against Miller-Rabin"
      subtitle={`Every base a from 2 to ${survey.n - 2}, one square each, read left to right.`}
      action={
        <Legend>
          <Swatch className="bg-danger">Lies: says probably prime</Swatch>
          <Swatch className="bg-done">Proves composite</Swatch>
          <Swatch className="bg-violet">Shares a factor with n</Swatch>
        </Legend>
      }
    >
      <div className="max-w-md">
        <SelectField label="Composite number n" value={choice} onChange={setChoice} options={SURVEY_OPTIONS} />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <div className="stage-grid min-w-0 rounded-xl border border-line px-4 py-4">
          <h3 className="m-0 mb-1 text-base font-bold text-ink">Fermat test: is a^(n−1) mod n = 1?</h3>
          <p className="m-0 mb-3 text-sm text-ink-2">
            {fermatLiars} of {total} bases lie ({percent(fermatLiars)}).
          </p>
          <BaseGrid kinds={survey.kinds} fooled={(kind) => kind === 'fermat-liar' || kind === 'strong-liar'} label={`Fermat test on ${survey.n}: ${fermatLiars} of ${total} bases lie`} />
        </div>
        <div className="stage-grid min-w-0 rounded-xl border border-line px-4 py-4">
          <h3 className="m-0 mb-1 text-base font-bold text-ink">Miller-Rabin: does the chain behave like a prime's?</h3>
          <p className="m-0 mb-3 text-sm text-ink-2">
            {strongLiars} of {total} bases lie ({percent(strongLiars)}).
          </p>
          <BaseGrid kinds={survey.kinds} fooled={(kind) => kind === 'strong-liar'} label={`Miller-Rabin on ${survey.n}: ${strongLiars} of ${total} bases lie`} />
        </div>
      </div>
      <p className="m-0 mt-4 max-w-[72ch] text-base leading-relaxed text-ink-2">
        {survey.counts['fermat-liar'] + strongLiars === total - survey.counts.factor
          ? `${survey.n} is a Carmichael number: every base that shares no factor with it passes the Fermat test, so only the ${survey.counts.factor} violet bases catch it, and a random base finds one of those only ${percent(survey.counts.factor)} of the time. `
          : `The Fermat test is fooled by ${fermatLiars} bases here. `}
        Miller-Rabin looks at the squares on the way to a^(n−1) and catches all but {strongLiars} of them. A theorem guarantees that at most a quarter of the bases are strong liars for any odd composite, which is why a few random witnesses are enough.
      </p>
    </Card>
  );
}
