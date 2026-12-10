// The encoding pack: Base64 and steganography (encoding and hiding), then
// parity, check digits, CRC and the Hamming code (error detection).

import type { PackTopic } from '../../topic';
import { Base64Page } from './Base64Page';
import { CheckDigitsPage } from './CheckDigitsPage';
import { CrcPage } from './CrcPage';
import { HammingPage } from './HammingPage';
import { StegoPage } from './StegoPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'base64',
    name: 'Base64',
    group: 'Encoding and hiding',
    summary:
      'Writes any bytes with 64 safe characters: three bytes become four letters. It is a change of spelling, not a lock, so anyone can turn it back.',
    keywords: 'base 64 encode decode padding equals rfc 4648 basic auth not encryption',
    render: () => <Base64Page />,
  },
  {
    id: 'steganography',
    name: 'Steganography',
    group: 'Encoding and hiding',
    summary:
      'Hides a message in the lowest bits of a picture, where no eye can see the change. Hiding is not encrypting: whoever finds it can read it.',
    keywords: 'stego lsb least significant bit hide image pixel covert steganalysis watermark',
    render: () => <StegoPage />,
  },
  {
    id: 'check-digits',
    name: 'Parity and check digits',
    group: 'Error detection',
    summary:
      'One extra bit or digit, worked out from the rest, lets the receiver notice a slip. Parity guards bytes, and the Luhn digit guards card numbers.',
    keywords: 'parity bit even odd luhn mod 10 check digit credit card number typo transposition error detection',
    render: () => <CheckDigitsPage />,
  },
  {
    id: 'crc',
    name: 'Cyclic redundancy check',
    group: 'Error detection',
    summary:
      'Divides the message bits by a fixed pattern with XOR and sends the remainder along. Networks and file formats use it to catch bursts of damaged bits.',
    keywords: 'crc crc-8 crc-32 polynomial generator xor long division remainder checksum burst error ethernet',
    render: () => <CrcPage />,
  },
  {
    id: 'hamming-code',
    name: 'Hamming code',
    group: 'Error detection',
    summary:
      'Three parity bits in overlapping groups guard four data bits. When one bit flips, the failing groups spell out its position, so it can be put right.',
    keywords: 'hamming 7 4 8 4 secded syndrome parity error correcting code ecc memory venn single bit correction',
    render: () => <HammingPage />,
  },
];
