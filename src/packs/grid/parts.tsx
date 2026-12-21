// Small pieces shared by the pages of this pack.

import type { ReactNode } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { Card, Legend, SimLayout } from '../../components/ui';
import type { Player } from '../../hooks/usePlayer';

/** The "Step by step" card: the colour key, the player, then the picture beside the code. */
export function StepCard({
  legend,
  player,
  code,
  ready = true,
  notReady = 'Fix the input above to see the steps.',
  region,
  children,
}: {
  legend: ReactNode;
  player: Player;
  code?: ReactNode;
  /** False while the input has an error: the card then says so instead. */
  ready?: boolean;
  notReady?: string;
  /** What screen readers call the player and picture, for example "Flood fill, step by step". */
  region: string;
  children: ReactNode;
}) {
  return (
    <Card title="Step by step" action={<Legend>{legend}</Legend>}>
      {ready ? (
        <div role="region" aria-label={region} className="flex flex-col gap-5">
          <PlayerControls player={player} />
          <SimLayout code={code}>{children}</SimLayout>
        </div>
      ) : (
        <p className="m-0 text-base text-ink-2">{notReady}</p>
      )}
    </Card>
  );
}

/** A labelled row of preset buttons. */
export function PresetRow({ label = 'Try one', children }: { label?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/**
 * A caption above a group of buttons, such as a Segmented control. Field uses
 * a <label>, which would pass clicks on its text to the first button.
 */
export function ControlGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
    </div>
  );
}

/** Grey text for an empty panel. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="m-0 text-sm text-muted">{children}</p>;
}
