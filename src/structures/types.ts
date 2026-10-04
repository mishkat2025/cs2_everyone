// Shared types for the data structures (stack, queue, linked list ...).
//
// A data structure page works like the algorithm pages: the visitor gives a
// list of operations ("push 5, push 3, pop"), `run` carries them out and
// returns every small step, and the page plays the steps back.

import { createElement, type ReactNode } from 'react';
import type { Sources } from '../dsa/code';

/** One operation the visitor asked for, for example { name: 'push', value: 5 }. */
export interface Op {
  name: string;
  value?: number;
}

/** An operation the structure supports. */
export interface OpDef {
  name: string;
  takesValue: boolean;
}

/** How a value is drawn: what the current step is doing to it. */
export type CellState = 'idle' | 'active' | 'new' | 'removed' | 'found';

export interface Cell {
  /** Stays the same for as long as the value is in the structure, so it can be animated. */
  id: number;
  value: number;
  state: CellState;
}

/** One step of the playback. S is the picture of the structure at that moment. */
export interface Step<S> {
  /** Which operation (its place in the list) this step belongs to. */
  op: number;
  /** Which line of the pseudocode this step belongs to. */
  line: number;
  note: string;
  /** What the operation gave back, for example "pop returns 8". */
  result?: string;
  /** The operation could not be done, for example popping an empty stack. */
  error?: boolean;
  state: S;
}

interface StructureInfo {
  /** Also the address: #stack, #queue ... */
  id: string;
  name: string;
  summary: string;
  /** Short facts for the top of the page, for example the cost of each operation. */
  stats: { label: string; value: string }[];
  howItWorks: string[];
  pseudocode: string[];
  sources: Sources;
  operations: OpDef[];
  /** The operations shown when the page opens. */
  defaultOps: string;
  presets: { label: string; ops: string }[];
}

/** What each structure file writes. S is its own picture type. */
export interface StructureDef<S> extends StructureInfo {
  /** The picture before any operation. */
  empty: S;
  run(ops: Op[]): Step<S>[];
  View(props: { state: S }): ReactNode;
}

/** What the page works with: the same thing, with the picture type hidden. */
export interface Structure extends StructureInfo {
  run(ops: Op[]): Step<unknown>[];
  /** Draws a step's picture, or the empty structure when there is no step yet. */
  render(state: unknown | undefined): ReactNode;
}

export function defineStructure<S>(def: StructureDef<S>): Structure {
  return {
    ...def,
    render: (state) => createElement(def.View, { state: (state ?? def.empty) as S }),
  };
}

export const MAX_OPS = 24;
export const MAX_VALUE = 99;

/** Reads "push 5, push 3, pop" into operations, or explains what is wrong with it. */
export function parseOps(text: string, operations: OpDef[]): { ops?: Op[]; error?: string } {
  const parts = text
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return { error: 'Enter some operations, separated by commas.' };
  if (parts.length > MAX_OPS) return { error: `Use at most ${MAX_OPS} operations.` };

  const names = operations.map((operation) => operation.name).join(', ');
  const ops: Op[] = [];
  for (const part of parts) {
    // "push 5", "push(5)" and "pop" are all accepted.
    const match = part.match(/^([a-z]+)\s*\(?\s*(-?\d+)?\s*\)?$/i);
    const def = match && operations.find((operation) => operation.name.toLowerCase() === match[1].toLowerCase());
    if (!match || !def) return { error: `"${part}" is not an operation. Use: ${names}.` };
    if (!def.takesValue) {
      if (match[2] !== undefined) return { error: `"${def.name}" does not take a value.` };
      ops.push({ name: def.name });
      continue;
    }
    const value = Number(match[2]);
    if (match[2] === undefined || value < 1 || value > MAX_VALUE) {
      return { error: `"${def.name}" needs a whole number from 1 to ${MAX_VALUE}, for example "${def.name} 5".` };
    }
    ops.push({ name: def.name, value });
  }
  return { ops };
}

/** How an operation is written in the list: "push 5" or "pop". */
export const opText = (op: Op) => (op.value === undefined ? op.name : `${op.name} ${op.value}`);
