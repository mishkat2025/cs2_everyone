// The motion tokens live twice: as numbers in motion.ts and as CSS variables in index.css.
// These tests fail if the two ever disagree.

import { describe, expect, it } from 'vitest';
import page from '../index.html?raw';
import css from './index.css?raw';
import { distance, duration, ease, resolveMotionPreference, stagger, stepTransition } from './motion';

const cssValue = (name: string) => css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim();

describe('the motion tokens', () => {
  it('have the same durations in index.css', () => {
    for (const [name, ms] of Object.entries(duration)) expect(cssValue(`--duration-${name}`), name).toBe(`${ms}ms`);
  });

  it('have the same easing curves in index.css', () => {
    for (const [name, points] of Object.entries(ease)) expect(cssValue(`--ease-${name}`), name).toBe(`cubic-bezier(${points.join(', ')})`);
  });

  it('have the same distances and stagger in index.css', () => {
    expect(cssValue('--distance-card')).toBe(`${distance.card}px`);
    expect(cssValue('--distance-section')).toBe(`${distance.section}px`);
    expect(cssValue('--stagger')).toBe(`${stagger.each}ms`);
    expect(cssValue('--stagger-max')).toBe(`${stagger.max}ms`);
  });

  it('never let the hero entrance run past 700 ms', () => {
    expect(duration.enter).toBeLessThanOrEqual(700);
  });

  it('tie the step transition to the playback speed, capped at 400 ms', () => {
    expect(stepTransition(250)).toBe(150);
    expect(stepTransition(1000)).toBe(400);
    expect(stepTransition(2000)).toBe(400);
  });
});

describe('the motion preference', () => {
  it('uses a saved choice whatever the device says', () => {
    expect(resolveMotionPreference('full', true)).toBe('full');
    expect(resolveMotionPreference('reduced', false)).toBe('reduced');
    expect(resolveMotionPreference('off', false)).toBe('off');
  });

  it('follows the device when nothing valid is saved', () => {
    expect(resolveMotionPreference(null, true)).toBe('reduced');
    expect(resolveMotionPreference(null, false)).toBe('full');
    expect(resolveMotionPreference('fast', true)).toBe('reduced');
  });

  it('is switched in index.css by data-motion, with the device setting as the fallback', () => {
    expect(css).toContain(":root:is([data-motion='reduced'], [data-motion='off'])");
    expect(css).toContain(':root:not([data-motion])');
    // The fallback sits inside the device query and really cuts the durations.
    expect(css.replace(/\s+/g, ' ')).toContain('@media (prefers-reduced-motion: reduce) { :root:not([data-motion]) *, :root:not([data-motion]) *::before, :root:not([data-motion]) *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }');
  });

  it('is set before the first paint by the script in index.html, with the same rules', () => {
    expect(page).toContain("window.matchMedia('(prefers-reduced-motion: reduce)').matches) motion = 'reduced'");
    expect(page).toContain("localStorage.getItem('motion')");
    expect(page).toContain("savedMotion === 'full' || savedMotion === 'reduced' || savedMotion === 'off'");
    expect(page).toContain('document.documentElement.dataset.motion = motion');
  });
});
