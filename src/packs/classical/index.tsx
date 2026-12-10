// The classical cipher pages this pack adds: the Hill cipher, Atbash and
// ROT13, the Enigma machine, and the attack that breaks Vigenère.

import type { PackTopic } from '../../topic';
import { EnigmaPage } from './EnigmaPage';
import { HillPage } from './HillPage';
import { MirrorPage } from './MirrorPage';
import { VigenereAttackPage } from './VigenereAttackPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'hill-cipher',
    name: 'Hill cipher',
    group: 'Polyalphabetic substitution',
    summary:
      'Blocks of letters are multiplied by a key matrix modulo 26, so each letter of a block changes the whole result. Simple algebra, and broken by it too.',
    keywords: 'hill matrix determinant inverse modulo 26 polygraphic block linear algebra known plaintext',
    render: () => <HillPage />,
  },
  {
    id: 'atbash',
    name: 'Atbash and ROT13',
    group: 'Monoalphabetic substitution',
    summary:
      'Two keyless ciphers that undo themselves: Atbash mirrors the alphabet and ROT13 shifts it half way round. Run either one twice and the message comes back.',
    keywords: 'atbash rot13 rot-13 mirror reverse alphabet involution self-inverse spoiler caesar shift 13',
    render: () => <MirrorPage />,
  },
  {
    id: 'enigma',
    name: 'Enigma machine',
    group: 'Rotor machines',
    summary:
      'The German rotor machine of the Second World War. Every key press turns the rotors, so each letter gets a new substitution, and the same settings both lock and unlock.',
    keywords: 'enigma rotor reflector plugboard steckerbrett double step ring setting bletchley turing rejewski bombe crib',
    render: () => <EnigmaPage />,
  },
  {
    id: 'vigenere-attack',
    name: 'Breaking Vigenère',
    group: 'Breaking ciphers',
    summary:
      'How the "unbreakable" Vigenère cipher falls: repeated sequences and the index of coincidence give the key length, then letter counting finds each key letter.',
    keywords: 'vigenere attack kasiski examination index of coincidence friedman frequency analysis chi squared key length cryptanalysis',
    render: () => <VigenereAttackPage />,
  },
];
