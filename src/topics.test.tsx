// Draws every topic once, the way the site does when it is opened. A page
// that throws while it is being drawn fails here instead of in the browser.
// Also checks that the list of topics (catalog.ts) says exactly what the
// topics' own files say.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { loadSource, loadTopic, sourceNames } from './loadTopic';
import { areas, topics } from './topics';

describe('the list of topics', () => {
  it('has no two topics with the same address', () => {
    const ids = topics.map((topic) => topic.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    for (const area of areas) expect(ids).not.toContain(area.id);
  });

  it('puts every topic under a group its area lists', () => {
    for (const topic of topics) {
      const groups: readonly string[] = areas.find((area) => area.id === topic.area)!.groups;
      expect(groups, `${topic.id} is in the group "${topic.group}"`).toContain(topic.group);
    }
  });

  it('gives every topic a summary', () => {
    for (const topic of topics) expect(topic.summary.length, topic.id).toBeGreaterThan(20);
  });

  it('keeps each area together and its groups in the listed order', () => {
    const seenAreas = topics.map((topic) => topic.area).filter((area, i, all) => area !== all[i - 1]);
    expect(seenAreas).toEqual(areas.map((area) => area.id));
    for (const area of areas) {
      const groups: readonly string[] = area.groups;
      const ranks = topics.filter((topic) => topic.area === area.id).map((topic) => groups.indexOf(topic.group));
      expect(ranks, area.id).toEqual([...ranks].sort((a, b) => a - b));
    }
  });
});

// If one of these fails, a topic was added, removed or reworded without running "npm run catalog".
describe('the catalog matches the topic files', () => {
  it('lists only files that exist, and every file that exists', () => {
    expect([...new Set(topics.map((topic) => topic.source))].sort()).toEqual([...sourceNames].sort());
  });

  for (const source of sourceNames) {
    it(source, async () => {
      const pages = await loadSource(source);
      const listed = topics.filter((topic) => topic.source === source);
      const facts = (topic: { id: string; name: string; group: string; summary: string; keywords?: string }) => ({
        id: topic.id,
        name: topic.name,
        group: topic.group,
        summary: topic.summary,
        keywords: topic.keywords,
      });
      // Inside a group, the topics keep the order of their own file.
      for (const group of new Set(pages.map((page) => page.group))) {
        const ids = (list: { id: string; group: string }[]) => list.filter((entry) => entry.group === group).map((entry) => entry.id);
        expect(ids(listed), group).toEqual(ids(pages));
      }
      // The facts themselves, compared in address order.
      const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
      expect(listed.map(facts).sort(byId)).toEqual(pages.map(facts).sort(byId));
    });
  }
});

describe('every topic draws without an error', () => {
  for (const topic of topics) {
    it(topic.id, async () => {
      const page = await loadTopic(topic);
      const html = renderToString(page.render());
      expect(html.length).toBeGreaterThan(200);
    });
  }
});
