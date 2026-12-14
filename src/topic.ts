// The shape of one page of the site, as the packs in src/packs write it.

import type { ReactNode } from 'react';

/**
 * One topic. A pack lists its topics in its index.tsx, and topics.tsx gathers
 * the packs into the site's areas.
 */
export interface PackTopic {
  /** Also the address: #aes, #dijkstra ... Lowercase words joined by dashes, unique across the site. */
  id: string;
  /** The name in the sidebar and the page title. */
  name: string;
  /** The heading it sits under in the sidebar. Must be one of the groups listed in topics.tsx. */
  group: string;
  /** One or two plain sentences: what it is and why it matters. Shown on the home page and in search. */
  summary: string;
  /** Extra words the search should match, for example "caesar shift rot13". */
  keywords?: string;
  render: () => ReactNode;
}
