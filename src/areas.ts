// The four areas of the site and the group headings inside each, in sidebar order.

/**
 * The site is split into areas. Each has its own list of topics in the
 * sidebar, under the group headings given here, in this order.
 */
export const areas = [
  {
    id: 'crypto',
    name: 'Cryptography',
    blurb: 'Ciphers old and new: how a message is locked, how it is opened, and how the lock gets picked.',
    groups: [
      'Monoalphabetic substitution',
      'Polyalphabetic substitution',
      'Transposition',
      'Rotor machines',
      'Stream ciphers',
      'Block ciphers',
      'Public-key cryptography',
      'Number theory',
      'Secret sharing',
      'Hashes and integrity',
      'Breaking ciphers',
    ],
  },
  {
    id: 'security',
    name: 'Security',
    blurb: 'How real systems are attacked and defended: passwords, web pages, memory, networks and the channels between them.',
    groups: [
      'Passwords',
      'Authentication',
      'Web attacks',
      'Memory safety',
      'Networks',
      'Secure channels',
      'Encoding and hiding',
      'Error detection',
    ],
  },
  {
    id: 'structures',
    name: 'Data structures',
    blurb: 'The shapes data is kept in, and what each shape makes fast: give one a list of operations and watch it change.',
    groups: ['Linear', 'Hashing and sets', 'Trees', 'Balanced trees', 'Range queries'],
  },
  {
    id: 'algorithms',
    name: 'Algorithms',
    blurb: 'Step-by-step recipes for searching, sorting, finding routes and solving puzzles, with the code beside every step.',
    groups: [
      'Searching',
      'Sorting',
      'Arrays',
      'Graphs',
      'Shortest paths',
      'Spanning trees',
      'Grids and mazes',
      'Recursion and backtracking',
      'Dynamic programming',
      'Strings',
      'Greedy',
      'Numbers',
      'Geometry',
    ],
  },
] as const;

export type Area = (typeof areas)[number];
export type AreaId = Area['id'];
