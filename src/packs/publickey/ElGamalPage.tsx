// The ElGamal page: Bob's key pair, Alice's encryption with a random k and
// Bob's decryption on one board, then two cards about the random number: why
// it makes every ciphertext different, and what happens when it is reused.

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
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { isPrime, modPow, orderOf } from '../../labs/numberTheory';
import { Stage } from '../../structures/parts';
import { MAX_PRIME, decrypt, encrypt, reuseAttack, runElGamal, type ElGamalStep, type Phase, type ValueName } from './elgamal';
import { elgamalCode, elgamalPseudocode } from './elgamalCode';
import { EuclidRows, Examples, IntField, Lane, NumBox, PowLadder } from './shared';
import { elgamalTrace } from './trace';
import { attempt, randomBetween, readInt, seededRandom } from './util';

const PRESETS = [
  { label: 'Tiny: p = 23', p: '23', g: '5', x: '6', m: '10', k: '3' },
  { label: 'Medium: p = 467', p: '467', g: '2', x: '127', m: '331', k: '213' },
  { label: 'Textbook: p = 2579', p: '2579', g: '2', x: '765', m: '1299', k: '853' },
  { label: 'Weak generator: g = 4', p: '467', g: '4', x: '127', m: '331', k: '213' },
];

const phaseName: Record<Phase, string> = {
  keys: 'Bob makes his keys',
  encrypt: 'Alice encrypts',
  decrypt: 'Bob decrypts',
};

const NO_STEPS: ElGamalStep[] = [];

