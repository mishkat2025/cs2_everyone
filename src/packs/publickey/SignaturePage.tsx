// The digital signatures page: Alice signs a message with RSA, it travels to
// Bob and may be changed on the way, and Bob checks it. Then what a signature
// does and does not prove, and why the message is hashed before signing.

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
  Label,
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
import { Stage, Tag } from '../../structures/parts';
import { Examples, IntField, Lane, NumBox, PowLadder } from './shared';
import {
  FOLD_CHUNK,
  MAX_MESSAGE,
  digestOf,
  forgeWithoutHash,
  runSignature,
  tamperMessage,
  tamperSignature,
  type Digest,
  type SigStep,
  type SigValue,
  type Verdict,
} from './signature';
import { signatureCode, signaturePseudocode } from './signatureCode';
import { signatureTrace } from './trace';
import { attempt, readInt } from './util';

const DEFAULT_MESSAGE = 'Pay Bob 10 pounds';

const PRESETS: {
  label: string;
  p: string;
  q: string;
  e: string;
  message: string;
  received: string | null;
  tweakSignature: boolean;
}[] = [
  { label: 'Delivered unchanged', p: '61', q: '53', e: '17', message: DEFAULT_MESSAGE, received: null, tweakSignature: false },
  { label: 'Eve changes 10 to 90', p: '61', q: '53', e: '17', message: DEFAULT_MESSAGE, received: 'Pay Bob 90 pounds', tweakSignature: false },
  { label: 'Eve changes one digit of s', p: '61', q: '53', e: '17', message: DEFAULT_MESSAGE, received: null, tweakSignature: true },
  { label: 'Bigger key: e = 65537', p: '983', q: '997', e: '65537', message: DEFAULT_MESSAGE, received: null, tweakSignature: false },
  {
    label: 'Toy key collision: 10 becomes 2731',
    p: '61',
    q: '53',
    e: '17',
    message: DEFAULT_MESSAGE,
    received: 'Pay Bob 2731 pounds',
    tweakSignature: false,
  },
];

const phaseName: Record<SigStep['phase'], string> = {
  keys: 'Alice makes her keys',
  sign: 'Alice signs',
  verify: 'Bob checks',
};

const verdictWord: Record<Verdict, string> = {
  valid: 'Valid',
  changed: 'Rejected',
  forged: 'Rejected',
  collision: 'Valid',
  resigned: 'Valid',
};

const NO_STEPS: SigStep[] = [];

