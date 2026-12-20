// The cross-site request forgery page: a sequence diagram of Alice's browser,
// bank.example and evil.example, drawn one arrow at a time, with the request
// on each arrow, the browser's cookie jar and the bank's ledger beside it.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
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
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  cx,
  inputClass,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import {
  BANK,
  EVIL,
  MAX_AMOUNT,
  SESSION_ID,
  runCsrf,
  type Balances,
  type CsrfStep,
  type Message,
  type Method,
  type Party,
  type SameSite,
} from './csrf';
import { csrfPseudocode, csrfSources } from './csrfCode';
import { CodeCompare, SwitchField } from './shared';
import { csrfTrace } from './trace';

const PRESETS: { label: string; token: boolean; sameSite: SameSite; method: Method }[] = [
  { label: 'No defence', token: false, sameSite: 'none', method: 'form' },
  { label: 'Anti-CSRF token on', token: true, sameSite: 'none', method: 'form' },
  { label: 'SameSite=Lax against the form', token: false, sameSite: 'lax', method: 'form' },
  { label: 'SameSite=Lax against a link', token: false, sameSite: 'lax', method: 'link' },
  { label: 'SameSite=Strict against a link', token: false, sameSite: 'strict', method: 'link' },
  { label: 'A hidden image, no defence', token: false, sameSite: 'none', method: 'image' },
];

const START_NOTE = "Press play, or step forward, to follow Alice's browser from her bank to evil.example and back.";

// The sequence diagram is drawn in these units and scaled to fit.
const W = 960;
const X: Record<Party, number> = { evil: 150, browser: 480, bank: 810 };
const TOP = 96;
const ROW = 48;
const CHAR = 0.6;

const HEADS: { party: Party; name: string; sub: string }[] = [
  { party: 'evil', name: EVIL, sub: "Mallory's site" },
  { party: 'browser', name: "Alice's browser", sub: 'keeps the cookie jar' },
  { party: 'bank', name: BANK, sub: "Alice's bank" },
];

const STROKE: Record<Message['kind'], string> = {
  own: 'var(--ink-2)',
  trap: 'var(--danger)',
  forged: 'var(--danger)',
  refused: 'var(--done)',
  obeyed: 'var(--danger)',
};

/** A small labelled box on an arrow: forged, cookie, no cookie. */
function Badge({ x, y, text, kind }: { x: number; y: number; text: string; kind: 'danger' | 'key' | 'empty' }) {
  const width = text.length * 14 * CHAR + 14;
  return (
    <g>
      <rect
        x={x}
        y={y - 11}
        width={width}
        height={22}
        rx={3}
        fill={kind === 'danger' ? 'var(--danger)' : kind === 'key' ? 'var(--key)' : 'var(--raised)'}
        stroke={kind === 'empty' ? 'var(--line-strong)' : 'none'}
        strokeDasharray={kind === 'empty' ? '4 3' : undefined}
      />
      <text
        x={x + width / 2}
        y={y}
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="var(--font-sans)"
        fontSize={14}
        fontWeight={700}
        fill={kind === 'empty' ? 'var(--ink)' : 'var(--on-signal)'}
      >
        {text}
      </text>
    </g>
  );
}

