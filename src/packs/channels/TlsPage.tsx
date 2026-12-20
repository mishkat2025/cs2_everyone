// The TLS handshake page: the messages as a sequence diagram, what the client,
// the server and an eavesdropper each hold, and what crosses the wire.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Button,
  Card,
  ErrorNote,
  HowItWorks,
  Legend,
  NumberField,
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
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { Holdings, SequenceDiagram, type Lane } from './pictures';
import { MAX_REQUEST, SITE, runTls, type TlsFault, type TlsStep, type WireRecord } from './tls';
import { hex2 } from './toy';
import { tlsTrace } from './trace';

interface Preset {
  label: string;
  p: string;
  g: string;
  a: string;
  b: string;
  request: string;
  fault: TlsFault;
}

const PRESETS: Preset[] = [
  { label: 'A normal handshake', p: '23', g: '5', a: '6', b: '15', request: 'GET /basket', fault: 'none' },
  { label: 'An impostor with a copied certificate', p: '23', g: '5', a: '6', b: '15', request: 'GET /basket', fault: 'impostor' },
  { label: 'A key share changed on the wire', p: '23', g: '5', a: '6', b: '15', request: 'GET /basket', fault: 'tamper' },
  { label: 'Bigger numbers: p = 7919', p: '7919', g: '7', a: '1234', b: '4321', request: 'GET /orders?page=2', fault: 'none' },
];

/** The parts of the handshake, and the failure each one is there to stop. */
const PARTS: { name: string; stops: string; fault?: TlsFault; button?: string }[] = [
  {
    name: 'Key shares',
    stops: 'Listening in. The key is computed on each side from a private number that is never sent.',
    fault: 'none',
    button: 'Show the normal handshake',
  },
  {
    name: 'Certificate',
    stops: 'Not knowing whose key this is. An authority the browser trusts has signed the name and the public key together.',
  },
  {
    name: 'CertificateVerify',
    stops: 'Impostors. A copied certificate is useless without the private key needed to sign this connection.',
    fault: 'impostor',
    button: 'Show an impostor',
  },
  {
    name: 'Finished',
    stops: 'Tampering. Any change to an earlier message leaves the two sides with different keys and check values.',
    fault: 'tamper',
    button: 'Show a changed key share',
  },
];

const NO_STEPS: TlsStep[] = [];
/** How many encrypted bytes of a record are written out before the rest is summed up. */
const SHOWN_BYTES = 28;

