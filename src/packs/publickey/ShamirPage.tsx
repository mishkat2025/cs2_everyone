// The Shamir secret sharing page: the dealer hides the secret in a random
// polynomial and hands out points, the chosen shares rebuild it by Lagrange
// interpolation, and a card shows that fewer than k shares rule out nothing.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Button,
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  Field,
  HowItWorks,
  Label,
  Legend,
  PageHeader,
  Panel,
  PresetButton,
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Stage, Tag } from '../../structures/parts';
import { SharePlot, type PlotMark } from './SharePlot';
import {
  FIELD_PRIMES,
  MAX_K,
  MAX_SHARES,
  MIN_K,
  interpolateAll,
  polynomialText,
  runShamir,
  type ShamirStep,
  type ShamirTrace,
  type Share,
} from './shamir';
import { shamirCode, shamirPseudocode } from './shamirCode';
import { Examples, IntField, NumBox } from './shared';
import { shamirTrace } from './trace';
import { attempt, readInt } from './util';

const PRESETS = [
  { label: '3 of 5 shares', p: '31', secret: '19', k: '3', n: '5', seed: '5', chosen: [1, 3, 5] },
  { label: 'Only 2 of the 3 needed', p: '31', secret: '19', k: '3', n: '5', seed: '5', chosen: [2, 4] },
  { label: 'All 5 shares', p: '31', secret: '19', k: '3', n: '5', seed: '5', chosen: [1, 2, 3, 4, 5] },
  { label: 'A straight line: 2 of 4', p: '17', secret: '11', k: '2', n: '4', seed: '3', chosen: [1, 4] },
  { label: 'Large field: 5 of 8, p = 97', p: '97', secret: '42', k: '5', n: '8', seed: '123', chosen: [2, 3, 5, 7, 8] },
];

const NO_STEPS: ShamirStep[] = [];

