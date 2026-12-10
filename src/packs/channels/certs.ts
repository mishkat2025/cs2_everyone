// Certificate chains with toy numbers: a browser checks the certificate a
// site sends, then the certificate of whoever signed it, and so on until it
// reaches a root it already trusts. Every check is one step. No React here.
//
// A certificate here is six fields and a signature. The signature is textbook
// RSA over the toy hash of the fields, made with the issuer's private key.

import { rsaKeys, type RsaKeys } from '../../labs/numberTheory';
import { checkSignature, sign } from './toy';

export interface Certificate {
  /** A name for the picture and for React keys: c0, c1 ... for the chain, r0, r1 ... for trusted roots. */
  id: string;
  /** Who the certificate is about, and who signed it. */
  subject: string;
  issuer: string;
  /** The first and last day it is valid, as YYYY-MM-DD. */
  from: string;
  to: string;
  /** The subject's public key. */
  n: number;
  e: number;
  /** hash(fields)^d mod n, computed with the issuer's private key. */
  signature: number;
}

/** The text that is hashed and signed: every field except the signature. */
export const certificateBody = (cert: Omit<Certificate, 'id' | 'signature'>) =>
  `${cert.subject}|${cert.issuer}|${cert.from}|${cert.to}|${cert.n}|${cert.e}`;

/** Makes a certificate for `subject` and signs it with the issuer's private key. */
export function issue(id: string, subject: string, key: RsaKeys, issuer: string, issuerKey: RsaKeys, from: string, to: string): Certificate {
  const fields = { subject, issuer, from, to, n: key.n, e: key.e };
  return { id, ...fields, signature: sign(certificateBody(fields), issuerKey.d, issuerKey.n) };
}

/* ---------- the cast: key pairs and the certificates built from them ---------- */

export const KEYS = {
  root: rsaKeys(61, 53, 17),
  issuing: rsaKeys(53, 59, 3),
  site: rsaKeys(47, 71, 79),
  otherRoot: rsaKeys(67, 73, 5),
  shadyRoot: rsaKeys(43, 59, 5),
  shadyIssuing: rsaKeys(41, 67, 7),
  attacker: rsaKeys(37, 89, 5),
};

/** The roots the browser already has. Root certificates sign themselves: trust in them comes from being in this list. */
export const TRUSTED: Certificate[] = [
  issue('r0', 'Example Root CA', KEYS.root, 'Example Root CA', KEYS.root, '2015-01-01', '2040-01-01'),
  issue('r1', 'Globe Trust Root', KEYS.otherRoot, 'Globe Trust Root', KEYS.otherRoot, '2018-06-01', '2038-06-01'),
];

const issuingCert = issue('c1', 'Example Issuing CA', KEYS.issuing, 'Example Root CA', KEYS.root, '2022-03-01', '2032-03-01');
const goodSite = issue('c0', 'shop.example.com', KEYS.site, 'Example Issuing CA', KEYS.issuing, '2026-01-10', '2027-01-10');

export type ChainId = 'valid' | 'expired' | 'other-name' | 'self-signed' | 'tampered' | 'unknown-issuer';

