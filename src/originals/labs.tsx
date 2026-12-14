// RSA, Diffie-Hellman and SHA-256 as topics. Each brings its own page.

import { labs } from '../labs';
import type { PackTopic } from '../topic';

export const topics: PackTopic[] = labs.map((lab) => ({
  id: lab.id,
  name: lab.name,
  group: lab.group,
  summary: lab.summary,
  render: () => <lab.component />,
}));
