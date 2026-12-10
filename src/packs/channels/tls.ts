// The TLS 1.3 handshake with toy numbers, one message at a time: the two
// hellos carry Diffie-Hellman key shares, everything after them is encrypted,
// the server proves who it is by signing the transcript, and both sides
// confirm with a Finished message that nothing was changed on the way.
//
// The structure follows RFC 8446. The sizes do not: the key exchange uses a
// small prime, the hash is the toy hash and the signature is textbook RSA.
// Both sides are simulated separately, so every check on the page is really
// computed from what that side has seen. No React here.

import { LabError, diffieHellman, modPow, rsaKeys } from '../../labs/numberTheory';
import type { Holding, SeqRow } from './seq';
import { bytesText, checkSignature, hex2, messageProblem, sign, textBytes, toyHash, xorCipher, HASH_MODULUS } from './toy';

export const SITE = 'shop.example.com';
export const REPLY = '200 OK: 2 items';
export const MAX_PRIME = 9973;
export const MAX_REQUEST = 24;

/** The site's long-term key pair. Its public half is inside the certificate. */
export const SERVER_KEY = rsaKeys(61, 53, 17);
/** The certificate authority the browser already trusts. It signed the certificate. */
export const CA_KEY = rsaKeys(53, 59, 3);
/** The key pair of an impostor: it can copy the public certificate, but it can only sign with its own private key. */
export const IMPOSTOR_KEY = rsaKeys(47, 71, 79);

/** What goes wrong, if anything. */
export type TlsFault = 'none' | 'impostor' | 'tamper';

export interface TlsInput {
  p: number;
  g: number;
  /** The private numbers the client and the server pick for this one connection. */
  a: number;
  b: number;
  /** What the client asks for once the channel is open. */
  request: string;
  fault: TlsFault;
}

export interface TlsStep {
  note: string;
  row: SeqRow;
  /** A check failed in this step. */
  error?: boolean;
}

/** One message as it crosses the wire: what somebody listening in gets to see. */
export interface WireRecord {
  /** The step that sends it. */
  since: number;
  from: 'Client' | 'Server';
  name: string;
  readable: boolean;
  /** The message itself when it is readable, otherwise the encrypted bytes. */
  text?: string;
  bytes?: number[];
  /** What the eavesdropper learns from it, in a few words. */
  learns: string;
}

export interface TlsTrace {
  steps: TlsStep[];
  holdings: Holding[];
  wire: WireRecord[];
  /** Whether the channel was opened, and if not, who stopped and why. */
  outcome: 'open' | 'aborted';
  reason?: string;
  A: number;
  /** The server's key share as sent, and as the client received it. */
  B: number;
  receivedB: number;
  secretClient: number;
  secretServer: number;
  handshakeKeyClient: number;
  handshakeKeyServer: number;
  /** Set only when the handshake finished. */
  applicationKey?: number;
  /** What the server read from the client, and the client from the server. */
  requestRead?: string;
  replyRead?: string;
}

// The lanes of the diagram, and the columns of the "who holds what" picture.
const CLIENT = 0;
const SERVER = 1;
const HOLD_CLIENT = 0;
const HOLD_EVE = 1;
const HOLD_SERVER = 2;

/** The two-byte check value at the end of every encrypted record. It depends on the key, so the wrong key never matches. */
export function recordTag(encrypted: number[], key: number): number {
  return (toyHash(encrypted.map(hex2).join('')) + key) % HASH_MODULUS;
}

/** Encrypts one record: the bytes under the keystream, then the check value. */
export function sealRecord(text: string, key: number, counter: number): number[] {
  const encrypted = xorCipher(textBytes(text), key, counter);
  const tag = recordTag(encrypted, key);
  return [...encrypted, tag >> 8, tag & 255];
}

/** Opens a record. Returns null when the check value does not match the key. */
export function openRecord(record: number[], key: number, counter: number): string | null {
  const encrypted = record.slice(0, -2);
  const tag = record[record.length - 2] * 256 + record[record.length - 1];
  if (recordTag(encrypted, key) !== tag) return null;
  return bytesText(xorCipher(encrypted, key, counter));
}

export const handshakeKey = (secret: number, transcript: string) => toyHash(`handshake:${secret}:${toyHash(transcript)}`);
export const applicationKey = (secret: number, transcript: string) => toyHash(`application:${secret}:${toyHash(transcript)}`);
export const finishedMac = (key: number, transcript: string) => toyHash(`finished:${key}:${toyHash(transcript)}`);