export function ShamirPage() {
  const [p, setP] = useState('31');
  const [secret, setSecret] = useState('19');
  const [k, setK] = useState('3');
  const [n, setN] = useState('5');
  const [seed, setSeed] = useState('5');
  const [chosen, setChosen] = useState<number[]>([1, 3, 5]);

  const count = readInt(n);
  // Shares beyond n no longer exist, so they drop out of the choice without touching state.
  const picked = chosen.filter((x) => x <= count).sort((a, b) => a - b);
  // A string, so the calculation below only reruns when the choice really changes.
  const pickedKey = picked.join(',');

  const { result: trace, error } = useMemo(
    () =>
      attempt(() =>
        runShamir(readInt(p), readInt(secret), readInt(k), count, readInt(seed), pickedKey ? pickedKey.split(',').map(Number) : []),
      ),
    [p, secret, k, count, seed, pickedKey],
  );
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as text, for the list under the explanation.
  const log = useMemo(() => (trace ? shamirTrace(trace) : undefined), [trace]);

  const toggle = (x: number) => setChosen((old) => (old.includes(x) ? old.filter((v) => v !== x) : [...old, x]));
  const shareCount = Number.isInteger(count) ? Math.max(0, Math.min(count, MAX_SHARES)) : 0;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Secret sharing']}
        title="Shamir secret sharing"
        summary="Split a secret into n shares so that any k of them rebuild it and any fewer reveal nothing at all. The secret is hidden as the value at x = 0 of a random polynomial, and each share is one point on it."
        stats={[
          { label: 'Published', value: '1979' },
          { label: 'Rebuild with', value: 'Any k of n' },
          { label: 'k − 1 shares reveal', value: 'Nothing' },
          { label: 'Rests on', value: 'Lagrange interpolation' },
        ]}
        simplified="The secret is one number below a prime under 100, so it can simply be guessed, and the coefficients come from a seeded generator that anyone can replay: this setup is not secure. Real tools share keys of any length and draw the coefficients from a secure random source."
      />

      <Card title="Dealer and shares" subtitle="The dealer picks the field, the secret, k and n. Then choose which shares come together.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <SelectField
            label="Prime p (the field)"
            value={p}
            onChange={setP}
            options={FIELD_PRIMES.map((prime) => ({ id: String(prime), label: String(prime) }))}
          />
          <IntField label="Secret" value={secret} onChange={setSecret} tone="key" help={`From 0 to ${readInt(p) - 1}.`} />
          <SelectField
            label="Threshold k"
            value={k}
            onChange={setK}
            options={Array.from({ length: MAX_K - MIN_K + 1 }, (_, i) => ({ id: String(MIN_K + i), label: `${MIN_K + i} shares needed` }))}
          />
          <SelectField
            label="Shares n"
            value={n}
            onChange={setN}
            options={Array.from({ length: MAX_SHARES - 1 }, (_, i) => ({ id: String(i + 2), label: `${i + 2} shares` }))}
          />
          <div className="flex flex-wrap items-end gap-3">
            <IntField label="Random seed" value={seed} onChange={setSeed} />
            <div className="mb-px">
              <Button onClick={() => setSeed((old) => String((readInt(old) || 0) + 1))}>New random coefficients</Button>
            </div>
          </div>
        </div>
        <div className="mt-5">
          <Label>Shares brought together</Label>
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: shareCount }, (_, i) => i + 1).map((x) => {
              const share = trace?.shares[x - 1];
              return (
                <label
                  key={x}
                  className={cx(
                    'flex h-9 cursor-pointer items-center gap-2 rounded-md border px-2.5 font-mono text-sm text-ink transition-colors',
                    picked.includes(x) ? 'border-plain bg-plain-soft' : 'border-line-strong bg-raised',
                  )}
                >
                  <input type="checkbox" checked={picked.includes(x)} onChange={() => toggle(x)} className="accent-accent" />
                  Share {x}
                  {share && <span className="text-ink-2">({share.x}, {share.y})</span>}
                </label>
              );
            })}
          </div>
          <p className="m-0 mt-2 text-sm text-muted">
            {picked.length} chosen, {readInt(k) || '?'} needed.
          </p>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setP(preset.p);
                setSecret(preset.secret);
                setK(preset.k);
                setN(preset.n);
                setSeed(preset.seed);
                setChosen(preset.chosen);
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
            <Swatch className="bg-key">The secret, at x = 0</Swatch>
            <Swatch className="bg-muted">Dealer's polynomial f</Swatch>
            <Swatch className="bg-plain">Share brought together</Swatch>
            <Swatch className="bg-bar">Share left out</Swatch>
            <Swatch className="bg-compare">Being worked out</Swatch>
            <Swatch className="bg-cyan">Polynomial the shares rebuild</Swatch>
            <Swatch className="bg-done">Secret recovered</Swatch>
            <Swatch className="bg-danger">Wrong secret</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Shamir secret sharing, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={shamirCode} pseudocode={shamirPseudocode} line={current?.line ?? -1} />}>
              <Stage>
                {/* Side by side only while the code sits below; with the code beside it (2xl) the plot needs the whole width. */}
                <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] 2xl:grid-cols-1">
                  <div className="scroll-thin min-w-0 max-w-[48rem] overflow-x-auto">
                    <SharePlot
                      className="min-w-[28rem]"
                      p={trace.p}
                      curve={current && current.phase !== 'secret' ? trace.curve : undefined}
                      overlay={current?.phase === 'result' ? trace.rebuilt : undefined}
                      marks={marksFor(trace, current)}
                      label={`The polynomial modulo ${trace.p} with ${trace.n} shares on it`}
                    />
                  </div>
                  <div className="flex min-w-0 flex-col gap-3">
                    <SharesPanel trace={trace} current={current} />
                    <CombinePanel trace={trace} current={current} />
                  </div>
                </div>
              </Stage>
              <StepNote error={current?.phase === 'result' && !trace.enough}>
                {current
                  ? current.note
                  : `The dealer will hide the secret ${trace.secret} in a polynomial of degree ${trace.k - 1} and hand out ${trace.n} shares. Then shares ${trace.chosen.map((s) => s.x).join(', ')} try to rebuild it. Press play, or step forward.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Shares handed out" value={`${current?.dealt ?? 0} of ${trace.n}`} />
                <Counter label="Brought together" value={`${trace.chosen.length}, need ${trace.k}`} />
                <Counter label="Running total" value={current && current.combining >= 0 ? current.sum : current?.phase === 'result' ? trace.recovered : '?'} />
                <Counter label="Rebuilt secret" value={current?.phase === 'result' ? trace.recovered : '?'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the numbers above to see the steps.</p>
        )}
      </Card>

      {trace && <FewerCard trace={trace} />}

      <HowItWorks
        steps={[
          'Two points fix a straight line, three fix a parabola, and in general k points fix a polynomial of degree k − 1. Shamir turned that fact into a way to split a secret.',
          'The dealer writes the secret as the constant term a0 of a polynomial f and picks the other k − 1 coefficients at random. The secret is then f(0).',
          'Share x is the point (x, f(x)). All arithmetic is modulo a prime p, so the values wrap around and a plot of f looks scattered rather than smooth.',
          'Any k shares rebuild f by Lagrange interpolation. Only f(0) is needed, so each share gets a weight L from the x values alone, and the secret is the weighted sum of the y values.',
          'With k − 1 shares, every possible secret still has exactly one polynomial through it and those shares. Each secret is equally likely, so the shares give away nothing, however much computing power an attacker has.',
          'Real systems use a large prime or split the secret byte by byte in a field of 256 elements. The dealer must be trusted and the coefficients truly random, and the shares must be stored apart.',
        ]}
      />
    </>
  );
}

/* ---------- the picture ---------- */

/** The labelled points for the step being shown. */
function marksFor(trace: ShamirTrace, current?: ShamirStep): PlotMark[] {
  const marks: PlotMark[] = [];
  if (!current) return marks;
  const result = current.phase === 'result';
  const chosenXs = trace.chosen.map((share) => share.x);
  const combiningX = current.combining >= 0 ? trace.chosen[current.combining].x : undefined;
  if (!result || !trace.enough) marks.push({ x: 0, y: trace.secret, label: 'secret', tone: 'key' });
  trace.shares.slice(0, current.dealt).forEach((share) => {
    const isChosen = chosenXs.includes(share.x);
    const tone = share.x === combiningX ? 'compare' : current.phase === 'share' && share.x === current.dealt ? 'compare' : isChosen || current.phase === 'share' ? 'plain' : 'bar';
    marks.push({ x: share.x, y: share.y, label: String(share.x), tone });
  });
  if (result) {
    marks.push({
      x: 0,
      y: trace.recovered,
      label: trace.enough ? 'rebuilt secret' : trace.recovered === trace.secret ? 'lucky guess' : 'wrong guess',
      tone: trace.enough ? 'done' : 'danger',
    });
  }
  return marks;
}

/** Every share as a box: handed out yet, chosen or not, being combined. */
function SharesPanel({ trace, current }: { trace: ShamirTrace; current?: ShamirStep }) {
  const chosenXs = trace.chosen.map((share) => share.x);
  const combiningX = current && current.combining >= 0 ? trace.chosen[current.combining].x : undefined;
  return (
    <Panel title="Shares" hint={current && current.phase !== 'secret' ? `f(x) = ${polynomialText(trace.coefficients)}` : undefined}>
      <div className="flex flex-wrap gap-2">
        {trace.shares.map((share) => {
          const dealt = (current?.dealt ?? 0) >= share.x;
          const isChosen = chosenXs.includes(share.x);
          return (
            <NumBox
              key={share.x}
              label={`share ${share.x}`}
              value={dealt ? `(${share.x}, ${share.y})` : undefined}
              tone={isChosen ? 'plain' : 'idle'}
              current={share.x === combiningX || (current?.phase === 'share' && current.dealt === share.x)}
              tag={dealt && current?.phase !== 'share' && current?.phase !== 'secret' && current?.phase !== 'coefficients' ? (isChosen ? 'chosen' : 'left out') : undefined}
            />
          );
        })}
      </div>
    </Panel>
  );
}

/** The share being combined: its num, den, inverse, weight and term. */
function CombinePanel({ trace, current }: { trace: ShamirTrace; current?: ShamirStep }) {
  if (!current || current.combining < 0) {
    return (
      <Panel title="Combining">
        <p className="m-0 text-sm text-muted">
          {current?.phase === 'result'
            ? `Weights: ${trace.terms.map((t) => `L${t.share.x} = ${t.weight}`).join(', ')}. Sum of y × L: ${trace.recovered}.`
            : 'The chosen shares are combined once every share has been handed out.'}
        </p>
      </Panel>
    );
  }
  const term = trace.terms[current.combining];
  const order = ['num', 'den', 'weight', 'term'] as const;
  const reached = (part: (typeof order)[number]) => order.indexOf(current.part!) >= order.indexOf(part);
  return (
    <Panel title={`Combining share (${term.share.x}, ${term.share.y})`} hint={`other x: ${term.others.join(', ') || 'none'}`}>
      <div className="flex flex-wrap gap-2">
        <NumBox label="num" value={reached('num') ? term.num : undefined} current={current.part === 'num'} />
        <NumBox label="den" value={reached('den') ? term.den : undefined} current={current.part === 'den'} />
        <NumBox label="den⁻¹" value={reached('weight') ? term.denInverse : undefined} />
        <NumBox label="L" value={reached('weight') ? term.weight : undefined} current={current.part === 'weight'} />
        <NumBox label="y × L" value={reached('term') ? term.term : undefined} current={current.part === 'term'} />
      </div>
    </Panel>
  );
}

/* ---------- fewer than k shares ---------- */

function FewerCard({ trace }: { trace: ShamirTrace }) {
  const { p, k } = trace;
  // Eve has stolen the first k − 1 shares.
  const stolen: Share[] = trace.shares.slice(0, k - 1);
  const [guessText, setGuessText] = useState('0');
  const guess = Math.min(Math.max(readInt(guessText) || 0, 0), p - 1);
  const fitted = interpolateAll([{ x: 0, y: guess }, ...stolen], p);

  const marks: PlotMark[] = [
    ...stolen.map((share) => ({ x: share.x, y: share.y, label: String(share.x), tone: 'danger' as const })),
    { x: 0, y: guess, label: `guess ${guess}`, tone: 'violet' },
  ];

  return (
    <Card
      title="What fewer than k shares reveal"
      subtitle={`Eve has stolen ${stolen.length === 1 ? 'share' : 'shares'} ${stolen.map((s) => s.x).join(', ')}: one fewer than the ${k} needed.`}
      action={
        <Legend>
          <Swatch className="bg-danger">Eve's stolen shares</Swatch>
          <Swatch className="bg-violet">Her guess and the polynomial it gives</Swatch>
        </Legend>
      }
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line px-4 py-4">
          <SharePlot
            className="min-w-[28rem]"
            p={p}
            overlay={fitted}
            overlayTone="violet"
            marks={marks}
            label={`The polynomial through Eve's ${k - 1} shares and the guess ${guess}`}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Field label={`Eve's guess for the secret: ${guess}`} help={`Slide through all ${p} possible secrets.`}>
            <input
              type="range"
              min={0}
              max={p - 1}
              value={guess}
              onChange={(event) => setGuessText(event.target.value)}
              className="w-full accent-accent"
            />
          </Field>
          <div>
            <Label>Every possible secret</Label>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))] gap-1">
              {Array.from({ length: p }, (_, s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setGuessText(String(s))}
                  aria-label={`Guess ${s}`}
                  className={cx(
                    'flex h-8 items-center justify-center rounded-md border font-mono text-sm transition-colors duration-200',
                    s === guess ? 'border-violet bg-violet text-on-signal' : 'border-line-strong bg-raised text-ink-2 hover:bg-sunken',
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Tag>fits</Tag>
            <span className="text-sm text-ink-2">Every one of the {p} guesses fits Eve's shares exactly.</span>
          </div>
          <StepNote>
            {`If the secret were ${guess}, the polynomial of degree ${k - 1} would pass through (0, ${guess}) and through every stolen share, as the violet squares show. Pick any other guess and a different polynomial fits just as well. Eve cannot rule out a single value, so ${k - 1} share${k > 2 ? 's tell' : ' tells'} her nothing. One more share would fix the polynomial and the secret.`}
          </StepNote>
        </div>
      </div>
    </Card>
  );
}
