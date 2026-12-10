// A hash table with open addressing and linear probing. Every key lives in
// the array itself. key mod m is a key's home slot; when that slot is taken,
// the key goes in the next free slot along, wrapping round at the end.
//
// Deleting leaves a tombstone: a mark that says "something was here, keep
// looking". The "erase" operation deletes the wrong way, by emptying the slot,
// so the page can show the search that then goes wrong. No React here.

import type { CellState, Op, Step } from '../../structures/types';

export const PROBE_SIZE = 10;

export interface ProbeSlot {
  kind: 'empty' | 'key' | 'tomb';
  /** The key, or for a tombstone the key that was deleted there. */
  key?: number;
  /** Stays the same while the key is in the table. */
  id?: number;
  state: CellState;
}

export interface ProbeState {
  slots: ProbeSlot[];
  /** Keys in the table (tombstones not counted). */
  count: number;
  tombs: number;
  /** The key being worked on and its home slot. */
  key?: number;
  home?: number;
  /** The slots looked at by this operation so far, in order. */
  path: number[];
  /** The first tombstone an insert passed: where the key will go if it is not found further on. */
  free?: number;
  /** Slots looked at by this operation so far. */
  probes: number;
}

type Cell = { kind: 'empty' } | { kind: 'key'; key: number; id: number } | { kind: 'tomb'; was: number };

/** The runs of slots that are not empty (keys and tombstones), wrapping round the end. */
export function clusters(slots: { kind: ProbeSlot['kind'] }[]): { start: number; length: number }[] {
  const m = slots.length;
  const used = slots.map((slot) => slot.kind !== 'empty');
  if (used.every(Boolean)) return [{ start: 0, length: m }];
  const runs: { start: number; length: number }[] = [];
  // Start just after an empty slot, so no run is cut in two by the wrap.
  const first = used.indexOf(false);
  let start = -1;
  for (let k = 1; k <= m; k++) {
    const i = (first + k) % m;
    if (used[i] && start < 0) start = i;
    if (!used[i] && start >= 0) {
      runs.push({ start, length: (i - start + m) % m });
      start = -1;
    }
  }
  return runs.sort((a, b) => a.start - b.start);
}

