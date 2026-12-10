// The secure-channel topics: how two machines agree on a key over a wire
// that anyone can listen to, and how each side knows who is on the other end.

import type { PackTopic } from '../../topic';
import { CertPage } from './CertPage';
import { ForwardPage } from './ForwardPage';
import { MitmPage } from './MitmPage';
import { TlsPage } from './TlsPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'tls-handshake',
    name: 'TLS handshake',
    group: 'Secure channels',
    summary:
      'How a browser and a server agree on a fresh key and check who is who, one message at a time. Everything after the first two messages is encrypted.',
    keywords: 'tls ssl https handshake clienthello serverhello key share certificate finished 1.3 eavesdropper',
    render: () => <TlsPage />,
  },
  {
    id: 'man-in-the-middle',
    name: 'Man in the middle',
    group: 'Secure channels',
    summary:
      'An attacker on the wire swaps in her own key-exchange values and ends up sharing one key with each side. Signed key shares catch the swap.',
    keywords: 'mitm on-path attack diffie-hellman interception mallory authentication signature',
    render: () => <MitmPage />,
  },
  {
    id: 'certificate-chain',
    name: 'Certificate chains',
    group: 'Secure channels',
    summary:
      'How a browser decides to trust a site: it follows signatures from the site certificate up to a root it already has, checking names and dates on the way.',
    keywords: 'certificate x.509 pki chain of trust root ca intermediate issuer signature expired self-signed https padlock',
    render: () => <CertPage />,
  },
  {
    id: 'forward-secrecy',
    name: 'Forward secrecy',
    group: 'Secure channels',
    summary:
      'Why a key stolen today should not unlock traffic recorded last year: fresh Diffie-Hellman keys per session, compared with sending the key under RSA.',
    keywords: 'forward secrecy pfs perfect ephemeral diffie-hellman dhe ecdhe rsa key transport record now decrypt later long-term key',
    render: () => <ForwardPage />,
  },
];
