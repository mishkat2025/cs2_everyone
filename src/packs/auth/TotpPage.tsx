// The one-time code page: the bytes of every stage between the shared secret
// and the six digits, a clock the visitor can move, and a card on what
// happens when the phone's clock and the server's clock disagree.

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
  TextField,
  cx,
  inputClass,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { Box, Examples, Prose, Row, Verdict, type BoxTone } from './parts';
import { TOTP_PSEUDOCODE, TOTP_STAGES, checkDrift, hex2, hotp, runTotp, type TotpStage, type TotpTrace } from './totp';
import { totpSources } from './totpCode';
import { totpTrace } from './trace';

const PERIOD = 30;

export const PRESETS = [
  { label: 'An authenticator secret', secret: 'JBSWY3DPEHPK3PXP', time: '1700000000', digits: '6' },
  { label: 'RFC 6238 test: time 59', secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', time: '59', digits: '8' },
  { label: 'One second later, a new code', secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', time: '60', digits: '8' },
  { label: 'A code that starts with zero', secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', time: '1111111109', digits: '8' },
  { label: 'A counter too big for 32 bits', secret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', time: '20000000000', digits: '8' },
];

/** The time as a calendar date in UTC. Worked out from the number alone, so it never depends on the visitor's machine. */
function dateOf(time: number): string {
  const date = new Date(time * 1000);
  return Number.isNaN(date.getTime()) ? '' : `${date.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

const number = (value: number) => value.toLocaleString('en-GB');

/* ---------- The clock: five time steps in a row, each with its code ---------- */

function ClockStrip({ trace }: { trace: TotpTrace }) {
  const windows = [];
  for (let counter = Math.max(0, trace.counter - 2); counter <= trace.counter + 2; counter++) {
    windows.push({ counter, code: hotp(trace.key, counter, trace.digits).code, start: counter * trace.period });
  }
  return (
    <div
      className="stage-grid scroll-thin mt-5 overflow-x-auto rounded-xl border border-line p-4"
      role="group"
      aria-label={`The clock is in time step ${trace.counter}. The code is ${trace.code} for ${trace.left} more seconds.`}
    >
      <div className="grid min-w-[44rem] grid-cols-5 gap-2">
        {windows.map((slot) => {
          const state = slot.counter < trace.counter ? 'past' : slot.counter > trace.counter ? 'future' : 'now';
          return (
            <div
              key={slot.counter}
              className={cx(
                'flex min-w-0 flex-col gap-1.5 rounded-lg border bg-surface p-3 transition-colors duration-200',
                state === 'now' ? 'border-compare' : state === 'past' ? 'border-dashed border-swap' : 'border-line-strong',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-sm text-ink-2">counter {number(slot.counter)}</span>
                {state === 'now' && <Tag>now</Tag>}
              </div>
              <span className={cx('font-mono text-2xl leading-tight font-semibold tabular-nums', state === 'now' ? 'text-ink' : 'text-muted', state === 'past' && 'line-through')}>
                {slot.code}
              </span>
              {/* The bar fills as the 30 seconds of this time step run out. */}
              <div className="h-2 rounded-sm bg-sunken">
                <div
                  className={cx('h-2 rounded-sm transition-all duration-200', state === 'past' ? 'bg-swap' : 'bg-compare')}
                  style={{ width: state === 'past' ? '100%' : state === 'now' ? `${(trace.into / trace.period) * 100}%` : '0%' }}
                />
              </div>
              <span className="text-sm text-muted">
                {state === 'past' ? 'Expired' : state === 'now' ? `${trace.left} s left` : `Starts at ${number(slot.start)}`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- The picture: one row per stage ---------- */

export function TotpPicture({ trace, step }: { trace: TotpTrace; step: number }) {
  const stage: TotpStage | undefined = step > 0 ? trace.steps[step - 1].stage : undefined;
  const reached = (wanted: TotpStage) => TOTP_STAGES.indexOf(wanted) < step;
  const { key, message, inner, mac, offset, four, raw, digits } = trace;

  const macTone = (i: number): BoxTone => {
    if (reached('four') && i >= offset && i < offset + 4) return 'violet';
    if (stage === 'offset' && i === 19) return 'now';
    return 'cyan';
  };

  // The four bytes as 32 bits, biggest bit first. From the "number" stage on, the first bit reads 0.
  const bits = [...four].flatMap((byte) => [...byte.toString(2).padStart(8, '0')].map(Number));
  const decimal = String(trace.number);
  const kept = Math.min(digits, decimal.length);

  return (
    <div className="stage-grid flex flex-col gap-3 rounded-xl border border-line p-4" role="img" aria-label={`The stages of the one-time code. ${step > 0 ? trace.steps[step - 1].note : 'Nothing has been worked out yet.'}`}>
      <Row name="Key" hint={`${key.length} bytes, from the Base32 secret`} now={stage === 'key'}>
        <div className="flex flex-wrap gap-1">
          {[...key].map((byte, i) => (
            <Box key={i} tone="key">
              {reached('key') ? hex2(byte) : undefined}
            </Box>
          ))}
        </div>
      </Row>

      <Row name="Counter" hint="how many whole time steps have passed since 1970" now={stage === 'counter'}>
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-sm text-ink-2">
          <Box tone="plain" size="free">
            {number(trace.time)}
          </Box>
          <span>/</span>
          <Box tone="bar" size="free">
            {trace.period}
          </Box>
          <span>=</span>
          <Box tone="plain" size="free">
            {reached('counter') ? number(trace.counter) : undefined}
          </Box>
          {reached('counter') && <span>remainder {trace.into}</span>}
        </div>
      </Row>

      <Row name="Message" hint="the counter as 8 bytes" now={stage === 'message'}>
        <div className="flex flex-wrap gap-1">
          {[...message].map((byte, i) => (
            <Box key={i} tone="plain">
              {reached('message') ? hex2(byte) : undefined}
            </Box>
          ))}
        </div>
      </Row>

      <Row name="Inner hash" hint="SHA-1 of the key mixed with 0x36, then the message" now={stage === 'inner'}>
        <div className="flex flex-wrap gap-1">
          {[...inner].map((byte, i) => (
            <Box key={i} tone="bar">
              {reached('inner') ? hex2(byte) : undefined}
            </Box>
          ))}
        </div>
      </Row>

      <Row
        name="HMAC-SHA1"
        hint={reached('offset') ? `last byte ${hex2(mac[19])}, low four bits ${offset.toString(16)}: offset ${offset}` : '20 bytes, numbered 0 to 19'}
        now={stage === 'mac' || stage === 'offset' || stage === 'four'}
      >
        <div className="flex flex-wrap gap-x-1 gap-y-2">
          {[...mac].map((byte, i) => (
            <Box key={i} tone={macTone(i)} index={i}>
              {reached('mac') ? hex2(byte) : undefined}
            </Box>
          ))}
        </div>
      </Row>

      <Row name="Four bytes as 32 bits" hint={reached('number') ? 'the first bit is set to 0' : `cut from position ${reached('offset') ? offset : '?'}`} now={stage === 'four' || stage === 'number'}>
        <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
          {[0, 1, 2, 3].map((group) => (
            <div key={group} className="flex flex-col gap-1">
              <span className="font-mono text-sm text-ink-2">{reached('four') ? hex2(four[group]) : ' '}</span>
              <div className="flex gap-0.5">
                {bits.slice(group * 8, group * 8 + 8).map((bit, i) => {
                  const first = group === 0 && i === 0;
                  if (!reached('four')) return <Box key={i} tone="empty" size="bit" />;
                  if (first && reached('number')) {
                    return (
                      <Box key={i} tone="danger" size="bit">
                        0
                      </Box>
                    );
                  }
                  return (
                    <Box key={i} tone={bit ? 'violet' : 'bar'} size="bit">
                      {bit}
                    </Box>
                  );
                })}
              </div>
            </div>
          ))}
          {reached('number') && (
            <span className="pb-1 font-mono text-sm text-ink-2">
              {raw !== trace.number ? `${number(raw)} becomes ` : '= '}
              <span className="font-semibold text-ink">{number(trace.number)}</span>
            </span>
          )}
        </div>
      </Row>

      <Row name="Code" hint={`the last ${digits} digits of the number`} now={stage === 'code' || stage === 'check'}>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div className="flex flex-col gap-1">
            <span className="text-sm text-muted">The number</span>
            <div className="flex gap-0.5">
              {[...decimal].map((digit, i) => {
                const keep = i >= decimal.length - kept;
                return (
                  <Box key={i} tone={reached('code') ? (keep ? 'cipher' : 'bar') : 'bar'} size="bit" struck={reached('code') && !keep}>
                    {reached('number') ? digit : undefined}
                  </Box>
                );
              })}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-sm text-muted">The app shows</span>
            <div className="flex gap-1">
              {[...trace.code].map((digit, i) => (
                <Box key={i} tone="cipher" size="digit">
                  {reached('code') ? digit : undefined}
                </Box>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <span className="flex items-center gap-2 text-sm text-muted">
              The server works out {reached('check') && <Tag>same</Tag>}
            </span>
            <div className="flex gap-1">
              {[...trace.code].map((digit, i) => (
                <Box key={i} tone="done" size="digit">
                  {reached('check') ? digit : undefined}
                </Box>
              ))}
            </div>
          </div>
        </div>
      </Row>
    </div>
  );
}

/* ---------- The page ---------- */

export function TotpPage() {
  const [secret, setSecret] = useState(PRESETS[0].secret);
  const [timeText, setTimeText] = useState(PRESETS[0].time);
  const [digits, setDigits] = useState<'6' | '8'>('6');
  const [driftText, setDriftText] = useState('40');
  const [tolerance, setTolerance] = useState<'0' | '1' | '2'>('1');

  const time = timeText.trim() === '' ? NaN : Number(timeText);
  const result = useMemo(() => runTotp({ secret, time, digits: Number(digits), period: PERIOD }), [secret, time, digits]);
  const trace = 'trace' in result ? result.trace : undefined;
  const error = 'error' in result ? result.error : undefined;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? totpTrace(trace) : undefined), [trace]);

  /** Moves the clock. Starts from 0 if the box does not hold a usable time. */
  const shift = (seconds: number) => setTimeText(String(Math.max(0, (Number.isFinite(time) ? Math.floor(time) : 0) + seconds)));

  const drift = driftText.trim() === '' ? NaN : Number(driftText);
  const driftOk = Number.isInteger(drift) && Math.abs(drift) <= 300;
  const driftCheck = useMemo(
    () => (trace && driftOk ? checkDrift(trace.key, trace.time, drift, Number(tolerance), trace.digits, trace.period) : undefined),
    [trace, drift, driftOk, tolerance],
  );

  return (
    <>
      <PageHeader
        tags={['Security', 'Authentication']}
        title="One-time codes (TOTP)"
        aka="time-based one-time password, authenticator app codes"
        summary="The six digits in an authenticator app are not sent to the phone. The phone and the server share a secret, both read the clock, and both work out the same code from the two. A code stolen now is useless a minute or two later."
        stats={[
          { label: 'Time step', value: '30 s' },
          { label: 'Inside', value: 'HMAC-SHA1' },
          { label: 'Code', value: '6 or 8 digits' },
          { label: 'Standard', value: 'RFC 6238' },
          { label: 'Year', value: '2011' },
        ]}
      />

      <Card title="Secret and clock" subtitle="The secret is set up once, usually by scanning a QR code. After that only the clock changes.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Shared secret, in Base32"
            tone="key"
            value={secret}
            onChange={setSecret}
            className="min-w-0 flex-[2] basis-72"
            help="The letters A to Z and the digits 2 to 7. Spaces are ignored."
          />
          <Field label="Clock, in seconds since 1 January 1970" tone="plain" help={Number.isFinite(time) && time >= 0 ? dateOf(time) : undefined} className="basis-64">
            <input type="number" min={0} value={timeText} onChange={(event) => setTimeText(event.target.value)} className={cx(inputClass, 'w-full min-w-0')} />
          </Field>
          <div className="min-w-0">
            <span className="mb-1.5 block text-sm font-medium text-ink">Digits in the code</span>
            <Segmented
              label="Digits in the code"
              options={[
                { id: '6', label: '6' },
                { id: '8', label: '8' },
              ]}
              current={digits}
              onChange={setDigits}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm font-medium text-ink">Move the clock</span>
          <Button onClick={() => shift(-30)}>Back 30 s</Button>
          <Button onClick={() => shift(-1)}>Back 1 s</Button>
          <Button onClick={() => shift(1)}>Forward 1 s</Button>
          <Button onClick={() => shift(30)}>Forward 30 s</Button>
          <Button onClick={() => setTimeText(String(Math.floor(Date.now() / 1000)))}>Set to the time now</Button>
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}
        {trace && <ClockStrip trace={trace} />}

        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setSecret(preset.secret);
                setTimeText(preset.time);
                setDigits(preset.digits as '6' | '8');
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
            <Swatch className="bg-key">Key</Swatch>
            <Swatch className="bg-plain">Clock and counter</Swatch>
            <Swatch className="bg-cyan">HMAC bytes</Swatch>
            <Swatch className="bg-compare">Looked at now</Swatch>
            <Swatch className="bg-violet">The four bytes picked</Swatch>
            <Swatch className="bg-swap">Bit set to 0</Swatch>
            <Swatch className="bg-cipher">The code</Swatch>
            <Swatch className="bg-done">Server agrees</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="One-time codes, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={totpSources} pseudocode={TOTP_PSEUDOCODE} line={current ? current.line : -1} />}>
              <TotpPicture trace={trace} step={player.step} />
              <StepNote>
                {current
                  ? current.note
                  : 'Press play, or step forward, to turn the secret and the clock into a code. Each row of the picture fills in with the real bytes as its stage is reached.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Counter" value={player.step > TOTP_STAGES.indexOf('counter') ? number(trace.counter) : '?'} />
                <Counter label="Seconds left" value={player.step > TOTP_STAGES.indexOf('counter') ? trace.left : '?'} />
                <Counter label="Offset" value={player.step > TOTP_STAGES.indexOf('offset') ? trace.offset : '?'} />
                <Counter label="Code" value={player.step > TOTP_STAGES.indexOf('code') ? trace.code : '?'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <Prose>Fix the secret or the clock above to see the steps.</Prose>
        )}
      </Card>

      <Card title="When the two clocks disagree" subtitle="A phone's clock is rarely exact. The server has to decide how much error to forgive.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <Field label="The phone's clock is ahead by, in seconds" help="Between -300 and 300. A negative number means the phone is behind." className="basis-72">
            <input type="number" value={driftText} onChange={(event) => setDriftText(event.target.value)} className={cx(inputClass, 'w-28')} />
          </Field>
          <div className="min-w-0">
            <span className="mb-1.5 block text-sm font-medium text-ink">Time steps the server accepts either side of its own</span>
            <Segmented
              label="Time steps the server accepts either side of its own"
              options={[
                { id: '0', label: 'None' },
                { id: '1', label: 'One' },
                { id: '2', label: 'Two' },
              ]}
              current={tolerance}
              onChange={setTolerance}
            />
          </div>
        </div>
        {!driftOk && <ErrorNote>Type a whole number of seconds between -300 and 300, for example 40.</ErrorNote>}
        {driftCheck && (
          <div className="mt-5 flex flex-col gap-4">
            <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4" role="group" aria-label="The time steps around the server's own, with the ones it accepts">
              <div className="flex w-max gap-2">
                {driftCheck.windows.map((slot) => (
                  <div
                    key={slot.counter}
                    className={cx(
                      'flex w-36 flex-col gap-1.5 rounded-lg border bg-surface p-3 transition-colors duration-200',
                      slot.accepted ? 'border-done' : 'border-dashed border-line-strong',
                    )}
                  >
                    <span className="font-mono text-sm text-ink-2">counter {number(slot.counter)}</span>
                    <span className={cx('font-mono text-xl leading-tight font-semibold tabular-nums', slot.accepted ? 'text-ink' : 'text-muted')}>{slot.code}</span>
                    <span className="text-sm text-muted">{slot.accepted ? 'Accepted' : 'Refused'}</span>
                    <span className="flex min-h-5 flex-wrap gap-1">
                      {slot.server && <Tag>server</Tag>}
                      {slot.phone && <Tag>phone</Tag>}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <Verdict good={driftCheck.accepted} title={driftCheck.accepted ? `The server accepts ${driftCheck.phoneCode}` : `The server refuses ${driftCheck.phoneCode}`}>
              {driftCheck.phoneCounter === driftCheck.serverCounter
                ? `Both clocks are in time step ${number(driftCheck.serverCounter)}, so the phone shows the code the server expects.`
                : `The phone is in time step ${number(driftCheck.phoneCounter)} and the server in ${number(driftCheck.serverCounter)}. ${
                    driftCheck.accepted
                      ? 'The server also tries the codes of the steps next to its own, and one of them fits.'
                      : 'The server does not look that far from its own step, so the honest user is locked out.'
                  }`}{' '}
              With this setting one code stays usable for {driftCheck.lifetime} seconds. That is also how long a thief who sees the code has to use it.
            </Verdict>
          </div>
        )}
      </Card>

      <HowItWorks
        steps={[
          'When you turn on two-step login, the server makes a random secret and shows it as a QR code. The app stores it. From then on both sides hold the same key and it is never sent again.',
          'Both sides divide the time in seconds by 30 and drop the remainder. That counter is the same for everyone on Earth for 30 seconds, then goes up by one.',
          'The counter is signed with HMAC-SHA1 under the key. HMAC is a hash that only a holder of the key can work out, so the 20 bytes look random to anyone else.',
          'Dynamic truncation cuts a code out of the 20 bytes: the last four bits pick a position, the four bytes there become a number, and its last six digits are the code.',
          'The server does the same sum and compares. It never stores the codes, and a code tells an eavesdropper nothing about the key or about the next code.',
          'A code can still be phished: a fake login page can pass it on within its 30 seconds. One-time codes stop stolen passwords from being enough, not every attack.',
        ]}
      />
    </>
  );
}
