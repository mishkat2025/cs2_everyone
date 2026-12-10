// The shape of one message in a sequence diagram: who sent it, who it was
// for, and what became of it. The logic files build lists of these and the
// SequenceDiagram in parts.tsx draws them. No React here.

/** Who a message belongs to, which decides its colour. */
export type Sender = 'client' | 'server' | 'attacker';

export interface Message {
  /** Index of the lane (column) the message leaves from. */
  from: number;
  /** Index of the lane it is addressed to. */
  to: number;
  /** The text written above the arrow, for example "SYN seq=1000". */
  label: string;
  sender: Sender;
  /**
   * A message that never arrives stops short and ends in a cross.
   * `reach` says how far it gets: 1 is the far lane, 0.5 is halfway.
   */
  lost?: { reach: number; why: string };
}

/** Reads a whole number typed into a box. Anything else (empty, 1.5, "abc") gives undefined. */
export function wholeNumber(text: string): number | undefined {
  const trimmed = text.trim();
  if (!/^\d{1,12}$/.test(trimmed)) return undefined;
  return Number(trimmed);
}
