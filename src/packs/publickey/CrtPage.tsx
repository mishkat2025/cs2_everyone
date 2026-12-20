// The Chinese remainder theorem page: one wheel per congruence, a grid of
// every number below M that narrows to the answer, the partial products and
// their inverses step by step, and a card on decrypting RSA with p and q apart.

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
  Legend,
  PageHeader,
  PresetButton,
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  cx,
  inputClass,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Stage } from '../../structures/parts';
import {
  MAX_CONGRUENCES,
  MAX_MODULUS,
  MAX_PRODUCT,
  MIN_CONGRUENCES,
  rsaWithCrt,
  runCrt,
  sub,
  type Congruence,
  type CrtStep,
  type CrtTrace,
  type Fault,
} from './crt';
import { crtCode, crtPseudocode } from './crtCode';
import { EuclidRows, Examples, IntField, Lane, NumBox } from './shared';
import { crtTrace } from './trace';
import { attempt, mod, readInt } from './util';

type Row = { a: string; m: string };

const PRESETS: { label: string; rows: Row[] }[] = [
  { label: 'Sunzi: 3, 5 and 7', rows: [{ a: '2', m: '3' }, { a: '3', m: '5' }, { a: '2', m: '7' }] },
  { label: 'Eggs in a basket', rows: [{ a: '1', m: '3' }, { a: '1', m: '4' }, { a: '1', m: '5' }, { a: '0', m: '7' }] },
  { label: 'Two moduli: 4 and 9', rows: [{ a: '1', m: '4' }, { a: '2', m: '9' }] },
  { label: 'Large grid: 41 and 59', rows: [{ a: '10', m: '41' }, { a: '4', m: '59' }] },
  { label: 'Not coprime: 4 and 6', rows: [{ a: '1', m: '4' }, { a: '3', m: '6' }] },
];

const NO_STEPS: CrtStep[] = [];

