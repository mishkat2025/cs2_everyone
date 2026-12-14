// The ten original classical ciphers as topics. They share one page, CipherPage.

import { ciphers } from '../ciphers';
import { CipherPage } from '../components/CipherPage';
import type { PackTopic } from '../topic';

export const topics: PackTopic[] = ciphers.map((cipher) => ({
  id: cipher.id,
  name: cipher.name,
  group: cipher.group,
  summary: cipher.summary,
  keywords: cipher.aka,
  render: () => <CipherPage cipher={cipher} />,
}));
