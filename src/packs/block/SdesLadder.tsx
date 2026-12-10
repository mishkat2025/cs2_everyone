// The picture for Simplified DES: the key schedule on top and the Feistel
// ladder below it, with the actual bits in every box. A box is empty until
// the step that fills it has been played.

import { ArrowHead, Board, OpBox, SvgCell, SvgLabel, Wire, XorNode, type Look, type Phase } from './parts';
import type { Bits, Round, SdesTrace } from './sdes';

const CW = 20;
const CH = 26;
/** The gap drawn in the middle of a row that is cut into two halves. */
const GAP = 6;

function Row({
  x,
  y,
  bits,
  tone,
  made,
  usedBy,
  step,
  split,
  label,
  labelAt = 'above',
}: {
  x: number;
  y: number;
  bits: Bits;
  tone: Look;
  /** The step that works these bits out. 0 means they are given. */
  made: number;
  /** The steps that read these bits. */
  usedBy: number[];
  step: number;
  split?: number;
  label?: string;
  labelAt?: 'above' | 'left' | 'right';
}) {
  const shown = step >= made;
  const look: Look = !shown ? 'hidden' : step === made && made > 0 ? 'now' : tone;
  const width = bits.length * CW + (split ? GAP : 0);
  return (
    <g>
      {bits.map((bit, i) => (
        <SvgCell key={i} x={x + i * CW + (split && i >= split ? GAP : 0)} y={y} w={CW} h={CH} look={look} ring={shown && usedBy.includes(step)}>
          {bit}
        </SvgCell>
      ))}
      {label && labelAt === 'above' && <SvgLabel x={x} y={y - 6}>{label}</SvgLabel>}
      {label && labelAt === 'left' && <SvgLabel x={x - 8} y={y + 17} anchor="end">{label}</SvgLabel>}
      {label && labelAt === 'right' && <SvgLabel x={x + width + 8} y={y + 17}>{label}</SvgLabel>}
    </g>
  );
}

/** One round: the right half runs through F (right to left) and the result is XORed into the left half. */
function RoundBand({ top, number, round, first, step }: { top: number; number: 1 | 2; round: Round; first: number; step: number }) {
  const mid = top + 52;
  const cy = mid + CH / 2;
  const phase = (n: number): Phase => (step === n ? 'active' : step > n ? 'done' : 'waiting');
  const keyMade = round.keyName === 'K1' ? 3 : 5;
  return (
    <g>
      <rect x={128.5} y={top - 3.5} width={752} height={90} rx={4} fill="none" stroke="var(--line-strong)" strokeDasharray="5 4" />
      <SvgLabel x={136} y={top + 14}>
        Round {number}: the function F
      </SvgLabel>

      {/* The right half feeds F and also runs straight down. */}
      <Wire points={[[940, top + CH], [940, top + 124]]} />
      <Wire points={[[940, cy], [870, cy]]} lit={step === first} />
      <Wire points={[[822, cy], [810, cy]]} lit={step === first} />
      <Wire points={[[650, cy], [634, cy]]} lit={step === first + 1} />
      <Wire points={[[624, top + 4 + CH], [624, cy - 10]]} lit={step === first + 1} />
      <Wire points={[[614, cy], [608, cy]]} lit={step === first + 1} />
      <Wire points={[[442, cy], [432, cy]]} lit={step === first + 2} />
      <Wire points={[[376, cy], [364, cy]]} lit={step === first + 2} />
      <Wire points={[[284, cy], [270, cy]]} lit={step === first + 3} />
      <Wire points={[[230, cy], [218, cy]]} lit={step === first + 3} />
      <Wire points={[[138, cy], [70, cy]]} lit={step === first + 4} />
      <ArrowHead x={70} y={cy} direction="left" lit={step === first + 4} />
      {/* The left half runs down through the XOR. */}
      <Wire points={[[60, top + CH], [60, cy - 10]]} lit={step === first + 4} />
      <Wire points={[[60, cy + 10], [60, top + 98]]} lit={step === first + 4} />
      <ArrowHead x={60} y={top + 98} direction="down" lit={step === first + 4} />

      <Row x={20} y={top} bits={round.left} tone="mid" made={first - 1} usedBy={[first + 4]} step={step} label="L" labelAt="right" />
      <Row x={900} y={top} bits={round.right} tone="mid" made={first - 1} usedBy={[first, first + 5]} step={step} label="R" labelAt="left" />

      <OpBox cx={846} cy={cy} w={48} phase={phase(first)}>
        E/P
      </OpBox>
      <Row x={650} y={mid} bits={round.expanded} tone="mid" made={first} usedBy={[first + 1]} step={step} label="Expanded R" />
      <Row x={544} y={top + 4} bits={round.key} tone="key" made={keyMade} usedBy={[first + 1]} step={step} label={round.keyName} labelAt="left" />
      <XorNode cx={624} cy={cy} phase={phase(first + 1)} />
      <Row x={442} y={mid} bits={round.mixed} tone="mid" made={first + 1} usedBy={[first + 2]} step={step} split={4} label="After XOR" />
      <OpBox cx={404} cy={cy} w={56} phase={phase(first + 2)}>
        S0 S1
      </OpBox>
      <Row x={284} y={mid} bits={round.sOut} tone="mid" made={first + 2} usedBy={[first + 3]} step={step} label="S-boxes out" />
      <OpBox cx={250} cy={cy} w={40} phase={phase(first + 3)}>
        P4
      </OpBox>
      <Row x={138} y={mid} bits={round.f} tone="mid" made={first + 3} usedBy={[first + 4]} step={step} label="F out" />
      <XorNode cx={60} cy={cy} phase={phase(first + 4)} />
      <Row x={20} y={top + 98} bits={round.newLeft} tone="mid" made={first + 4} usedBy={[first + 5]} step={step} label="L XOR F" labelAt="right" />
    </g>
  );
}

