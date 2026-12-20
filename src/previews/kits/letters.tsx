// The preview for the letter-by-letter ciphers: a short word on top, and under it the letters the cipher's own
// steps turn it into, one at a time.

import { defaultKey, findCipher } from '../../ciphers';
import type { StripTrace } from '../../ciphers/types';
import type { PreviewKit } from '../index';

/** The topics this kit draws. */
export const ids = ['additive', 'multiplicative', 'affine', 'substitution', 'autokey', 'vigenere'];

export const WORD = 'hello';

export interface LettersFrame {
  word: string;
  /** The output written so far. */
  out: string;
  /** The letter being worked on, or -1 before the first. */
  at: number;
}

function frames(id: string): LettersFrame[] | undefined {
  const cipher = findCipher(id);
  if (!cipher) return undefined;
  const trace = cipher.run(WORD, defaultKey(cipher), 'encrypt');
  if (trace.view !== 'strip') return undefined;
  const steps = (trace as StripTrace).steps;
  return [{ word: WORD, out: '', at: -1 }, ...steps.map((step, i) => ({ word: WORD, out: step.out, at: i }))];
}

const WIDTH = 80;
const HEIGHT = 56;
const PAD = 7;

function Picture({ frame }: { frame: unknown }) {
  const { word, out, at } = frame as LettersFrame;
  const slot = (WIDTH - 2 * PAD) / word.length;
  const middle = (i: number) => PAD + slot * (i + 0.5);
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block h-full w-full font-mono" focusable="false">
      {/* The column being worked on. It slides from letter to letter. */}
      <rect
        x={0}
        y={5}
        width={slot}
        height={HEIGHT - 10}
        rx={2}
        className="preview-move fill-compare"
        style={{ transform: `translateX(${PAD + Math.max(at, 0) * slot}px)`, opacity: at < 0 ? 0 : 0.28 }}
      />
      {[...word].map((letter, i) => (
        <g key={i} textAnchor="middle" fontSize={11} fontWeight={600}>
          <text x={middle(i)} y={20} className="fill-plain">
            {letter}
          </text>
          <path d={`M${middle(i)} 25v6m-2.5-2.5 2.5 2.5 2.5-2.5`} className="stroke-muted" fill="none" strokeWidth={1} opacity={i < out.length ? 1 : 0.35} />
          <text x={middle(i)} y={46} className="preview-fade fill-cipher" style={{ opacity: i < out.length ? 1 : 0 }}>
            {out[i] ?? '·'}
          </text>
        </g>
      ))}
    </svg>
  );
}

export const kit: PreviewKit = { frames, Picture };
