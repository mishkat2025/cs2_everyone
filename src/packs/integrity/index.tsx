// The integrity pack: how a hash is used to check that data is genuine
// (HMAC, Merkle trees) and two ways hashes are attacked (birthday collisions,
// length extension).

import type { PackTopic } from '../../topic';
import { BirthdayPage } from './BirthdayPage';
import { HmacPage } from './HmacPage';
import { LengthExtensionPage } from './LengthExtensionPage';
import { MerklePage } from './MerklePage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'hmac',
    name: 'HMAC',
    group: 'Hashes and integrity',
    summary:
      'A tag made from a message and a secret key with two rounds of hashing. It proves a message is genuine and unchanged to anyone who holds the same key.',
    keywords: 'mac message authentication code keyed hash tag ipad opad sha-256 integrity rfc 2104 tamper',
    render: () => <HmacPage />,
  },
  {
    id: 'merkle-tree',
    name: 'Merkle tree',
    group: 'Hashes and integrity',
    summary:
      'A tree of hashes whose single root stands for a whole list. Any item can be proved to be in the list with a few hashes. Used by Git, Bitcoin and certificate logs.',
    keywords: 'hash tree merkle root proof audit path inclusion git bitcoin certificate transparency rfc 6962 sha-256',
    render: () => <MerklePage />,
  },
  {
    id: 'birthday-attack',
    name: 'Birthday attack',
    group: 'Breaking ciphers',
    summary:
      'Two messages with the same hash turn up after about 2^(n/2) tries, not 2^n. This is why a hash needs twice as many bits as the security it promises.',
    keywords: 'birthday paradox collision hash truncated sha-256 square root generic attack 2^(n/2) md5 sha-1',
    render: () => <BirthdayPage />,
  },
  {
    id: 'length-extension',
    name: 'Length extension attack',
    group: 'Breaking ciphers',
    summary:
      'Why SHA-256(secret + message) is a bad tag: an attacker who sees the tag can carry the hash on and sign extra text without the secret. HMAC stops it.',
    keywords: 'length extension sha-256 merkle damgard padding forged tag mac secret prefix hmac sha-1 md5',
    render: () => <LengthExtensionPage />,
  },
];