export function ElGamalPage() {
  const [p, setP] = useState('467');
  const [g, setG] = useState('2');
  const [x, setX] = useState('127');
  const [m, setM] = useState('331');
  const [k, setK] = useState('213');

  const { result: trace, error } = useMemo(
    () => attempt(() => runElGamal(readInt(p), readInt(g), readInt(x), readInt(m), readInt(k))),
    [p, g, x, m, k],
  );
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as text, for the list under the explanation.
  const log = useMemo(() => (trace ? elgamalTrace(trace) : undefined), [trace]);

  // How many different values g^x can take. A good generator reaches all p − 1 of them.
  const order = useMemo(() => {
    const [P, G] = [readInt(p), readInt(g)];
    return isPrime(P) && P <= MAX_PRIME && G >= 2 && G <= P - 2 ? orderOf(G, P) : undefined;
  }, [p, g]);

  const newRandom = () => {
    const P = readInt(p);
    if (Number.isInteger(P) && P > 3) setK(String(1 + Math.floor(Math.random() * (P - 2))));
  };

  const known = (name: ValueName) => current?.known.includes(name) ?? false;
  const show = (name: ValueName, value: number) => (known(name) ? value : undefined);
  const focus = (name: ValueName) => current?.focus === name;
  // The ladder stays on screen between powers, so the page does not jump about.
  const ladder = current?.pow ?? [...steps.slice(0, player.step)].reverse().find((step) => step.pow)?.pow;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Public-key cryptography']}
        title="ElGamal encryption"
        summary="Anyone can lock a message with Bob's public key, and only Bob's private key opens it. Each message is mixed with a fresh random number, so sending the same message twice gives two different ciphertexts."
        stats={[
          { label: 'Published', value: '1985' },
          { label: 'Rests on', value: 'Discrete logarithm' },
          { label: 'Ciphertext', value: '2 numbers' },
          { label: 'Random k', value: 'New every time' },
        ]}
        simplified="The prime is at most 99 991, so anyone can find Bob's private key by trying every exponent: these numbers are not secure. Real ElGamal uses a prime of 2048 bits or more, or an elliptic curve, with k drawn from a secure random source."
      />

      <Card title="Numbers" subtitle="p and g are public. x belongs to Bob. m and k belong to Alice.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <IntField label="Prime p" value={p} onChange={setP} help={`A prime up to ${MAX_PRIME}.`} />
          <IntField
            label="Generator g"
            value={g}
            onChange={setG}
            help={order === undefined ? undefined : `Its powers take ${order} of the ${readInt(p) - 1} possible values.`}
          />
          <IntField label="Bob's private key x" value={x} onChange={setX} tone="key" />
          <IntField label="Message m" value={m} onChange={setM} tone="plain" help="A number below p." />
          <div className="flex flex-wrap items-end gap-3">
            <IntField label="Alice's random k" value={k} onChange={setK} />
            <div className="mb-px">
              <Button onClick={newRandom}>Pick a new k</Button>
            </div>
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setP(preset.p);
                setG(preset.g);
                setX(preset.x);
                setM(preset.m);
                setK(preset.k);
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
            <Swatch className="bg-key">Keys and shared secret</Swatch>
            <Swatch className="bg-violet">Random k</Swatch>
            <Swatch className="bg-cipher">Ciphertext</Swatch>
            <Swatch className="bg-compare">Being worked out</Swatch>
            <Swatch className="bg-done">Finished power</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="ElGamal encryption, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={elgamalCode} pseudocode={elgamalPseudocode} line={current?.line ?? -1} />}>
              <Stage>
                <div className="grid gap-3 lg:grid-cols-3">
                  <Lane title="Alice" hint="Sends the message.">
                    <NumBox label="m" value={trace.m} tone="plain" tag="secret" />
                    <NumBox label="k" value={show('k', trace.k)} tone="violet" current={focus('k')} tag="used once" />
                    <NumBox label="s = hᵏ" value={show('sAlice', trace.s)} tone="key" current={focus('sAlice')} />
                  </Lane>
                  <Lane title="In the open" hint="Eve sees all of this.">
                    <NumBox label="p" value={trace.p} />
                    <NumBox label="g" value={trace.g} />
                    <NumBox label="h = gˣ" value={show('h', trace.h)} tone="key" current={focus('h')} tag="public key" />
                    <NumBox label="c1 = gᵏ" value={show('c1', trace.c1)} tone="cipher" current={focus('c1')} />
                    <NumBox label="c2 = m × s" value={show('c2', trace.c2)} tone="cipher" current={focus('c2')} />
                  </Lane>
                  <Lane title="Bob" hint="Owns the key pair.">
                    <NumBox label="x" value={trace.x} tone="key" tag="private key" />
                    <NumBox label="s = c1ˣ" value={show('sBob', trace.s)} tone="key" current={focus('sBob')} />
                    <NumBox label="s⁻¹" value={show('sInverse', trace.sInverse)} current={focus('sInverse')} />
                    <NumBox label="m" value={show('recovered', trace.recovered)} tone="plain" current={focus('recovered')} />
                  </Lane>
                </div>
              </Stage>
              <StepNote>
                {current
                  ? current.note
                  : `Bob will publish a key, Alice will use it to encrypt m = ${trace.m}, and Bob will decrypt. Press play, or step forward, to follow every multiplication.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Stage" value={<span className="font-sans text-lg">{current ? phaseName[current.phase] : 'Not started'}</span>} />
                <Counter label="Ciphertext" value={known('c2') ? `(${trace.c1}, ${trace.c2})` : '(?, ?)'} />
                <Counter label="Bob reads" value={known('recovered') ? trace.recovered : '?'} />
              </CounterRow>
              {ladder ? (
                <PowLadder name={ladder.name} trace={ladder.trace} rows={ladder.rows} />
              ) : (
                <PowLadder name={steps[0].pow!.name} trace={steps[0].pow!.trace} rows={0} />
              )}
              {current?.inverse && (
                <EuclidRows trace={current.inverse.trace} rows={current.inverse.rows} title={`Inverse of ${trace.s} modulo ${trace.p}`} />
              )}
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the numbers above to see the steps.</p>
        )}
      </Card>

      {trace && <ManyCiphertexts p={trace.p} g={trace.g} x={trace.x} h={trace.h} m={trace.m} />}
      {trace && <ReuseCard p={trace.p} g={trace.g} x={trace.x} m1={trace.m} k={trace.k} />}

      <HowItWorks
        steps={[
          'Everyone agrees on a prime p and a generator g. All the arithmetic is done modulo p, which means only the remainder after dividing by p is kept.',
          'Bob picks a private key x and publishes h = g^x mod p. Going from x to h is quick. Going back from h to x is the discrete logarithm problem, and for large p nobody knows a fast way.',
          'To encrypt, Alice picks a random k and computes two things: c1 = g^k mod p, and the shared secret s = h^k mod p. She sends c1 and c2 = m × s mod p.',
          'Bob raises c1 to his private key. Because (g^k)^x = (g^x)^k, he gets the same s. He divides c2 by s and the message is back.',
          'The random k is what makes two encryptions of the same message look unrelated. It must be new for every message: use it twice and s is the same twice, and it cancels out.',
          'Real systems use a prime of 2048 bits or more, or the same idea on an elliptic curve, where the keys can be much shorter.',
        ]}
      />
    </>
  );
}

/** The same message encrypted with eight different random numbers. */
function ManyCiphertexts({ p, g, x, h, m }: { p: number; g: number; x: number; h: number; m: number }) {
  const [seed, setSeed] = useState(1);
  const rows = useMemo(() => {
    const random = seededRandom(seed * 7919 + p);
    return Array.from({ length: 8 }, (_, index) => {
      const k = randomBetween(random, 1, p - 2);
      const c = encrypt(p, g, h, m, k);
      return { index, k, ...c, back: decrypt(p, x, c.c1, c.c2) };
    });
  }, [seed, p, g, x, h, m]);
  const different = new Set(rows.map((row) => `${row.c1},${row.c2}`)).size;

  return (
    <Card
      title="One message, many ciphertexts"
      subtitle={`The message m = ${m} encrypted eight times, each with its own k.`}
      action={
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Legend>
            <Swatch className="bg-violet">Random k</Swatch>
            <Swatch className="bg-cipher">Ciphertext</Swatch>
            <Swatch className="bg-plain">Message</Swatch>
          </Legend>
          <Button onClick={() => setSeed((old) => old + 1)}>Draw eight new values of k</Button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {rows.map((row) => (
          <div key={row.index} className="stage-grid flex flex-wrap items-start gap-3 rounded-xl border border-line px-4 py-3">
            <NumBox label="k" value={row.k} tone="violet" />
            <NumBox label="c1" value={row.c1} tone="cipher" />
            <NumBox label="c2" value={row.c2} tone="cipher" />
            <NumBox label="Bob reads" value={row.back} tone="plain" />
          </div>
        ))}
      </div>
      <p className="m-0 mt-4 max-w-[72ch] text-base leading-relaxed text-ink-2">
        {different} different ciphertexts, and Bob reads {m} from every one of them. Eve cannot tell whether two ciphertexts hide
        the same message, and she cannot test a guess by encrypting it herself, because she would have to guess k as well. Plain
        RSA without padding has neither property: the same message always gives the same ciphertext.
      </p>
    </Card>
  );
}

/** Two messages, and Eve's division. With one k for both it gives the second message; with two it gives nonsense. */
function ReuseCard({ p, g, x, m1, k }: { p: number; g: number; x: number; m1: number; k: number }) {
  const [second, setSecond] = useState('42');
  const [mode, setMode] = useState<'reuse' | 'fresh'>('reuse');
  // A second random number that is certain to differ from the first.
  const otherK = (k % (p - 2)) + 1;
  const { result: attack, error } = useMemo(
    () => attempt(() => reuseAttack(p, g, x, m1, readInt(second), k, mode === 'reuse' ? k : otherK)),
    [p, g, x, m1, second, k, mode, otherK],
  );
  const s = modPow(modPow(g, x, p), k, p);

  return (
    <Card
      title="Why reusing k is fatal"
      subtitle="Eve knows the first message and reads both ciphertexts. Can she read the second message?"
      action={
        <Legend>
          <Swatch className="bg-plain">Message</Swatch>
          <Swatch className="bg-violet">Random k</Swatch>
          <Swatch className="bg-cipher">Ciphertext</Swatch>
          <Swatch className="bg-danger">Repeated c1, and what Eve learns</Swatch>
        </Legend>
      }
    >
      <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
        <IntField label="Second message" value={second} onChange={setSecond} tone="plain" help="Eve does not know this one." />
        <div>
          <span className="mb-1.5 block text-sm font-medium text-ink">k for the second message</span>
          <Segmented
            label="How Alice picks k for the second message"
            current={mode}
            onChange={setMode}
            options={[
              { id: 'reuse', label: 'Same k again' },
              { id: 'fresh', label: 'A new k' },
            ]}
          />
        </div>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {attack && (
        <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Stage>
            <div className="flex flex-col gap-3">
              <Lane title="Message 1" hint="Eve knows it already: a greeting, say, or a file header.">
                <NumBox label="m1" value={m1} tone="plain" tag="known to Eve" />
                <NumBox label="k" value={k} tone="violet" />
                <NumBox label="c1" value={attack.first.c1} tone={attack.sameC1 ? 'danger' : 'cipher'} />
                <NumBox label="c2" value={attack.first.c2} tone="cipher" />
              </Lane>
              <Lane title="Message 2" hint="The one Eve wants.">
                <NumBox label="m2" value={readInt(second)} tone="plain" tag="secret" />
                <NumBox label="k" value={mode === 'reuse' ? k : otherK} tone="violet" tag={mode === 'reuse' ? 'reused' : 'new'} />
                <NumBox
                  label="c1"
                  value={attack.second.c1}
                  tone={attack.sameC1 ? 'danger' : 'cipher'}
                  tag={attack.sameC1 ? 'same as before' : undefined}
                />
                <NumBox label="c2" value={attack.second.c2} tone="cipher" />
              </Lane>
            </div>
          </Stage>
          <div className="flex min-w-0 flex-col gap-3">
            <div className="rounded-lg border border-line bg-sunken px-4 py-3">
              <h3 className="m-0 mb-3 text-sm font-semibold text-ink-2">Eve's calculation</h3>
              <div className="flex flex-wrap items-start gap-3">
                <NumBox label="1 / first c2" value={attack.c2Inverse} />
                <NumBox label="second c2 ÷ first c2 × m1" value={attack.guess} tone={attack.correct ? 'danger' : 'idle'} tag="Eve's guess" />
                <NumBox label="real m2" value={readInt(second)} tone="plain" />
              </div>
            </div>
            <StepNote error={attack.correct}>
              {attack.correct
                ? `The two c1 values match, so Eve knows k was reused and both messages were multiplied by the same s = ${s}. Dividing one c2 by the other removes s and leaves m2 ÷ m1. She multiplies by the m1 she knows and reads m2 = ${attack.guess}, without ever learning Bob's key.`
                : `With a new k the second message is multiplied by a different secret. The two c1 values differ, the division no longer cancels anything, and Eve's answer ${attack.guess} is just noise. Switch back to "Same k again" to watch the attack succeed.`}
            </StepNote>
          </div>
        </div>
      )}
    </Card>
  );
}
