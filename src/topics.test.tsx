// Draws every topic once, the way the site does when it is opened. A page
// that throws while it is being drawn fails here instead of in the browser.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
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
});

describe('every topic draws without an error', () => {
  for (const topic of topics) {
    it(topic.id, () => {
      const html = renderToString(topic.render());
      expect(html.length).toBeGreaterThan(200);
    });
  }
});
