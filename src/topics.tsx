// The list of everything the site can show. The sidebar, the home page, the
// search and the address bar all work from this one list.
//
// The list itself comes from catalog.ts, which holds each topic's name, group
// and summary but none of its page code. A topic's page is fetched when it is
// opened (see loadTopic.tsx). After adding or rewording a topic, run
// "npm run catalog" to bring catalog.ts up to date.

import { areas, type Area, type AreaId } from './areas';
import { catalog, type CatalogEntry } from './catalog';

export { areas, type Area, type AreaId };

/** One topic as the list knows it: everything except its page. */
export type Topic = CatalogEntry;

/** Every topic, area by area and group by group, in the order the sidebar lists them. */
export const topics: Topic[] = catalog;

export const findTopic = (id: string) => topics.find((topic) => topic.id === id);
export const findArea = (id: string) => areas.find((area) => area.id === id);

/** The topics of one area, grouped under their headings. */
export function sectionsFor(area: AreaId): { title: string; items: Topic[] }[] {
  const list = topics.filter((topic) => topic.area === area);
  return [...new Set(list.map((topic) => topic.group))].map((group) => ({
    title: group,
    items: list.filter((topic) => topic.group === group),
  }));
}

/** The topic before and after this one in its area, for the links at the foot of a page. */
export function neighbours(topic: Topic): { previous?: Topic; next?: Topic } {
  const list = topics.filter((other) => other.area === topic.area);
  const at = list.indexOf(topic);
  return { previous: list[at - 1], next: list[at + 1] };
}