export function CrtPage() {
  const [rows, setRows] = useState<Row[]>(PRESETS[0].rows);

  const congruences: Congruence[] = useMemo(() => rows.map((row) => ({ a: readInt(row.a), m: readInt(row.m) })), [rows]);
  const { result: trace, error } = useMemo(() => attempt(() => runCrt(congruences)), [congruences]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as text, for the list under the explanation.
  const log = useMemo(() => (trace ? crtTrace(trace) : undefined), [trace]);

  const setRow = (index: number, key: keyof Row, value: string) =>
    setRows((old) => old.map((row, i) => (i === index ? { ...row, [key]: value } : row)));

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Number theory']}
        title="Chinese remainder theorem"
        summary="If you know the remainders of a number after dividing by several coprime moduli, there is exactly one such number below their product, and a quick recipe finds it. RSA uses it to decrypt about four times faster."
        stats={[
          { label: 'First written', value: '3rd century' },
          { label: 'Needs', value: 'Coprime moduli' },
          { label: 'Answers below M', value: 'Exactly one' },
          { label: 'RSA speed-up', value: 'About 4×' },
        ]}
        simplified="The moduli multiply to at most 2500 so that every number fits on the grid. The RSA card uses toy primes such as 61 and 53, which are not secure; real RSA primes have 1024 bits or more."
      />

      <Card title="Congruences" subtitle="x ≡ a (mod m) means x leaves remainder a when divided by m.">
        <div className="flex flex-col gap-3">
          {rows.map((row, index) => (
            <div key={index} className="flex flex-wrap items-end gap-x-3 gap-y-2">
              <span className="pb-2 font-mono text-base text-ink-2">x ≡</span>
              <Field label={`Remainder a${sub(index + 1)}`} tone="plain">
                <input
                  type="number"
                  inputMode="numeric"
                  value={row.a}
                  onChange={(event) => setRow(index, 'a', event.target.value)}
                  className={cx(inputClass, 'w-24')}
                />
              </Field>
              <span className="pb-2 font-mono text-base text-ink-2">(mod</span>
              <Field label={`Modulus m${sub(index + 1)}`}>
                <input
                  type="number"
                  inputMode="numeric"
                  value={row.m}
                  onChange={(event) => setRow(index, 'm', event.target.value)}
                  className={cx(inputClass, 'w-24')}
                />
              </Field>
              <span className="pb-2 font-mono text-base text-ink-2">)</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => setRows((old) => [...old, { a: '0', m: '11' }])} disabled={rows.length >= MAX_CONGRUENCES}>
            Add a congruence
          </Button>
          <Button onClick={() => setRows((old) => old.slice(0, -1))} disabled={rows.length <= MIN_CONGRUENCES}>
            Remove the last congruence
          </Button>
        </div>
        <p className="m-0 mt-3 max-w-[72ch] text-sm text-muted">
          From {MIN_CONGRUENCES} to {MAX_CONGRUENCES} congruences. Moduli from 2 to {MAX_MODULUS}, with no common factors, multiplying to at most {MAX_PRODUCT}.
        </p>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton key={preset.label} onClick={() => setRows(preset.rows)}>
              {preset.label}
            </PresetButton>
          ))}
        </Examples>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Wanted remainder, numbers that fit so far</Swatch>
            <Swatch className="bg-compare">Being worked out</Swatch>
            <Swatch className="bg-cipher">Term</Swatch>
            <Swatch className="bg-done">Right remainder, the answer</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Chinese remainder theorem, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={crtCode} pseudocode={crtPseudocode} line={current?.line ?? -1} />}>
              <Stage>
                <div className="flex flex-col gap-5">
                  {/* As many wheels to a row as fit at 14rem or more each, so their numbers stay readable. */}
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
                    {trace.terms.map((_, index) => (
                      <WheelCard key={index} trace={trace} index={index} current={current} />
                    ))}
                  </div>
                  <NumberGrid trace={trace} current={current} />
                </div>
              </Stage>
              <StepNote>
                {current
                  ? current.note
                  : `Which number from 0 to ${trace.M - 1} leaves ${trace.congruences.map(({ a, m }) => `${a} mod ${m}`).join(', ')}? Press play, or step forward, to build it one congruence at a time.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="M" value={current ? trace.M : '?'} />
                <Counter label="Terms done" value={`${current?.terms ?? 0} of ${trace.terms.length}`} />
                <Counter label="Running sum" value={current ? current.sum : 0} />
                <Counter label="x" value={current && (current.phase === 'sum' || current.phase === 'check') ? trace.x : '?'} />
              </CounterRow>
              {current?.phase === 'inverse' && current.rows !== undefined && (
                <EuclidRows
                  trace={trace.terms[current.index].inverse}
                  rows={current.rows}
                  title={`Inverse of ${trace.terms[current.index].Mi % trace.terms[current.index].m} modulo ${trace.terms[current.index].m}`}
                />
              )}
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the congruences above to see the steps.</p>
        )}
      </Card>

      <RsaCard />

      <HowItWorks
        steps={[
          'Write the conditions as congruences: x ≡ a (mod m) says that x leaves remainder a when divided by m. The moduli must be coprime, which means no two of them share a factor.',
          'Multiply all the moduli to get M. The theorem says exactly one number from 0 to M − 1 fits every congruence, and every other answer differs from it by a multiple of M.',
          'For each congruence, take Mi = M / mi, the product of the other moduli. Any multiple of Mi leaves remainder 0 for all the other moduli, so it cannot spoil them.',
          'Find yi, the inverse of Mi modulo mi, with the extended Euclidean algorithm. Then ai × Mi × yi leaves exactly ai modulo mi, and still 0 for the others.',
          'Add one such term per congruence. Each term looks after its own remainder, so the sum fits them all. Reduce it modulo M to get the smallest answer.',
          'RSA does its slow power modulo p and modulo q separately, with exponents and numbers half as long, and joins the two answers with this theorem. That is about four times less work.',
        ]}
      />
    </>
  );
}

/* ---------- wheels ---------- */

/** One congruence as a wheel of its m remainders, with the numbers worked out for it. */
function WheelCard({ trace, index, current }: { trace: CrtTrace; index: number; current?: CrtStep }) {
  const term = trace.terms[index];
  const { a, m } = term;
  const active = current?.index === index;
  const after = (phase: CrtStep['phase']) => {
    if (!current) return false;
    if (current.terms > index) return true;
    if (!active) return false;
    const order: CrtStep['phase'][] = ['partial', 'inverse', 'term'];
    return order.indexOf(current.phase) >= order.indexOf(phase);
  };
  const inverseDone = after('term') || (active && current?.phase === 'inverse' && current.rows === term.inverse.rows.length);
  return (
    <div className={cx('min-w-0 rounded-lg border bg-surface px-3 py-3 transition-colors duration-200', active ? 'border-compare' : 'border-line')}>
      <h3 className="m-0 font-mono text-base font-bold text-ink">
        x ≡ {a} (mod {m})
      </h3>
      <Wheel a={a} m={m} pointer={current?.pointer} label={`Remainders modulo ${m}, wanted ${a}`} />
      <div className="flex flex-wrap gap-2">
        <NumBox label={`M${sub(index + 1)}`} value={after('partial') ? term.Mi : undefined} current={active && current?.phase === 'partial'} />
        <NumBox label={`y${sub(index + 1)}`} value={inverseDone ? term.y : undefined} current={active && current?.phase === 'inverse'} tone="key" />
        <NumBox label="term" value={after('term') ? term.term : undefined} tone="cipher" current={active && current?.phase === 'term'} />
      </div>
    </div>
  );
}

const WHEEL = 240;

/** The m remainders around a circle, 0 at the top. The wanted one is blue; the pointer shows a number's remainder. */
function Wheel({ a, m, pointer, label }: { a: number; m: number; pointer?: number; label: string }) {
  const centre = WHEEL / 2;
  const radius = 84;
  const at = (r: number, distance: number) => {
    const angle = (2 * Math.PI * r) / m - Math.PI / 2;
    return { x: centre + distance * Math.cos(angle), y: centre + distance * Math.sin(angle) };
  };
  const size = Math.max(6, Math.min(16, ((2 * Math.PI * radius) / m) * 0.62));
  const hit = pointer === undefined ? undefined : mod(pointer, m);
  const right = hit === a;
  const labelled = (r: number) => m <= 24 || r === 0 || r === a || r === hit;
  const tip = hit === undefined ? undefined : at(hit, radius - size);

  return (
    <svg viewBox={`0 0 ${WHEEL} ${WHEEL}`} className="my-1 block max-h-72 w-full" role="img" aria-label={label}>
      <circle cx={centre} cy={centre} r={radius} fill="none" stroke="var(--line-strong)" />
      {tip && (
        <line
          x1={centre}
          y1={centre}
          x2={tip.x}
          y2={tip.y}
          stroke={right ? 'var(--done)' : 'var(--compare)'}
          strokeWidth={3}
          style={{ transition: 'all 0.2s' }}
        />
      )}
      {Array.from({ length: m }, (_, r) => {
        const spot = at(r, radius);
        const text = at(r, radius + size / 2 + 10);
        const fill = r === hit ? (right ? 'var(--done)' : 'var(--compare)') : r === a ? 'var(--plain)' : 'var(--raised)';
        return (
          <g key={r}>
            <rect
              x={spot.x - size / 2}
              y={spot.y - size / 2}
              width={size}
              height={size}
              rx={2}
              fill={fill}
              stroke={r === a ? 'var(--plain)' : 'var(--line-strong)'}
              strokeWidth={r === a ? 2 : 1}
              style={{ transition: 'fill 0.2s' }}
            />
            {labelled(r) && (
              <text
                x={text.x}
                y={text.y}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontSize={14}
                fontWeight={r === a || r === hit ? 700 : 400}
                fill={r === a || r === hit ? 'var(--ink)' : 'var(--muted)'}
              >
                {r}
              </text>
            )}
          </g>
        );
      })}
      <text x={centre} y={centre - 9} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={14} fill="var(--ink-2)">
        {pointer === undefined ? `mod ${m}` : `${pointer} mod ${m}`}
      </text>
      <text x={centre} y={centre + 12} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={18} fontWeight={700} fill="var(--ink)">
        {hit === undefined ? `want ${a}` : `= ${hit}`}
      </text>
    </svg>
  );
}

/* ---------- the grid of every number below M ---------- */

/**
 * How many columns the grid gets: the product of some of the moduli, so that
 * those congruences line up as straight columns. Chosen near a wide shape.
 */
export function gridColumns(moduli: number[], M: number): number {
  const target = Math.sqrt(2.5 * M);
  let best = Math.max(...moduli);
  for (let mask = 1; mask < (1 << moduli.length) - 1; mask++) {
    const product = moduli.reduce((p, m, i) => (mask & (1 << i) ? p * m : p), 1);
    if (product > 60) continue;
    if (best > 60 || Math.abs(Math.log(product / target)) < Math.abs(Math.log(best / target))) best = product;
  }
  return Math.min(best, 60);
}

function NumberGrid({ trace, current }: { trace: CrtTrace; current?: CrtStep }) {
  const { M, congruences } = trace;
  const columns = gridColumns(
    congruences.map(({ m }) => m),
    M,
  );
  const rows = Math.ceil(M / columns);
  const cell = 30;
  const applied = current?.terms ?? 0;
  const finished = current?.phase === 'sum' || current?.phase === 'check';
  const focus = current && current.index >= 0 ? congruences[current.index] : undefined;
  const fits = (x: number) => congruences.slice(0, applied).every(({ a, m }) => x % m === a);
  // Numbers are written in the cells only when the grid is narrow enough to keep them readable;
  // the grid then keeps a minimum width and scrolls on small screens.
  const showNumbers = M <= 600 && columns <= 24;
  const candidates = Array.from({ length: M }, (_, x) => x).filter((x) => applied > 0 && fits(x)).length;

  return (
    <div className="min-w-0">
      <h3 className="m-0 mb-2 text-sm font-semibold text-ink-2">
        Every number from 0 to {M - 1}, {columns} to a row.{' '}
        <span className="font-normal text-muted">
          {applied === 0
            ? 'Each finished term rules out the numbers that miss its remainder.'
            : `${candidates} ${candidates === 1 ? 'number fits' : 'numbers fit'} the first ${applied} ${applied === 1 ? 'congruence' : 'congruences'}.`}
        </span>
      </h3>
      <div className="scroll-thin overflow-x-auto">
        <svg
          viewBox={`0 0 ${columns * cell} ${rows * cell}`}
          className="block w-full"
          style={{ maxWidth: columns * 46, minWidth: showNumbers ? columns * cell : '22rem' }}
          role="img"
          aria-label={`Grid of the numbers below ${M}. ${applied > 0 ? `${candidates} fit so far.` : ''}`}
        >
          {Array.from({ length: M }, (_, x) => {
            const fit = applied > 0 && fits(x);
            const answer = finished && x === trace.x;
            const inFocus = focus !== undefined && x % focus.m === focus.a;
            return (
              <g key={x}>
                <rect
                  x={(x % columns) * cell + 1.5}
                  y={Math.floor(x / columns) * cell + 1.5}
                  width={cell - 3}
                  height={cell - 3}
                  rx={2}
                  className={answer ? 'fill-done' : fit ? 'fill-plain-soft' : 'fill-sunken'}
                  stroke={answer ? 'var(--done)' : inFocus ? 'var(--compare)' : fit ? 'var(--plain)' : 'var(--line)'}
                  strokeWidth={inFocus || answer ? 2 : 1}
                  style={{ transition: 'fill 0.2s, stroke 0.2s' }}
                />
                {showNumbers && (
                  <text
                    x={(x % columns) * cell + cell / 2}
                    y={Math.floor(x / columns) * cell + cell / 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontFamily="var(--font-mono)"
                    fontSize={12}
                    fontWeight={answer ? 700 : 400}
                    fill={answer ? 'var(--on-signal)' : fit ? 'var(--ink)' : 'var(--muted)'}
                  >
                    {x}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {focus && (
        <p className="m-0 mt-2 text-sm text-muted">Yellow outlines: the numbers with x ≡ {focus.a} (mod {focus.m}).</p>
      )}
    </div>
  );
}

/* ---------- RSA ---------- */

function RsaCard() {
  const [p, setP] = useState('61');
  const [q, setQ] = useState('53');
  const [e, setE] = useState('17');
  const [c, setC] = useState('2790');
  const [fault, setFault] = useState<Fault>('none');
  const { result: r, error } = useMemo(
    () => attempt(() => rsaWithCrt(readInt(p), readInt(q), readInt(e), readInt(c), fault)),
    [p, q, e, c, fault],
  );
  const wrong = r !== undefined && r.m !== r.direct;

  return (
    <Card
      title="The theorem inside RSA"
      subtitle="Decrypting m = c^d mod n with p and q kept apart, then joined."
      action={
        <Legend>
          <Swatch className="bg-key">Private numbers</Swatch>
          <Swatch className="bg-cipher">Ciphertext</Swatch>
          <Swatch className="bg-plain">Message</Swatch>
          <Swatch className="bg-done">Right, or safe</Swatch>
          <Swatch className="bg-danger">Glitch and what it leaks</Swatch>
        </Legend>
      }
    >
      <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
        <IntField label="Prime p" value={p} onChange={setP} />
        <IntField label="Prime q" value={q} onChange={setQ} />
        <IntField label="Public exponent e" value={e} onChange={setE} tone="key" />
        <IntField label="Ciphertext c" value={c} onChange={setC} tone="cipher" />
        <div>
          <span className="mb-1.5 block text-sm font-medium text-ink">A hardware glitch in the p half</span>
          <Segmented
            label="How the hardware behaves"
            current={fault}
            onChange={setFault}
            options={[
              { id: 'none', label: 'No glitch' },
              { id: 'fault', label: 'Glitch' },
              { id: 'checked', label: 'Glitch and check' },
            ]}
          />
        </div>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {r && (
        <div className="mt-5 flex flex-col gap-4">
          <Stage>
            <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-4">
              <Lane title="The slow way" hint={`One power modulo n = ${r.n}.`}>
                <NumBox label="d" value={r.d} tone="key" tag="private" />
                <NumBox label="m = cᵈ mod n" value={r.direct} tone="plain" />
              </Lane>
              <Lane title="Modulo p" hint={`Numbers below p = ${r.p}.`}>
                <NumBox label="dp = d mod (p − 1)" value={r.dp} tone="key" />
                <NumBox label="c mod p" value={r.c % r.p} tone="cipher" />
                <NumBox
                  label="mp = c^dp mod p"
                  value={r.mp}
                  tone={fault === 'none' ? 'plain' : 'danger'}
                  tag={fault === 'none' ? undefined : 'glitch: 1 too big'}
                />
              </Lane>
              <Lane title="Modulo q" hint={`Numbers below q = ${r.q}.`}>
                <NumBox label="dq = d mod (q − 1)" value={r.dq} tone="key" />
                <NumBox label="c mod q" value={r.c % r.q} tone="cipher" />
                <NumBox label="mq = c^dq mod q" value={r.mq} tone="plain" />
              </Lane>
              <Lane title="Joined" hint="m ≡ mp (mod p) and m ≡ mq (mod q).">
                <NumBox label="q⁻¹ mod p" value={r.qInverse} />
                <NumBox label="h = (mp − mq) q⁻¹ mod p" value={r.h} />
                <NumBox label="m = mq + h × q" value={r.m} tone={wrong ? 'danger' : 'done'} tag={wrong ? 'wrong' : 'same as the slow way'} />
              </Lane>
            </div>
          </Stage>
          {fault !== 'none' && (
            <div className="flex flex-wrap gap-3 rounded-lg border border-line bg-sunken px-4 py-3">
              <NumBox label="mᵉ mod n" value={r.reEncrypted} tone={r.reEncrypted === r.c ? 'done' : 'danger'} hint={`should be c = ${r.c}`} />
              {fault === 'fault' ? (
                <NumBox label="gcd(mᵉ − c, n)" value={r.leak} tone="danger" tag="a factor of n" />
              ) : (
                <NumBox label="sent" value="Nothing" tone="done" tag="safe" />
              )}
            </div>
          )}
          <StepNote error={fault === 'fault'}>
            {fault === 'none'
              ? `Both routes give m = ${r.m}. The slow way raises c to d = ${r.d}, a ${r.d.toString(2).length}-bit exponent, modulo the ${r.n.toString(2).length}-bit n: ${r.multsDirect} multiplications. The split way uses exponents ${r.dp} and ${r.dq} on numbers half as long: ${r.multsCrt} multiplications, but multiplying numbers half as long takes about a quarter of the work. Counting work as multiplications × bits², that is ${r.workDirect} against ${r.workCrt}, ${(r.workDirect / r.workCrt).toFixed(1)} times less.`
              : fault === 'fault'
                ? `A glitch made mp wrong, so the joined m = ${r.m} is right modulo q but wrong modulo p. If it is sent out, as a signature would be, anyone can compute m^e − c: it is a multiple of q but not of p, so gcd(m^e − c, n) = ${r.leak} hands out a prime factor of n, and with it the private key.`
                : `The fix: before sending, raise the answer to e and compare with c. Here m^e mod n = ${r.reEncrypted}, not ${r.c}, so the device refuses to send it and computes again. The check costs one short power with the small e.`}
          </StepNote>
        </div>
      )}
    </Card>
  );
}
