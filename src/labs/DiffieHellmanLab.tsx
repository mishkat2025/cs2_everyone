// Diffie-Hellman key exchange. The picture shows Alice, Bob and the public
// line between them: what each one holds after every step, and what an
// eavesdropper on the line has seen.

import { useMemo, useState, type ReactNode } from 'react';
import { CodeCard } from '../components/CodeCard';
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
  type Tone,
} from '../components/ui';
import { usePlayer, usePlayerKeys } from '../hooks/usePlayer';
import { Stage } from '../structures/parts';
import { labCode } from './code';
import { LabError, diffieHellman, discreteLogByTrial, orderOf, powTrace, type DiffieHellman } from './numberTheory';
import { HeldValue, Lane, Maths, MissingValue, Packet, Party, PowWorking, PublicLine } from './RsaLab';

const PRESETS = [
  { label: 'Small: p = 23, g = 7', p: '23', g: '7', a: '3', b: '6' },
  { label: 'Medium: p = 353, g = 3', p: '353', g: '3', a: '97', b: '233' },
  { label: 'Larger: p = 7919, g = 7', p: '7919', g: '7', a: '1234', b: '4321' },
];

/** Who holds a value. Everything on the public line is also what Eve sees. */
type Side = 'alice' | 'public' | 'bob';

/** One value in the picture: who knows it, and from which step on. */
interface Known {
  party: Side;
  label: string;
  value: number;
  tone: Tone;
  fromStep: number;
  /** For a value that came in over the line: how far to the side it slides in from, in pixels. */
  arrivesFrom?: number;
}

interface StepInfo {
  title: string;
  /** A sentence or two for the note under the picture. */
  note?: string;
  /** The calculation behind the step, when it has one. */
  working?: ReactNode;
}

function buildBoard(x: DiffieHellman): { known: Known[]; steps: StepInfo[] } {
  const A = x.publicA.result;
  const B = x.publicB.result;
  const K = x.keyAlice.result;

  const known: Known[] = [
    ...(['alice', 'public', 'bob'] as const).flatMap((party) => [
      { party, label: 'Prime p', value: x.p, tone: 'plain' as const, fromStep: 1 },
      { party, label: 'Generator g', value: x.g, tone: 'plain' as const, fromStep: 1 },
    ]),
    { party: 'alice', label: 'Private a', value: x.a, tone: 'key', fromStep: 2 },
    { party: 'bob', label: 'Private b', value: x.b, tone: 'key', fromStep: 3 },
    { party: 'alice', label: 'A = gᵃ mod p', value: A, tone: 'plain', fromStep: 4 },
    { party: 'public', label: 'A, sent by Alice', value: A, tone: 'plain', fromStep: 4 },
    { party: 'bob', label: 'A, received', value: A, tone: 'plain', fromStep: 4, arrivesFrom: -28 },
    { party: 'bob', label: 'B = gᵇ mod p', value: B, tone: 'plain', fromStep: 5 },
    { party: 'public', label: 'B, sent by Bob', value: B, tone: 'plain', fromStep: 5 },
    { party: 'alice', label: 'B, received', value: B, tone: 'plain', fromStep: 5, arrivesFrom: 28 },
    { party: 'alice', label: 'Key K = Bᵃ mod p', value: K, tone: 'cipher', fromStep: 6 },
    { party: 'bob', label: 'Key K = Aᵇ mod p', value: K, tone: 'cipher', fromStep: 7 },
  ];

  const steps: StepInfo[] = [
    {
      title: 'Agree on a prime p and a generator g, in the open',
      note: 'These two numbers are not secret. Alice and Bob can send them over the same channel Eve is listening to.',
    },
    {
      title: 'Alice picks a private number a',
      note: 'She never sends it to anyone, not even Bob.',
    },
    {
      title: 'Bob picks a private number b',
      note: 'He keeps it to himself in the same way.',
    },
    {
      title: 'Alice computes A and sends it to Bob',
      note: `She raises g to her private a and gets A = ${A}. A crosses the public line, so Eve sees it too, but a stays with Alice.`,
      working: (
        <div className="flex flex-col gap-4">
          <Maths>
            A = gᵃ mod p = {x.g}
            <sup>{x.a}</sup> mod {x.p} ={' '}
            <Chip tone="plain" large>
              {A}
            </Chip>
          </Maths>
          <PowWorking trace={x.publicA} />
        </div>
      ),
    },
    {
      title: 'Bob computes B and sends it to Alice',
      note: `He raises g to his private b and gets B = ${B}. Eve sees B on the line as well, but not b.`,
      working: (
        <div className="flex flex-col gap-4">
          <Maths>
            B = gᵇ mod p = {x.g}
            <sup>{x.b}</sup> mod {x.p} ={' '}
            <Chip tone="plain" large>
              {B}
            </Chip>
          </Maths>
          <PowWorking trace={x.publicB} />
        </div>
      ),
    },
    {
      title: "Alice combines Bob's B with her own private a",
      note: `She raises the B she received to her private a and gets K = ${K}.`,
      working: (
        <div className="flex flex-col gap-4">
          <Maths>
            K = Bᵃ mod p = {B}
            <sup>{x.a}</sup> mod {x.p} ={' '}
            <Chip tone="cipher" large>
              {K}
            </Chip>
          </Maths>
          <PowWorking trace={x.keyAlice} />
        </div>
      ),
    },
    {
      title: "Bob combines Alice's A with his own private b",
      note: `He raises the A he received to his private b and gets K = ${x.keyBob.result}, the same number as Alice.`,
      working: (
        <div className="flex flex-col gap-4">
          <Maths>
            K = Aᵇ mod p = {A}
            <sup>{x.b}</sup> mod {x.p} ={' '}
            <Chip tone="cipher" large>
              {x.keyBob.result}
            </Chip>
          </Maths>
          <PowWorking trace={x.keyBob} />
        </div>
      ),
    },
    {
      title: 'Both hold the same key, and Eve does not',
      note: 'Eve saw p, g, A and B. To get K she needs a or b, which were never sent. Recovering a from A = gᵃ mod p is the discrete logarithm problem.',
      working: (
        <Maths>
          Bᵃ = (gᵇ)ᵃ = gᵃᵇ = (gᵃ)ᵇ = Aᵇ &nbsp; (all mod p)
        </Maths>
      ),
    },
  ];

  return { known, steps };
}

