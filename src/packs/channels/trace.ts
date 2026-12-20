// Wraps the secure-channel pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// page's own `run` function stays the only place where its steps are made. The picture of a step is the step
// itself (its row of the sequence diagram, or its marks and focus, or its session), which is all the page reads
// to draw it. The sentences come from the steps' own notes.

import type { Trace, TraceStep } from '../../engine/trace';
import type { CertInput, CertStep, CertTrace, Verdict } from './certs';
import type { FsInput, FsStep, FsTrace, KeyDesign } from './forward';
import type { MitmInput, MitmStep, MitmTrace } from './mitm';
import type { SeqRow } from './seq';
import type { TlsInput, TlsStep, TlsTrace } from './tls';

/** Wraps a list of steps: one sentence per step from its note, and a short "next" built from the next step. */
function wrap<S extends { note: string }, E>(
  steps: S[],
  event: (step: S) => E,
  counters: (step: S, i: number) => Record<string, number>,
  upNext: (step: S) => string,
): TraceStep<S, E>[] {
  const total = steps.length;
  return steps.map((step, i) => {
    const following = steps[i + 1];
    return {
      index: i + 1,
      event: event(step),
      change: step,
      counters: counters(step, i),
      explain: { what: step.note, next: following ? upNext(following) : undefined },
      a11y: `Step ${i + 1} of ${total}: ${step.note}`,
    };
  });
}

/** Running count of the steps so far for which `test` holds. */
function tally<S>(steps: S[], test: (step: S) => boolean): number[] {
  let count = 0;
  return steps.map((step) => (test(step) ? ++count : count));
}

/** Ends a sentence with a full stop unless it already has one. */
const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/** Possessive of a lane name: "the client's", "Alice's". */
const whose = (name: string) => `${name}'s`;

/**
 * The words for a row of a sequence diagram, as "next" in the text version. Lanes are named by `names`.
 * The braces and brackets of the TLS labels ({Certificate}, [Application data]) mark encryption in the diagram;
 * the row's own `sub` already says that in words, so they are dropped from the sentence.
 */
function rowNext(row: SeqRow, names: string[]): string {
  if (row.kind === 'message') return `Next, ${names[row.from]} sends ${row.label.replace(/[{}[\]]/g, '')} (${row.sub}).`;
  if (row.kind === 'note') return sentence(`Next, on ${whose(names[row.lane])} side: ${row.lines.join('; ')}`);
  // A banner can come in the middle (the application key, a detected swap) as well as at the end.
  return sentence(`Next: ${row.lines.join(' ')}`);
}

export type RowEvent = { type: SeqRow['kind']; from?: number; to?: number; lane?: number; error: boolean };

function rowEvent(step: { row: SeqRow; error?: boolean }): RowEvent {
  const { row } = step;
  const error = step.error === true;
  if (row.kind === 'message') return { type: 'message', from: row.from, to: row.to, error };
  if (row.kind === 'note') return { type: 'note', lane: row.lane, error };
  return { type: 'banner', error };
}

/** The picture before anything has happened: an empty row. */
const EMPTY_ROW_STEP = { note: '', row: { kind: 'banner', lines: [], tone: 'neutral' } as SeqRow };

// ---------------------------------------------------------------- TLS handshake

export type TlsTraceShape = Trace<TlsInput, TlsStep, RowEvent>;

