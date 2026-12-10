// The public-key pack: ElGamal, elliptic curves, signatures, and the number
// theory and secret sharing that sit beside them.

import type { PackTopic } from '../../topic';
import { ElGamalPage } from './ElGamalPage';
import { CrtPage } from './CrtPage';
import { EllipticCurvePage } from './EllipticCurvePage';
import { MillerRabinPage } from './MillerRabinPage';
import { ShamirPage } from './ShamirPage';
import { SignaturePage } from './SignaturePage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'elgamal',
    name: 'ElGamal encryption',
    group: 'Public-key cryptography',
    summary:
      'Public-key encryption built on Diffie-Hellman. A fresh random number goes into every message, so the same message never encrypts the same way twice.',
    keywords: 'el gamal discrete logarithm randomised encryption ephemeral key nonce reuse',
    render: () => <ElGamalPage />,
  },
  {
    id: 'elliptic-curves',
    name: 'Elliptic curves',
    group: 'Public-key cryptography',
    summary:
      'Points on a curve over a small prime field can be added together. See every point on a grid, add and double them, and run a key exchange on the curve.',
    keywords: 'ecc ecdh point addition doubling scalar multiplication double and add point at infinity curve25519 p-256',
    render: () => <EllipticCurvePage />,
  },
  {
    id: 'digital-signatures',
    name: 'Digital signatures',
    group: 'Public-key cryptography',
    summary:
      'A number only the private key can make and anyone can check with the public key. It shows a message has not changed since it was signed, and who signed it.',
    keywords: 'rsa signature sign verify hash sha-256 authenticity integrity non-repudiation forgery certificate',
    render: () => <SignaturePage />,
  },
  {
    id: 'miller-rabin',
    name: 'Miller-Rabin primality test',
    group: 'Number theory',
    summary:
      'Decides whether a large number is prime without factoring it, by squaring towards n − 1. It is how every RSA key finds its primes.',
    keywords: 'primality prime test witness strong liar fermat carmichael 561 probabilistic pseudoprime',
    render: () => <MillerRabinPage />,
  },
  {
    id: 'chinese-remainder',
    name: 'Chinese remainder theorem',
    group: 'Number theory',
    summary:
      'Rebuilds a number from its remainders after dividing by a few coprime moduli. RSA uses it to decrypt with p and q separately, about four times faster.',
    keywords: 'crt congruence modulus remainder sunzi coprime garner rsa-crt fault attack bellcore',
    render: () => <CrtPage />,
  },
  {
    id: 'secret-sharing',
    name: 'Shamir secret sharing',
    group: 'Secret sharing',
    summary:
      'Splits a secret into n shares so that any k of them rebuild it and fewer reveal nothing. Each share is a point on a random polynomial.',
    keywords: 'shamir threshold k of n shares polynomial lagrange interpolation finite field key backup',
    render: () => <ShamirPage />,
  },
];