export function DiffieHellmanLab() {
  const [p, setP] = useState('23');
  const [g, setG] = useState('7');
  const [a, setA] = useState('3');
  const [b, setB] = useState('6');
  const [tab, setTab] = useState<'steps' | 'attack'>('steps');

  const { exchange, error } = useMemo(() => {
    try {
      return { exchange: diffieHellman(Number(p), Number(g), Number(a), Number(b)), error: undefined };
    } catch (caught) {
      if (caught instanceof LabError) return { exchange: undefined, error: caught.message };
      throw caught;
    }
  }, [p, g, a, b]);

  const board = useMemo(() => (exchange ? buildBoard(exchange) : undefined), [exchange]);
  const player = usePlayer(board?.steps.length ?? 0, board);
  usePlayerKeys(player, tab === 'steps');

  // How many of the p − 1 possible values the generator can reach.
  const order = exchange ? orderOf(exchange.g, exchange.p) : 0;
  const current = board && player.step > 0 ? board.steps[player.step - 1] : undefined;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Public-key cryptography', 'Key exchange']}
        title="Diffie-Hellman key exchange"
        summary="Alice and Bob end up with the same secret key even though everything they send each other can be read by an eavesdropper. The key itself never travels over the channel."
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
        <Card title="Public numbers and private numbers">
          <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
            <NumberField label="Prime p" value={p} onChange={setP} tone="plain" />
            <NumberField label="Generator g" value={g} onChange={setG} tone="plain" />
            <NumberField label="Alice's private a" value={a} onChange={setA} />
            <NumberField label="Bob's private b" value={b} onChange={setB} />
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          {exchange && (
            <p className="mt-4 mb-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
              {order === exchange.p - 1
                ? `g = ${exchange.g} is a primitive root of ${exchange.p}: its powers reach all ${order} possible values.`
                : `g = ${exchange.g} reaches only ${order} of the ${exchange.p - 1} possible values, which shrinks Eve's search. A primitive root is a better choice.`}
            </p>
          )}
          <div className="mt-6 border-t border-line pt-5">
            <Label>Examples</Label>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <PresetButton
                  key={preset.label}
                  onClick={() => {
                    setP(preset.p);
                    setG(preset.g);
                    setA(preset.a);
                    setB(preset.b);
                  }}
                >
                  {preset.label}
                </PresetButton>
              ))}
            </div>
          </div>
        </Card>

        <CodeCard sources={labCode['diffie-hellman']} subtitle="The whole exchange is one function: fast modular powers." />

        {/* order-last puts this card at the bottom of the page, after the steps. */}
        <div className="order-last min-w-0">
          <HowItWorks
            steps={[
              'Raising g to a power mod p is fast. Going backwards, from the result to the power, is slow.',
              'Each side sends only its result, never its private number.',
              'Each side raises what it received to its own private number. Both arrive at g to the power a × b.',
              'The exchange does not prove who is on the other end. Without authentication, an attacker in the middle can run one exchange with each side.',
            ]}
          >
            <dl className="m-0 mb-5 shrink-0 space-y-2 rounded-xl border border-line bg-sunken p-4 font-mono text-base text-ink lg:mb-0 lg:w-96">
              <div className="flex gap-3">
                <dt className="w-16 shrink-0 font-sans text-sm leading-6 text-ink-2">Send</dt>
                <dd className="m-0">A = gᵃ mod p, B = gᵇ mod p</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-16 shrink-0 font-sans text-sm leading-6 text-ink-2">Key</dt>
                <dd className="m-0">K = Bᵃ mod p = Aᵇ mod p</dd>
              </div>
            </dl>
          </HowItWorks>
        </div>

        <div className="min-w-0">
          {!exchange || !board ? (
            <Card>
              <p className="m-0 text-base text-ink-2">Fix the values above to continue.</p>
            </Card>
          ) : tab === 'steps' ? (
            <Card
              title="Step by step"
              action={
                <Legend>
                  <LegendDot tone="plain">Public</LegendDot>
                  <LegendDot tone="key">Private</LegendDot>
                  <LegendDot tone="cipher">Shared key</LegendDot>
                  <Swatch className="border-2 border-compare">Made in this step</Swatch>
                </Legend>
              }
            >
              <div className="flex flex-col gap-5">
                <PlayerControls player={player} />

                <ExchangePicture
                  exchange={exchange}
                  known={board.known}
                  step={player.step}
                  finished={player.step === board.steps.length}
                />

                <StepNote>
                  {current ? (
                    <>
                      <span className="font-semibold">
                        Step {player.step}: {current.title}.
                      </span>
                      {current.note && ` ${current.note}`}
                    </>
                  ) : (
                    'Press play, or step forward, to watch each side build the key.'
                  )}
                </StepNote>

                {/* Last in the card: it comes and goes, and nothing below it has to move. */}
                {current?.working && (
                  <section className="min-w-0 border-t border-line pt-5">
                    <h3 className="m-0 mb-3 text-base font-semibold text-ink">The working for step {player.step}</h3>
                    {current.working}
                  </section>
                )}
              </div>
            </Card>
          ) : (
            <DiffieHellmanAttack exchange={exchange} />
          )}
        </div>
      </div>
    </>
  );
}

