// The password pack: how sites store passwords, how stolen hashes are
// cracked, how strong a password is, and how a login stops guessing.

import type { PackTopic } from '../../topic';
import { BruteForcePage } from './BruteForcePage';
import { RainbowPage } from './RainbowPage';
import { StoragePage } from './StoragePage';
import { StrengthPage } from './StrengthPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'password-storage',
    name: 'Storing passwords',
    group: 'Passwords',
    summary:
      'A stolen user table kept as plain text, a fast hash, a salted hash and a slow salted hash. See how much work each one leaves a thief.',
    keywords: 'hash salt pepper pbkdf2 bcrypt argon2 scrypt dictionary attack leak breach sha-256 password table',
    render: () => <StoragePage />,
  },
  {
    id: 'rainbow-tables',
    name: 'Rainbow tables',
    group: 'Passwords',
    summary:
      'Chains of hashes that let a thief look stolen password hashes up instead of guessing, trading memory for time. A salt makes them useless.',
    keywords: 'rainbow table chain reduction function precomputed lookup hellman oechslin time memory trade-off false alarm salt pin',
    render: () => <RainbowPage />,
  },
  {
    id: 'password-strength',
    name: 'Password strength',
    group: 'Passwords',
    summary:
      'Count the bits a password is worth, then see how words, keyboard runs and years cut them down, and how long each guessing speed needs.',
    keywords: 'entropy bits zxcvbn passphrase dictionary keyboard pattern guessing time length complexity alphabet l33t',
    render: () => <StrengthPage />,
  },
  {
    id: 'brute-force',
    name: 'Brute force and lockouts',
    group: 'Passwords',
    summary:
      'An attacker tries every PIN at a pretend login. Switch on a lockout, a growing delay or a rate limit and watch the same attack stall.',
    keywords: 'brute force pin guessing lockout rate limit throttling delay backoff exhaustive search key space password spraying',
    render: () => <BruteForcePage />,
  },
];
