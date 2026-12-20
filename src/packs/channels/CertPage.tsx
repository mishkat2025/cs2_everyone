// The certificate-chain page: the certificates a server sends, drawn as linked
// boxes ending at the browser's trust store, with every check lit up in turn.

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
  Panel,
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
import { Tag } from '../../structures/parts';
import { CHAINS, TRUSTED, pseudocode, runChain, type CertStep, type Certificate, type ChainId, type Mark } from './certs';
import { channelCode } from './code';
import { certTrace } from './trace';

const SITE = 'shop.example.com';
const TODAY = '2026-06-15';

interface Preset {
  label: string;
  chain: ChainId;
  site: string;
  today: string;
}

const PRESETS: Preset[] = [
  { label: 'A proper chain', chain: 'valid', site: SITE, today: TODAY },
  { label: 'Expired', chain: 'expired', site: SITE, today: TODAY },
  { label: 'Wrong site name', chain: 'other-name', site: SITE, today: TODAY },
  { label: 'Self-signed', chain: 'self-signed', site: SITE, today: TODAY },
  { label: 'Tampered', chain: 'tampered', site: SITE, today: TODAY },
  { label: 'Unknown authority', chain: 'unknown-issuer', site: SITE, today: TODAY },
  { label: 'Not valid yet', chain: 'valid', site: SITE, today: '2025-12-31' },
];

const CHAIN_OPTIONS = (Object.keys(CHAINS) as ChainId[]).map((id) => ({ id, label: CHAINS[id].label }));

const NO_STEPS: CertStep[] = [];

/** What one field looks like: being checked now, passed, failed or not looked at yet. */
type FieldState = 'focus' | Mark | 'idle';

// Written out in full so Tailwind can see the class names.
const fieldClass: Record<FieldState, string> = {
  idle: 'border-transparent',
  focus: 'border-compare bg-compare/20',
  pass: 'border-key bg-key-soft',
  fail: 'border-danger bg-danger-soft',
};
const fieldWord: Record<FieldState, string> = { idle: '', focus: 'checking', pass: 'ok', fail: 'fails' };

// The chain lies in one row from lg up. Each certificate and its arrow need
// about 18rem and the trust store 18rem, so a longer chain scrolls sideways
// inside its box rather than squeezing the boxes.
const rowWidth: Record<number, string> = {
  1: 'lg:min-w-[36rem]',
  2: 'lg:min-w-[54rem]',
  3: 'lg:min-w-[72rem]',
  4: 'lg:min-w-[90rem]',
};

const linkStroke: Record<Mark | 'idle', string> = { idle: 'var(--line-strong)', pass: 'var(--key)', fail: 'var(--danger)' };
const linkWord: Record<Mark | 'idle', string> = { idle: 'not checked yet', pass: 'signature checks', fail: 'not vouched for' };

/** A step with nothing done yet, for step 0. */
const START: CertStep = { line: -1, note: '', focus: [], marks: {}, links: {}, passed: 0 };