/** Alice on the left, Bob on the right, the public line between them and Eve listening underneath. */
function ExchangePicture({
  exchange,
  known,
  step,
  finished,
}: {
  exchange: DiffieHellman;
  known: Known[];
  step: number;
  /** Whether the last step has been reached: Eve is then shown to be stuck. */
  finished: boolean;
}) {
  const held = (side: Side) => known.filter((item) => item.party === side);
  return (
    <Stage>
      <div
        role="group"
        aria-label={`What Alice, Bob and Eve know after step ${step}`}
        className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1fr)]"
      >
        <Person name="Alice" hint="Keeps a to herself" items={held('alice')} step={step} />

        {/* On a medium screen Alice and Bob stack on the left and the line runs down the right. */}
        <div className="grid min-w-0 md:row-span-2 xl:row-span-1">
          {/* Everything on the line is public, so it is all blue. */}
          <PublicLine>
            <Lane label="p and g, agreed in the open" direction="both" sent={step >= 1} fresh={step === 1}>
              <Packet fresh={step === 1}>p = {exchange.p}</Packet>
              <Packet fresh={step === 1}>g = {exchange.g}</Packet>
            </Lane>
            <Lane label="A, from Alice to Bob" direction="right" sent={step >= 4} fresh={step === 4}>
              <Packet fresh={step === 4}>A = {exchange.publicA.result}</Packet>
            </Lane>
            <Lane label="B, from Bob to Alice" direction="left" sent={step >= 5} fresh={step === 5}>
              <Packet fresh={step === 5}>B = {exchange.publicB.result}</Packet>
            </Lane>
          </PublicLine>
        </div>

        <Person name="Bob" hint="Keeps b to himself" items={held('bob')} step={step} />

        <div className="grid min-w-0 md:col-span-2 xl:col-span-3">
          <Person
            name="Eve"
            hint="Reads everything on the public line"
            eavesdropper
            items={held('public')}
            step={step}
            columns="grid-cols-2 sm:grid-cols-3 xl:grid-cols-5"
          >
            {/* The one thing Eve wants and never gets. */}
            <li className="col-span-2 grid min-w-0 xl:col-span-1">
              <MissingValue label={finished ? 'Key K: needs a or b' : 'Key K'} finished={finished} />
            </li>
          </Person>
        </div>
      </div>
    </Stage>
  );
}

