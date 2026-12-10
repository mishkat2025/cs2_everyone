// The numbers pack: primes, greatest common divisors, fast powers, number
// bases, negative numbers in binary and square roots by bisection.

import type { PackTopic } from '../../topic';
import { BASES_SUMMARY, BasesPage } from './BasesPage';
import { EUCLID_SUMMARY, EuclidPage } from './EuclidPage';
import { POWER_SUMMARY, FastPowerPage } from './FastPowerPage';
import { SIEVE_SUMMARY, SievePage } from './SievePage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'sieve-of-eratosthenes',
    name: 'Sieve of Eratosthenes',
    group: 'Numbers',
    summary: SIEVE_SUMMARY,
    keywords: 'primes prime numbers sieve eratosthenes cross off multiples composite',
    render: () => <SievePage />,
  },
  {
    id: 'euclid-gcd',
    name: "Euclid's algorithm",
    group: 'Numbers',
    summary: EUCLID_SUMMARY,
    keywords: 'gcd greatest common divisor highest common factor hcf euclidean algorithm extended bezout modular inverse remainder',
    render: () => <EuclidPage />,
  },
  {
    id: 'fast-exponentiation',
    name: 'Fast exponentiation',
    group: 'Numbers',
    summary: POWER_SUMMARY,
    keywords: 'square and multiply binary exponentiation modular exponentiation power modpow rsa diffie-hellman',
    render: () => <FastPowerPage />,
  },
  {
    id: 'number-bases',
    name: 'Binary and hexadecimal',
    group: 'Numbers',
    summary: BASES_SUMMARY,
    keywords: 'binary hexadecimal hex decimal base 2 base 16 radix conversion bits nibble place value',
    render: () => <BasesPage />,
  },
];