export function CertPage() {
  const [chainId, setChainId] = useState<ChainId>('valid');
  const [site, setSite] = useState(SITE);
  const [today, setToday] = useState(TODAY);

  const { trace, error, log } = useMemo(() => {
    const input = { chain: CHAINS[chainId].chain, site, today: today.trim(), trusted: TRUSTED };
    const result = runChain(input);
    return { ...result, log: result.trace ? certTrace(input, result.trace) : undefined };
  }, [chainId, site, today]);

  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const state = current ?? START;
  const chain = CHAINS[chainId].chain;

  /** The state of a field such as "c0:dates": a failure shows over everything, then the current focus. */
  const fieldState = (key: string): FieldState => {
    const mark = state.marks[key];
    if (mark === 'fail') return 'fail';
    if (state.focus.includes(key)) return 'focus';
    return mark ?? 'idle';
  };

  const load = (preset: Preset) => {
    setChainId(preset.chain);
    setSite(preset.site);
    setToday(preset.today);
  };

  return (
    <>
      <PageHeader
        tags={['Security', 'Secure channels']}
        title="Certificate chains"
        aka="chain of trust, PKI"
        summary="A certificate says: this public key belongs to this site, signed by someone the browser can check. The browser follows the signatures up the chain until it reaches a root it already trusts."
        stats={[
          { label: 'Format', value: 'X.509 (1988)' },
          { label: 'Usual length', value: '2 or 3 certificates' },
          { label: 'Roots in a browser', value: 'about 150' },
          { label: 'Checks', value: 'name, dates, signature, root' },
        ]}
        simplified="Each certificate here has six fields, a toy hash and a textbook RSA signature with a tiny key, in place of X.509 with SHA-256 and 2048-bit or elliptic-curve keys. The checks that a certificate has not been revoked and that each authority is allowed to sign others are left out."
      />

      <Card title="The visit">
        <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
          <SelectField label="Certificates the server sends" value={chainId} onChange={setChainId} options={CHAIN_OPTIONS} />
          <TextField label="Site in the address bar" value={site} onChange={setSite} tone="plain" maxLength={40} className="w-64 max-w-full" />
          <TextField
            label="Today's date"
            value={today}
            onChange={setToday}
            tone="plain"
            maxLength={10}
            className="w-44"
            help="Year-month-day, for example 2026-06-15."
          />
        </div>
        <p className="mt-4 mb-0 max-w-[72ch] text-sm leading-relaxed text-muted">{CHAINS[chainId].about}</p>

        <div className="mt-5 border-t border-line pt-5">
          <span className="mb-1.5 block text-sm font-medium text-ink">Try an example: each one fails a different check</span>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <PresetButton key={preset.label} onClick={() => load(preset)}>
                {preset.label}
              </PresetButton>
            ))}
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">Checking now</Swatch>
            <Swatch className="bg-key">Check passed, trusted</Swatch>
            <Swatch className="bg-danger">Check failed</Swatch>
            <Swatch className="bg-plain">What the browser knows</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Certificate chains, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={channelCode.certs} pseudocode={pseudocode} line={current ? current.line : -1} />}>
              {/* What the browser starts from: the address, the date and the outcome so far. */}
              <div className="flex flex-wrap items-stretch gap-3">
                <InfoBox title="Address bar" state={fieldState('site')} wide>
                  {`https://${site.trim().toLowerCase()}`}
                </InfoBox>
                <InfoBox title="Today" state={fieldState('today')}>
                  {today.trim()}
                </InfoBox>
                <Verdict step={current} />
              </div>

              <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-4">
                <div className={cx('flex flex-col gap-1 lg:flex-row lg:items-stretch', rowWidth[chain.length])}>
                  {chain.map((cert, i) => (
                    <div key={cert.id} className="flex min-w-0 flex-col gap-1 lg:flex-1 lg:flex-row">
                      <CertBox cert={cert} role={i === 0 ? 'Sent by the server: the site' : 'Sent by the server'} fieldState={fieldState} />
                      <Link state={state.links[cert.id] ?? 'idle'} to={cert.issuer} />
                    </div>
                  ))}

                  <div
                    className={cx(
                      'flex min-w-0 flex-col gap-2 rounded-lg border-2 border-dashed p-3 transition-colors duration-200 lg:w-72 lg:flex-none',
                      state.focus.includes('store') ? 'border-compare' : 'border-line-strong',
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="m-0 text-sm font-bold text-ink">The browser's trust store</h3>
                      {state.focus.includes('store') && <Tag>looking</Tag>}
                    </div>
                    <p className="m-0 text-sm text-muted">Roots that came with the browser. Nobody signs for them.</p>
                    {TRUSTED.map((root) => (
                      <CertBox key={root.id} cert={root} role={state.anchor === root.id ? 'The chain ends here' : 'Trusted root'} fieldState={fieldState} anchor={state.anchor === root.id} compact />
                    ))}
                  </div>
                </div>
              </div>

              <StepNote error={current?.error}>
                {current ? current.note : `Press play, or step forward, to watch the browser check the certificates that ${site.trim() || 'the site'} sent, one check at a time.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <Panel title="Signature check" hint="textbook RSA with small numbers">
                  <SignatureMaths step={state} />
                </Panel>
                <Panel title="So far">
                  <CounterRow>
                    <Counter label="Checks passed" value={state.passed} />
                    <Counter label="Signatures verified" value={Object.values(state.links).filter((mark) => mark === 'pass').length} />
                    <Counter label="Certificates sent" value={chain.length} />
                  </CounterRow>
                </Panel>
              </div>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the values above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'The server sends its own certificate and the certificates of the authorities that signed it. Each one names a subject, an issuer, the dates it is valid and the subject\'s public key.',
          'The browser first checks the name: the certificate must be for the site in the address bar, or it proves nothing about this site.',
          'For each certificate it checks the dates, then finds the issuer: a root in its own trust store, or the next certificate the server sent.',
          'It hashes the certificate\'s fields and opens the signature with the issuer\'s public key. Only the issuer\'s private key could make a signature that opens to that hash, so a changed field shows up at once.',
          'The chain is accepted only when it ends at a root the browser already trusts. A self-signed certificate, or a chain ending at an unknown root, is vouched for by nobody the browser knows.',
          'Real certificates use 2048-bit RSA or elliptic-curve keys and SHA-256, and browsers also check that a certificate has not been revoked and that every authority in the chain is allowed to sign others.',
        ]}
      />
    </>
  );
}

/** A labelled value at the top of the picture: the address bar or today's date. */
function InfoBox({ title, state, wide, children }: { title: string; state: FieldState; wide?: boolean; children: string }) {
  return (
    <div
      className={cx(
        'min-w-0 rounded-lg border px-3 py-2 transition-colors duration-200',
        state === 'idle' || state === 'pass' ? 'border-plain bg-plain-soft' : fieldClass[state],
        wide && 'flex-1 basis-64',
      )}
    >
      <div className="flex items-center gap-2 text-sm text-ink-2">
        {title}
        {state === 'focus' && <Tag>checking</Tag>}
      </div>
      <div className="font-mono text-base font-semibold break-all text-ink">{children}</div>
    </div>
  );
}

/** The browser's decision: still checking, the padlock, or the warning page. */
function Verdict({ step }: { step?: CertStep }) {
  const verdict = step?.verdict;
  return (
    <div
      className={cx(
        'min-w-0 rounded-lg border px-3 py-2 transition-colors duration-200',
        verdict === undefined ? 'border-line-strong bg-raised' : verdict === 'trusted' ? 'border-key bg-key-soft' : 'border-danger bg-danger-soft',
      )}
    >
      <div className="text-sm text-ink-2">The browser shows</div>
      <div className="text-base font-semibold text-ink">
        {step === undefined ? 'nothing yet' : verdict === undefined ? 'nothing yet, still checking' : verdict === 'trusted' ? 'the page, with a padlock' : `a warning page: ${verdict}`}
      </div>
    </div>
  );
}

/** One certificate as a box of fields. Each field lights up as it is checked. */
function CertBox({
  cert,
  role,
  fieldState,
  anchor,
  compact,
}: {
  cert: Certificate;
  role: string;
  fieldState: (key: string) => FieldState;
  anchor?: boolean;
  compact?: boolean;
}) {
  const keys = ['subject', 'issuer', 'dates', 'key', 'signature'].map((field) => `${cert.id}:${field}`);
  const states = keys.map(fieldState);
  const failed = states.includes('fail');
  const looking = states.includes('focus');
  const rows: { label: string; value: string; key: string }[] = [
    { label: 'Subject', value: cert.subject, key: keys[0] },
    { label: 'Issuer', value: cert.issuer, key: keys[1] },
    { label: 'Valid', value: `${cert.from} to ${cert.to}`, key: keys[2] },
    { label: 'Public key', value: `n = ${cert.n}, e = ${cert.e}`, key: keys[3] },
    { label: 'Signature', value: String(cert.signature), key: keys[4] },
  ];
  return (
    <div
      className={cx(
        'min-w-0 flex-1 rounded-lg border-2 bg-surface p-2.5 transition-colors duration-200',
        failed ? 'border-danger' : looking ? 'border-compare' : anchor ? 'border-key' : 'border-line',
      )}
    >
      <div className="mb-1.5 flex flex-wrap items-center gap-2 px-1">
        <span className="text-sm text-muted">{role}</span>
        {anchor && <Tag>trusted</Tag>}
      </div>
      <dl className="m-0 flex flex-col gap-0.5">
        {rows
          .filter((row) => !compact || row.label !== 'Issuer')
          .map((row) => {
            const rowState = fieldState(row.key);
            return (
              <div key={row.label} className={cx('rounded-sm border px-1.5 py-0.5 transition-colors duration-200', fieldClass[rowState])}>
                <dt className="flex items-center justify-between gap-2 text-sm text-muted">
                  {row.label}
                  {rowState !== 'idle' && <span className="text-sm text-ink-2">{fieldWord[rowState]}</span>}
                </dt>
                <dd className="m-0 font-mono text-sm break-words text-ink">{row.value}</dd>
              </div>
            );
          })}
      </dl>
    </div>
  );
}

/** The arrow from a certificate to the one that signed it. Down when stacked, right when side by side. */
function Link({ state, to }: { state: Mark | 'idle'; to: string }) {
  const stroke = linkStroke[state];
  return (
    <div className="flex min-w-0 flex-row items-center justify-center gap-2 py-1 lg:w-24 lg:flex-none lg:flex-col lg:py-0">
      <svg viewBox="0 0 24 40" className="h-10 w-6 transition-colors lg:-rotate-90" aria-hidden="true">
        <line x1={12} y1={2} x2={12} y2={30} stroke={stroke} strokeWidth={3} strokeDasharray={state === 'idle' ? '4 4' : undefined} />
        <polygon points="4,28 20,28 12,39" fill={stroke} />
      </svg>
      <span className="text-center text-sm leading-tight text-ink-2">
        signed by {to}
        <br />
        <span className="text-muted">{linkWord[state]}</span>
      </span>
    </div>
  );
}

/** The numbers of the newest signature check: the signed text, its hash, and the opened signature. */
function SignatureMaths({ step }: { step: CertStep }) {
  const maths = step.maths;
  if (!maths) return <p className="m-0 py-1 text-sm text-muted">No signature has been checked yet.</p>;
  const verdict = maths.done ? (maths.opened === maths.hash ? 'pass' : 'fail') : 'idle';
  return (
    <div className="flex flex-col gap-2 text-sm text-ink-2">
      <p className="m-0">
        The certificate of <span className="font-semibold text-ink">{maths.subject}</span>, checked with the public key of{' '}
        <span className="font-semibold text-ink">{maths.issuer}</span> (n = {maths.n}, e = {maths.e}).
      </p>
      <div className="rounded-sm border border-plain bg-plain-soft px-2 py-1 font-mono text-sm break-all text-ink">{maths.body}</div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-sm border border-line bg-surface px-2 py-1">
          <div className="text-sm text-muted">hash of these fields, mod {maths.n}</div>
          <div className="font-mono text-lg font-semibold text-ink">{maths.hash}</div>
        </div>
        <div className={cx('rounded-sm border px-2 py-1 transition-colors duration-200', maths.done ? fieldClass[verdict] : 'border-dashed border-line-strong')}>
          <div className="text-sm text-muted">
            signature<sup>e</sup> mod n = {maths.signature}
            <sup>{maths.e}</sup> mod {maths.n}
          </div>
          <div className="font-mono text-lg font-semibold text-ink">
            {maths.done ? `${maths.opened} ${maths.opened === maths.hash ? '= hash, it matches' : '≠ hash, it does not match'}` : 'next step'}
          </div>
        </div>
      </div>
    </div>
  );
}
