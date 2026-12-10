// The data behind the shared pictures of this pack: the rows of a sequence
// diagram (who sends what to whom) and the list of what each party holds.
// No React here, so the logic files can build these and the tests can read them.

/** What a colour says: readable on the wire, encrypted, secret or checked, the attacker's doing, or nothing special. */
export type SeqTone = 'plain' | 'cipher' | 'key' | 'danger' | 'neutral';

/** One row of a sequence diagram. Lanes are numbered from the left, starting at 0. */
export type SeqRow =
  | {
      kind: 'message';
      from: number;
      to: number;
      /** Written above the arrow: what is inside the message. */
      label: string;
      /** Written under the arrow in words, so the colour is not the only signal: "in the clear", "encrypted" ... */
      sub: string;
      tone: SeqTone;
    }
  | {
      /** Something one party works out on its own. */
      kind: 'note';
      lane: number;
      /** One or two short lines. */
      lines: string[];
      tone: SeqTone;
    }
  | {
      /** A box across every lane: something true for everyone at once. */
      kind: 'banner';
      lines: string[];
      tone: SeqTone;
    };

/** One value a party holds, from step `since` on. `gone` is the step at which it was thrown away. */
export interface Holding {
  party: number;
  label: string;
  value: string;
  tone: Exclude<SeqTone, 'neutral'>;
  since: number;
  gone?: number;
}

/** The longest text that fits in each kind of row, for a diagram with this many lanes. The tests hold the logic to it. */
export function rowLimits(lanes: number): { note: number; message: number; banner: number } {
  return lanes >= 3 ? { note: 25, message: 40, banner: 70 } : { note: 34, message: 60, banner: 70 };
}