/** The three parties as columns, and one row per step: an arrow for a message, a box for a check. */
export function SequenceDiagram({ steps, shown }: { steps: CsrfStep[]; shown: number }) {
  const height = TOP + steps.length * ROW + 12;
  return (
    <div className="scroll-thin overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="block w-full"
        // Narrow enough to fit beside the sidebar on a 1280-pixel screen with the smallest text still above 11px,
        // and capped so the tall diagram stays in view.
        style={{ minWidth: 780, maxWidth: 1040 }}
        role="img"
        aria-label={`Sequence diagram of the messages between ${EVIL}, Alice's browser and ${BANK}. ${shown} of ${steps.length} steps shown.`}
      >
        {HEADS.map((head) => (
          <g key={head.party}>
            <line x1={X[head.party]} y1={68} x2={X[head.party]} y2={height - 6} stroke="var(--line-strong)" strokeWidth={1.5} strokeDasharray="4 6" />
            <rect
              x={X[head.party] - 115}
              y={10}
              width={230}
              height={58}
              rx={5}
              fill="var(--raised)"
              stroke={head.party === 'evil' ? 'var(--danger)' : 'var(--line-strong)'}
              strokeWidth={head.party === 'evil' ? 2.5 : 1.5}
            />
            <text x={X[head.party]} y={32} textAnchor="middle" fontFamily="var(--font-sans)" fontSize={17} fontWeight={700} fill="var(--ink)">
              {head.name}
            </text>
            <text x={X[head.party]} y={54} textAnchor="middle" fontFamily="var(--font-sans)" fontSize={14} fill="var(--muted)">
              {head.sub}
            </text>
          </g>
        ))}

        {steps.slice(0, shown).map((step, index) => {
          const top = TOP + index * ROW;
          const current = index === shown - 1;
          if (step.check) {
            const { check } = step;
            const width = check.title.length * 15 * 0.55 + 30;
            const stroke = current ? 'var(--compare)' : check.tone === 'good' ? 'var(--done)' : check.tone === 'bad' ? 'var(--danger)' : 'var(--line-strong)';
            return (
              <g key={index}>
                <rect
                  x={X[check.at] - width / 2}
                  y={top + 8}
                  width={width}
                  height={30}
                  rx={4}
                  fill="var(--raised)"
                  stroke={stroke}
                  strokeWidth={current || check.tone !== 'plain' ? 3 : 1.5}
                  style={{ transition: 'stroke 0.2s' }}
                />
                <text x={X[check.at]} y={top + 23} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-sans)" fontSize={15} fontWeight={600} fill="var(--ink)">
                  {check.title}
                </text>
              </g>
            );
          }
          const message = step.message!;
          const [x1, x2] = [X[message.from], X[message.to]];
          const dir = x2 > x1 ? 1 : -1;
          const y = top + 35;
          const mid = (x1 + x2) / 2;
          const color = current ? 'var(--compare)' : STROKE[message.kind];
          const labelWidth = message.label.length * 15 * CHAR;
          const cookieText = message.cookie === undefined ? undefined : message.cookie ? 'cookie' : 'no cookie';
          return (
            <g key={index}>
              <line x1={x1 + dir * 4} y1={y} x2={x2 - dir * 11} y2={y} stroke={color} strokeWidth={current ? 3.5 : 2.5} style={{ transition: 'stroke 0.2s' }} />
              <polygon points={`${x2},${y} ${x2 - dir * 12},${y - 6.5} ${x2 - dir * 12},${y + 6.5}`} fill={color} style={{ transition: 'fill 0.2s' }} />
              <text x={mid} y={top + 15} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={15} fontWeight={700} fill="var(--ink)">
                {message.label}
              </text>
              {message.kind === 'forged' && <Badge x={mid - labelWidth / 2 - 8 - (6 * 14 * CHAR + 14)} y={top + 15} text="forged" kind="danger" />}
              {cookieText && <Badge x={mid + labelWidth / 2 + 8} y={top + 15} text={cookieText} kind={message.cookie ? 'key' : 'empty'} />}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Written out in full so Tailwind can see the class names.
const messageBorder: Record<Message['kind'], string> = {
  own: 'border-line-strong',
  trap: 'border-danger',
  forged: 'border-danger',
  refused: 'border-done',
  obeyed: 'border-danger',
};
const partyName: Record<Party, string> = { evil: EVIL, browser: "Alice's browser", bank: BANK };

/** The message or check of the current step, written out in full. */
export function Inspector({ step }: { step?: CsrfStep }) {
  if (!step) {
    return <p className="m-0 text-base text-muted">Nothing has been sent yet. Each request and answer appears here, header by header.</p>;
  }
  if (step.check) {
    const { check } = step;
    return (
      <div
        className={cx(
          'rounded-lg border-2 bg-raised p-3 transition-colors duration-200',
          check.tone === 'good' ? 'border-done' : check.tone === 'bad' ? 'border-danger' : 'border-line-strong',
        )}
      >
        <p className="m-0 mb-2 text-base font-semibold text-ink">
          {partyName[check.at]} {check.title}
        </p>
        <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
          {check.rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-ink-2">{row.label}</dt>
              <dd className="m-0 font-mono font-semibold break-all text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
        <p className="m-0 mt-3 flex flex-wrap items-center gap-2 text-base text-ink">
          <Tag>{check.tone === 'good' ? 'stopped here' : check.tone === 'bad' ? 'gets through' : 'result'}</Tag>
          {check.verdict}
        </p>
      </div>
    );
  }
  const message = step.message!;
  return (
    <div className={cx('min-w-0 rounded-lg border-2 bg-raised p-3 font-mono text-sm transition-colors duration-200', messageBorder[message.kind])}>
      <p className="m-0 mb-2 flex flex-wrap items-center gap-2 font-sans text-sm text-ink-2">
        <span>
          From {partyName[message.from]} to {partyName[message.to]}
        </span>
        {message.kind === 'forged' && <Tag>forged</Tag>}
      </p>
      <p className="m-0 font-semibold break-all text-ink">{message.start}</p>
      {message.headers.map((header) => (
        <p
          key={header.name}
          className={cx(
            'm-0 rounded-sm border-l-4 px-1.5 py-0.5 break-all',
            header.mark === 'cookie' ? 'border-key bg-key-soft' : header.mark === 'missing' ? 'border-dashed border-line-strong' : 'border-transparent',
          )}
        >
          <span className="text-ink-2">{header.name}:</span> <span className={header.mark === 'missing' ? 'font-sans text-muted' : 'text-ink'}>{header.value}</span>
        </p>
      ))}
      {message.body.length > 0 && (
        <div className="mt-2 border-t border-line pt-2">
          {message.body.map((line, index) => (
            <p
              key={index}
              className={cx(
                'm-0 rounded-sm border-l-4 px-1.5 py-0.5 break-all whitespace-pre-wrap text-ink',
                index === message.bodyMark ? (message.kind === 'trap' ? 'border-danger bg-danger-soft' : 'border-key bg-key-soft') : 'border-transparent',
              )}
            >
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/** The browser's cookie jar: empty, or holding the bank's session cookie. */
export function CookieJar({ step, sameSite }: { step?: CsrfStep; sameSite: SameSite }) {
  if (!step?.jar) return <p className="m-0 text-sm text-muted">Empty. Alice has not logged in yet.</p>;
  const use = step.jarUse;
  return (
    <div
      className={cx(
        'rounded-md border-2 bg-raised px-3 py-2 transition-colors duration-200',
        use === 'kept' ? 'border-done' : use ? 'border-compare' : 'border-line',
      )}
    >
      <p className="m-0 mb-1.5 text-sm text-ink-2">For {BANK} only</p>
      <span className="inline-block rounded-sm bg-key px-2 py-0.5 font-mono text-sm font-semibold break-all text-on-signal">session={SESSION_ID}</span>
      <p className="m-0 mt-1.5 font-mono text-sm text-ink">SameSite={{ none: 'None', lax: 'Lax', strict: 'Strict' }[sameSite]}; Secure; HttpOnly</p>
      <p className="m-0 mt-1.5 min-h-5 text-sm text-ink-2">
        {use === 'stored' ? 'Just stored.' : use === 'sent' ? 'Attached to this request.' : use === 'kept' ? 'Held back: not sent.' : ''}
      </p>
    </div>
  );
}

const ACCOUNTS: (keyof Balances)[] = ['alice', 'bob', 'mallory'];

export function Ledger({ step, robbed }: { step?: CsrfStep; robbed: boolean }) {
  const balances = step?.balances ?? { alice: 2000, bob: 0, mallory: 0 };
  return (
    <ul className="m-0 grid list-none gap-1.5 p-0">
      {ACCOUNTS.map((name) => {
        const changed = step?.changed?.includes(name) === true;
        return (
          <li
            key={name}
            className={cx(
              'flex items-center justify-between gap-3 rounded-md border-2 bg-raised px-3 py-1.5 transition-colors duration-200',
              changed ? (robbed && name !== 'bob' ? 'border-danger' : 'border-compare') : 'border-line',
            )}
          >
            <span className="font-mono text-sm font-semibold text-ink">{name}</span>
            <span className="font-mono text-base font-semibold text-ink tabular-nums">£{balances[name].toLocaleString('en-GB')}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function CsrfPage() {
  const [token, setToken] = useState(false);
  const [sameSite, setSameSite] = useState<SameSite>('none');
  const [method, setMethod] = useState<Method>('form');
  const [amount, setAmount] = useState('500');

  const { trace, error } = useMemo(() => runCsrf({ token, sameSite, method, amount }), [token, sameSite, method, amount]);
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? csrfTrace(trace) : undefined), [trace]);
  const sources = useMemo(() => csrfSources(token, sameSite), [token, sameSite]);
  const pseudocode = useMemo(() => csrfPseudocode(token, sameSite), [token, sameSite]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const done = current?.final === true;
  const robbed = done && trace?.outcome === 'robbed';
  const forgedAt = steps.findIndex((step) => step.message?.kind === 'forged') + 1;

  return (
    <>
      <PageHeader
        tags={['Security', 'Web attacks']}
        title="Cross-site request forgery"
        aka="CSRF, XSRF, session riding"
        summary="Your browser shows your bank's cookie with every request to the bank, whichever page asked for it. Another site can use that to send a transfer in your name, unless the bank asks for proof the request came from its own page."
        simplified="The bank, the sites and the money are pretend, and nothing leaves this page. Each request shows only the few headers this lesson needs; a real browser sends many more, and the login, the session store and the token check are cut down to their bare bones."
        stats={[
          { label: 'Named in', value: '2001' },
          { label: 'Weakness', value: 'CWE-352' },
          { label: 'Cause', value: 'Cookie sent by any page' },
          { label: 'Fix', value: 'Token, SameSite' },
        ]}
      />

      <Card title={`Alice, ${BANK} and ${EVIL}`} subtitle="Pretend sites, pretend money. Nothing leaves this page.">
        <div className="grid gap-x-8 gap-y-5 md:grid-cols-2 2xl:grid-cols-4">
          <SwitchField label={`How ${EVIL} sends the transfer`} help="A form posts the request. An image or a link sends it as a GET, which this bank wrongly accepts too.">
            <Segmented
              label={`How ${EVIL} sends the transfer`}
              current={method}
              onChange={setMethod}
              options={[
                { id: 'form', label: 'Hidden form' },
                { id: 'image', label: 'Hidden image' },
                { id: 'link', label: 'Link' },
              ]}
            />
          </SwitchField>
          <SwitchField label="Anti-CSRF token" help="The bank hides a secret value in its own forms and refuses any transfer that does not carry it.">
            <Segmented
              label="Anti-CSRF token"
              current={token ? 'on' : 'off'}
              onChange={(id) => setToken(id === 'on')}
              options={[
                { id: 'off', label: 'Off' },
                { id: 'on', label: 'On' },
              ]}
            />
          </SwitchField>
          <SwitchField label="SameSite on the session cookie" help="Tells the browser when the cookie may go with a request that another site started.">
            <Segmented
              label="SameSite on the session cookie"
              current={sameSite}
              onChange={setSameSite}
              options={[
                { id: 'none', label: 'None' },
                { id: 'lax', label: 'Lax' },
                { id: 'strict', label: 'Strict' },
              ]}
            />
          </SwitchField>
          <Field label="Amount the forged transfer asks for" help={`Whole pounds, 1 to ${MAX_AMOUNT}.`}>
            <input type="number" min={1} max={MAX_AMOUNT} value={amount} onChange={(event) => setAmount(event.target.value)} className={cx(inputClass, 'w-32')} />
          </Field>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="mt-5 border-t border-line pt-4">
          <p className="m-0 mb-2 text-sm font-medium text-ink-2">Try a setting</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <PresetButton
                key={preset.label}
                onClick={() => {
                  setToken(preset.token);
                  setSameSite(preset.sameSite);
                  setMethod(preset.method);
                }}
              >
                {preset.label}
              </PresetButton>
            ))}
          </div>
        </div>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-danger">Made by evil.example</Swatch>
            <Swatch className="bg-key">Cookie, token, attack stopped</Swatch>
            <Swatch className="bg-ink-2">Alice's own traffic</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Cross-site request forgery, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            {/* The diagram needs the width of the card. Only on very wide screens is there room for the note beside it. */}
            <div className="grid min-w-0 gap-5 min-[1850px]:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] min-[1850px]:items-start">
              <div className="stage-grid min-w-0 rounded-xl border border-line p-3 sm:p-4">
                <SequenceDiagram steps={steps} shown={player.step} />
              </div>
              {/* Room for the longest note and the longest message, so the panels below stay still while playing. */}
              <div className="flex min-w-0 flex-col gap-4">
                <div className="lg:min-h-[10rem] xl:min-h-[8.5rem]">
                  <StepNote error={robbed}>{current ? current.note : START_NOTE}</StepNote>
                </div>
                {log && <StepLog trace={log} player={player} />}
                <div className="min-w-0 lg:min-h-[19.5rem]">
                  <Label>{current?.check ? 'The check on this step' : 'The message on this step'}</Label>
                  <Inspector step={current} />
                </div>
              </div>
            </div>

            <SimLayout code={<CodePanel sources={sources} pseudocode={pseudocode} line={current?.line ?? -1} />}>
              <div className="grid min-w-0 content-start gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                <Panel title="Cookie jar" hint="Alice's browser">
                  <CookieJar step={current} sameSite={sameSite} />
                </Panel>
                <Panel title="Balances" hint={BANK}>
                  <Ledger step={current} robbed={robbed} />
                </Panel>
              </div>

              <CounterRow>
                <Counter label="Steps" value={`${player.step} of ${steps.length}`} />
                <Counter label="Cookie on the forged request" value={player.step < forgedAt ? 'not sent yet' : trace.cookieOnForged ? 'yes' : 'no'} />
                <Counter label="Mallory has" value={`£${(current?.balances.mallory ?? 0).toLocaleString('en-GB')}`} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the amount above to see the steps.</p>
        )}
      </Card>

      <CodeCompare
        title="The bug and the fix, side by side"
        subtitle="The bank's code when Alice logs in and when a transfer arrives."
        versions={[
          {
            title: 'Vulnerable: the cookie alone is trusted',
            note: 'Any request that carries the session cookie moves money, whichever site made the browser send it.',
            sources: csrfSources(false, 'none'),
            safe: false,
          },
          {
            title: 'Fixed: a token in the form and a SameSite cookie',
            note: "A transfer must also carry the session's secret token, and the cookie stays home on cross-site POSTs.",
            sources: csrfSources(true, 'lax'),
            safe: true,
          },
        ]}
      />

      <HowItWorks
        steps={[
          'When you log in, the site gives your browser a session cookie. The browser shows it to that site with every request from then on, which is how you stay logged in.',
          'The browser attaches the cookie whichever page caused the request. A page on another site can make your browser send a request to your bank: a form that submits itself, an image, a link.',
          'The bank sees your cookie and cannot tell that you never meant to send the request. That is cross-site request forgery: the attacker borrows your logged-in browser without ever seeing your password or your cookie.',
          "Defence one is an anti-CSRF token: a secret value the bank puts in its own forms and checks on every change. Another site cannot read the bank's pages, so it cannot copy the value.",
          "Defence two is the SameSite attribute on the cookie. Lax keeps the cookie off cross-site POSTs and off requests made inside another site's page. Strict keeps it off every request another site starts.",
          'Lax still sends the cookie when another site opens a bank page with GET, so a GET must never change anything. Checking the Origin header adds a third layer: a forged POST says where it came from.',
          'Chrome and Edge now treat a cookie with no SameSite attribute as Lax, which stops the classic hidden form. Not every browser does, so the token stays the main defence.',
        ]}
      />
    </>
  );
}
