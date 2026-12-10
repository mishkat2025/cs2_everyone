// The stream cipher pages: ciphers that turn a key into a long run of bits
// (the keystream) and XOR it with the message.

import type { PackTopic } from '../../topic';
import { ChachaPage } from './ChachaPage';
import { LfsrPage } from './LfsrPage';
import { OneTimePadPage } from './OneTimePadPage';
import { Rc4Page } from './Rc4Page';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'one-time-pad',
    name: 'One-time pad',
    group: 'Stream ciphers',
    summary:
      'XOR every message bit with a random pad bit. Unbreakable when the pad is as long as the message and used once, and easy to break when it is used twice.',
    keywords: 'otp vernam xor perfect secrecy two-time pad crib dragging key reuse',
    render: () => <OneTimePadPage />,
  },
  {
    id: 'lfsr',
    name: 'Linear feedback shift register',
    group: 'Stream ciphers',
    summary:
      'A row of bits that shifts on every clock and feeds an XOR of its taps back in. It makes a long keystream from a few bits, and shows why linear is not secure.',
    keywords: 'lfsr shift register taps feedback keystream period primitive polynomial a5/1 berlekamp massey pseudo-random',
    render: () => <LfsrPage />,
  },
  {
    id: 'rc4',
    name: 'RC4',
    group: 'Stream ciphers',
    summary:
      'A shuffled list of 0 to 255 that the key stirs, then stirs again for every keystream byte. Fast and once everywhere, it is now broken and no longer used.',
    keywords: 'rc4 arc4 arcfour key scheduling ksa prga swap s-box wep tls bias mantin shamir',
    render: () => <Rc4Page />,
  },
  {
    id: 'chacha20',
    name: 'ChaCha20',
    group: 'Stream ciphers',
    summary:
      'A 4 by 4 grid of words holding the key, a counter and a nonce, stirred by 20 rounds of add, XOR and rotate into 64 bytes of keystream. Used in TLS 1.3 and WireGuard.',
    keywords: 'chacha chacha20 salsa20 quarter round arx add rotate xor nonce counter rfc 8439 tls wireguard bernstein',
    render: () => <ChachaPage />,
  },
];
