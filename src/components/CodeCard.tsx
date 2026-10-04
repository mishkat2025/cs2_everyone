import type { Sources } from '../dsa/code';
import { CodePanel } from '../dsa/CodePanel';
import { Card } from './ui';

/**
 * A card that shows a topic as a small program in Python, Java, C++ and C.
 * Used by the cryptography pages, which have no pseudocode to step through.
 * `order-last` keeps it near the bottom of the page, after the steps.
 */
export function CodeCard({ sources, subtitle }: { sources: Sources; subtitle: string }) {
  return (
    <div className="order-last min-w-0">
      <Card title="Code" subtitle={subtitle}>
        <CodePanel sources={sources} line={-1} tall />
      </Card>
    </div>
  );
}