export const emptyProbe = (size = PROBE_SIZE): ProbeState => ({
  slots: Array.from({ length: size }, () => ({ kind: 'empty', state: 'idle' })),
  count: 0,
  tombs: 0,
  path: [],
  probes: 0,
});

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function runProbing(ops: Op[], size = PROBE_SIZE): Step<ProbeState>[] {
  const steps: Step<ProbeState>[] = [];
  const table: Cell[] = Array.from({ length: size }, () => ({ kind: 'empty' }));
  let nextId = 0;

  ops.forEach((op, index) => {
    const key = op.value ?? 0;
    const home = key % size;
    const path: number[] = [];
    let free: number | undefined;

    const snap = (line: number, note: string, marks: Record<number, CellState> = {}, extra: { result?: string; error?: boolean; ghost?: { at: number; key: number } } = {}) => {
      const slots: ProbeSlot[] = table.map((cell, i) => {
        const state = marks[i] ?? 'idle';
        if (cell.kind === 'key') return { kind: 'key', key: cell.key, id: cell.id, state };
        if (cell.kind === 'tomb') return { kind: 'tomb', key: cell.was, state };
        return { kind: 'empty', state };
      });
      // A key that "erase" just threw away is drawn once more, dashed, in the slot it left empty.
      if (extra.ghost) slots[extra.ghost.at] = { kind: 'key', key: extra.ghost.key, state: 'removed' };
      steps.push({
        op: index,
        line,
        note,
        result: extra.result,
        error: extra.error,
        state: {
          slots,
          count: table.filter((cell) => cell.kind === 'key').length,
          tombs: table.filter((cell) => cell.kind === 'tomb').length,
          key,
          home,
          path: [...path],
          free,
          probes: path.length,
        },
      });
    };

    const hashLine = op.name === 'insert' ? 1 : op.name === 'search' ? 10 : op.name === 'delete' ? 16 : 19;
    const starts: Record<string, string> = {
      insert: 'Insert starts looking there.',
      search: 'The search starts there.',
      delete: 'Delete first has to find it, starting there.',
      erase: 'Erase first has to find it, starting there.',
    };
    const start = starts[op.name] ?? '';
    snap(hashLine, `${key} mod ${size} = ${home}, so ${key}'s home slot is ${home}. ${start}`, { [home]: 'active' });

    const next = (i: number) => (i + 1) % size;
    // After m probes every slot has been looked at, and the walk stops.
    const moveOn = (i: number) =>
      path.length === size ? `That makes ${size} probes: every slot has been looked at.` : `Move on to slot ${next(i)}${next(i) === 0 ? ', wrapping round to the start' : ''}.`;

    if (op.name === 'insert') {
      let i = home;
      for (let p = 0; p < size; p++) {
        const cell = table[i];
        path.push(i);
        if (cell.kind === 'empty') break;
        if (cell.kind === 'key' && cell.key === key) {
          snap(3, `Slot ${i} already holds ${key}. A table holds each key once, so nothing changes. Probes: ${path.length}.`, { [i]: 'found' }, { result: `insert ${key}: already there` });
          return;
        }
        if (cell.kind === 'tomb') {
          const first = free === undefined;
          if (first) free = i;
          snap(
            4,
            first
              ? `Slot ${i} is a tombstone, left by a delete. Remember it as a free place, but keep going: ${key} might still be further along. ${moveOn(i)}`
              : `Slot ${i} is another tombstone. Slot ${free} is already remembered. ${moveOn(i)}`,
            { [i]: 'active' },
          );
        } else {
          snap(5, `Slot ${i} holds ${cell.kind === 'key' ? cell.key : ''}, not ${key}: a collision. ${moveOn(i)}`, { [i]: 'active' });
        }
        i = next(i);
      }

      const stoppedAtEmpty = table[path[path.length - 1]].kind === 'empty';
      if (!stoppedAtEmpty && free === undefined) {
        snap(6, `All ${size} slots hold keys, so there is nowhere to put ${key}. The table is full.`, {}, { result: `insert ${key}: table full`, error: true });
        return;
      }
      const lastSlot = path[path.length - 1];
      const target = free ?? lastSlot;
      // Has an earlier "erase" left a copy of this key further along, out of reach?
      const hidden = table.findIndex((cell) => cell.kind === 'key' && cell.key === key);
      table[target] = { kind: 'key', key, id: nextId++ };
      const n = table.filter((cell) => cell.kind === 'key').length;
      const load = `${plural(n, 'key')} in ${size} slots: load factor ${(n / size).toFixed(2)}.`;
      let note: string;
      if (!stoppedAtEmpty) note = `Every slot has been looked at and ${key} is not there. It goes into the tombstone at slot ${target}. ${load}`;
      else if (free !== undefined)
        note = `Slot ${lastSlot} is empty, so ${key} is not in the table. It goes into slot ${target}, the first tombstone it passed, so later searches for it are shorter. Probes: ${path.length}. ${load}`;
      else if (path.length === 1) note = `Slot ${target} is empty, so ${key} goes straight into its home slot. Probes: 1. ${load}`;
      else note = `Slot ${target} is empty, so ${key} is not in the table and goes here, ${plural(path.length - 1, 'slot')} from home. Probes: ${path.length}. ${load}`;
      if (hidden >= 0)
        note = `Slot ${lastSlot} is empty, so insert decides ${key} is not in the table and puts it in slot ${target}. Wrong: ${key} was already in slot ${hidden}, hidden behind the slot that erase emptied. The table now holds ${key} twice.`;
      snap(8, note, { [target]: hidden >= 0 ? 'removed' : 'new', ...(hidden >= 0 ? { [hidden]: 'removed' } : {}) }, {
        result: hidden >= 0 ? `insert ${key}: placed twice (wrong)` : `insert ${key}: slot ${target}`,
        error: hidden >= 0,
      });
      return;
    }

    // search, delete and erase all start with the same search.
    const lines = { tomb: 11, found: 12, other: 13, missing: 14 };
    let i = home;
    let at = -1;
    for (let p = 0; p < size; p++) {
      const cell = table[i];
      path.push(i);
      if (cell.kind === 'empty') break;
      if (cell.kind === 'key' && cell.key === key) {
        at = i;
        break;
      }
      if (cell.kind === 'tomb') {
        snap(lines.tomb, `Slot ${i} is a tombstone: ${cell.was} was deleted from here. ${key} may have been placed further along when this slot was full, so keep going. ${moveOn(i)}`, { [i]: 'active' });
      } else {
        snap(lines.other, `Slot ${i} holds ${cell.key}, not ${key}. ${moveOn(i)}`, { [i]: 'active' });
      }
      i = next(i);
    }

    if (at < 0) {
      const last = path[path.length - 1];
      const stoppedAtEmpty = table[last].kind === 'empty';
      const where = table.findIndex((cell) => cell.kind === 'key' && cell.key === key);
      let note = stoppedAtEmpty
        ? `Slot ${last} is empty, so ${key} cannot be further along: when it was inserted it would have gone here or earlier. ${key} is not in the table. Probes: ${path.length}.`
        : `All ${size} slots have been looked at and none holds ${key}. It is not in the table.`;
      if (where >= 0) note = `Slot ${last} is empty, so the search stops and reports ${key} missing. Wrong: ${key} is in slot ${where}. Erase emptied a slot it had probed past, which cut its chain of probes. This is why delete leaves a tombstone.`;
      const verb = op.name === 'search' ? 'search' : op.name;
      snap(lines.missing, op.name === 'search' || where >= 0 ? note : `${note} There is nothing to ${verb}.`, where >= 0 ? { [where]: 'removed' } : {}, {
        result: where >= 0 ? `${verb} ${key}: not found (wrong)` : `${verb} ${key}: not found`,
        error: where >= 0,
      });
      return;
    }

    if (op.name === 'search') {
      snap(12, `Slot ${at} holds ${key}. Found after ${plural(path.length, 'probe')}${path.length > 1 ? `, ${plural(path.length - 1, 'slot')} from its home slot` : ''}.`, { [at]: 'found' }, { result: `search ${key}: slot ${at}` });
      return;
    }

    if (op.name === 'delete') {
      snap(16, `Slot ${at} holds ${key}. Found after ${plural(path.length, 'probe')}.`, { [at]: 'found' });
      table[at] = { kind: 'tomb', was: key };
      snap(
        17,
        `${key} is replaced by a tombstone, not an empty slot. A later search for a key that probed past slot ${at} will see the tombstone and keep going, instead of stopping too soon.`,
        { [at]: 'removed' },
        { result: `delete ${key}: tombstone in slot ${at}` },
      );
      return;
    }

    // erase: the wrong way to delete.
    snap(19, `Slot ${at} holds ${key}. Found after ${plural(path.length, 'probe')}.`, { [at]: 'found' });
    table[at] = { kind: 'empty' };
    snap(
      20,
      `Erase empties slot ${at} completely. That looks tidy, but any key that probed past slot ${at} to find its place can now be lost: a search stops at the first empty slot.`,
      {},
      { result: `erase ${key}: slot ${at} emptied`, ghost: { at, key } },
    );
  });

  return steps;
}

/** The table as text, slot by slot: a key, "T" for a tombstone, "." for empty. For the tests. */
export const probeText = (state: ProbeState) =>
  state.slots.map((slot) => (slot.state === 'removed' && slot.kind === 'key' && slot.id === undefined ? '.' : slot.kind === 'key' ? String(slot.key) : slot.kind === 'tomb' ? 'T' : '.')).join(' ');
