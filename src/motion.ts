// Motion in one place: the timing tokens, and the visitor's choice of how much should move.
//
// The tokens are also in index.css as CSS variables (--duration-fast ...). motion.test.ts keeps the two
// in step. Change a value in both places, and nowhere else.

import { MotionGlobalConfig } from 'motion/react';
import { useSyncExternalStore } from 'react';

/** Durations in milliseconds. */
export const duration = {
  /** Button press feedback. */
  instant: 100,
  /** Hover, border and colour changes. */
  fast: 160,
  /** Sidebar indicator, cards, expand and collapse. */
  base: 220,
  /** Section reveals, panel changes. */
  slow: 320,
  /** The hero's entrance. Never more than 700. */
  enter: 500,
} as const;

/** Easing curves as cubic-bezier control points. */
export const ease = {
  /** Most transitions. */
  standard: [0.2, 0, 0, 1],
  /** Things appearing. */
  enter: [0.05, 0.7, 0.1, 1],
  /** Things leaving. */
  exit: [0.3, 0, 0.8, 0.15],
} as const;

/** How far an entrance travels, in pixels. */
export const distance = { card: 8, section: 16 } as const;

/** The delay between items of a list or bars of a chart, and the most the delays may add up to. */
export const stagger = { each: 30, max: 400 } as const;

/** How long a simulation's picture takes to move between two steps, given the time between steps. */
export const stepTransition = (stepInterval: number) => Math.min(0.6 * stepInterval, 400);

/**
 * How much the visitor wants to move.
 *   full     everything animates
 *   reduced  short fades, nothing travels
 *   off      every change is shown at once; the step controls still work
 */
export type MotionPreference = 'full' | 'reduced' | 'off';
export const motionPreferences: MotionPreference[] = ['full', 'reduced', 'off'];

const STORAGE_KEY = 'motion';
const isPreference = (value: unknown): value is MotionPreference => value === 'full' || value === 'reduced' || value === 'off';

/** A saved choice wins. Without one, a device that asks for less motion gets "reduced". */
export const resolveMotionPreference = (saved: unknown, deviceWantsLess: boolean): MotionPreference =>
  isPreference(saved) ? saved : deviceWantsLess ? 'reduced' : 'full';

const inBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
const deviceQuery = inBrowser && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : undefined;

function savedChoice(): unknown {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // Storage can be blocked (private windows).
  }
}

let current: MotionPreference = inBrowser ? resolveMotionPreference(savedChoice(), deviceQuery?.matches ?? false) : 'full';
let chosen = isPreference(savedChoice()); // false while we are still following the device
const listeners = new Set<() => void>();

function apply(next: MotionPreference) {
  current = next;
  if (inBrowser) document.documentElement.dataset.motion = next; // index.css reads this
  MotionGlobalConfig.skipAnimations = next === 'off'; // the motion library finishes every animation at once
  for (const listener of listeners) listener();
}

if (inBrowser) {
  apply(current);
  // With no saved choice, keep following the device if its setting changes.
  deviceQuery?.addEventListener?.('change', () => {
    if (!chosen) apply(resolveMotionPreference(null, deviceQuery.matches));
  });
}

export const getMotionPreference = () => current;

/** Changes the choice and remembers it on this device. Nothing is sent anywhere. */
export function setMotionPreference(next: MotionPreference) {
  chosen = true;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // The choice still holds for this visit.
  }
  apply(next);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** The current choice. The component redraws when it changes. */
export const useMotionPreference = (): MotionPreference => useSyncExternalStore(subscribe, getMotionPreference, () => 'full');