export function runTls(input: TlsInput): { trace?: TlsTrace; error?: string } {
  const { p, g, a, b, request, fault } = input;
  if (![p, g, a, b].every(Number.isInteger)) return { error: 'Every number box needs a whole number.' };
  if (p > MAX_PRIME) return { error: `Keep the prime p at ${MAX_PRIME} or below so the numbers fit in the picture.` };
  try {
    diffieHellman(p, g, a, b);
  } catch (caught) {
    if (caught instanceof LabError) return { error: caught.message.replace('Alice', 'The client').replace('Bob', 'The server') };
    throw caught;
  }
  const problem = messageProblem(request, 'The request', MAX_REQUEST);
  if (problem) return { error: problem };

  const steps: TlsStep[] = [];
  const holdings: Holding[] = [];
  const wire: WireRecord[] = [];
  const add = (step: TlsStep, ...gained: Omit<Holding, 'since'>[]) => {
    steps.push(step);
    for (const item of gained) holdings.push({ ...item, since: steps.length });
  };
  const onWire = (record: Omit<WireRecord, 'since'>) => wire.push({ ...record, since: steps.length });

  for (const party of [HOLD_CLIENT, HOLD_EVE, HOLD_SERVER]) holdings.push({ party, label: 'public p, g', value: `${p}, ${g}`, tone: 'plain', since: 0 });
  holdings.push(
    { party: HOLD_CLIENT, label: "the CA's public key (e, n)", value: `${CA_KEY.e}, ${CA_KEY.n}`, tone: 'plain', since: 0 },
    fault === 'impostor'
      ? { party: HOLD_SERVER, label: 'its own signing key d', value: String(IMPOSTOR_KEY.d), tone: 'danger', since: 0 }
      : { party: HOLD_SERVER, label: 'signing key d', value: String(SERVER_KEY.d), tone: 'key', since: 0 },
  );

  /* ---------- the two hellos, in the clear ---------- */

  const A = modPow(g, a, p);
  const B = modPow(g, b, p);
  // An attacker who changes the key share puts some other number in its place.
  const receivedB = fault === 'tamper' ? (B * g) % p : B;

  add(
    {
      note: `The client picks a fresh private number a = ${a} for this connection and computes its key share A = ${g}^${a} mod ${p} = ${A}.`,
      row: { kind: 'note', lane: CLIENT, lines: [`private a = ${a}`, `key share A = g^a mod p = ${A}`], tone: 'neutral' },
    },
    { party: HOLD_CLIENT, label: 'private a', value: String(a), tone: 'key' },
    { party: HOLD_CLIENT, label: 'key share A', value: String(A), tone: 'plain' },
  );

  const clientHello = `ClientHello: TLS 1.3, suite TOY, key share ${A}`;
  add(
    {
      note: `ClientHello: the client says which versions and ciphers it supports and sends its key share A = ${A} straight away. Nothing is encrypted yet, so anyone on the wire can read it.`,
      row: { kind: 'message', from: CLIENT, to: SERVER, label: `ClientHello: key share A = ${A}`, sub: 'in the clear', tone: 'plain' },
    },
    { party: HOLD_EVE, label: 'key share A', value: String(A), tone: 'plain' },
    { party: HOLD_SERVER, label: "client's A", value: String(A), tone: 'plain' },
  );
  onWire({ from: 'Client', name: 'ClientHello', readable: true, text: clientHello, learns: 'Learns A. A real ClientHello also names the site in the clear, so that is seen too.' });

  add(
    {
      note: `The server picks its own fresh private number b = ${b} and computes its key share B = ${g}^${b} mod ${p} = ${B}.`,
      row: { kind: 'note', lane: SERVER, lines: [`private b = ${b}`, `key share B = g^b mod p = ${B}`], tone: 'neutral' },
    },
    { party: HOLD_SERVER, label: 'private b', value: String(b), tone: 'key' },
    { party: HOLD_SERVER, label: 'key share B', value: String(B), tone: 'plain' },
  );

  const serverHello = `ServerHello: TLS 1.3, suite TOY, key share ${B}`;
  const serverHelloSeen = `ServerHello: TLS 1.3, suite TOY, key share ${receivedB}`;
  if (fault === 'tamper') {
    add(
      {
        note: `ServerHello: the server answers with its key share B = ${B}. An attacker on the wire changes the number to ${receivedB} before it reaches the client.`,
        row: {
          kind: 'message',
          from: SERVER,
          to: CLIENT,
          label: `ServerHello: key share ${B} changed to ${receivedB}`,
          sub: 'in the clear, changed on the wire',
          tone: 'danger',
        },
        error: true,
      },
      { party: HOLD_EVE, label: 'key share B', value: String(B), tone: 'plain' },
      { party: HOLD_CLIENT, label: "server's B", value: String(receivedB), tone: 'danger' },
    );
    onWire({ from: 'Server', name: 'ServerHello', readable: true, text: serverHelloSeen, learns: `Readable, so it can also be changed: ${B} became ${receivedB}.` });
  } else {
    add(
      {
        note: `ServerHello: the server picks the version and cipher and sends its key share B = ${B}. This is the last message anyone else can read.`,
        row: { kind: 'message', from: SERVER, to: CLIENT, label: `ServerHello: key share B = ${B}`, sub: 'in the clear', tone: 'plain' },
      },
      { party: HOLD_EVE, label: 'key share B', value: String(B), tone: 'plain' },
      { party: HOLD_CLIENT, label: "server's B", value: String(B), tone: 'plain' },
    );
    onWire({ from: 'Server', name: 'ServerHello', readable: true, text: serverHello, learns: 'Learns B. Has A and B, but neither a nor b.' });
  }

  /* ---------- both sides derive the handshake key ---------- */

  // Each side keeps its own record of the messages so far: the transcript.
  let serverSaw = `${clientHello}|${serverHello}`;
  let clientSaw = `${clientHello}|${serverHelloSeen}`;
  const secretServer = modPow(A, b, p);
  const secretClient = modPow(receivedB, a, p);
  const handshakeKeyServer = handshakeKey(secretServer, serverSaw);
  const handshakeKeyClient = handshakeKey(secretClient, clientSaw);
  // The toy hash has only 65521 values, so now and then two different hellos
  // give the same key by accident. A real hash never would, so say so instead
  // of showing a handshake that fails for the wrong reason.
  if (fault === 'tamper' && handshakeKeyClient === handshakeKeyServer) {
    return {
      error: `With these numbers the small toy hash happens to give both sides the same handshake key ${handshakeKeyServer}, although they saw different hellos. A real hash is far too large for that. Change one of the private numbers.`,
    };
  }

  add(
    {
      note: `The server combines the client's share with its own private number: s = ${A}^${b} mod ${p} = ${secretServer}. It hashes s together with both hellos to get the handshake key ${handshakeKeyServer}.`,
      row: { kind: 'note', lane: SERVER, lines: [`secret s = A^b mod p = ${secretServer}`, `handshake key = ${handshakeKeyServer}`], tone: 'key' },
    },
    { party: HOLD_SERVER, label: 'shared secret s', value: String(secretServer), tone: 'key' },
    { party: HOLD_SERVER, label: 'handshake key', value: String(handshakeKeyServer), tone: 'key' },
  );
  add(
    {
      note:
        `The client does the same from its side: s = ${receivedB}^${a} mod ${p} = ${secretClient}, and from it the handshake key ${handshakeKeyClient}. ` +
        (handshakeKeyClient === handshakeKeyServer
          ? 'Both sides hold the same key, and it never crossed the wire.'
          : 'It is not the key the server has, because the two sides saw different hellos. Neither side knows that yet.'),
      row: { kind: 'note', lane: CLIENT, lines: [`secret s = B^a mod p = ${secretClient}`, `handshake key = ${handshakeKeyClient}`], tone: 'key' },
    },
    { party: HOLD_CLIENT, label: 'shared secret s', value: String(secretClient), tone: 'key' },
    { party: HOLD_CLIENT, label: 'handshake key', value: String(handshakeKeyClient), tone: 'key' },
  );

  const partial = {
    steps,
    holdings,
    wire,
    A,
    B,
    receivedB,
    secretClient,
    secretServer,
    handshakeKeyClient,
    handshakeKeyServer,
  };
  /** Ends the handshake with an alert from the side that found the problem. */
  const abort = (by: typeof CLIENT | typeof SERVER, alert: string, reason: string): { trace: TlsTrace } => {
    const who = by === CLIENT ? 'Client' : 'Server';
    const alertRecord = sealRecord(`Alert: ${alert}`, by === CLIENT ? handshakeKeyClient : handshakeKeyServer, 99);
    add({
      note: `The ${who.toLowerCase()} sends an alert and closes the connection. ${reason}`,
      row: { kind: 'message', from: by, to: by === CLIENT ? SERVER : CLIENT, label: `{Alert: ${alert}}`, sub: 'encrypted, then the connection is closed', tone: 'danger' },
    });
    onWire({ from: who, name: 'Alert', readable: false, bytes: alertRecord, learns: 'Noise, and then the connection ends.' });
    add({
      note: 'The handshake stopped before any application data was sent. Stopping when a check fails, rather than carrying on, is the safe result: the browser shows an error instead of a page.',
      row: { kind: 'banner', lines: ['Handshake aborted. No private data was sent.'], tone: 'danger' },
    });
    return { trace: { ...partial, outcome: 'aborted', reason } };
  };

  /* ---------- the server's encrypted flight: certificate, signature, Finished ---------- */

  let counter = 0;
  const certificateBody = `${SITE}|${SERVER_KEY.n}|${SERVER_KEY.e}`;
  const caSignature = sign(certificateBody, CA_KEY.d, CA_KEY.n);
  const certificate = `Certificate: ${SITE}, key (${SERVER_KEY.e}, ${SERVER_KEY.n}), CA sig ${caSignature}`;
  const certificateRecord = sealRecord(certificate, handshakeKeyServer, counter);
  add({
    note:
      `Certificate: the server sends its certificate, encrypted with the handshake key. It names ${SITE}, carries the site's public key (e = ${SERVER_KEY.e}, n = ${SERVER_KEY.n}) and is signed by a certificate authority.` +
      (fault === 'impostor' ? ' A certificate is public, so an impostor can send a copy of the real one.' : ''),
    row: { kind: 'message', from: SERVER, to: CLIENT, label: `{Certificate} ${certificateRecord.length} bytes`, sub: 'encrypted with the handshake key', tone: 'cipher' },
  });
  onWire({ from: 'Server', name: 'Certificate', readable: false, bytes: certificateRecord, learns: 'Noise. Cannot even see which certificate was sent.' });

  const certificateSeen = openRecord(certificateRecord, handshakeKeyClient, counter);
  if (certificateSeen === null) {
    add({
      note: `The client tries to open the record with its handshake key ${handshakeKeyClient}. The check value at the end of the record was made with ${handshakeKeyServer}, so it does not match. Something between the two sides changed a hello.`,
      row: { kind: 'note', lane: CLIENT, lines: ['record check value is wrong', 'the keys do not agree'], tone: 'danger' },
      error: true,
    });
    return abort(CLIENT, 'bad record', 'A changed key share cannot go unnoticed: the two sides end up with different keys, and the first encrypted record fails its check.');
  }
  counter++;
  serverSaw += `|${certificate}`;
  clientSaw += `|${certificateSeen}`;

  const caCheck = checkSignature(certificateBody, caSignature, CA_KEY.e, CA_KEY.n);
  add(
    {
      note: `The client opens the record and checks the certificate: the name is ${SITE}, the site it asked for, and the authority's signature verifies (${caSignature}^${CA_KEY.e} mod ${CA_KEY.n} = ${caCheck.opened}, the hash of the certificate). It now trusts that the public key belongs to ${SITE}.`,
      row: { kind: 'note', lane: CLIENT, lines: [`name is ${SITE}`, 'CA signature on it is valid'], tone: 'key' },
    },
    { party: HOLD_CLIENT, label: "site's public key (e, n)", value: `${SERVER_KEY.e}, ${SERVER_KEY.n}`, tone: 'plain' },
  );

  // The signature covers everything said so far, so it cannot be replayed from another connection.
  const signer = fault === 'impostor' ? IMPOSTOR_KEY : SERVER_KEY;
  const transcriptSignature = sign(`transcript:${toyHash(serverSaw)}`, signer.d, signer.n);
  if (fault === 'impostor' && checkSignature(`transcript:${toyHash(clientSaw)}`, transcriptSignature, SERVER_KEY.e, SERVER_KEY.n).ok) {
    // The same accident as above, with the tiny signature: the impostor's number happens to pass.
    return {
      error: `With these numbers the impostor's signature ${transcriptSignature} happens to pass the check with the site's small public key. Real keys are far too large for that. Change one of the private numbers.`,
    };
  }
  const verifyMessage = `CertificateVerify: ${transcriptSignature}`;
  const verifyRecord = sealRecord(verifyMessage, handshakeKeyServer, counter);
  add({
    note:
      fault === 'impostor'
        ? `CertificateVerify: the server must sign the transcript (every message so far) with the private key that matches the certificate. The impostor does not have it, so it signs with its own private key instead: ${transcriptSignature}.`
        : `CertificateVerify: the server hashes the transcript (every message so far) and signs the hash with its private key: ${transcriptSignature}. Only the holder of that key can produce this number.`,
    row: {
      kind: 'message',
      from: SERVER,
      to: CLIENT,
      label: `{CertificateVerify: signature ${transcriptSignature}}`,
      sub: 'encrypted: a signature over the transcript',
      tone: fault === 'impostor' ? 'danger' : 'cipher',
    },
  });
  onWire({ from: 'Server', name: 'CertificateVerify', readable: false, bytes: verifyRecord, learns: 'Noise.' });
  counter++;

  const signatureCheck = checkSignature(`transcript:${toyHash(clientSaw)}`, transcriptSignature, SERVER_KEY.e, SERVER_KEY.n);
  if (!signatureCheck.ok) {
    add({
      note: `The client checks the signature with the public key from the certificate: ${transcriptSignature}^${SERVER_KEY.e} mod ${SERVER_KEY.n} = ${signatureCheck.opened}, but its own transcript hashes to ${signatureCheck.hash}. Whoever sent this does not hold the site's private key.`,
      row: { kind: 'note', lane: CLIENT, lines: [`sig^e mod n = ${signatureCheck.opened}`, `transcript hash = ${signatureCheck.hash}: differ`], tone: 'danger' },
      error: true,
    });
    return abort(
      CLIENT,
      'signature does not verify',
      fault === 'impostor'
        ? 'Copying a certificate is easy. Proving ownership of its private key is what the impostor cannot do.'
        : 'The signature covers the transcript, and the two sides did not see the same messages.',
    );
  }
  add({
    note: `The client checks the signature with the public key from the certificate: ${transcriptSignature}^${SERVER_KEY.e} mod ${SERVER_KEY.n} = ${signatureCheck.opened}, and its own transcript hashes to ${signatureCheck.hash}. They match, so the other end holds the private key of ${SITE}.`,
    row: { kind: 'note', lane: CLIENT, lines: [`sig^e mod n = ${signatureCheck.opened}`, `transcript hash = ${signatureCheck.hash}: match`], tone: 'key' },
  });
  serverSaw += `|${verifyMessage}`;
  clientSaw += `|${verifyMessage}`;

  const serverMac = finishedMac(handshakeKeyServer, serverSaw);
  const serverFinished = `Finished: ${serverMac}`;
  const serverFinishedRecord = sealRecord(serverFinished, handshakeKeyServer, counter);
  add({
    note: `Finished: the server sends a check value computed from the handshake key and the whole transcript: ${serverMac}. If any earlier message had been changed, the two sides would compute different values.`,
    row: { kind: 'message', from: SERVER, to: CLIENT, label: `{Finished: check value ${serverMac}}`, sub: 'encrypted: covers every message so far', tone: 'cipher' },
  });
  onWire({ from: 'Server', name: 'Finished', readable: false, bytes: serverFinishedRecord, learns: 'Noise.' });
  counter++;

  const expectedByClient = finishedMac(handshakeKeyClient, clientSaw);
  if (expectedByClient !== serverMac) {
    add({
      note: `The client computes the check value from its own transcript and gets ${expectedByClient}, not ${serverMac}. The two sides did not see the same handshake.`,
      row: { kind: 'note', lane: CLIENT, lines: [`expected ${expectedByClient}`, 'the transcripts differ'], tone: 'danger' },
      error: true,
    });
    return abort(CLIENT, 'Finished does not verify', 'The Finished message exists to catch exactly this: a handshake that was altered in transit.');
  }
  add({
    note: `The client computes the same check value from its own copy of the transcript: ${expectedByClient}. It matches, so both sides saw exactly the same handshake.`,
    row: { kind: 'note', lane: CLIENT, lines: [`expected check value ${expectedByClient}`, 'matches: nothing was changed'], tone: 'key' },
  });
  serverSaw += `|${serverFinished}`;
  clientSaw += `|${serverFinished}`;

  /* ---------- the client's Finished, then the application key ---------- */

  const clientMac = finishedMac(handshakeKeyClient, clientSaw);
  const clientFinishedRecord = sealRecord(`Finished: ${clientMac}`, handshakeKeyClient, counter);
  add({
    note: `Finished: the client sends its own check value, ${clientMac}, over the transcript including the server's Finished.`,
    row: { kind: 'message', from: CLIENT, to: SERVER, label: `{Finished: check value ${clientMac}}`, sub: 'encrypted with the handshake key', tone: 'cipher' },
  });
  onWire({ from: 'Client', name: 'Finished', readable: false, bytes: clientFinishedRecord, learns: 'Noise.' });

  const expectedByServer = finishedMac(handshakeKeyServer, serverSaw);
  if (expectedByServer !== clientMac) {
    add({
      note: `The server computes ${expectedByServer} from its own transcript, not ${clientMac}.`,
      row: { kind: 'note', lane: SERVER, lines: [`expected ${expectedByServer}`, 'the transcripts differ'], tone: 'danger' },
      error: true,
    });
    return abort(SERVER, 'Finished does not verify', 'The two sides did not see the same handshake.');
  }
  add({
    note: `The server checks it the same way and gets ${expectedByServer}. The handshake is complete after one round trip.`,
    row: { kind: 'note', lane: SERVER, lines: [`expected check value ${expectedByServer}`, 'matches: handshake complete'], tone: 'key' },
  });

  const keyClient = applicationKey(secretClient, clientSaw);
  const keyServer = applicationKey(secretServer, serverSaw);
  add(
    {
      note: `Both sides hash the shared secret with the finished transcript to get a new key for the data itself: ${keyServer}. Then they delete a, b and the handshake key, which have done their job.`,
      row: { kind: 'banner', lines: [`Both sides derive the application key ${keyServer}.`], tone: 'key' },
    },
    { party: HOLD_CLIENT, label: 'application key', value: String(keyClient), tone: 'key' },
    { party: HOLD_SERVER, label: 'application key', value: String(keyServer), tone: 'key' },
  );
  for (const item of holdings) {
    if (['private a', 'private b', 'shared secret s', 'handshake key'].includes(item.label)) item.gone = steps.length;
  }

  /* ---------- application data ---------- */

  const requestRecord = sealRecord(request, keyClient, 0);
  add({
    note: `Application data: the client sends its request "${request}", encrypted with the application key.`,
    row: { kind: 'message', from: CLIENT, to: SERVER, label: `[Application data] ${requestRecord.length} bytes`, sub: 'encrypted with the application key', tone: 'cipher' },
  });
  onWire({ from: 'Client', name: 'Application data', readable: false, bytes: requestRecord, learns: 'Noise. Sees the size and the timing, nothing else.' });

  const requestRead = openRecord(requestRecord, keyServer, 0);
  if (requestRead === null) {
    add({
      note: 'The server cannot open the record: its application key is not the one the client used.',
      row: { kind: 'note', lane: SERVER, lines: ['record check value is wrong', 'the keys do not agree'], tone: 'danger' },
      error: true,
    });
    return abort(SERVER, 'bad record', 'The two sides ended up with different keys.');
  }
  add({
    note: `The server opens the record with the same key and reads "${requestRead}".`,
    row: { kind: 'note', lane: SERVER, lines: ['decrypts the request', `"${requestRead}"`], tone: 'key' },
  });

  const replyRecord = sealRecord(REPLY, keyServer, 1);
  add({
    note: `Application data: the server answers "${REPLY}", encrypted with the same application key and the next record number.`,
    row: { kind: 'message', from: SERVER, to: CLIENT, label: `[Application data] ${replyRecord.length} bytes`, sub: 'encrypted with the application key', tone: 'cipher' },
  });
  onWire({ from: 'Server', name: 'Application data', readable: false, bytes: replyRecord, learns: 'Noise.' });

  const replyRead = openRecord(replyRecord, keyClient, 1) ?? '';
  add({
    note: `The client opens the record and reads "${replyRead}".`,
    row: { kind: 'note', lane: CLIENT, lines: ['decrypts the reply', `"${replyRead}"`], tone: 'key' },
  });
  add({
    note: `The channel is open. Somebody listening in saw two key shares, ${A} and ${B}, and then only noise. To get further they would need a or b, and neither ever left its machine.`,
    row: { kind: 'banner', lines: ['Channel open: private, unchanged, and with the real server.'], tone: 'key' },
  });

  return { trace: { ...partial, outcome: 'open', applicationKey: keyServer, requestRead, replyRead } };
}
