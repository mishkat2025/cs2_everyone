import type { Sources } from '../dsa/code';
import { CodePanel } from '../dsa/CodePanel';
import { Card } from './ui';

/**
 * A card that shows a topic as a small program in Python, Java, C++ and C.
 * Used by the cryptography pages, which have no pseudocode to step through.
 *
 * Inside a grid or flex column, `order-last` moves it to the bottom, after the
 * steps (the lab pages rely on this). In ordinary page flow, as on the cipher
 * pages, it has no effect and the card stays where it is written.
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
