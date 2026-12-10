// A hash set: each value at most once, kept in a small chained hash table.
// Its everyday use is removing repeats from a list: keep a value the first
// time it is seen, skip it every time after. A number hashes to itself; a word
// hashes to the sum of its letters (a = 1 ... z = 26), so the sum can be
// checked by hand. No React here.

import type { CellState } from '../../structures/types';

export const SET_BUCKETS = 7;
export const MAX_ITEMS = 16;
export const MAX_SET_WORD = 10;

/** Reads "cat, dog, 42" into a list, or explains what is wrong. */
export function parseItems(text: string): { items?: string[]; error?: string } {
  const items = text
    .split(/[,\s]+/)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (items.length === 0) return { error: 'Enter a list of words or numbers, separated by commas, for example "cat, dog, cat".' };
  if (items.length > MAX_ITEMS) return { error: `Use at most ${MAX_ITEMS} values, so the picture fits.` };
  for (const item of items) {
    if (!/^([a-z]+|\d+)$/.test(item)) return { error: `"${item}" is neither a word nor a number. Use letters a to z, or digits.` };
    if (/^[a-z]/.test(item) && item.length > MAX_SET_WORD) return { error: `"${item}" is too long. Use words of up to ${MAX_SET_WORD} letters.` };
    if (/^\d/.test(item) && Number(item) > 999) return { error: `"${item}" is too big. Use numbers from 0 to 999.` };
  }
  // "007" and "7" are the same number.
  return { items: items.map((item) => (/^\d+$/.test(item) ? String(Number(item)) : item)) };
}

/** The hash of a value and the sum behind it: "c 3 + a 1 + t 20 = 24", then 24 mod 7. */
export function hashParts(item: string): { sum: string; total: number; bucket: number } {
  if (/^\d+$/.test(item)) {
    const total = Number(item);
    return { sum: `${item} is a number, its own hash`, total, bucket: total % SET_BUCKETS };
  }
  const letters = [...item].map((letter) => ({ letter, value: letter.charCodeAt(0) - 96 }));
  const total = letters.reduce((sum, part) => sum + part.value, 0);
  return { sum: `${letters.map((part) => `${part.letter} ${part.value}`).join(' + ')} = ${total}`, total, bucket: total % SET_BUCKETS };
}

export interface SetNode {
  id: number;
  text: string;
  state: CellState;
}

export interface DedupeStep {
  line: number;
  note: string;
  /** The list item being looked at, or -1. */
  at: number;
  /** What happened to each list item so far. */
  marks: ('waiting' | 'kept' | 'repeat')[];
  buckets: SetNode[][];
  bucket?: number;
  hash?: { item: string; sum: string; total: number; bucket: number };
  output: string[];
  comparisons: number;
}

export interface DedupeTrace {
  items: string[];
  steps: DedupeStep[];
  output: string[];
}

export function runDedupe(items: string[]): DedupeTrace {
  const steps: DedupeStep[] = [];
  const buckets: { id: number; text: string }[][] = Array.from({ length: SET_BUCKETS }, () => []);
  const marks: DedupeStep['marks'] = items.map(() => 'waiting');
  const output: string[] = [];
  let comparisons = 0;
  let nextId = 0;

  const snap = (line: number, note: string, at: number, look: { nodes?: Record<number, CellState>; bucket?: number; hash?: DedupeStep['hash'] } = {}) =>
    steps.push({
      line,
      note,
      at,
      marks: [...marks],
      buckets: buckets.map((chain) => chain.map((node) => ({ ...node, state: look.nodes?.[node.id] ?? 'idle' }))),
      bucket: look.bucket,
      hash: look.hash,
      output: [...output],
      comparisons,
    });

  items.forEach((item, i) => {
    const parts = hashParts(item);
    const hash = { item, ...parts };
    const chain = buckets[parts.bucket];
    const sum = /^\d/.test(item) ? `${item} mod ${SET_BUCKETS} = ${parts.bucket}` : `${parts.sum}, and ${parts.total} mod ${SET_BUCKETS} = ${parts.bucket}`;
    snap(
      3,
      `Is ${item} already in the set? Only bucket ${parts.bucket} can hold it: ${sum}.${chain.length === 0 ? ` Bucket ${parts.bucket} is empty, so ${item} is new.` : ''}`,
      i,
      { bucket: parts.bucket, hash },
    );
    let found: { id: number; text: string } | undefined;
    for (const node of chain) {
      comparisons++;
      if (node.text === item) {
        found = node;
        break;
      }
      snap(3, `Bucket ${parts.bucket} holds ${node.text}. Is ${node.text} equal to ${item}? No.`, i, { bucket: parts.bucket, hash, nodes: { [node.id]: 'active' } });
    }
    if (found) {
      marks[i] = 'repeat';
      snap(3, `Bucket ${parts.bucket} holds ${item}: it was seen before, so this one is a repeat. Skip it.`, i, { bucket: parts.bucket, hash, nodes: { [found.id]: 'found' } });
      return;
    }
    const node = { id: nextId++, text: item };
    chain.unshift(node);
    marks[i] = 'kept';
    output.push(item);
    snap(
      4,
      `${item} is not in the set, so this is its first time. Add it to the front of bucket ${parts.bucket} and append it to the output.`,
      i,
      { bucket: parts.bucket, hash, nodes: { [node.id]: 'new' } },
    );
  });

  const repeats = items.length - output.length;
  snap(
    5,
    `Done. ${items.length} values in, ${output.length} out, in the order they first appeared. ${repeats === 0 ? 'There were no repeats.' : `${repeats} repeat${repeats === 1 ? ' was' : 's were'} skipped.`} Each check looked in one bucket only, so ${comparisons} comparison${comparisons === 1 ? ' was' : 's were'} enough, not one per pair of values.`,
    -1,
  );
  return { items, steps, output };
}

/** The set as buckets, from its values in the order they were added (each goes at the front of its bucket). */
export function bucketsOf(values: string[]): string[][] {
  const buckets: string[][] = Array.from({ length: SET_BUCKETS }, () => []);
  for (const value of values) buckets[hashParts(value).bucket].unshift(value);
  return buckets;
}

export type SetAction = 'add' | 'contains' | 'remove';

/**
 * One operation on the set, for the card where the visitor tries them:
 * returns the values afterwards (in the order they were added), the bucket
 * looked in, and a sentence saying what happened.
 */
export function applySetAction(values: string[], action: SetAction, item: string): { values: string[]; bucket: number; note: string; found: boolean } {
  const { bucket } = hashParts(item);
  const there = values.includes(item);
  const bucketText = `${item} belongs in bucket ${bucket}`;
  if (action === 'contains') {
    return { values, bucket, found: there, note: there ? `${bucketText}, and it is there: contains(${item}) is true.` : `${bucketText}, and it is not there: contains(${item}) is false.` };
  }
  if (action === 'add') {
    if (there) return { values, bucket, found: true, note: `${bucketText}, and it is already there. A set holds each value once, so nothing changes.` };
    return { values: [...values, item], bucket, found: true, note: `${bucketText}. It was not there, so it goes at the front of that bucket.` };
  }
  if (!there) return { values, bucket, found: false, note: `${bucketText}, but it is not there, so there is nothing to remove.` };
  return { values: values.filter((value) => value !== item), bucket, found: false, note: `${bucketText}. It is unlinked from that bucket's chain and is no longer in the set.` };
}
