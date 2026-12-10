// The block cipher pages: ciphers that scramble a fixed-size block with a key,
// and the modes that chain blocks together.

import type { PackTopic } from '../../topic';
import { AesPage } from './AesPage';
import { ModesPage } from './ModesPage';
import { SdesPage } from './SdesPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 's-des',
    name: 'Simplified DES',
    group: 'Block ciphers',
    summary:
      'The classroom DES: a 10-bit key and an 8-bit block go through permutations, S-boxes and a two-round Feistel ladder, small enough to follow every bit.',
    keywords: 'sdes s-des des feistel network round key p10 p8 s-box expansion permutation schaefer',
    render: () => <SdesPage />,
  },
  {
    id: 'aes',
    name: 'AES',
    group: 'Block ciphers',
    summary:
      'The block cipher behind most encrypted traffic today. Watch 16 bytes go through the key expansion and 10 rounds of SubBytes, ShiftRows, MixColumns and AddRoundKey.',
    keywords: 'aes rijndael advanced encryption standard fips 197 s-box subbytes shiftrows mixcolumns addroundkey key expansion galois field gf(2^8)',
    render: () => <AesPage />,
  },
  {
    id: 'block-modes',
    name: 'Block cipher modes',
    group: 'Block ciphers',
    summary:
      'ECB, CBC and CTR: three ways to use a 16-byte block cipher on a longer message. See why ECB leaks the picture while CBC and CTR hide it.',
    keywords: 'modes of operation ecb cbc ctr counter iv nonce pkcs7 padding penguin picture bit flipping malleability',
    render: () => <ModesPage />,
  },
];