/** The chains a server can send on this page. The first certificate is always the site's own. */
export const CHAINS: Record<ChainId, { label: string; about: string; chain: Certificate[] }> = {
  valid: {
    label: 'A proper chain',
    about: 'The site certificate is signed by an issuing authority, which is signed by a root the browser trusts.',
    chain: [goodSite, issuingCert],
  },
  expired: {
    label: 'An expired certificate',
    about: 'The same site, but its certificate ran out in May 2025 and was never renewed.',
    chain: [issue('c0', 'shop.example.com', KEYS.site, 'Example Issuing CA', KEYS.issuing, '2024-05-01', '2025-05-01'), issuingCert],
  },
  'other-name': {
    label: 'A certificate for another site',
    about: 'A real, correctly signed certificate, but it was issued to www.example.org.',
    chain: [issue('c0', 'www.example.org', KEYS.site, 'Example Issuing CA', KEYS.issuing, '2026-01-10', '2027-01-10'), issuingCert],
  },
  'self-signed': {
    label: 'A self-signed certificate',
    about: 'The site signed its own certificate. Anybody can make one of these for any name.',
    chain: [issue('c0', 'shop.example.com', KEYS.site, 'shop.example.com', KEYS.site, '2026-01-10', '2027-01-10')],
  },
  tampered: {
    label: 'A tampered certificate',
    about: 'An attacker took the real certificate and put his own public key in it. The signature is the old one.',
    chain: [{ ...goodSite, n: KEYS.attacker.n, e: KEYS.attacker.e }, issuingCert],
  },
  'unknown-issuer': {
    label: 'An unknown authority',
    about: 'Every signature in this chain is correct, but it ends at a root that is not in the browser.',
    chain: [
      issue('c0', 'shop.example.com', KEYS.site, 'Shady Issuing CA', KEYS.shadyIssuing, '2026-01-10', '2027-01-10'),
      issue('c1', 'Shady Issuing CA', KEYS.shadyIssuing, 'Shady Root CA', KEYS.shadyRoot, '2023-01-01', '2033-01-01'),
      issue('c2', 'Shady Root CA', KEYS.shadyRoot, 'Shady Root CA', KEYS.shadyRoot, '2020-01-01', '2040-01-01'),
    ],
  },
};

/* ---------- the check, step by step ---------- */

export const pseudocode = [
  'verify(chain, site, today, trusted):',
  '  if chain[0].subject ≠ site: return "wrong name"',
  '  for each cert in chain, starting with the site\'s:',
  '    if today is before cert.from or after cert.to: return "out of date"',
  '    issuer ← the trusted root named cert.issuer, if there is one',
  '    if there is none: issuer ← the next cert in chain, if it is named cert.issuer',
  '    if there is still none: return "unknown issuer"',
  '    h ← hash(the fields of cert) mod issuer.n',
  '    if cert.signature^issuer.e mod issuer.n ≠ h: return "bad signature"',
  '    if issuer is a trusted root: return "trusted" if today is within its dates, else "out of date"',
];

export type Verdict = 'trusted' | 'wrong name' | 'out of date' | 'unknown issuer' | 'bad signature';
export type CertField = 'subject' | 'dates' | 'issuer' | 'key' | 'signature';
export type Mark = 'pass' | 'fail';

export interface CertStep {
  line: number;
  note: string;
  error?: boolean;
  /** What is being looked at right now, as "certificate id:field". Also "site", "today" and "store". */
  focus: string[];
  /** Every check made so far, by "certificate id:field". */
  marks: Record<string, Mark>;
  /** The state of the link from a certificate to its issuer, by the certificate's id. */
  links: Record<string, Mark>;
  /** The root the chain ended at, once it is known. */
  anchor?: string;
  /** The numbers of the newest signature check. */
  maths?: { subject: string; issuer: string; body: string; hash: number; opened: number; signature: number; e: number; n: number; done: boolean };
  /** Checks that have passed so far, and certificates fully checked. */
  passed: number;
  /** Set on the last step. */
  verdict?: Verdict;
}

export interface CertInput {
  chain: Certificate[];
  /** The name in the address bar. */
  site: string;
  /** Today's date as YYYY-MM-DD. */
  today: string;
  trusted: Certificate[];
}