export function tlsTrace(input: TlsInput, run: TlsTrace): TlsTraceShape {
  const names = ['the client', input.fault === 'impostor' ? 'the impostor' : 'the server'];
  const messages = tally(run.steps, (step) => step.row.kind === 'message');
  // Each message that crosses the wire is recorded by the step that sends it.
  const encrypted = run.steps.map((_, i) => run.wire.filter((record) => !record.readable && record.since <= i + 1).length);
  const steps = wrap(
    run.steps,
    rowEvent,
    (_, i) => ({ messages: messages[i], encryptedOnWire: encrypted[i] }),
    (step) => rowNext(step.row, names),
  );
  return {
    id: 'tls-handshake',
    version: 1,
    input,
    initial: EMPTY_ROW_STEP,
    steps,
    result: {
      summary:
        run.outcome === 'open'
          ? `The channel is open with the application key ${run.applicationKey}. The server read "${run.requestRead}" and the client read "${run.replyRead}"; somebody listening in saw the key shares ${run.A} and ${run.B} and then only encrypted bytes.`
          : `The handshake was aborted before any application data was sent. ${run.reason}`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Man in the middle

export type MitmTraceShape = Trace<MitmInput, MitmStep, RowEvent>;

const MITM_NAMES = ['Alice', 'Mallory', 'Bob'];

export function mitmTrace(input: MitmInput, run: MitmTrace): MitmTraceShape {
  const messages = tally(run.steps, (step) => step.row.kind === 'message');
  const failed = tally(run.steps, (step) => step.error === true);
  const steps = wrap(
    run.steps,
    rowEvent,
    (_, i) => ({ messages: messages[i], failedChecks: failed[i] }),
    (step) => rowNext(step.row, MITM_NAMES),
  );
  return {
    id: 'man-in-the-middle',
    version: 1,
    input,
    initial: EMPTY_ROW_STEP,
    steps,
    result: {
      summary: run.malloryKeys
        ? `Nobody checked the key shares. Mallory shares key ${run.malloryKeys.withAlice} with Alice and key ${run.malloryKeys.withBob} with Bob, so Alice wrote "${input.message}" and Bob read "${run.received}".`
        : `The signed key shares caught the swap. Alice and Bob share key ${run.keyAlice}, Mallory cannot work it out, and Bob read "${run.received}", exactly what Alice wrote.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Certificate chains

export type CertEvent = { type: 'check'; line: number; error: boolean; verdict?: Verdict };
export type CertTraceShape = Trace<{ site: string; today: string; chain: string[] }, CertStep, CertEvent>;

/** What each line of the pseudocode does, for "next". */
const certNext: Record<number, string> = {
  1: 'the name on the site certificate is checked',
  3: 'the dates of the certificate are checked',
  4: 'the browser looks for the issuer in its trust store',
  5: 'the browser takes the issuer from the next certificate the server sent',
  6: 'the browser finds that nobody it knows vouches for the certificate',
  7: 'the browser hashes the fields of the certificate',
  8: 'the browser opens the signature with the issuer\'s public key',
  9: 'the browser checks whether the issuer is a root it trusts',
};

export function certTrace(input: CertInput, run: CertTrace): CertTraceShape {
  const steps = wrap(
    run.steps,
    (step): CertEvent => ({ type: 'check', line: step.line, error: step.error === true, ...(step.verdict ? { verdict: step.verdict } : {}) }),
    (step) => ({ checksPassed: step.passed, signaturesVerified: Object.values(step.links).filter((mark) => mark === 'pass').length }),
    (step) => `Next, ${certNext[step.line] ?? 'the next check'}.`,
  );
  const root = input.trusted.find((cert) => cert.id === run.anchor);
  return {
    id: 'certificate-chain',
    version: 1,
    input: { site: input.site, today: input.today, chain: input.chain.map((cert) => cert.subject) },
    initial: { line: -1, note: '', focus: [], marks: {}, links: {}, passed: 0 },
    steps,
    result: {
      summary:
        run.verdict === 'trusted'
          ? `The chain ends at ${root?.subject ?? 'a trusted root'}, every check passed, and the browser shows the page with a padlock.`
          : `The browser shows a warning page: ${run.verdict}. ${run.steps.at(-1)!.note}`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Forward secrecy

export type FsEvent = { type: 'session' | 'theft' | 'summary'; session: number; line: number };
export type FsTraceShape = Trace<FsInput, FsStep, FsEvent>;

export function forwardTrace(input: FsInput, run: FsTrace): FsTraceShape {
  const last = run.steps.length;
  const steps = wrap(
    run.steps,
    (step): FsEvent => ({ type: step.session > 0 ? 'session' : run.steps.indexOf(step) + 1 === run.stolenAt ? 'theft' : 'summary', session: step.session, line: step.line }),
    // The same counts the page shows under the picture.
    (_, i) => ({
      sessionsRecorded: run.sessions.filter((session) => i + 1 >= session.sentAt).length,
      openedByEve: run.sessions.filter((session) => session.opened && session.attackAt > 0 && i + 1 >= session.attackAt).length,
      keysStolen: i + 1 >= run.stolenAt ? 1 : 0,
    }),
    (step) => {
      const at = run.steps.indexOf(step) + 1;
      if (at === run.stolenAt) return 'Next, Eve steals the server\'s long-term private key.';
      if (at === last) return 'Next, the outcome.';
      if (at > run.stolenAt) return `Next, Eve tries the stolen key on session ${step.session}.`;
      // The step before this one belongs to another session (or there is none): this one starts a session.
      return run.steps[at - 2]?.session === step.session ? `Next, session ${step.session} goes on.` : `Next, session ${step.session} begins.`;
    },
  );
  const how: Record<KeyDesign, string> = {
    rsa: `Eve opened ${run.openedCount} of the ${run.sessions.length} recorded sessions with the stolen long-term key, because every session key crossed the wire locked with it.`,
    dhe: `Eve opened ${run.openedCount} of the ${run.sessions.length} recorded sessions: each session key came from two private numbers that were deleted, and the stolen key only ever signed.`,
  };
  return {
    id: 'forward-secrecy',
    version: 1,
    input,
    initial: { line: -1, note: '', session: 0 },
    steps,
    result: { summary: how[run.design], stats: steps.at(-1)!.counters },
  };
}