export function TlsPage() {
  const [p, setP] = useState(PRESETS[0].p);
  const [g, setG] = useState(PRESETS[0].g);
  const [a, setA] = useState(PRESETS[0].a);
  const [b, setB] = useState(PRESETS[0].b);
  const [request, setRequest] = useState(PRESETS[0].request);
  const [fault, setFault] = useState<TlsFault>('none');

  const { trace, error, log } = useMemo(() => {
    // An empty box must not count as the number 0.
    const number = (text: string) => (text.trim() === '' ? NaN : Number(text));
    const input = { p: number(p), g: number(g), a: number(a), b: number(b), request, fault };
    const result = runTls(input);
    return { ...result, log: result.trace ? tlsTrace(input, result.trace) : undefined };
  }, [p, g, a, b, request, fault]);

  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const rows = useMemo(() => steps.map((step) => step.row), [steps]);

  const server: Lane =
    fault === 'impostor' ? { name: 'Impostor', sub: `claims to be ${SITE}`, attacker: true } : { name: 'Server', sub: SITE };
  const lanes: Lane[] = [{ name: 'Client', sub: 'your browser' }, server];
  const parties: Lane[] = [lanes[0], { name: 'Eavesdropper', sub: 'listens on the wire', attacker: true }, server];
  // Newest first, so the message of the current step is always at the top of the list.
  const records = trace ? trace.wire.filter((record) => record.since <= player.step).reverse() : [];

  const load = (preset: Preset) => {
    setP(preset.p);
    setG(preset.g);
    setA(preset.a);
    setB(preset.b);
    setRequest(preset.request);
    setFault(preset.fault);
  };

  return (
    <>
      <PageHeader
        tags={['Security', 'Secure channels']}
        title="TLS handshake"
        aka="the start of every https connection"
        summary="Before a browser sends anything private, it and the server agree on a fresh key and the server proves who it is. TLS 1.3 does both in one round trip, and encrypts everything after the first two messages."
        stats={[
          { label: 'Version', value: 'TLS 1.3 (2018)' },
          { label: 'Round trips', value: '1' },
          { label: 'Key exchange', value: 'fresh Diffie-Hellman' },
          { label: 'Readable on the wire', value: 'only the two hellos' },
        ]}
        simplified="The message order follows TLS 1.3, but the numbers are toys: a small Diffie-Hellman prime, a toy hash, textbook RSA with tiny keys and a toy keystream in place of real groups, SHA-256, 2048-bit keys and AES-GCM. Separate keys for each direction, the site name a real ClientHello carries and a few housekeeping messages are left out."
      />

      <Card title="The connection">
        <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
          <NumberField label="Prime p" value={p} onChange={setP} tone="plain" />
          <NumberField label="Generator g" value={g} onChange={setG} tone="plain" />
          <NumberField label="Client's private a" value={a} onChange={setA} />
          <NumberField label="Server's private b" value={b} onChange={setB} />
          <TextField
            label="The request to protect"
            value={request}
            onChange={setRequest}
            tone="plain"
            maxLength={MAX_REQUEST}
            className="min-w-0 flex-1 basis-64"
            help={`Sent once the channel is open. Up to ${MAX_REQUEST} characters.`}
          />
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-x-10 gap-y-4 border-t border-line pt-5">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">What goes wrong</span>
            <Segmented
              label="What goes wrong"
              options={[
                { id: 'none', label: 'Nothing' },
                { id: 'impostor', label: 'Impostor server' },
                { id: 'tamper', label: 'Changed key share' },
              ]}
              current={fault}
              onChange={setFault}
            />
          </div>
          <div className="min-w-0">
            <span className="mb-1.5 block text-sm font-medium text-ink">Try an example</span>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <PresetButton key={preset.label} onClick={() => load(preset)}>
                  {preset.label}
                </PresetButton>
              ))}
            </div>
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-plain">Readable on the wire</Swatch>
            <Swatch className="bg-cipher">Encrypted</Swatch>
            <Swatch className="bg-key">Secret or verified</Swatch>
            <Swatch className="bg-danger">Changed, failed or an attacker</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="TLS handshake, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout>
              <div className="grid gap-5 2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <div className="flex min-w-0 flex-col gap-4">
                  <SequenceDiagram lanes={lanes} rows={rows} shown={player.step} label="Sequence diagram of the TLS handshake between the client and the server" />
                  <StepNote error={current?.error}>
                    {current ? current.note : `Press play, or step forward, to watch a browser open a private channel to ${SITE} one message at a time.`}
                  </StepNote>
                  {log && <StepLog trace={log} player={player} />}
                </div>

                <div className="flex min-w-0 flex-col gap-4">
                  <Panel title="On the wire" hint="what somebody listening in sees, newest first">
                    {records.length === 0 ? (
                      <p className="m-0 py-1 text-sm text-muted">Nothing has been sent yet.</p>
                    ) : (
                      <ol className="scroll-thin m-0 flex max-h-[26rem] list-none flex-col gap-2 overflow-y-auto p-0">
                        {records.map((record) => (
                          <WireItem key={record.since} record={record} current={record.since === player.step} />
                        ))}
                      </ol>
                    )}
                  </Panel>
                  <Holdings parties={parties} items={trace.holdings} step={player.step} />
                </div>
              </div>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the values above to see the steps.</p>
        )}
      </Card>

      <Card title="What each part is for" subtitle="Take one away and a different attack works.">
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {PARTS.map((part) => (
            <div key={part.name} className="flex min-w-0 flex-col items-start gap-2 rounded-lg border border-line bg-sunken p-4">
              <h3 className="m-0 font-mono text-base font-semibold text-ink">{part.name}</h3>
              <p className="m-0 flex-1 text-sm leading-relaxed text-ink-2">{part.stops}</p>
              {part.fault && part.button && <Button onClick={() => setFault(part.fault!)}>{part.button}</Button>}
            </div>
          ))}
        </div>
      </Card>

      <HowItWorks
        steps={[
          'The client opens with ClientHello and already includes a Diffie-Hellman key share, so no time is lost asking first.',
          'The server answers with ServerHello and its own key share. Each side combines the other share with its own private number and gets the same secret. A listener has both shares but no private number.',
          'Everything after ServerHello is encrypted with a key made from that secret and a hash of the two hellos.',
          'The certificate ties a public key to the name of the site. A certificate authority that the browser already trusts has signed it.',
          'CertificateVerify is a signature over the whole conversation so far, made with the private key that matches the certificate. It proves the server holds that key, here and now.',
          'Each side then sends Finished, a check value over every message. If anything was changed on the way, the values differ and the handshake stops.',
          'The data itself uses a second, fresh key. Real TLS also keeps separate keys for each direction and sends a few housekeeping messages that are left out here.',
        ]}
      />
    </>
  );
}

/** One message as the eavesdropper sees it: the readable text, or the encrypted bytes. */
function WireItem({ record, current }: { record: WireRecord; current: boolean }) {
  const bytes = record.bytes ?? [];
  const hidden = bytes.length - SHOWN_BYTES;
  return (
    <li className={cx('rounded-md border px-3 py-2 transition-colors duration-200', current ? 'border-accent bg-accent-soft' : 'border-line bg-surface')}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-semibold text-ink">{record.name}</span>
        {current && <Tag>now</Tag>}
        <span className="text-sm text-muted">{record.from === 'Client' ? 'client to server' : 'server to client'}</span>
        <span className={cx('rounded-sm border px-1.5 text-sm text-ink', record.readable ? 'border-plain bg-plain-soft' : 'border-cipher bg-cipher-soft')}>
          {record.readable ? 'readable' : `encrypted, ${bytes.length} bytes`}
        </span>
      </div>
      <p
        className={cx(
          'm-0 mt-1.5 rounded-sm border px-2 py-1 font-mono text-sm leading-relaxed break-words text-ink',
          record.readable ? 'border-plain bg-plain-soft' : 'border-cipher bg-cipher-soft',
        )}
      >
        {record.readable
          ? record.text
          : `${bytes.slice(0, SHOWN_BYTES).map(hex2).join(' ')}${hidden > 0 ? ` and ${hidden} more` : ''}`}
      </p>
      <p className="m-0 mt-1 text-sm text-ink-2">{record.learns}</p>
    </li>
  );
}