// Where across the picture (in viewBox units) each step works: the key
// schedule from left to right, then each round from R on the right to L on
// the left. Used to keep that part in view when the picture has to scroll.
const FOCUS = [0, 250, 516, 860, 649, 860, 500, 880, 624, 420, 250, 100, 500, 880, 624, 420, 250, 100, 500];

/** The ladder on its board. When the board is too narrow it scrolls to the part step n works on. */
export function SdesBoard({ trace, step }: { trace: SdesTrace; step: number }) {
  return (
    <Board follow={(FOCUS[step] ?? 500) / 1000}>
      <SdesLadder trace={trace} step={step} />
    </Board>
  );
}

export function SdesLadder({ trace, step }: { trace: SdesTrace; step: number }) {
  const [first, second] = trace.rounds;
  const encrypting = trace.mode === 'encrypt';
  const phase = (n: number): Phase => (step === n ? 'active' : step > n ? 'done' : 'waiting');
  const inName = encrypting ? 'Plaintext' : 'Ciphertext';
  const outName = encrypting ? 'Ciphertext' : 'Plaintext';

  return (
    <svg
      viewBox="0 0 1000 656"
      className="w-full min-w-[850px]"
      role="img"
      aria-label={`The S-DES key schedule and Feistel ladder at step ${step} of ${trace.steps.length}`}
    >
      {/* ---------- Key schedule ---------- */}
      <SvgLabel x={20} y={15} strong size={13}>
        Key schedule
      </SvgLabel>
      <Wire points={[[220, 53], [280, 53]]} lit={step === 1} />
      <Wire points={[[486, 53], [546, 53]]} lit={step === 2} />
      <Wire points={[[752, 53], [820, 53]]} lit={step === 3} />
      <Wire points={[[649, 66], [649, 104]]} lit={step === 4} />
      <Wire points={[[752, 117], [820, 117]]} lit={step === 5} />

      <Row x={20} y={40} bits={trace.key} tone="key" made={0} usedBy={[1]} step={step} label="Key" />
      <OpBox cx={250} cy={53} w={44} phase={phase(1)}>
        P10
      </OpBox>
      <Row x={280} y={40} bits={trace.afterP10} tone="key" made={1} usedBy={[2]} step={step} split={5} label="After P10" />
      <OpBox cx={516} cy={53} w={48} phase={phase(2)}>
        LS-1
      </OpBox>
      <Row x={546} y={40} bits={trace.afterLs1} tone="key" made={2} usedBy={[3, 4]} step={step} split={5} label="After LS-1" />
      <OpBox cx={786} cy={53} w={40} phase={phase(3)}>
        P8
      </OpBox>
      <Row x={820} y={40} bits={trace.k1} tone="key" made={3} usedBy={[]} step={step} label="Round key K1" />
      <OpBox cx={649} cy={85} w={48} h={20} phase={phase(4)}>
        LS-2
      </OpBox>
      <Row x={546} y={104} bits={trace.afterLs2} tone="key" made={4} usedBy={[5]} step={step} split={5} label="After LS-2" />
      <OpBox cx={786} cy={117} w={40} phase={phase(5)}>
        P8
      </OpBox>
      <Row x={820} y={104} bits={trace.k2} tone="key" made={5} usedBy={[]} step={step} label="Round key K2" />

      <line x1={20} y1={146.5} x2={980} y2={146.5} stroke="var(--line-strong)" strokeDasharray="2 4" />

      {/* ---------- Feistel ladder ---------- */}
      <SvgLabel x={20} y={170} strong size={13}>
        Feistel ladder
      </SvgLabel>
      <Wire points={[[500, 202], [500, 211]]} lit={step === 6} />
      <Wire points={[[500, 233], [500, 246], [60, 246], [60, 258]]} lit={step === 6} />
      <Wire points={[[500, 246], [940, 246], [940, 258]]} lit={step === 6} />
      <ArrowHead x={60} y={260} direction="down" lit={step === 6} />
      <ArrowHead x={940} y={260} direction="down" lit={step === 6} />
      <Row x={420} y={176} bits={trace.input} tone={encrypting ? 'plain' : 'cipher'} made={0} usedBy={[6]} step={step} label={inName} labelAt="left" />
      <OpBox cx={500} cy={222} w={40} phase={phase(6)}>
        IP
      </OpBox>

      <RoundBand top={260} number={1} round={first} first={7} step={step} />

      {/* The swap: the two halves change places. */}
      <Wire points={[[60, 384], [940, 430]]} lit={step === 12} />
      <Wire points={[[940, 384], [60, 430]]} lit={step === 12} />
      <ArrowHead x={60} y={432} direction="down" lit={step === 12} />
      <ArrowHead x={940} y={432} direction="down" lit={step === 12} />
      <OpBox cx={500} cy={407} w={40} phase={phase(12)}>
        SW
      </OpBox>

      <RoundBand top={432} number={2} round={second} first={13} step={step} />

      <Wire points={[[60, 556], [60, 570], [940, 570], [940, 556]]} lit={step === 18} />
      <Wire points={[[500, 570], [500, 579]]} lit={step === 18} />
      <Wire points={[[500, 601], [500, 612]]} lit={step === 18} />
      <ArrowHead x={500} y={614} direction="down" lit={step === 18} />
      <OpBox cx={500} cy={590} w={92} phase={phase(18)}>
        IP inverse
      </OpBox>
      <Row x={420} y={614} bits={trace.output} tone={encrypting ? 'cipher' : 'plain'} made={18} usedBy={[]} step={step} label={outName} labelAt="left" />
    </svg>
  );
}
