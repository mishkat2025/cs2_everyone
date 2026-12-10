// RSA with small numbers: key generation, encryption and decryption as three
// stages, then Eve's attack by factoring n.
//
// The pieces at the top (Maths, HeldValue, PowWorking, and the people and
// public line of the picture) are also used by the Diffie-Hellman page, which
// rests on the same modular powers and is drawn the same way.

import { useMemo, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { CodeCard } from '../components/CodeCard';
import { ArrowLeftIcon, ArrowRightIcon } from '../components/Icons';
import { PlayerControls } from '../components/PlayerControls';
import {
  Card,
  Chip,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Label,
  Legend,
  LegendDot,
  NumberField,
  PageHeader,
  Panel,
  PresetButton,
  StepNote,
  Swatch,
  Tabs,
  cx,
  softTone,
  type Tone,
} from '../components/ui';
import { usePlayer, usePlayerKeys } from '../hooks/usePlayer';
import { Stage } from '../structures/parts';
import { labCode } from './code';
import {
  LabError,
  factorByTrialDivision,
  isPrime,
  powTrace,
  rsaKeys,
  validExponents,
  type InverseTrace,
  type PowTrace,
} from './numberTheory';

/* ---------- pieces shared with the Diffie-Hellman page ---------- */

/** A line of maths in the monospace font, tall enough to hold a large chip. */
export function Maths({ children }: { children: ReactNode }) {
  return <p className="m-0 font-mono text-base leading-11 text-ink sm:text-lg">{children}</p>;
}

/**
 * One number somebody holds, with its name above it. Until the step that
 * produces it the box is empty and dashed, so the picture never changes shape.
 */
export function HeldValue({
  label,
  value,
  tone,
  known,
  fresh,
  fill,
  enter,
}: {
  label: string;
  value: ReactNode;
  tone: Tone;
  /** Whether the holder has this number yet. */
  known: boolean;
  /** Whether the current step produced it: it gets a yellow outline. */
  fresh?: boolean;
  /** Stretch the box to the width of its column. */
  fill?: boolean;
  /** Where the number slides in from, in pixels. */
  enter?: { x?: number; y?: number };
}) {
  return (
    <div className="flex min-w-0 flex-col justify-end gap-1">
      <span className={cx('text-sm', known ? 'text-ink-2' : 'text-muted')}>{label}</span>
      <span
        className={cx(
          'flex h-11 items-center justify-center rounded-lg border px-3 font-mono text-lg font-semibold tabular-nums transition-colors duration-200',
          fill ? 'w-full' : 'min-w-14',
          known ? cx(softTone[tone], 'text-ink') : 'border-dashed border-line-strong text-muted',
          fresh && 'outline-2 outline-offset-2 outline-compare',
        )}
      >
        {known ? (
          // Only a number the current step produced moves in. The rest are simply there.
          <motion.span
            initial={fresh ? { opacity: 0, x: enter?.x ?? 0, y: enter?.y ?? (enter ? 0 : -8) } : false}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            {value}
          </motion.span>
        ) : (
          <span className="sr-only">Not known yet</span>
        )}
      </span>
    </div>
  );
}

/** The one number Eve wants and never gets. Once the exchange is over it is marked red. */
export function MissingValue({ label, finished }: { label: string; finished: boolean }) {
  return (
    <div className="flex min-w-0 flex-col justify-end gap-1">
      <span className="text-sm text-ink-2">{label}</span>
      <span
        className={cx(
          'flex h-11 w-full items-center justify-center rounded-lg border border-dashed font-mono text-lg font-semibold transition-colors duration-200',
          finished ? 'border-danger bg-danger-soft text-ink' : 'border-line-strong text-muted',
        )}
      >
        ?<span className="sr-only"> Eve cannot work it out</span>
      </span>
    </div>
  );
}

/** A small figure built from two squares: a head and shoulders. */
function Figure({ eavesdropper }: { eavesdropper?: boolean }) {
  const fill = eavesdropper ? 'bg-danger' : 'bg-muted';
  return (
    <span aria-hidden="true" className="flex shrink-0 flex-col items-center gap-0.5">
      <span className={cx('h-5 w-5 rounded-sm', fill)} />
      <span className={cx('h-6 w-11 rounded-sm', fill)} />
    </span>
  );
}

/** One person in the picture: a figure, a name, and the numbers they hold. Eve, who only listens, is edged in red. */
export function Party({
  name,
  hint,
  eavesdropper,
  children,
}: {
  name: string;
  hint: string;
  eavesdropper?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cx('min-w-0 rounded-lg border bg-surface p-4', eavesdropper ? 'border-danger' : 'border-line')}>
      <div className="mb-4 flex items-center gap-3">
        <Figure eavesdropper={eavesdropper} />
        <div className="min-w-0">
          <h3 className="m-0 text-lg font-bold text-ink">{name}</h3>
          <p className="m-0 text-sm text-muted">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

/** The channel between Alice and Bob, edged with dashes because anyone can look in. Holds one <Lane> per value sent. */
export function PublicLine({ children }: { children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col rounded-lg border border-dashed border-line-strong bg-surface p-4">
      <h3 className="m-0 text-lg font-bold text-ink">Public line</h3>
      <p className="m-0 mb-4 text-sm text-muted">Anyone can read what crosses it</p>
      {/* When the box is taller than its lanes, they spread out to fill it. */}
      <ul className="m-0 flex flex-1 list-none flex-col justify-evenly gap-3 p-0">{children}</ul>
    </section>
  );
}

/** A value travelling on the public line, in the colour it has everywhere else in the picture. */
export function Packet({ tone = 'plain', fresh, children }: { tone?: Tone; fresh: boolean; children: ReactNode }) {
  return (
    <span
      className={cx(
        'flex h-10 items-center rounded-md border px-2.5 font-mono text-base font-semibold whitespace-nowrap text-ink tabular-nums',
        softTone[tone],
        fresh && 'outline-2 outline-offset-2 outline-compare',
      )}
    >
      {children}
    </span>
  );
}

/** One wire of the public line, with an arrowhead at the end the value travels towards. */
export function Lane({
  label,
  direction,
  sent,
  fresh,
  children,
}: {
  label: string;
  direction: 'left' | 'right' | 'both';
  /** Whether the value has been sent yet. Before that the wire is dashed and empty. */
  sent: boolean;
  /** Whether the current step sent it: only then does it slide along the wire. */
  fresh: boolean;
  children: ReactNode;
}) {
  const startX = direction === 'right' ? -90 : direction === 'left' ? 90 : 0;
  return (
    <li>
      <span className={cx('mb-1 block text-sm', sent ? 'text-ink-2' : 'text-muted')}>{label}</span>
      <div className={cx('relative flex min-h-12 items-center justify-center px-5 py-1', sent ? 'text-ink-2' : 'text-muted')}>
        <span
          aria-hidden="true"
          className={cx(
            'absolute inset-x-2 top-1/2 -translate-y-px border-t-2',
            sent ? 'border-line-strong' : 'border-dashed border-line-strong',
          )}
        />
        {direction !== 'right' && (
          <span className="absolute left-0 flex bg-surface">
            <ArrowLeftIcon />
          </span>
        )}
        {direction !== 'left' && (
          <span className="absolute right-0 flex bg-surface">
            <ArrowRightIcon />
          </span>
        )}
        {sent && (
          <motion.span
            className="relative flex flex-wrap justify-center gap-1.5"
            initial={fresh ? { opacity: 0, x: startX, y: direction === 'both' ? -8 : 0 } : false}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            {children}
          </motion.span>
        )}
      </div>
    </li>
  );
}

const headCell = 'border-b border-line-strong px-4 py-2.5 font-sans text-sm font-semibold whitespace-nowrap text-ink-2';
const bodyCell = 'border-b border-line px-4 py-2.5 whitespace-nowrap tabular-nums';

const bitBox = (bit: string | number) =>
  cx(
    'flex items-center justify-center rounded-md border font-mono font-semibold',
    String(bit) === '1' ? 'border-key bg-key-soft text-ink' : 'border-dashed border-line-strong text-muted',
  );

/**
 * base^exponent mod n by square-and-multiply: the exponent as a strip of
 * bits, then one row of working for each bit.
 */
export function PowWorking({ trace }: { trace: PowTrace }) {
  const { base, exponent, modulus } = trace;
  const bits = trace.binary.split('');
  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] 2xl:items-start">
      <div className="flex min-w-0 flex-col gap-3">
        <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          The exponent {exponent} is <span className="font-mono text-ink">{trace.binary}</span> in binary. Read its bits
          from the right: for a 1, multiply the result y by a. Then square a for the next bit. That takes{' '}
          {trace.rows.length} {trace.rows.length === 1 ? 'row' : 'rows'}, not {exponent} multiplications.
        </p>
        <div className="scroll-thin overflow-x-auto pb-1">
          <ol className="m-0 flex list-none gap-1 p-0" aria-label={`The exponent ${exponent} in binary`}>
            {bits.map((bit, index) => (
              <li key={index} className="flex shrink-0 flex-col items-center gap-1">
                <span className={cx(bitBox(bit), 'h-10 w-10 text-lg')}>{bit}</span>
                {/* The position of the bit, counted from the right: the i of the table. */}
                <span className="font-mono text-xs text-muted">{bits.length - 1 - index}</span>
              </li>
            ))}
          </ol>
        </div>
        <Legend>
          <Swatch className="bg-key">Bit 1: multiply</Swatch>
          <Swatch className="border border-dashed border-line-strong">Bit 0: leave y alone</Swatch>
        </Legend>
      </div>

      <div className="scroll-thin min-w-0 overflow-x-auto rounded-lg border border-line bg-sunken">
        <table className="w-full border-collapse font-mono text-base text-ink">
          <thead>
            <tr>
              <th scope="col" className={cx(headCell, 'text-right')}>
                i
              </th>
              <th scope="col" className={cx(headCell, 'text-left')}>
                Bit
              </th>
              <th scope="col" className={cx(headCell, 'text-right')}>
                a = {base}
                <sup>2ⁱ</sup> mod {modulus}
              </th>
              <th scope="col" className={cx(headCell, 'w-full text-left')}>
                Result y
              </th>
            </tr>
          </thead>
          <tbody>
            {trace.rows.map((row, index) => {
              const previousY = index === 0 ? 1 % modulus : trace.rows[index - 1].y;
              const last = index === trace.rows.length - 1;
              return (
                <tr key={row.i} className={row.bit === 1 ? 'text-ink' : 'text-muted'}>
                  <td className={cx(bodyCell, 'text-right')}>{row.i}</td>
                  <td className={bodyCell}>
                    <span className={cx(bitBox(row.bit), 'h-8 w-8 text-base')}>{row.bit}</span>
                  </td>
                  <td className={cx(bodyCell, 'text-right')}>{row.a}</td>
                  <td className={bodyCell}>
                    {row.bit === 1 ? (
                      <>
                        {previousY} × {row.a} mod {modulus} ={' '}
                        <span
                          className={cx(
                            'font-semibold',
                            last && 'rounded-md border border-line-strong bg-raised px-2 py-1 text-ink',
                          )}
                        >
                          {row.y}
                        </span>
                      </>
                    ) : (
                      <>{row.y} (unchanged)</>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------- RSA ---------- */

const PRESETS = [
  { label: 'Small: p = 7, q = 11', p: '7', q: '11', e: '13', m: '5' },
  { label: 'Classic: p = 61, q = 53', p: '61', q: '53', e: '17', m: '65' },
  { label: 'Larger: p = 397, q = 401', p: '397', q: '401', e: '343', m: '1314' },
];

/** The three stages of RSA and who carries each one out. */
const STAGES = [
  { name: 'Key generation', who: 'Bob' },
  { name: 'Encryption', who: 'Alice' },
  { name: 'Decryption', who: 'Bob' },
];

/** Runs the whole of RSA for the given inputs. */
function runRsa(p: number, q: number, e: number, m: number) {
  const keys = rsaKeys(p, q, e);
  if (!Number.isInteger(m) || m < 0 || m >= keys.n) {
    throw new LabError(`The message must be a whole number from 0 to ${keys.n - 1} (smaller than n).`);
  }
  const encryption = powTrace(m, keys.e, keys.n);
  const decryption = powTrace(encryption.result, keys.d, keys.n);
  return { keys, m, encryption, decryption };
}

export function RsaLab() {
  const [p, setP] = useState('7');
  const [q, setQ] = useState('11');
  const [e, setE] = useState('13');
  const [m, setM] = useState('5');
  const [tab, setTab] = useState<'steps' | 'attack'>('steps');

  const { result, error } = useMemo(() => {
    try {
      return { result: runRsa(Number(p), Number(q), Number(e), Number(m)), error: undefined };
    } catch (caught) {
      if (caught instanceof LabError) return { result: undefined, error: caught.message };
      throw caught;
    }
  }, [p, q, e, m]);

  // Suggest public exponents once p and q are valid, even if e is not yet.
  const suggestions = useMemo(() => {
    const [P, Q] = [Number(p), Number(q)];
    return isPrime(P) && isPrime(Q) && P !== Q ? validExponents((P - 1) * (Q - 1), 6) : [];
  }, [p, q]);

  const steps = result ? buildSteps(result) : [];
  const player = usePlayer(steps.length, result);
  usePlayerKeys(player, tab === 'steps');
  const current = player.step > 0 ? steps[player.step - 1] : undefined;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Public-key cryptography', 'Asymmetric']}
        title="RSA"
        summary="Bob publishes a key that anyone can use to encrypt, and keeps a second key that only he can decrypt with. The two keys are linked by two secret primes, and the security rests on how hard it is to factor their product."
      />

      <Tabs
        tabs={[
          { id: 'steps', label: 'Step through' },
          { id: 'attack', label: 'Break it' },
        ]}
        current={tab}
        onChange={setTab}
      />

      <div className="grid grid-cols-1 gap-5">
        <Card title="Primes, exponent and message">
          <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
            <NumberField label="Prime p" value={p} onChange={setP} />
            <NumberField label="Prime q" value={q} onChange={setQ} />
            <NumberField
              label="Public exponent e"
              value={e}
              onChange={setE}
              help={suggestions.length > 0 ? `Valid choices include ${suggestions.join(', ')}.` : undefined}
            />
            <NumberField label="Message M" value={m} onChange={setM} tone="plain" help="A number smaller than n." />
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="mt-6 border-t border-line pt-5">
            <Label>Examples</Label>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <PresetButton
                  key={preset.label}
                  onClick={() => {
                    setP(preset.p);
                    setQ(preset.q);
                    setE(preset.e);
                    setM(preset.m);
                  }}
                >
                  {preset.label}
                </PresetButton>
              ))}
            </div>
          </div>
        </Card>

        <CodeCard sources={labCode['rsa']} subtitle="Key generation, encryption and decryption as a small program." />

        {/* order-last puts this card at the bottom of the page, after the steps. */}
        <div className="order-last min-w-0">
          <HowItWorks
            steps={[
              'Bob picks two primes and multiplies them to get n. Multiplying is easy; undoing it is hard.',
              'He picks a public exponent e and computes the matching private exponent d.',
              'The public key is (e, n). Anyone can encrypt with it.',
              'Only d undoes the encryption, and finding d needs the primes, which Bob never shares.',
            ]}
          >
            <dl className="m-0 mb-5 shrink-0 space-y-2 rounded-xl border border-line bg-sunken p-4 font-mono text-base text-ink lg:mb-0 lg:w-96">
              <div className="flex gap-3">
                <dt className="w-20 shrink-0 font-sans text-sm leading-6 text-ink-2">Encrypt</dt>
                <dd className="m-0">C = Mᵉ mod n</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-20 shrink-0 font-sans text-sm leading-6 text-ink-2">Decrypt</dt>
                <dd className="m-0">M = Cᵈ mod n</dd>
              </div>
            </dl>
          </HowItWorks>
        </div>

        <div className="min-w-0">
          {!result ? (
            <Card>
              <p className="m-0 text-base text-ink-2">Fix the values above to continue.</p>
            </Card>
          ) : tab === 'steps' ? (
            <Card
              title="Step by step"
              action={
                <Legend>
                  <LegendDot tone="plain">Message</LegendDot>
                  <LegendDot tone="key">Key values</LegendDot>
                  <LegendDot tone="cipher">Ciphertext</LegendDot>
                  <Swatch className="border-2 border-compare">Made in this step</Swatch>
                </Legend>
              }
            >
              <div className="flex flex-col gap-5">
                <PlayerControls player={player} />
                <StageRail steps={steps} step={player.step} onGoTo={player.goTo} />
                <RsaBoard result={result} step={player.step} finished={player.step === steps.length} />
                <StepNote>
                  {current ? (
                    <>
                      <span className="font-semibold">
                        Step {player.step}: {current.title}.
                      </span>{' '}
                      {current.note}
                    </>
                  ) : (
                    'Press play, or step forward, to watch Bob make the keys, Alice encrypt and Bob decrypt.'
                  )}
                </StepNote>
                <StageWorking steps={steps} step={player.step} />
              </div>
            </Card>
          ) : (
            <RsaAttack result={result} />
          )}
        </div>
      </div>
    </>
  );
}

type RsaResult = ReturnType<typeof runRsa>;

interface RsaStep {
  /** Index into STAGES. */
  stage: number;
  title: string;
  /** Whether the values in this step are kept secret or published. */
  visibility?: 'private' | 'public';
  /** One or two sentences for the note under the picture. */
  note: string;
  /** Give the working the full width, for a step with a table in it. */
  wide?: boolean;
  content: ReactNode;
}

function buildSteps({ keys, m, encryption, decryption }: RsaResult): RsaStep[] {
  const { p, q, n, phi, e, d } = keys;
  const c = encryption.result;
  return [
    {
      stage: 0,
      title: 'Pick two prime numbers',
      visibility: 'private',
      note: `Bob picks two different primes, p = ${p} and q = ${q}, and tells nobody.`,
      content: (
        <Maths>
          p ={' '}
          <Chip tone="key" large>
            {p}
          </Chip>{' '}
          &nbsp; q ={' '}
          <Chip tone="key" large>
            {q}
          </Chip>
        </Maths>
      ),
    },
    {
      stage: 0,
      title: 'Multiply them to get the modulus n',
      visibility: 'public',
      note: `Bob multiplies the primes to get n = ${n}, which he will publish. Multiplying is easy, but splitting a large n back into its two primes is not.`,
      content: (
        <Maths>
          n = p × q = {p} × {q} ={' '}
          <Chip tone="key" large>
            {n}
          </Chip>
        </Maths>
      ),
    },
    {
      stage: 0,
      title: 'Compute φ(n)',
      visibility: 'private',
      note: `Bob computes φ(n) = ${phi} from the two primes, and keeps it secret as well.`,
      content: (
        <div className="flex flex-col gap-2">
          <Maths>
            φ(n) = (p − 1) × (q − 1) = {p - 1} × {q - 1} ={' '}
            <Chip tone="key" large>
              {phi}
            </Chip>
          </Maths>
          <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
            This is easy for Bob because he knows p and q. Without them, nobody can compute it from n.
          </p>
        </div>
      ),
    },
    {
      stage: 0,
      title: 'Choose the public exponent e',
      visibility: 'public',
      note: `Bob chooses the public exponent e = ${e}. It must share no factor with φ(n), or no private exponent would exist.`,
      content: (
        <Maths>
          e ={' '}
          <Chip tone="key" large>
            {e}
          </Chip>{' '}
          &nbsp; with 1 &lt; e &lt; {phi} and gcd({e}, {phi}) = 1
        </Maths>
      ),
    },
    {
      stage: 0,
      title: 'Find the private exponent d',
      visibility: 'private',
      wide: true,
      note: `Bob finds the private exponent d = ${d}: the number that makes e × d leave a remainder of 1 when divided by φ(n).`,
      content: (
        <div className="flex flex-col gap-3">
          <Maths>
            d = e⁻¹ mod φ(n) = {e}⁻¹ mod {phi} ={' '}
            <Chip tone="key" large>
              {d}
            </Chip>
          </Maths>
          <EuclidWorking trace={keys.inverse} modulus={phi} />
          <Maths>
            Check: {e} × {d} = {e * d} = {Math.floor((e * d) / phi)} × {phi} + 1
          </Maths>
        </div>
      ),
    },
    {
      stage: 0,
      title: 'Publish the public key, keep the private key',
      wide: true,
      note: `Bob publishes the pair (e, n) = (${e}, ${n}) and keeps d = ${d} to himself. Alice can now see the public key, and so can Eve.`,
      content: (
        <div className="grid gap-3 sm:grid-cols-2">
          <Panel title="Public key (e, n)" hint="Anyone may see it">
            <Maths>
              ({e}, {n})
            </Maths>
          </Panel>
          <Panel title="Private key d" hint="Only Bob has it">
            <Maths>{d}</Maths>
          </Panel>
        </div>
      ),
    },
    {
      stage: 1,
      title: "Encrypt with Bob's public key",
      wide: true,
      note: `Alice raises her message M = ${m} to the power e and keeps the remainder mod n. She sends the result, C = ${c}, over the public line.`,
      content: (
        <div className="flex flex-col gap-4">
          <Maths>
            C = Mᵉ mod n ={' '}
            <Chip tone="plain" large>
              {m}
            </Chip>
            <sup>{e}</sup> mod {n} ={' '}
            <Chip tone="cipher" large>
              {c}
            </Chip>
          </Maths>
          <PowWorking trace={encryption} />
        </div>
      ),
    },
    {
      stage: 2,
      title: 'Decrypt with the private key',
      wide: true,
      note: `Bob raises C = ${c} to his private power d and keeps the remainder mod n. He gets ${decryption.result}, the message Alice started with.`,
      content: (
        <div className="flex flex-col gap-4">
          <Maths>
            M = Cᵈ mod n ={' '}
            <Chip tone="cipher" large>
              {c}
            </Chip>
            <sup>{d}</sup> mod {n} ={' '}
            <Chip tone="plain" large>
              {decryption.result}
            </Chip>
          </Maths>
          <PowWorking trace={decryption} />
          <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
            Bob gets back the message Alice started with.
          </p>
        </div>
      ),
    },
  ];
}

/** The three stages side by side, with a numbered square for each step. Pressing a square jumps to that step. */
function StageRail({ steps, step, onGoTo }: { steps: RsaStep[]; step: number; onGoTo: (step: number) => void }) {
  const currentStage = step > 0 ? steps[step - 1].stage : -1;
  return (
    <ol className="m-0 grid list-none gap-2 p-0 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
      {STAGES.map((stage, stageIndex) => (
        <li
          key={stage.name}
          aria-current={currentStage === stageIndex ? 'step' : undefined}
          className={cx(
            'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-4 py-3 transition-colors',
            currentStage === stageIndex ? 'border-accent bg-accent-soft' : 'border-line bg-sunken',
          )}
        >
          <div className="min-w-0">
            <h3 className="m-0 text-base font-semibold text-ink">
              {stageIndex + 1}. {stage.name}
            </h3>
            <p className="m-0 text-sm text-ink-2">Done by {stage.who}</p>
          </div>
          <div className="flex flex-wrap gap-1">
            {steps.map((item, index) =>
              item.stage !== stageIndex ? null : (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onGoTo(index + 1)}
                  aria-label={`Go to step ${index + 1}: ${item.title}`}
                  title={item.title}
                  className={cx(
                    'flex h-8 w-8 items-center justify-center rounded-md border font-mono text-sm font-semibold transition-colors',
                    index + 1 === step
                      ? 'border-accent bg-accent text-on-accent'
                      : index + 1 < step
                        ? 'border-line-strong bg-raised text-ink'
                        : 'border-line-strong bg-surface text-muted hover:text-ink',
                  )}
                >
                  {index + 1}
                </button>
              ),
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** One number in the picture: who holds it is decided by the box it sits in. */
interface Slot {
  name: string;
  value: number;
  tone: Tone;
  /** The step that produces it. 0 means it is there from the start. */
  from: number;
  /** For a number that came over the public line: how far to the side it slides in from, in pixels. */
  arrivesFrom?: number;
}

type Group = { title: string; slots: Slot[] };

/** The step at which Bob publishes (e, n), and the step at which Alice sends C. */
const PUBLISH_STEP = 6;
const SEND_STEP = 7;

function buildBoard({ keys, m, encryption, decryption }: RsaResult): { alice: Group[]; bob: Group[]; eve: Slot[] } {
  const { p, q, n, phi, e, d } = keys;
  const c = encryption.result;
  return {
    alice: [
      { title: 'Her message', slots: [{ name: 'M', value: m, tone: 'plain', from: 0 }] },
      {
        title: "Bob's public key",
        slots: [
          { name: 'e', value: e, tone: 'key', from: PUBLISH_STEP, arrivesFrom: 28 },
          { name: 'n', value: n, tone: 'key', from: PUBLISH_STEP, arrivesFrom: 28 },
        ],
      },
      { title: 'What she sends', slots: [{ name: 'C', value: c, tone: 'cipher', from: SEND_STEP }] },
    ],
    bob: [
      {
        title: 'Kept secret',
        slots: [
          { name: 'p', value: p, tone: 'key', from: 1 },
          { name: 'q', value: q, tone: 'key', from: 1 },
          { name: 'φ(n)', value: phi, tone: 'key', from: 3 },
          { name: 'd', value: d, tone: 'key', from: 5 },
        ],
      },
      {
        title: 'To publish',
        slots: [
          { name: 'n', value: n, tone: 'key', from: 2 },
          { name: 'e', value: e, tone: 'key', from: 4 },
        ],
      },
      { title: 'Received', slots: [{ name: 'C', value: c, tone: 'cipher', from: SEND_STEP, arrivesFrom: -28 }] },
      { title: 'Message he reads', slots: [{ name: 'M', value: decryption.result, tone: 'plain', from: 8 }] },
    ],
    // Eve reads the public line, so she has what crossed it and nothing else.
    eve: [
      { name: 'e', value: e, tone: 'key', from: PUBLISH_STEP },
      { name: 'n', value: n, tone: 'key', from: PUBLISH_STEP },
      { name: 'C', value: c, tone: 'cipher', from: SEND_STEP },
    ],
  };
}

/** One value in the picture, empty and dashed until the step that produces it. */
function SlotValue({ slot, step, fill }: { slot: Slot; step: number; fill?: boolean }) {
  return (
    <HeldValue
      label={slot.name}
      value={slot.value}
      tone={slot.tone}
      known={step >= slot.from}
      fresh={step > 0 && step === slot.from}
      fill={fill}
      enter={slot.arrivesFrom === undefined ? undefined : { x: slot.arrivesFrom }}
    />
  );
}

/** The numbers one person holds, in small labelled groups. */
function Groups({ groups, step }: { groups: Group[]; step: number }) {
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-4">
      {groups.map((group) => (
        <div key={group.title} className="min-w-0">
          <h4 className="m-0 mb-2 text-sm font-semibold text-ink-2">{group.title}</h4>
          <div className="flex flex-wrap gap-3">
            {group.slots.map((slot) => (
              <SlotValue key={slot.name} slot={slot} step={step} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Who holds which number after the steps so far: Alice on the left, Bob on
 * the right, the public line between them and Eve listening underneath.
 */
function RsaBoard({ result, step, finished }: { result: RsaResult; step: number; finished: boolean }) {
  const board = buildBoard(result);
  const { e, n } = result.keys;
  const c = result.encryption.result;
  return (
    <Stage>
      <div
        role="group"
        aria-label={`What Alice, Bob and Eve hold after step ${step}`}
        className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.3fr)]"
      >
        <Party name="Alice" hint="Has a message for Bob">
          <Groups groups={board.alice} step={step} />
        </Party>

        {/* On a medium screen Alice and Bob stack on the left and the line runs down the right. */}
        <div className="grid min-w-0 md:row-span-2 xl:row-span-1">
          <PublicLine>
            <Lane
              label="Public key (e, n), published by Bob"
              direction="left"
              sent={step >= PUBLISH_STEP}
              fresh={step === PUBLISH_STEP}
            >
              <Packet tone="key" fresh={step === PUBLISH_STEP}>
                e = {e}
              </Packet>
              <Packet tone="key" fresh={step === PUBLISH_STEP}>
                n = {n}
              </Packet>
            </Lane>
            <Lane label="C, from Alice to Bob" direction="right" sent={step >= SEND_STEP} fresh={step === SEND_STEP}>
              <Packet tone="cipher" fresh={step === SEND_STEP}>
                C = {c}
              </Packet>
            </Lane>
          </PublicLine>
        </div>

        <Party name="Bob" hint="Makes the keys and reads the message">
          <Groups groups={board.bob} step={step} />
        </Party>

        <div className="grid min-w-0 md:col-span-2 xl:col-span-3">
          <Party name="Eve" hint="Reads everything on the public line" eavesdropper>
            <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4">
              {board.eve.map((slot) => (
                // A grid, so the value fills the cell and the boxes line up along the bottom.
                <li key={slot.name} className="grid min-w-0">
                  <SlotValue slot={slot} step={step} fill />
                </li>
              ))}
              <li className="grid min-w-0">
                <MissingValue label={finished ? 'Message M: needs d' : 'Message M'} finished={finished} />
              </li>
            </ul>
          </Party>
        </div>
      </div>
    </Stage>
  );
}

/** The working for the stage the player is in. Its steps open one at a time. */
function StageWorking({ steps, step }: { steps: RsaStep[]; step: number }) {
  const stageIndex = step > 0 ? steps[step - 1].stage : 0;
  const stage = STAGES[stageIndex];
  const several = steps.filter((item) => item.stage === stageIndex).length > 1;
  return (
    <section className="min-w-0">
      <h3 className="m-0 mb-3 text-base font-semibold text-ink">
        Stage {stageIndex + 1}: {stage.name.toLowerCase()}, done by {stage.who}
      </h3>
      <ol className={cx('m-0 grid list-none items-start gap-3 p-0', several && '2xl:grid-cols-2')}>
        {steps.map((item, index) => {
          if (item.stage !== stageIndex) return null;
          const open = index < step;
          const isCurrent = index === step - 1;
          return (
            <li
              key={item.title}
              aria-current={isCurrent ? 'step' : undefined}
              className={cx(
                'min-w-0 rounded-lg border px-4 py-3 transition-colors',
                isCurrent ? 'border-accent' : 'border-line',
                several && item.wide && '2xl:col-span-2',
              )}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span
                  className={cx(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border font-mono text-sm font-semibold',
                    isCurrent
                      ? 'border-accent bg-accent text-on-accent'
                      : open
                        ? 'border-line-strong bg-raised text-ink'
                        : 'border-line-strong text-muted',
                  )}
                >
                  {index + 1}
                </span>
                <h4 className={cx('m-0 text-base font-semibold', open ? 'text-ink' : 'text-muted')}>{item.title}</h4>
                {item.visibility && (
                  <span className="ml-auto rounded-md border border-line-strong px-2 py-0.5 text-sm text-ink-2">
                    {item.visibility === 'private' ? 'Kept secret' : 'Public'}
                  </span>
                )}
              </div>
              {open && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="mt-3 sm:pl-11"
                >
                  {item.content}
                </motion.div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The extended Euclidean algorithm for the inverse of e modulo φ(n), one row per division. */
function EuclidWorking({ trace, modulus }: { trace: InverseTrace; modulus: number }) {
  const columns = ['q', 'r1', 'r2', 'r', 't1', 't2', 't'] as const;
  const minus = (value: number) => String(value).replace('-', '−');
  return (
    <div className="flex flex-col gap-3 2xl:flex-row 2xl:items-start 2xl:gap-8">
      <div className="scroll-thin min-w-0 overflow-x-auto rounded-lg border border-line bg-sunken 2xl:shrink-0">
        <table className="border-collapse font-mono text-base text-ink">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col" className={cx(headCell, 'text-right font-mono')}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trace.rows.map((row, index) => (
              <tr key={index}>
                {columns.map((column) => (
                  <td key={column} className={cx(bodyCell, 'text-right')}>
                    {/* The answer: t2 in the row where the remainder reaches 0. */}
                    {column === 't2' && index === trace.rows.length - 1 ? (
                      <span className="rounded-md border border-key bg-key-soft px-2 py-1 font-semibold">
                        {minus(row[column])}
                      </span>
                    ) : (
                      minus(row[column])
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
        Each row divides r1 by r2 (quotient q, remainder r) and updates t = t1 − q × t2. When the remainder r reaches
        0, the t2 in that row is the inverse: {minus(trace.rawT)}
        {trace.inverse !== null && trace.rawT < 0 && (
          <>
            , which is {trace.inverse} after adding {modulus}
          </>
        )}
        .
      </p>
    </div>
  );
}

const SHOWN_DIVISORS = 60;

function RsaAttack({ result }: { result: RsaResult }) {
  const { keys, m, encryption } = result;
  const c = encryption.result;
  const factors = factorByTrialDivision(keys.n)!;
  const hidden = factors.tried.length - SHOWN_DIVISORS;
  const shown = hidden > 0 ? factors.tried.slice(-SHOWN_DIVISORS) : factors.tried;
  const recovered = rsaKeys(factors.p, factors.q, keys.e);

  return (
    <Card
      title="Eve's attack: factor n"
      action={
        <Legend>
          <Swatch className="bg-done">Divides n</Swatch>
          <Swatch className="border border-line-strong bg-raised">Does not divide n</Swatch>
        </Legend>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          Eve sees only what is public: the key ({keys.e}, {keys.n}) and the ciphertext {c}. If she can split n back
          into its two primes, she can repeat Bob's key generation and get d. With an n this small, she simply tries
          every divisor.
        </p>

        <CounterRow>
          <Counter label="Public key (e, n)" value={`(${keys.e}, ${keys.n})`} />
          <Counter label="Ciphertext C" value={c} />
          <Counter label="Divisors tried" value={factors.tried.length.toLocaleString()} />
        </CounterRow>

        <section className="min-w-0">
          <h3 className="m-0 mb-3 text-base font-semibold text-ink">
            1. Divide n by 2, 3, 4 ... ({factors.tried.length.toLocaleString()}{' '}
            {factors.tried.length === 1 ? 'try' : 'tries'})
          </h3>
          <Stage>
            <ol className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0 font-mono text-base">
              {hidden > 0 && (
                <li className="pr-1 font-sans text-sm text-ink-2">{hidden.toLocaleString()} earlier tries, then</li>
              )}
              {shown.map((divisor) => (
                <li
                  key={divisor}
                  className={cx(
                    'flex h-10 min-w-10 items-center justify-center rounded-md border px-2 tabular-nums',
                    divisor === factors.p
                      ? 'border-done bg-done font-semibold text-on-signal'
                      : 'border-line-strong bg-raised text-ink-2',
                  )}
                >
                  {divisor}
                  {divisor === factors.p && ' divides n'}
                </li>
              ))}
            </ol>
          </Stage>
        </section>

        <div className="grid gap-4 xl:grid-cols-3">
          <Panel title="2. The primes are found">
            <Maths>
              {keys.n} ={' '}
              <Chip tone="key" large>
                {factors.p}
              </Chip>{' '}
              ×{' '}
              <Chip tone="key" large>
                {factors.q}
              </Chip>
            </Maths>
          </Panel>
          <Panel title="3. Rebuild the private key">
            <Maths>
              φ(n) = {factors.p - 1} × {factors.q - 1} = {recovered.phi}
            </Maths>
            <Maths>
              d = {keys.e}⁻¹ mod {recovered.phi} ={' '}
              <Chip tone="key" large>
                {recovered.d}
              </Chip>
            </Maths>
          </Panel>
          <Panel title="4. Decrypt the message">
            <Maths>
              M ={' '}
              <Chip tone="cipher" large>
                {c}
              </Chip>
              <sup>{recovered.d}</sup> mod {keys.n} ={' '}
              <Chip tone="plain" large>
                {m}
              </Chip>
            </Maths>
          </Panel>
        </div>

        <p className="m-0 max-w-[72ch] rounded-lg border border-line bg-sunken px-4 py-3 text-base leading-relaxed text-ink-2">
          Real RSA uses an n of 2048 bits, about 617 decimal digits. Trial division would need around 10³⁰⁸ tries, and
          the best factoring methods known are still far too slow. Real systems also add random padding before
          encrypting, because the plain formula shown here always turns the same message into the same ciphertext.
        </p>
      </div>
    </Card>
  );
}
