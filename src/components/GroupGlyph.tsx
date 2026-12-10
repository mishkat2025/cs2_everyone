// A small picture for each group of topics, drawn on a 6 by 6 grid of squares
// in the colour of its area. It makes the long list on the home page easier to scan.

import type { ReactNode } from 'react';

const S = 6; // The picture is 6 squares wide and 6 tall. One square is 6 units.

/** A filled square at column x, row y (it may span several squares). */
const sq = (x: number, y: number, w = 1, h = 1, opacity = 1) => (
  <rect key={`${x}-${y}-${w}-${h}`} x={x * S + 0.5} y={y * S + 0.5} width={w * S - 1} height={h * S - 1} rx={1} opacity={opacity} />
);
const line = (points: [number, number][], key: string) => (
  <polyline
    key={key}
    points={points.map(([x, y]) => `${x * S},${y * S}`).join(' ')}
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);
const dot = (x: number, y: number, r = 0.55, opacity = 1) => (
  <circle key={`d-${x}-${y}`} cx={x * S} cy={y * S} r={r * S} opacity={opacity} />
);

const glyphs: Record<string, ReactNode> = {
  // Letters swapped one for one.
  'Monoalphabetic substitution': [sq(0, 1, 2, 2), sq(4, 3, 2, 2, 0.45), line([[2.3, 2], [3.7, 2], [3.7, 3.6]], 'a')],
  // Several alphabets in turn.
  'Polyalphabetic substitution': [sq(0, 0, 6, 1), sq(1, 2, 5, 1, 0.7), sq(2, 4, 4, 1, 0.4)],
  // The same squares in a new order.
  Transposition: [sq(0, 1), sq(2, 1, 1, 1, 0.45), sq(4, 1), sq(0, 4, 1, 1, 0.45), sq(2, 4), sq(4, 4), line([[0.5, 2.3], [2.5, 3.7]], 'a'), line([[2.5, 2.3], [0.5, 3.7]], 'b')],
  'Rotor machines': [dot(1.5, 3, 1.3, 0.45), dot(3, 3, 1.3, 0.7), dot(4.5, 3, 1.3)],
  'Stream ciphers': [sq(0, 0), sq(2, 0, 1, 1, 0.45), sq(4, 0), sq(1, 2, 1, 1, 0.45), sq(3, 2), sq(5, 2, 1, 1, 0.45), sq(0, 4), sq(2, 4), sq(4, 4, 1, 1, 0.45)],
  'Block ciphers': [sq(0, 0, 3, 3), sq(3, 0, 3, 3, 0.45), sq(0, 3, 3, 3, 0.45), sq(3, 3, 3, 3)],
  // A public half and a private half.
  'Public-key cryptography': [dot(1.6, 3, 1.3), line([[2.9, 3], [6, 3]], 'a'), line([[4.6, 3], [4.6, 4.4]], 'b'), line([[5.6, 3], [5.6, 4]], 'c')],
  'Number theory': [sq(0, 0), sq(2, 0), sq(4, 0, 1, 1, 0.3), sq(0, 2), sq(2, 2, 1, 1, 0.3), sq(4, 2), sq(0, 4, 1, 1, 0.3), sq(2, 4), sq(4, 4, 1, 1, 0.3)],
  // One square split into pieces.
  'Secret sharing': [sq(0, 0, 3, 3), sq(3, 0, 3, 3, 0.45), sq(0, 3, 3, 3, 0.7), sq(3.6, 3.6, 2.4, 2.4, 0.3)],
  // Many squares funnel into one.
  'Hashes and integrity': [sq(0, 0, 6, 1, 0.45), sq(1, 2, 4, 1, 0.7), sq(2, 4, 2, 2)],
  'Breaking ciphers': [sq(0, 0, 6, 6, 0.3), line([[3.4, 0.4], [2.2, 2.6], [3.8, 3.4], [2.6, 5.6]], 'a')],

  Passwords: [dot(1, 3, 0.6), dot(2.7, 3, 0.6), dot(4.3, 3, 0.6), dot(6, 3, 0.6, 0.4)],
  Authentication: [sq(1, 2.5, 4, 3.5), line([[2, 2.5], [2, 1.2], [4, 1.2], [4, 2.5]], 'a')],
  'Web attacks': [line([[2.2, 1], [0.4, 3], [2.2, 5]], 'a'), line([[3.8, 1], [5.6, 3], [3.8, 5]], 'b')],
  // One square spills past the end of its row.
  'Memory safety': [sq(0, 0, 4, 1, 0.45), sq(0, 2, 6, 1), sq(0, 4, 4, 1, 0.45)],
  Networks: [dot(1, 1), dot(5, 1), dot(3, 5), line([[1, 1], [5, 1], [3, 5], [1, 1]], 'a')],
  'Secure channels': [dot(0.8, 3), dot(5.2, 3), sq(1.8, 2.3, 2.4, 1.4, 0.45)],
  'Encoding and hiding': [sq(0, 0, 2, 2, 0.45), sq(2, 0, 2, 2, 0.45), sq(4, 0, 2, 2, 0.45), sq(0, 2, 2, 2, 0.45), sq(2, 2, 2, 2), sq(4, 2, 2, 2, 0.45), sq(0, 4, 2, 2, 0.45), sq(2, 4, 2, 2, 0.45), sq(4, 4, 2, 2, 0.45)],
  'Error detection': [sq(0, 2.5), sq(1.5, 2.5), sq(3, 2.5, 1, 1, 0.3), sq(4.5, 2.5), line([[3, 0.6], [4, 1.8]], 'a'), line([[4, 0.6], [3, 1.8]], 'b')],

  Linear: [sq(0, 2.5), sq(1.25, 2.5), sq(2.5, 2.5), sq(3.75, 2.5), sq(5, 2.5, 1, 1, 0.4)],
  'Hashing and sets': [sq(0, 0, 1, 6, 0.45), sq(2, 0, 2, 1), sq(2, 2.5, 4, 1), sq(2, 5, 1, 1)],
  Trees: [dot(3, 1), dot(1.3, 4.6), dot(4.7, 4.6), line([[3, 1], [1.3, 4.6]], 'a'), line([[3, 1], [4.7, 4.6]], 'b')],
  'Balanced trees': [dot(3, 0.9), dot(1.5, 3), dot(4.5, 3), dot(0.7, 5.2, 0.45), dot(2.3, 5.2, 0.45), dot(3.7, 5.2, 0.45), dot(5.3, 5.2, 0.45), line([[3, 0.9], [1.5, 3], [0.7, 5.2]], 'a'), line([[3, 0.9], [4.5, 3], [5.3, 5.2]], 'b'), line([[1.5, 3], [2.3, 5.2]], 'c'), line([[4.5, 3], [3.7, 5.2]], 'd')],
  'Range queries': [sq(0, 0, 6, 1), sq(0, 2, 3, 1, 0.7), sq(3, 2, 3, 1, 0.7), sq(0, 4, 1.5, 1, 0.4), sq(1.5, 4, 1.5, 1, 0.4), sq(3, 4, 1.5, 1, 0.4), sq(4.5, 4, 1.5, 1, 0.4)],

  Searching: [sq(0, 2.5, 1, 1, 0.4), sq(1.25, 2.5, 1, 1, 0.4), sq(2.5, 2.5), sq(3.75, 2.5, 1, 1, 0.4), sq(5, 2.5, 1, 1, 0.4), line([[3, 0.6], [3, 1.9]], 'a')],
  Sorting: [sq(0, 4, 1, 2), sq(1.25, 3, 1, 3), sq(2.5, 2, 1, 4), sq(3.75, 1, 1, 5), sq(5, 0, 1, 6)],
  Arrays: [sq(0, 2.5, 1, 1, 0.4), sq(1.25, 2.5), sq(2.5, 2.5), sq(3.75, 2.5), sq(5, 2.5, 1, 1, 0.4), line([[1.25, 4.4], [4.75, 4.4]], 'a')],
  Graphs: [dot(1, 1.2), dot(5, 1.2), dot(1, 4.8), dot(5, 4.8), line([[1, 1.2], [5, 1.2], [1, 4.8], [5, 4.8]], 'a')],
  'Shortest paths': [dot(0.8, 5), dot(5.2, 1), dot(2.4, 2), dot(4, 4.4, 0.55, 0.4), line([[0.8, 5], [2.4, 2], [5.2, 1]], 'a')],
  'Spanning trees': [dot(1, 1), dot(5, 1), dot(3, 3), dot(1, 5), dot(5, 5), line([[1, 1], [3, 3], [5, 1]], 'a'), line([[1, 5], [3, 3], [5, 5]], 'b')],
  'Grids and mazes': [sq(0, 0, 6, 1), sq(0, 1, 1, 5), sq(2, 2, 1, 4), sq(4, 0, 1, 4), sq(5, 5, 1, 1, 0.45)],
  'Recursion and backtracking': [sq(0, 0, 6, 6, 0.25), sq(1, 1, 4, 4, 0.45), sq(2, 2, 2, 2)],
  'Dynamic programming': [sq(0, 0, 2, 2), sq(2, 0, 2, 2), sq(4, 0, 2, 2), sq(0, 2, 2, 2), sq(2, 2, 2, 2), sq(4, 2, 2, 2, 0.4), sq(0, 4, 2, 2, 0.4), sq(2, 4, 2, 2, 0.2), sq(4, 4, 2, 2, 0.2)],
  Strings: [sq(0, 1, 1, 1, 0.4), sq(1.25, 1), sq(2.5, 1), sq(3.75, 1), sq(5, 1, 1, 1, 0.4), sq(1.25, 3.5, 1, 1, 0.7), sq(2.5, 3.5, 1, 1, 0.7), sq(3.75, 3.5, 1, 1, 0.7)],
  Greedy: [sq(0, 0, 3.5, 1), sq(1, 2, 2, 1, 0.4), sq(3.5, 2, 2.5, 1), sq(2, 4, 3, 1, 0.4)],
  Numbers: [sq(0, 0, 1, 1, 0.3), sq(1.25, 0), sq(2.5, 0), sq(3.75, 0, 1, 1, 0.3), sq(5, 0), sq(0, 1.6, 1, 1, 0.3), sq(1.25, 1.6), sq(2.5, 1.6, 1, 1, 0.3), sq(3.75, 1.6, 1, 1, 0.3), sq(5, 1.6, 1, 1, 0.3), sq(0, 3.2), sq(1.25, 3.2, 1, 1, 0.3), sq(2.5, 3.2), sq(3.75, 3.2, 1, 1, 0.3), sq(5, 3.2, 1, 1, 0.3)],
  Geometry: [dot(1, 4.6, 0.45), dot(3, 0.9, 0.45), dot(5.2, 2.6, 0.45), dot(4.2, 5.2, 0.45), dot(2.9, 3.2, 0.4, 0.4), line([[1, 4.6], [3, 0.9], [5.2, 2.6], [4.2, 5.2], [1, 4.6]], 'a')],
};

export function GroupGlyph({ group }: { group: string }) {
  return (
    <svg
      width="40"
      height="40"
      viewBox="-2 -2 40 40"
      aria-hidden="true"
      className="shrink-0 rounded-lg border border-line bg-surface fill-area p-0.5 text-area"
    >
      {glyphs[group] ?? sq(1, 1, 4, 4)}
    </svg>
  );
}
