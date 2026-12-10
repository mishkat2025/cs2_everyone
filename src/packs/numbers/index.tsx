// The numbers pack: primes, greatest common divisors, fast powers, number
// bases, negative numbers in binary and square roots by bisection.

import type { PackTopic } from '../../topic';
import { BASES_SUMMARY, BasesPage } from './BasesPage';
import { BISECTION_SUMMARY, BisectionPage } from './BisectionPage';
import { EUCLID_SUMMARY, EuclidPage } from './EuclidPage';
import { POWER_SUMMARY, FastPowerPage } from './FastPowerPage';
import { SIEVE_SUMMARY, SievePage } from './SievePage';
import { TWOS_SUMMARY, TwosPage } from './TwosPage';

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
  {
    id: 'twos-complement',
    name: "Two's complement",
    group: 'Numbers',
    summary: TWOS_SUMMARY,
    keywords: 'twos complement negative numbers signed binary overflow carry flip bits add one sign bit integer',
    render: () => <TwosPage />,
  },
  {
    id: 'binary-search-answer',
    name: 'Square roots by bisection',
    group: 'Numbers',
    summary: BISECTION_SUMMARY,
    keywords: 'square root bisection method integer square root isqrt binary search on the answer numerical methods halving interval',
    render: () => <BisectionPage />,
  },
];