export function SignaturePage() {
  const [p, setP] = useState('61');
  const [q, setQ] = useState('53');
  const [e, setE] = useState('17');
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  // What reaches Bob. null means "the same as what Alice sent".
  const [received, setReceived] = useState<string | null>(null);
  const [typedSignature, setTypedSignature] = useState<string | null>(null);
  const [tweakSignature, setTweakSignature] = useState(false);

  // Alice's side alone, to know the signature she sends.
  const { result: base } = useMemo(() => attempt(() => runSignature(readInt(p), readInt(q), readInt(e), message)), [p, q, e, message]);
  const deliveredSignature =
    typedSignature !== null ? readInt(typedSignature) : base ? (tweakSignature ? tamperSignature(base.s, base.n) : base.s) : NaN;

  const { result: trace, error } = useMemo(
    () =>
      attempt(() =>
        // The key and message are checked before the signature, so a bad key is reported first.
        runSignature(readInt(p), readInt(q), readInt(e), message, { message: received ?? message, signature: deliveredSignature }),
      ),
    [p, q, e, message, received, deliveredSignature],
  );

  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as text, for the list under the explanation.
  const log = useMemo(() => (trace ? signatureTrace(trace) : undefined), [trace]);
  const known = (name: SigValue) => current?.known.includes(name) ?? false;
  const focus = (name: SigValue) => current?.focus === name;
  const ladder = current?.pow ?? [...steps.slice(0, player.step)].reverse().find((step) => step.pow)?.pow;
  const firstPow = steps.find((step) => step.pow)?.pow;

  const deliverUnchanged = () => {
    setReceived(null);
    setTypedSignature(null);
    setTweakSignature(false);
  };

  const messageChanged = trace ? trace.receivedMessage !== trace.message : false;
  const signatureChanged = trace ? trace.receivedSignature !== trace.s : false;

  /** The running remainder while a digest is being folded, and h once it is done. */
  const foldValue = (side: 'sent' | 'received', digest: Digest, done: SigValue) => {
    if (known(done)) return digest.reduced;
    if (current?.fold?.side === side) return digest.folds[current.fold.bytes - 1];
    return undefined;
  };

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Public-key cryptography']}
        title="Digital signatures"
        summary="A signature is a number only the holder of a private key can make, and anyone can check with the public key. It proves the message has not changed since it was signed, and that whoever signed it had the key."
        stats={[
          { label: 'Invented', value: '1977 (RSA)' },
          { label: 'Signs', value: 'SHA-256 digest' },
          { label: 'Checked with', value: 'Public key' },
          { label: 'Real n', value: '2048+ bits' },
        ]}
        simplified="The primes are tiny, so anyone can factor n, find d and sign as Alice: these keys are not secure. The SHA-256 digest is only reduced modulo n instead of padded with a standard scheme such as RSA-PSS, so two different messages can end up with the same number h."
      />

      <Card title="Key and message" subtitle="Alice signs with her private key. Bob checks with her public key n and e.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <IntField label="Prime p" value={p} onChange={setP} />
          <IntField label="Prime q" value={q} onChange={setQ} />
          <IntField label="Public exponent e" value={e} onChange={setE} tone="key" />
          <TextField
            label="Alice's message"
            value={message}
            onChange={setMessage}
            tone="plain"
            maxLength={MAX_MESSAGE}
            className="min-w-60 flex-1 basis-72"
          />
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <Label>On the way to Bob</Label>
          <p className="m-0 mb-3 max-w-[72ch] text-sm text-muted">
            Anything sent over a network can be changed by whoever carries it. Change the message or the signature here and watch Bob's check.
          </p>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
            <TextField
              label="Message that arrives"
              value={received ?? message}
              onChange={setReceived}
              tone="plain"
              maxLength={MAX_MESSAGE}
              className="min-w-60 flex-1 basis-72"
            />
            <IntField
              label="Signature that arrives"
              value={typedSignature ?? (Number.isNaN(deliveredSignature) ? '' : String(deliveredSignature))}
              onChange={setTypedSignature}
            />
            <div className="mb-px flex flex-wrap gap-2">
              <Button onClick={() => setReceived(tamperMessage(received ?? message))}>Change one character</Button>
              <Button
                onClick={() => {
                  if (!base) return;
                  setTypedSignature(String(tamperSignature(Number.isNaN(deliveredSignature) ? base.s : deliveredSignature, base.n)));
                }}
                disabled={!base}
              >
                Change one digit of the signature
              </Button>
              <Button onClick={deliverUnchanged}>Deliver unchanged</Button>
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
                setQ(preset.q);
                setE(preset.e);
                setMessage(preset.message);
                setReceived(preset.received);
                setTypedSignature(null);
                setTweakSignature(preset.tweakSignature);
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
            <Swatch className="bg-cipher">Digest and signature</Swatch>
            <Swatch className="bg-key">Keys</Swatch>
            <Swatch className="bg-compare">Being worked out</Swatch>
            <Swatch className="bg-danger">Changed, rejected or fooled</Swatch>
            <Swatch className="bg-done">Valid signature</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Digital signatures, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={signatureCode} pseudocode={signaturePseudocode} line={current?.line ?? -1} />}>
              <Stage>
                <div className="flex flex-col gap-3">
                  <Lane title="Alice signs" hint="Only she holds the private key d.">
                    <MessageBox label="message" text={trace.message} />
                    <DigestBlock
                      label="SHA-256(message)"
                      digest={trace.digest}
                      known={known('digest')}
                      fold={current?.fold?.side === 'sent' ? current.fold.bytes : undefined}
                    />
                    <NumBox
                      label={known('h') ? 'h = digest mod n' : 'r so far'}
                      value={foldValue('sent', trace.digest, 'h')}
                      tone="cipher"
                      current={focus('h')}
                    />
                    <NumBox label="n" value={known('n') ? trace.n : undefined} current={focus('n')} tag="public" />
                    <NumBox label="d" value={known('d') ? trace.d : undefined} tone="key" current={focus('d')} tag="private" />
                    <NumBox label="s = hᵈ mod n" value={known('s') ? trace.s : undefined} tone="cipher" current={focus('s')} />
                  </Lane>
                  <Lane title="On the way" hint="Anyone can read it, and whoever carries it could change it.">
                    <MessageBox
                      label="message"
                      text={trace.receivedMessage}
                      original={trace.message}
                      known={known('sent')}
                      tag={known('sent') && messageChanged ? 'changed' : undefined}
                    />
                    <NumBox
                      label="signature"
                      value={known('sent') ? trace.receivedSignature : undefined}
                      tone={signatureChanged ? 'danger' : 'cipher'}
                      current={focus('sent') && !signatureChanged}
                      tag={known('sent') && signatureChanged ? 'changed' : undefined}
                    />
                  </Lane>
                  <Lane title="Bob checks" hint="He only needs Alice's public key n and e.">
                    <DigestBlock
                      label="SHA-256(message that arrived)"
                      digest={trace.digest2}
                      known={known('digest2')}
                      fold={current?.fold?.side === 'received' ? current.fold.bytes : undefined}
                      compare={trace.digest.bytes}
                    />
                    <NumBox
                      label={known('h2') ? "h′ = digest mod n" : 'r so far'}
                      value={foldValue('received', trace.digest2, 'h2')}
                      tone="cipher"
                      current={focus('h2')}
                    />
                    <NumBox label="e" value={trace.e} tone="key" tag="public" />
                    <NumBox label="v = s′ᵉ mod n" value={known('v') ? trace.v : undefined} tone="cipher" current={focus('v')} />
                    {/* Green only for an honest pass. Accepting a changed message is a failure, so it is red. */}
                    <NumBox
                      label={known('verdict') ? (trace.v === trace.h2 ? 'v = h′' : 'v ≠ h′') : 'verdict'}
                      value={known('verdict') ? verdictWord[trace.verdict] : undefined}
                      tone={trace.verdict === 'valid' ? 'done' : 'danger'}
                      tag={known('verdict') && (trace.verdict === 'collision' || trace.verdict === 'resigned') ? 'fooled' : undefined}
                    />
                  </Lane>
                </div>
              </Stage>
              <StepNote error={known('verdict') && trace.verdict !== 'valid'}>
                {current
                  ? current.note
                  : `Alice will sign "${trace.message}" and send it to Bob${messageChanged || signatureChanged ? ', and something will be changed on the way' : ''}. Press play, or step forward, to follow the hash, the signature and the check.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Stage" value={<span className="font-sans text-lg">{current ? phaseName[current.phase] : 'Not started'}</span>} />
                <Counter label="Digest bytes changed" value={known('digest2') ? `${trace.changedBytes} of 32` : '?'} />
                <Counter label="Bob's verdict" value={<span className="font-sans text-lg">{known('verdict') ? verdictWord[trace.verdict] : '?'}</span>} />
              </CounterRow>
              {ladder ? (
                <PowLadder name={ladder.name} trace={ladder.trace} rows={ladder.rows} />
              ) : (
                firstPow && <PowLadder name={firstPow.name} trace={firstPow.trace} rows={0} />
              )}
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the numbers above to see the steps.</p>
        )}
      </Card>

      <ProvesCard />
      {base && <HashFirstCard n={base.n} e={base.e} />}

      <HowItWorks
        steps={[
          'Alice makes an RSA key pair: n and e, which she gives to everyone, and d, which only she knows. Raising a number to d and then to e, modulo n, gives the number back.',
          'To sign, she hashes the message with SHA-256. The digest is a fingerprint of fixed size: change one character and about half of its bits change.',
          'She shrinks the digest below n, here by taking its remainder, and raises it to d. The result s is the signature, sent along with the message.',
          'Bob hashes the message he received in the same way, raises s to e, and compares the two numbers. If they match, the message is exactly what Alice signed.',
          'A changed message gives a different digest, and a changed signature gives a different v, so either change is caught. Making a signature that fits a new message needs d.',
          'Real systems use an n of 2048 bits or more, or an elliptic curve (ECDSA, Ed25519), and pad the digest to the full size of n with a standard scheme such as RSA-PSS, which also mixes in a random salt, instead of only reducing it.',
        ]}
      />
    </>
  );
}

/* ---------- pieces of the picture ---------- */

const byteCell =
  'flex h-7 w-8 items-center justify-center rounded-md border font-mono text-sm font-semibold transition-colors duration-200';

/**
 * The 32 bytes of a digest, 8 to a row. While it is being folded the bytes
 * going in now are yellow. Bytes that differ from `compare` are red.
 */
function DigestBlock({
  label,
  digest,
  known,
  fold,
  compare,
}: {
  label: string;
  digest: Digest;
  known: boolean;
  /** How many bytes have been folded in once this step is done. */
  fold?: number;
  compare?: Uint8Array;
}) {
  const differing = compare ? digest.bytes.reduce((count, byte, i) => count + (byte === compare[i] ? 0 : 1), 0) : 0;
  return (
    <div className="min-w-0">
      <div className="mb-1 flex min-h-5 items-center font-mono text-sm text-ink-2">{label}</div>
      <div className="scroll-thin max-w-full overflow-x-auto">
        <div className="grid w-max grid-cols-8 gap-1">
          {[...digest.bytes].map((byte, i) => {
            const current = fold !== undefined && i >= fold - FOLD_CHUNK && i < fold;
            const changed = compare !== undefined && compare[i] !== byte;
            return (
              <span
                key={i}
                className={cx(
                  byteCell,
                  !known
                    ? 'border-dashed border-line-strong'
                    : current
                      ? 'border-compare bg-compare text-on-signal'
                      : changed
                        ? 'border-danger bg-danger-soft text-ink'
                        : 'border-cipher bg-cipher-soft text-ink',
                )}
              >
                {known ? byte.toString(16).padStart(2, '0') : ''}
              </span>
            );
          })}
        </div>
      </div>
      {compare && known && (
        <div className="mt-1 text-sm text-muted">
          {differing === 0 ? 'Same as Alice’s digest' : `${differing} of 32 bytes differ from Alice’s`}
        </div>
      )}
    </div>
  );
}

/** A message in a box. Characters that differ from `original` are marked. */
function MessageBox({
  label,
  text,
  original,
  known = true,
  tag,
}: {
  label: string;
  text: string;
  original?: string;
  known?: boolean;
  tag?: string;
}) {
  const chars = Array.from(text);
  const before = original === undefined ? undefined : Array.from(original);
  const changed = before !== undefined && text !== original;
  return (
    <div className="min-w-0 max-w-full">
      <div className="mb-1 flex min-h-5 items-center gap-1.5">
        <span className="font-mono text-sm text-ink-2">{label}</span>
        {tag && <Tag>{tag}</Tag>}
      </div>
      <div
        className={cx(
          'scroll-thin flex h-11 max-w-full items-center overflow-x-auto rounded-lg border px-3 font-mono text-base font-semibold whitespace-pre transition-colors duration-200',
          !known ? 'border-dashed border-line-strong text-muted' : changed ? 'border-danger bg-danger-soft text-ink' : 'border-plain bg-plain-soft text-ink',
        )}
      >
        {known
          ? chars.map((c, i) => (
              <span key={i} className={before !== undefined && before[i] !== c ? 'rounded-sm bg-danger text-on-signal' : undefined}>
                {c}
              </span>
            ))
          : '?'}
      </div>
    </div>
  );
}

/* ---------- what it proves ---------- */

function ProvesCard() {
  return (
    <Card title="What a signature proves, and what it does not">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="It proves">
          <ul className="m-0 max-w-[72ch] list-disc space-y-2 pl-5 text-base leading-relaxed text-ink-2">
            <li>The message is exactly what was signed. Change one character and the digest changes, so the check fails.</li>
            <li>Whoever signed it held the private key d. Without d, nobody can make a number whose e-th power lands on the digest.</li>
            <li>The signer cannot later deny it, unless they claim the key was stolen. Bob can show the message and signature to anyone.</li>
          </ul>
        </Panel>
        <Panel title="It does not prove">
          <ul className="m-0 max-w-[72ch] list-disc space-y-2 pl-5 text-base leading-relaxed text-ink-2">
            <li>
              Who owns the key. Anyone can make a key pair and call it Alice's. A certificate, signed by someone Bob already trusts, ties the key
              to her name.
            </li>
            <li>
              When it was signed, or that Bob is seeing it for the first time. Eve can send an old signed message again (a replay). Putting a date
              or a counter inside the signed message stops that.
            </li>
            <li>That the message is true, or secret. A signature hides nothing: anyone can read the message. For secrecy, encrypt it as well.</li>
          </ul>
        </Panel>
      </div>
    </Card>
  );
}

/* ---------- why hash first ---------- */

const EVE_MESSAGE = (m: number) => `Pay Eve ${m} pounds`;

/**
 * Eve makes up a signature and computes, with the public key, the number it
 * signs. Without a hash that is a valid signed message. With a hash, Bob
 * checks the digest of a real message, and Eve's number does not match it.
 */
function HashFirstCard({ n, e }: { n: number; e: number }) {
  const [sText, setSText] = useState('1000');
  const [hashed, setHashed] = useState<'raw' | 'hashed'>('raw');
  const { result: forgery, error } = useMemo(() => attempt(() => forgeWithoutHash(readInt(sText), e, n)), [sText, e, n]);
  const eveMessage = forgery ? EVE_MESSAGE(forgery.m) : '';
  const eveDigest = forgery ? digestOf(eveMessage, n).reduced : 0;
  const accepted = forgery ? (hashed === 'raw' ? true : eveDigest === forgery.m) : false;

  return (
    <Card
      title="Why the message is hashed first"
      subtitle="Eve has only the public key. Can she make a signed message out of nothing?"
      action={
        <Legend>
          <Swatch className="bg-danger">Eve's forgery</Swatch>
          <Swatch className="bg-plain">Message</Swatch>
          <Swatch className="bg-cipher">Numbers Bob compares</Swatch>
          <Swatch className="bg-done">Forgery rejected</Swatch>
        </Legend>
      }
    >
      <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
        <IntField label="Eve's made-up signature s" value={sText} onChange={setSText} help={`Any number from 2 to ${n - 1}.`} />
        <div>
          <span className="mb-1.5 block text-sm font-medium text-ink">What gets signed</span>
          <Segmented
            label="What gets signed"
            current={hashed}
            onChange={setHashed}
            options={[
              { id: 'raw', label: 'The bare number' },
              { id: 'hashed', label: 'Hash first' },
            ]}
          />
        </div>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {forgery && (
        <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Stage>
            <div className="flex flex-col gap-3">
              <Lane title="Eve" hint="Has n and e, like everyone. Does not have d.">
                <NumBox label="s" value={forgery.s} tone="danger" tag="made up" />
                <NumBox label={`m = s^${e} mod ${n}`} value={forgery.m} tone="plain" />
                {hashed === 'hashed' && <MessageBox label="message she sends" text={eveMessage} />}
              </Lane>
              <Lane title="Bob" hint={hashed === 'raw' ? 'Checks s against the number itself.' : 'Checks s against the digest of the message.'}>
                <NumBox label="v = sᵉ mod n" value={forgery.m} tone="cipher" />
                <NumBox
                  label={hashed === 'raw' ? 'the number m' : 'digest mod n'}
                  value={hashed === 'raw' ? forgery.m : eveDigest}
                  tone="cipher"
                />
                {/* An accepted forgery is the attacker winning (red). A rejected one is the defence working (green). */}
                <NumBox label="verdict" value={accepted ? 'Accepted' : 'Rejected'} tone={accepted ? 'danger' : 'done'} tag={accepted ? 'forged' : 'safe'} />
              </Lane>
            </div>
          </Stage>
          <StepNote error={accepted}>
            {hashed === 'raw'
              ? `Eve worked backwards: she picked s = ${forgery.s} first and used the public key to find the number it signs, m = ${forgery.m}. Bob's check passes, and Eve never needed d. She cannot choose m, but if it is read as an amount or a date the damage is done. Switch to "Hash first" to stop this.`
              : accepted
                ? `By chance the digest of Eve's message folds to ${eveDigest}, the same as v. With only ${n} possible values a match turns up about once in ${n} tries. A real 2048-bit n makes that hopeless.`
                : `Bob now compares v = ${forgery.m} with the digest of a real message. Eve's message folds to ${eveDigest}, not ${forgery.m}, so the forgery fails. To win she would need a message whose SHA-256 digest gives ${forgery.m}, and SHA-256 cannot be run backwards: she can only guess, about ${n} times here and far more often than anyone can afford with a real key.`}
          </StepNote>
        </div>
      )}
    </Card>
  );
}
