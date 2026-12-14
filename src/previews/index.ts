// The small live pictures on the home page's topic rows.
//
// A preview is a miniature run of the topic's own steps on a small fixed input. This file is the part the
// home page carries: which topics have a preview, how to fetch the code that draws one, and the rule that at
// most four play at once. The drawing code is in one file per kind (bars.tsx, letters.tsx, tree.tsx) and is
// fetched only when a row that needs it comes into view.

import type { ReactNode } from 'react';

export type PreviewKind = 'bars' | 'letters' | 'tree';

/** What one kind of preview gives the row: the frames of a topic's miniature run, and how to draw a frame. */
export interface PreviewKit {
  /** The frames for a topic, at most MAX_FRAMES of them, or nothing if this kit does not know the topic. */
  frames(id: string): unknown[] | undefined;
  Picture(props: { frame: unknown }): ReactNode;
  /** Which frame shows at rest: one from the middle of the run (the default), or the last one. */
  rest?: 'middle' | 'last';
}

/** A run is cut down to at most this many frames, so a loop lasts a few seconds. */
export const MAX_FRAMES = 9;

const kinds: Record<PreviewKind, string[]> = {
  bars: [
    'linear-search',
    'binary-search',
    'bubble-sort',
    'selection-sort',
    'insertion-sort',
    'merge-sort',
    'quick-sort',
    'heap-sort',
    'shell-sort',
    'cocktail-sort',
    'comb-sort',
  ],
  letters: ['additive', 'multiplicative', 'affine', 'substitution', 'autokey', 'vigenere'],
  tree: ['binary-search-tree'],
};

/** The kind of preview each topic has. A topic that is not listed has none yet. */
export const previewKind: Record<string, PreviewKind> = Object.fromEntries(
  (Object.keys(kinds) as PreviewKind[]).flatMap((kind) => kinds[kind].map((id) => [id, kind])),
);

const loaders: Record<PreviewKind, () => Promise<{ kit: PreviewKit }>> = {
  bars: () => import('./bars'),
  letters: () => import('./letters'),
  tree: () => import('./tree'),
};
const loaded = new Map<PreviewKind, Promise<PreviewKit>>();

/** Fetches the drawing code for one kind of preview, once. */
export function loadPreviewKit(kind: PreviewKind): Promise<PreviewKit> {
  let kit = loaded.get(kind);
  if (!kit) {
    kit = loaders[kind]().then((module) => module.kit);
    loaded.set(kind, kit);
    // A failed fetch is forgotten, so the next row that asks tries again.
    kit.catch(() => loaded.delete(kind));
  }
  return kit;
}

/** Picks at most `most` items, evenly spread, always keeping the first and the last. */
export function sample<T>(items: T[], most = MAX_FRAMES): T[] {
  if (items.length <= most) return items;
  return Array.from({ length: most }, (_, i) => items[Math.round((i * (items.length - 1)) / (most - 1))]);
}

// ---------- At most four at once ----------
//
// A preview asks for a turn before it plays. One started by the visitor (pointing at a row, or moving the
// keyboard focus to it) always gets a turn: if four are playing, the oldest one that merely scrolled into
// view gives up its place. One that scrolled into view waits until a place is free.

export const MAX_PLAYING = 4;

interface Turn {
  key: object;
  /** Started by the visitor, not by scrolling. */
  asked: boolean;
  stop(): void;
}

const playing: Turn[] = [];
const waiting = new Set<() => void>();

/** Asks for a turn. `stop` is called if the turn is later taken away. Returns whether the preview may play. */
export function takeTurn(key: object, asked: boolean, stop: () => void): boolean {
  const mine = playing.find((turn) => turn.key === key);
  if (mine) {
    mine.asked = asked;
    mine.stop = stop;
    return true;
  }
  if (playing.length >= MAX_PLAYING) {
    if (!asked) return false;
    const loser = playing.find((turn) => !turn.asked) ?? playing[0];
    playing.splice(playing.indexOf(loser), 1);
    loser.stop();
  }
  playing.push({ key, asked, stop });
  return true;
}

/** Gives the turn back, and tells the previews that are waiting. */
export function endTurn(key: object) {
  const at = playing.findIndex((turn) => turn.key === key);
  if (at < 0) return;
  playing.splice(at, 1);
  for (const tell of [...waiting]) tell();
}

/** Calls `tell` whenever a place becomes free. Returns a function that stops the calls. */
export function whenFree(tell: () => void): () => void {
  waiting.add(tell);
  return () => {
    waiting.delete(tell);
  };
}

export const playingNow = () => playing.length;
