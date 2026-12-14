// Draws every step of every page of the password pack, by pinning the step
// player to each step in turn. A picture that breaks halfway through a run
// shows up here.

import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

/** The step the mocked player reports; Infinity means the last one. */
let pinned = 0;

vi.mock('../../hooks/usePlayer', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../hooks/usePlayer')>();
  return {
    ...real,
    usePlayer: (total: number, resetKey: unknown) => {
      const player = real.usePlayer(total, resetKey);
      return { ...player, step: Math.min(pinned, total) };
    },
  };
});

const { topics } = await import('./index');

describe('every step of every page', () => {
  for (const topic of topics) {
    it(`draws ${topic.id} at every step`, () => {
      pinned = Infinity;
      const html = renderToString(topic.render());
      expect(html.length).toBeGreaterThan(200);
      // The number of steps is not known from outside, so draw the first 130 and the last.
      for (pinned = 0; pinned <= 130; pinned++) expect(() => renderToString(topic.render())).not.toThrow();
      // 132 drawings of a page: usually 3 seconds, but over the usual 5 second limit on a busy machine.
    }, 20_000);
  }
});