/** One person and the numbers they hold so far. */
function Person({
  name,
  hint,
  items,
  step,
  eavesdropper,
  columns = 'grid-cols-2',
  children,
}: {
  name: string;
  hint: string;
  items: Known[];
  step: number;
  eavesdropper?: boolean;
  /** How many values sit side by side, as grid classes written out in full. */
  columns?: string;
  /** Extra entries for the end of the list. */
  children?: ReactNode;
}) {
  return (
    <Party name={name} hint={hint} eavesdropper={eavesdropper}>
      <ul className={cx('m-0 grid list-none gap-3 p-0', columns)}>
        {items.map((item) => (
          // A grid, so the value fills the cell and the boxes of a row line up along the bottom.
          <li key={item.label} className="grid min-w-0">
            <HeldValue
              label={item.label}
              value={item.value}
              tone={item.tone}
              known={item.fromStep <= step}
              fresh={item.fromStep === step}
              fill
              enter={item.arrivesFrom === undefined ? undefined : { x: item.arrivesFrom }}
            />
          </li>
        ))}
        {children}
      </ul>
    </Party>
  );
}

const SHOWN_TRIES = 40;

function DiffieHellmanAttack({ exchange }: { exchange: DiffieHellman }) {
  const { p, g } = exchange;
  const A = exchange.publicA.result;
  const B = exchange.publicB.result;
  const found = discreteLogByTrial(g, A, p)!;
  const hidden = found.tried.length - SHOWN_TRIES;
  const shown = hidden > 0 ? found.tried.slice(-SHOWN_TRIES) : found.tried;
  const key = powTrace(B, found.x, p);

  return (
    <Card
      title="Eve's attack: find the private number by trial"
      action={
        <Legend>
          <Swatch className="bg-done">Gives A</Swatch>
          <Swatch className="border border-line-strong bg-raised">Does not give A</Swatch>
        </Legend>
      }
    >
      <div className="flex flex-col gap-5">
        <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
          Eve recorded p = {p}, g = {g}, A = {A} and B = {B}. She needs an exponent x with {g}
          <sup>x</sup> mod {p} = {A}. With a prime this small she tries x = 1, 2, 3 ... until one fits.
        </p>

        <CounterRow>
          <Counter label="Prime p" value={p} />
          <Counter label="Generator g" value={g} />
          <Counter label="A, from Alice" value={A} />
          <Counter label="B, from Bob" value={B} />
          <Counter label="Exponents tried" value={found.tried.length.toLocaleString()} />
        </CounterRow>

        <section className="min-w-0">
          <h3 className="m-0 mb-3 text-base font-semibold text-ink">
            1. Try every exponent ({found.tried.length.toLocaleString()} {found.tried.length === 1 ? 'try' : 'tries'})
          </h3>
          <Stage>
            <ol className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0 font-mono text-base">
              {hidden > 0 && (
                <li className="pr-1 font-sans text-sm text-ink-2">{hidden.toLocaleString()} earlier tries, then</li>
              )}
              {shown.map((entry) => (
                <li
                  key={entry.x}
                  className={cx(
                    'flex h-10 items-center rounded-md border px-2.5 whitespace-nowrap tabular-nums',
                    entry.x === found.x
                      ? 'border-done bg-done font-semibold text-on-signal'
                      : 'border-line-strong bg-raised text-ink-2',
                  )}
                >
                  {/* One span, so the exponent stays raised beside its base. */}
                  <span>
                    {g}
                    <sup>{entry.x}</sup> = {entry.value}
                  </span>
                </li>
              ))}
            </ol>
          </Stage>
        </section>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="2. An exponent that works is found">
            <Maths>
              x ={' '}
              <Chip tone="key" large>
                {found.x}
              </Chip>
            </Maths>
            {found.x !== exchange.a && (
              <p className="mt-2 mb-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
                Alice actually chose {exchange.a}, but {found.x} gives the same A, so it produces the same key.
              </p>
            )}
          </Panel>
          <Panel title="3. Compute the shared key, exactly as Alice would">
            <Maths>
              K = B<sup>x</sup> mod p = {B}
              <sup>{found.x}</sup> mod {p} ={' '}
              <Chip tone="cipher" large>
                {key.result}
              </Chip>
            </Maths>
          </Panel>
        </div>

        <p className="m-0 max-w-[72ch] rounded-lg border border-line bg-sunken px-4 py-3 text-base leading-relaxed text-ink-2">
          Real exchanges use a prime of 2048 bits or more, or elliptic curves. Trying exponents one by one is then out
          of the question, and no efficient method for the discrete logarithm is known for well-chosen parameters.
        </p>
      </div>
    </Card>
  );
}