export interface CertTrace {
  steps: CertStep[];
  verdict: Verdict;
  /** The id of the trusted root the chain ended at, when it did. */
  anchor?: string;
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

const inDates = (cert: Certificate, today: string) => today >= cert.from && today <= cert.to;

/** The verdict alone, without the steps: the same function as the code samples on the page. */
export function verify(chain: Certificate[], site: string, today: string, trusted: Certificate[]): Verdict {
  if (chain[0].subject !== site) return 'wrong name';
  for (let i = 0; i < chain.length; i++) {
    const cert = chain[i];
    if (!inDates(cert, today)) return 'out of date';
    const root = trusted.find((candidate) => candidate.subject === cert.issuer);
    const issuer = root ?? (i + 1 < chain.length && chain[i + 1].subject === cert.issuer ? chain[i + 1] : undefined);
    if (!issuer) return 'unknown issuer';
    if (!checkSignature(certificateBody(cert), cert.signature, issuer.e, issuer.n).ok) return 'bad signature';
    if (root) return inDates(root, today) ? 'trusted' : 'out of date';
  }
  return 'unknown issuer';
}

export function runChain(input: CertInput): { trace?: CertTrace; error?: string } {
  const site = input.site.trim().toLowerCase();
  const { chain, today, trusted } = input;
  if (site === '') return { error: 'Type the name of the site being visited, for example shop.example.com.' };
  if (site.length > 40 || !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(site)) {
    return { error: 'A site name is letters, digits and hyphens joined by dots, such as shop.example.com (40 characters at most).' };
  }
  if (!isDate(today)) return { error: 'Write the date as year-month-day with digits, for example 2026-06-15.' };
  if (chain.length === 0 || chain.length > 4) return { error: 'The chain needs between one and four certificates.' };

  const steps: CertStep[] = [];
  const marks: Record<string, Mark> = {};
  const links: Record<string, Mark> = {};
  let passed = 0;
  let maths: CertStep['maths'];
  let anchor: string | undefined;
  const add = (line: number, note: string, focus: string[], extra: { error?: boolean; verdict?: Verdict } = {}) =>
    steps.push({ line, note, focus, marks: { ...marks }, links: { ...links }, anchor, maths: maths && { ...maths }, passed, ...extra });
  const finish = (verdict: Verdict): { trace: CertTrace } => ({ trace: { steps, verdict, anchor } });
  const pass = (key: string) => {
    marks[key] = 'pass';
    passed++;
  };

  /* The name is checked once, on the site's own certificate. */
  const leaf = chain[0];
  if (leaf.subject !== site) {
    marks[`${leaf.id}:subject`] = 'fail';
    add(1, `The address bar says ${site}, but this certificate was issued to ${leaf.subject}. A valid certificate for another site proves nothing about this one.`, [`${leaf.id}:subject`, 'site'], {
      error: true,
      verdict: 'wrong name',
    });
    return finish('wrong name');
  }
  pass(`${leaf.id}:subject`);
  add(1, `The site certificate is issued to ${leaf.subject}, the name in the address bar. The name matches.`, [`${leaf.id}:subject`, 'site']);

  for (let i = 0; i < chain.length; i++) {
    const cert = chain[i];
    const what = i === 0 ? 'The site certificate' : `The certificate of ${cert.subject}`;

    /* Dates. */
    if (!inDates(cert, today)) {
      marks[`${cert.id}:dates`] = 'fail';
      add(
        3,
        today > cert.to
          ? `${what} was valid until ${cert.to}, and today is ${today}. It has expired.`
          : `${what} only becomes valid on ${cert.from}, and today is ${today}. It is not valid yet.`,
        [`${cert.id}:dates`, 'today'],
        { error: true, verdict: 'out of date' },
      );
      return finish('out of date');
    }
    pass(`${cert.id}:dates`);
    add(3, `${what} is valid from ${cert.from} to ${cert.to}. Today, ${today}, is inside that range.`, [`${cert.id}:dates`, 'today']);

    /* Who signed it? First the roots the browser already has, then the next certificate the server sent. */
    const root = trusted.find((candidate) => candidate.subject === cert.issuer);
    const next = i + 1 < chain.length && chain[i + 1].subject === cert.issuer ? chain[i + 1] : undefined;
    if (root) {
      pass(`${cert.id}:issuer`);
      anchor = root.id;
      add(4, `It says it was signed by ${cert.issuer}. The browser looks in its trust store and finds a root with that name.`, [`${cert.id}:issuer`, `${root.id}:subject`, 'store']);
    } else {
      add(4, `It says it was signed by ${cert.issuer}. The browser looks in its trust store: no root has that name.`, [`${cert.id}:issuer`, 'store']);
      if (next) {
        pass(`${cert.id}:issuer`);
        add(5, `The next certificate the server sent is the one for ${next.subject}. Its public key will be used to check the signature.`, [`${cert.id}:issuer`, `${next.id}:subject`]);
      } else {
        marks[`${cert.id}:issuer`] = 'fail';
        links[cert.id] = 'fail';
        const selfSigned = cert.issuer === cert.subject;
        add(
          6,
          selfSigned
            ? `${cert.subject} signed this certificate itself, and it is not a root the browser trusts. Anybody can sign their own certificate, so the signature proves nothing.`
            : `No certificate for ${cert.issuer} was sent either. Nobody the browser knows vouches for this certificate.`,
          [`${cert.id}:issuer`, 'store'],
          { error: true, verdict: 'unknown issuer' },
        );
        return finish('unknown issuer');
      }
    }
    const issuer = (root ?? next)!;

    /* The signature: hash the fields, open the signature with the issuer's public key, compare. */
    const body = certificateBody(cert);
    const check = checkSignature(body, cert.signature, issuer.e, issuer.n);
    maths = { subject: cert.subject, issuer: issuer.subject, body, hash: check.hash, opened: check.opened, signature: cert.signature, e: issuer.e, n: issuer.n, done: false };
    add(7, `The browser hashes the fields of the certificate itself and reduces the hash mod the issuer's n = ${issuer.n}. It gets ${check.hash}.`, [
      `${cert.id}:subject`,
      `${cert.id}:issuer`,
      `${cert.id}:dates`,
      `${cert.id}:key`,
    ]);
    maths.done = true;
    if (!check.ok) {
      marks[`${cert.id}:signature`] = 'fail';
      links[cert.id] = 'fail';
      add(
        8,
        `It opens the signature with the public key of ${issuer.subject}: ${cert.signature}^${issuer.e} mod ${issuer.n} = ${check.opened}. That is not ${check.hash}, so these are not the fields the issuer signed. Something in the certificate was changed.`,
        [`${cert.id}:signature`, `${issuer.id}:key`],
        { error: true, verdict: 'bad signature' },
      );
      return finish('bad signature');
    }
    pass(`${cert.id}:signature`);
    links[cert.id] = 'pass';
    add(
      8,
      `It opens the signature with the public key of ${issuer.subject}: ${cert.signature}^${issuer.e} mod ${issuer.n} = ${check.opened}. That equals the hash, so ${issuer.subject} really signed exactly these fields.`,
      [`${cert.id}:signature`, `${issuer.id}:key`],
    );

    /* Is the issuer a root? Then the chain is complete. Otherwise go up one. */
    if (root) {
      if (!inDates(root, today)) {
        marks[`${root.id}:dates`] = 'fail';
        add(9, `${root.subject} is in the trust store, but it is only valid from ${root.from} to ${root.to} and today is ${today}.`, [`${root.id}:dates`, 'today'], {
          error: true,
          verdict: 'out of date',
        });
        return finish('out of date');
      }
      pass(`${root.id}:dates`);
      add(
        9,
        `${root.subject} is a root the browser already trusts, and it is within its dates. The chain is complete: ${chain.map((c) => c.subject).join(', then ')}, then ${root.subject}. The browser accepts the site's public key.`,
        [`${root.id}:subject`, `${root.id}:dates`, 'store'],
        { verdict: 'trusted' },
      );
      return finish('trusted');
    }
    add(9, `${issuer.subject} is not a root the browser trusts, so its word is only as good as its own certificate. That one is checked next.`, [`${issuer.id}:subject`]);
  }

  // Not reachable: the last certificate either finds an issuer and returns, or fails above.
  return finish('unknown issuer');
}
