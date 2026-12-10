import type { ComponentType } from 'react';
import { DiffieHellmanLab } from './DiffieHellmanLab';
import { HashLab } from './HashLab';
import { RsaLab } from './RsaLab';

/**
 * A "lab" is a topic with its own page layout. The classical ciphers all
 * share one page (CipherPage); these do not fit that mould, so each one
 * brings its own component.
 */
export interface Lab {
  id: string;
  name: string;
  group: string;
  /** One or two plain sentences for the home page and the search. */
  summary: string;
  component: ComponentType;
}

export const labs: Lab[] = [
  {
    id: 'rsa',
    name: 'RSA',
    group: 'Public-key cryptography',
    summary: 'Two keys made from two primes: anyone can lock a message with the public key, and only the private key opens it.',
    component: RsaLab,
  },
  {
    id: 'diffie-hellman',
    name: 'Diffie-Hellman key exchange',
    group: 'Public-key cryptography',
    summary: 'Two people agree on a shared secret over a line that anyone can listen to, without ever sending the secret.',
    component: DiffieHellmanLab,
  },
  {
    id: 'sha-256',
    name: 'SHA-256 hashing',
    group: 'Hashes and integrity',
    summary: 'Turns a message of any length into a 256-bit fingerprint. Change one letter and about half the bits flip.',
    component: HashLab,
  },
];

export const findLab = (id: string) => labs.find((lab) => lab.id === id);
