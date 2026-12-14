// S0 audit tool (read-only). Draws every topic once, exactly as src/topics.test.tsx does, and records
// what the drawn page contains: which playback controls, which inputs, which kinds of picture, and
// whether the page went through the shared player hook.
//
// Run from the repository root:
//   npx vitest run --config docs/audit/vitest.audit.config.ts
//
// Writes docs/audit/raw-catalog.json. It changes nothing under src/.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type React from 'react';
import { renderToString } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

// Counts the calls to the shared player while a page is drawn, and the number of steps it was given.
const seen = vi.hoisted(() => ({ calls: [] as number[] }));
vi.mock('../../src/hooks/usePlayer', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/hooks/usePlayer')>();
  return {
    ...real,
    usePlayer: (total: number, resetKey: unknown) => {
      seen.calls.push(total);
      return real.usePlayer(total, resetKey);
    },
  };
});

const { areas, topics } = await import('../../src/topics');
// Pages are fetched on demand since S1, so fetch them all before drawing.
const { loadTopic } = await import('../../src/loadTopic');
const pageOf = new Map<string, { render: () => React.ReactNode }>();
for (const topic of topics) pageOf.set(topic.id, await loadTopic(topic));

// Where each topic's code lives: the five original lists, then the 24 packs.
const sourceOf = new Map<string, string>();
const note = (dir: string, list: { id: string }[]) => list.forEach((item) => sourceOf.set(item.id, dir));
note('src/ciphers', (await import('../../src/ciphers')).ciphers);
note('src/labs', (await import('../../src/labs')).labs);
note('src/structures', (await import('../../src/structures')).structures);
note('src/dsa', (await import('../../src/dsa')).algorithms);
note('src/graphs', (await import('../../src/graphs/traversals')).traversals);
const packs = import.meta.glob<{ topics: { id: string }[] }>('../../src/packs/*/index.tsx', { eager: true });
for (const [path, pack] of Object.entries(packs)) note(path.replace('../../', '').replace('/index.tsx', ''), pack.topics);

const count = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length;

it('records what every topic draws', () => {
  const rows = topics.map((topic) => {
    seen.calls = [];
    const html = renderToString(pageOf.get(topic.id)!.render());
    const playerCalls = [...seen.calls];
    return {
      id: topic.id,
      area: topic.area,
      group: topic.group,
      name: topic.name,
      summary: topic.summary,
      route: `/#${topic.id}`,
      source: sourceOf.get(topic.id) ?? 'UNKNOWN',
      htmlBytes: html.length,
      player: { calls: playerCalls.length, steps: playerCalls },
      controls: {
        play: /aria-label="Play \(space\)"|aria-label="Pause \(space\)"/.test(html),
        previous: html.includes('aria-label="Previous step (left arrow)"'),
        next: html.includes('aria-label="Next step (right arrow)"'),
        restart: html.includes('aria-label="Back to the start"'),
        end: html.includes('aria-label="Skip to the end"'),
        scrub: /type="range"[^>]*aria-label="Step"|aria-label="Step"[^>]*type="range"/.test(html),
        speed: /Speed(<!-- -->)?<select/.test(html),
      },
      inputs: {
        text: count(html, /<input[^>]*type="text"/g),
        number: count(html, /<input[^>]*type="number"/g),
        range: count(html, /<input[^>]*type="range"/g),
        checkbox: count(html, /<input[^>]*type="checkbox"/g),
        textarea: count(html, /<textarea/g),
        select: count(html, /<select/g),
        buttons: count(html, /<button/g),
        pressedToggles: count(html, /aria-pressed=/g),
        tabs: count(html, /role="tab"/g),
      },
      picture: {
        svg: count(html, /<svg/g),
        svgNonIcon: count(html, /<svg(?![^>]*aria-hidden="true"[^>]*(width="1[0-9]"|width="20"))/g),
        table: count(html, /<table/g),
        stageGrid: count(html, /stage-grid/g),
        liveRegion: count(html, /aria-live=/g),
        roleImg: count(html, /role="img"/g),
        codeTabs: html.includes('Pseudocode'),
        errorNote: count(html, /role="alert"/g),
      },
    };
  });

  const out = {
    generatedBy: 'docs/audit/extract-catalog.test.tsx',
    totalTopics: rows.length,
    areas: areas.map((area) => ({
      id: area.id,
      name: area.name,
      groups: area.groups.map((group) => ({
        name: group,
        topics: rows.filter((row) => row.area === area.id && row.group === group).length,
      })),
      topics: rows.filter((row) => row.area === area.id).length,
    })),
    topics: rows,
  };
  writeFileSync(fileURLToPath(new URL('./raw-catalog.json', import.meta.url)), JSON.stringify(out, null, 2) + '\n');
  expect(rows.length).toBeGreaterThan(0);
});
