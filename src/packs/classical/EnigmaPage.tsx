// The Enigma machine page: the electrical path of each key press drawn
// through the plugboard, the three rotors and the reflector and back, with
// the rotor windows turning (double step included) before every press.

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Button,
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  PresetButton,
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import {
  ENIGMA_MAX_LETTERS,
  ENIGMA_PSEUDOCODE,
  L,
  REFLECTOR_B,
  ROTOR_NAMES,
  cribPositions,
  runEnigma,
  throughRotor,
  type EnigmaStep,
  type EnigmaTrace,
  type RotorName,
} from './enigma';
import { enigmaSources } from './enigmaCode';
import { Box, Examples, Prose, RowName } from './parts';
import { enigmaTrace } from './trace';

type Rotors = [RotorName, RotorName, RotorName];

const PRESETS: { label: string; rotors: Rotors; rings: string; start: string; plugs: string; text: string }[] = [
  { label: 'Double step: start at ADU', rotors: ['I', 'II', 'III'], rings: 'AAA', start: 'ADU', plugs: 'AV BS CG DL', text: 'HELLO WORLD' },
  { label: 'Test vector: AAAAA gives BDZGO', rotors: ['I', 'II', 'III'], rings: 'AAA', start: 'AAA', plugs: '', text: 'AAAAA' },
  { label: 'Ring settings BBB: AAAAA gives EWTYX', rotors: ['I', 'II', 'III'], rings: 'BBB', start: 'AAA', plugs: '', text: 'AAAAA' },
  {
    label: 'Decrypt a real army message from 1941',
    rotors: ['II', 'IV', 'V'],
    rings: 'BUL',
    start: 'BLA',
    plugs: 'AV BS CG DL FU HZ IN KM OW RX',
    text: 'EDPUD NRGYS ZRCXN UYTPO MRMBO FKTBZ',
  },
  { label: 'Rotors V III I, three cables', rotors: ['V', 'III', 'I'], rings: 'CQX', start: 'ZEV', plugs: 'QW ER TY', text: 'ATTACK AT DAWN' },
];

const ROTOR_OPTIONS = ROTOR_NAMES.map((name) => ({ id: name, label: `Rotor ${name}` }));
const PLACES = ['Left', 'Middle', 'Right'];

/* ---------- the electrical path ---------- */

const W = 1000;
const ROW = 19;
const TOP = 128;
const H = TOP + 26 * ROW + 14;
const y = (c: number) => TOP + c * ROW + ROW / 2;

// Columns from left to right: reflector, left, middle and right rotor, plugboard, keys and lamps.
const REF = { x0: 24, x1: 92 };
const ROTOR_X = [
  { x0: 160, x1: 310 },
  { x0: 380, x1: 530 },
  { x0: 600, x1: 750 },
];
const PLUG = { x0: 815, x1: 875 };
const KEY = { x0: 920, x1: 968 };
const BOX_TOP = TOP - 6;
const BOX_HEIGHT = 26 * ROW + 12;

const REFLECTOR = REFLECTOR_B.split('').map((ch) => ch.charCodeAt(0) - 65);
/** How far left a reflector wire reaches: longer jumps reach further, so no two wires overlap. */
const depth = (a: number, b: number) => 8 + Math.abs(a - b) * 2.3;

const points = (list: [number, number][]) => list.map(([px, py], i) => `${i === 0 ? 'M' : 'L'}${px} ${py}`).join(' ');

/** A small tag drawn in the picture, for example "turned" under a rotor window. It looks like the Tag of the data structure pages. */
function SvgTag({ x, top, text }: { x: number; top: number; text: string }) {
  const width = text.length * 8.4 + 12;
  return (
    <g>
      <rect x={x - width / 2} y={top} width={width} height={19} rx={3} fill="var(--accent)" />
      <text x={x} y={top + 10} textAnchor="middle" dominantBaseline="central" fontSize={14} fontWeight={600} fontFamily="var(--font-mono)" fill="var(--on-accent)">
        {text}
      </text>
    </g>
  );
}

/** One leg of the path, drawn on when it first appears. */
function Leg({ d, stroke, id }: { d: string; stroke: string; id: string }) {
  return (
    <motion.path
      key={id}
      d={d}
      fill="none"
      stroke={stroke}
      strokeWidth={3.5}
      strokeLinejoin="round"
      strokeLinecap="round"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
    />
  );
}

function MachinePath({ trace, step }: { trace: EnigmaTrace; step?: EnigmaStep }) {
  const { machine, presses } = trace;
  const press = step ? presses[step.press] : undefined;
  const stage = step?.kind;
  const pos = press ? press.after : machine.start;
  const showIn = stage === 'in' || stage === 'reflect' || stage === 'out';
  const showReflect = stage === 'reflect' || stage === 'out';
  const showOut = stage === 'out';
  const p = press?.path ?? [];
  // The way in sits a little above the contact line and the way back a little below, so the two never hide each other.
  const up = (c: number) => y(c) - 2;
  const down = (c: number) => y(c) + 2;
  const [left, middle, right] = ROTOR_X;

  const inPath = press
    ? points([
        [KEY.x0, up(p[0])],
        [PLUG.x1, up(p[0])],
        [PLUG.x0, up(p[1])],
        [right.x1, up(p[1])],
        [right.x0, up(p[2])],
        [middle.x1, up(p[2])],
        [middle.x0, up(p[3])],
        [left.x1, up(p[3])],
        [left.x0, up(p[4])],
        [REF.x1, up(p[4])],
      ])
    : '';
  const reflectPath = press
    ? points([
        [REF.x1, up(p[4])],
        [REF.x1 - depth(p[4], p[5]), up(p[4])],
        [REF.x1 - depth(p[4], p[5]), down(p[5])],
        [REF.x1, down(p[5])],
      ])
    : '';
  const outPath = press
    ? points([
        [REF.x1, down(p[5])],
        [left.x0, down(p[5])],
        [left.x1, down(p[6])],
        [middle.x0, down(p[6])],
        [middle.x1, down(p[7])],
        [right.x0, down(p[7])],
        [right.x1, down(p[8])],
        [PLUG.x0, down(p[8])],
        [PLUG.x1, down(p[9])],
        [KEY.x0, down(p[9])],
      ])
    : '';

  /** The letter on the wire in the gap between two parts, in a small box. */
  const hop = (x: number, c: number, fill: string, key: string) => (
    <g key={key}>
      <rect x={x - 10} y={y(c) - 9} width={20} height={18} rx={3} fill={fill} />
      <text x={x} y={y(c)} textAnchor="middle" dominantBaseline="central" fontSize={14} fontWeight={700} fill="var(--on-signal)">
        {L(c)}
      </text>
    </g>
  );

  const label = press
    ? `Key ${L(press.key)} with the windows at ${pos.map(L).join(' ')}.` +
      (showOut ? ` The current comes back to lamp ${L(press.lamp)}.` : showIn ? ` The current has reached ${L(showReflect ? p[5] : p[4])}.` : ' The rotors have just turned.')
    : `The machine before the first key press, with the windows at ${pos.map(L).join(' ')}.`;

  return (
    <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ minWidth: 860 }} role="img" aria-label={label} fontFamily="var(--font-mono)">
        {/* Names over the columns. */}
        <g fontFamily="var(--font-sans)" fontSize={14} fill="var(--ink-2)" textAnchor="middle">
          <text x={(REF.x0 + REF.x1) / 2} y={18}>
            Reflector B
          </text>
          {ROTOR_X.map((box, i) => (
            <text key={i} x={(box.x0 + box.x1) / 2} y={18}>
              {PLACES[i]}: rotor {machine.names[i]}
            </text>
          ))}
          <text x={(PLUG.x0 + PLUG.x1) / 2} y={18}>
            Plugboard
          </text>
          <text x={(KEY.x0 + KEY.x1) / 2} y={18}>
            Key, lamp
          </text>
        </g>

        {/* The rotor windows, with what happened to each rotor on this key press. */}
        {ROTOR_X.map((box, i) => {
          const cx = (box.x0 + box.x1) / 2;
          const turned = press?.turned[i] ?? false;
          // Only the middle and right rotors' notches move a neighbour: nothing sits to the left of the left rotor.
          const atNotch = i > 0 && pos[i] === machine.notch[i];
          const doubleStep = i === 1 && press?.doubleStep && step !== undefined && step.press > 0 && presses[step.press - 1].turned[1];
          const tags = [turned ? (doubleStep ? 'double step' : 'turned') : undefined, atNotch ? 'at notch' : undefined].filter(
            (tag): tag is string => tag !== undefined,
          );
          // The tags sit side by side, 6 apart, centred under the window.
          const widths = tags.map((tag) => tag.length * 8.4 + 12);
          const total = widths.reduce((sum, w) => sum + w, 0) + (tags.length - 1) * 6;
          const centres = widths.map((w, t) => cx - total / 2 + widths.slice(0, t).reduce((sum, v) => sum + v + 6, 0) + w / 2);
          return (
            <g key={i}>
              <rect
                x={cx - 22}
                y={28}
                width={44}
                height={36}
                rx={4}
                fill={turned ? 'var(--swap)' : 'var(--raised)'}
                stroke={turned ? 'var(--swap)' : 'var(--line-strong)'}
                strokeWidth={1.5}
                style={{ transition: 'fill 0.2s, stroke 0.2s' }}
              />
              <text x={cx} y={46} textAnchor="middle" dominantBaseline="central" fontSize={22} fontWeight={700} fill={turned ? 'var(--on-signal)' : 'var(--ink)'}>
                {L(pos[i])}
              </text>
              <text x={cx} y={84} textAnchor="middle" fontSize={14} fill="var(--muted)" fontFamily="var(--font-sans)">
                {i > 0 ? `notch ${L(machine.notch[i])}, ring ${L(machine.ring[i])}` : `ring ${L(machine.ring[i])}`}
              </text>
              {tags.map((tag, t) => (
                <SvgTag key={tag} x={centres[t]} top={94} text={tag} />
              ))}
            </g>
          );
        })}

        {/* The boxes. */}
        {[REF, ...ROTOR_X, PLUG].map((box, i) => (
          <rect key={i} x={box.x0} y={BOX_TOP} width={box.x1 - box.x0} height={BOX_HEIGHT} rx={4} fill="var(--surface)" stroke="var(--line-strong)" />
        ))}

        {/* Every wire inside each rotor, as it stands now: they move when the rotor turns. */}
        {ROTOR_X.map((box, i) => (
          <g key={i} stroke="var(--line-strong)" strokeWidth={1}>
            {Array.from({ length: 26 }, (_, c) => (
              <line key={c} x1={box.x1} y1={y(c)} x2={box.x0} y2={y(throughRotor(machine.forward[i], pos[i] - machine.ring[i], c))} />
            ))}
          </g>
        ))}

        {/* The plugboard: straight through, or across on a cable. */}
        {Array.from({ length: 26 }, (_, c) => {
          const to = machine.plug[c];
          return (
            <line
              key={c}
              x1={PLUG.x1}
              y1={y(c)}
              x2={PLUG.x0}
              y2={y(to)}
              stroke={to === c ? 'var(--line-strong)' : 'var(--violet)'}
              strokeWidth={to === c ? 1 : 2}
            />
          );
        })}

        {/* The reflector joins the letters in thirteen pairs. */}
        {REFLECTOR.map((to, c) =>
          to > c ? (
            <path
              key={c}
              d={points([
                [REF.x1, y(c)],
                [REF.x1 - depth(c, to), y(c)],
                [REF.x1 - depth(c, to), y(to)],
                [REF.x1, y(to)],
              ])}
              fill="none"
              stroke="var(--line-strong)"
              strokeWidth={1}
            />
          ) : null,
        )}

        {/* Contacts on the sides of each part. */}
        <g fill="var(--muted)">
          {Array.from({ length: 26 }, (_, c) => (
            <g key={c}>
              {[REF.x1, ...ROTOR_X.flatMap((box) => [box.x0, box.x1]), PLUG.x0, PLUG.x1].map((x) => (
                <rect key={x} x={x - 2} y={y(c) - 2} width={4} height={4} />
              ))}
            </g>
          ))}
        </g>

        {/* Keys and lamps: the key pressed in blue, the lamp that lights in orange. */}
        {Array.from({ length: 26 }, (_, c) => {
          const pressed = press !== undefined && press.key === c;
          const lamp = showOut && press !== undefined && press.lamp === c;
          const fill = lamp ? 'var(--cipher)' : pressed ? 'var(--plain)' : 'var(--raised)';
          return (
            <g key={c}>
              <rect
                x={KEY.x0}
                y={y(c) - 8}
                width={KEY.x1 - KEY.x0}
                height={16}
                rx={3}
                fill={fill}
                stroke={pressed || lamp ? fill : 'var(--line-strong)'}
                style={{ transition: 'fill 0.2s' }}
              />
              <text x={(KEY.x0 + KEY.x1) / 2} y={y(c)} textAnchor="middle" dominantBaseline="central" fontSize={14} fontWeight={700} fill={pressed || lamp ? 'var(--on-signal)' : 'var(--ink-2)'}>
                {L(c)}
              </text>
            </g>
          );
        })}

        {/* The current. */}
        {press && showIn && <Leg id={`in-${step!.press}`} d={inPath} stroke="var(--plain)" />}
        {press && showReflect && <Leg id={`reflect-${step!.press}`} d={reflectPath} stroke="var(--cyan)" />}
        {press && showOut && <Leg id={`out-${step!.press}`} d={outPath} stroke="var(--cipher)" />}

        {/* The letter on the wire between each pair of parts. */}
        {press && showIn && (
          <g>
            {hop((PLUG.x0 + right.x1) / 2 + 14, p[1], 'var(--plain)', 'i1')}
            {hop((right.x0 + middle.x1) / 2 + 14, p[2], 'var(--plain)', 'i2')}
            {hop((middle.x0 + left.x1) / 2 + 14, p[3], 'var(--plain)', 'i3')}
            {hop((left.x0 + REF.x1) / 2 + 14, p[4], 'var(--plain)', 'i4')}
          </g>
        )}
        {press && showOut && (
          <g>
            {hop((left.x0 + REF.x1) / 2 - 14, p[5], 'var(--cipher)', 'o5')}
            {hop((middle.x0 + left.x1) / 2 - 14, p[6], 'var(--cipher)', 'o6')}
            {hop((right.x0 + middle.x1) / 2 - 14, p[7], 'var(--cipher)', 'o7')}
            {hop((PLUG.x0 + right.x1) / 2 - 14, p[8], 'var(--cipher)', 'o8')}
          </g>
        )}
      </svg>
    </div>
  );
}

/* ---------- the message and the lamps that lit ---------- */

function Tape({ trace, step }: { trace: EnigmaTrace; step?: EnigmaStep }) {
  const at = step?.press ?? -1;
  const lit = step?.lit ?? 0;
  return (
    <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4" role="group" aria-label="The keys pressed and the lamps that lit">
      <div className="flex w-max flex-col gap-1.5">
        <div className="flex items-center gap-1">
          <span className="w-32 shrink-0">
            <RowName role="plain">Keys pressed</RowName>
          </span>
          {trace.input.split('').map((ch, i) => (
            <Box key={i} role="plain" filled size="sm" lit={i === at}>
              {ch}
            </Box>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <span className="w-32 shrink-0">
            <RowName role="cipher">Lamps lit</RowName>
          </span>
          {trace.output.split('').map((ch, i) => (
            <Box key={i} role="cipher" filled size="sm" lit={i === at}>
              {i < lit ? ch : undefined}
            </Box>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- the flaw: no letter becomes itself ---------- */

/** The first 30 letters of a real German army message from 1941. */
const INTERCEPT = 'EDPUDNRGYSZRCXNUYTPOMRMBOFKTBZ';

function CribCard() {
  const [crib, setCrib] = useState('ABTEILUNG');
  const [offset, setOffset] = useState(0);
  const word = crib.toUpperCase().replace(/[^A-Z]/g, '');
  const places = cribPositions(INTERCEPT, word);
  const error =
    word.length === 0
      ? 'Type a word of at least one letter.'
      : word.length > INTERCEPT.length
        ? `The guessed word can have at most ${INTERCEPT.length} letters, the length of the intercept.`
        : undefined;
  const at = Math.min(offset, Math.max(0, places.length - 1));
  const here = places[at];
  const survivors = places.filter((place) => place.clashes.length === 0).length;

  return (
    <Card
      title="The flaw the codebreakers used: no letter becomes itself"
      subtitle="The reflector sends the current back on a different wire, so a key can never light its own lamp."
      action={
        <Legend>
          <Swatch className="bg-cipher">Intercepted ciphertext</Swatch>
          <Swatch className="bg-plain">Guessed word</Swatch>
          <Swatch className="bg-danger">Same letter: ruled out</Swatch>
          <Swatch className="bg-done">Still possible</Swatch>
        </Legend>
      }
      bodyClassName="grid gap-6 2xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]"
    >
      <div className="flex min-w-0 flex-col gap-4">
        <Prose>
          Codebreakers often knew a word that was likely to be in a message, such as a unit name or a weather report. They
          called it a crib. Because Enigma never encrypts a letter as itself, the crib cannot sit anywhere that one of its
          letters lines up with the same letter of ciphertext. That rules out many places before any machine is set up.
        </Prose>
        <TextField label="Guessed word (crib)" tone="plain" value={crib} onChange={setCrib} help="The real message contains ABTEILUNG, German for unit." />
        {error && <ErrorNote>{error}</ErrorNote>}
        {!error && (
          <label className="flex flex-wrap items-center gap-3 text-sm font-medium text-ink">
            Place the word under letter
            <input
              type="range"
              min={0}
              max={places.length - 1}
              value={at}
              onChange={(event) => setOffset(Number(event.target.value))}
              className="h-9 min-w-40 flex-1 accent-(--accent)"
            />
            <span className="w-8 font-mono text-base tabular-nums">{at + 1}</span>
          </label>
        )}
      </div>

      {!error && here && (
        <div className="flex min-w-0 flex-col gap-4">
          <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4" role="group" aria-label="The guessed word placed under the intercepted ciphertext">
            <div className="flex w-max flex-col gap-1.5">
              <div className="flex items-center gap-1">
                <span className="w-28 shrink-0">
                  <RowName role="cipher">Intercept</RowName>
                </span>
                {INTERCEPT.split('').map((ch, i) => {
                  const clash = here.clashes.includes(i - at);
                  return (
                    <Box key={i} role="cipher" filled={!clash} size="sm" dim={i < at || i >= at + word.length}>
                      {ch}
                    </Box>
                  );
                })}
              </div>
              <div className="flex items-center gap-1">
                <span className="w-28 shrink-0">
                  <RowName role="plain">Crib</RowName>
                </span>
                {INTERCEPT.split('').map((_, i) => {
                  const inWord = i >= at && i < at + word.length;
                  const clash = inWord && here.clashes.includes(i - at);
                  return inWord ? (
                    <span
                      key={i}
                      className={cx(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-sm font-semibold text-on-signal transition-colors duration-200',
                        clash ? 'border-danger bg-danger' : 'border-plain bg-plain',
                      )}
                    >
                      {word[i - at]}
                    </span>
                  ) : (
                    <span key={i} className="h-7 w-7 shrink-0" />
                  );
                })}
              </div>
            </div>
          </div>

          <div className="scroll-thin overflow-x-auto">
            <div className="flex w-max items-center gap-1" role="img" aria-label={`${survivors} of ${places.length} places are still possible`}>
              <span className="w-28 shrink-0 text-sm text-ink-2">Each place</span>
              {places.map((place) => (
                <span
                  key={place.offset}
                  className={cx(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-xs font-semibold transition-colors duration-200',
                    place.clashes.length > 0 ? 'border-danger bg-danger-soft text-ink' : 'border-done bg-done text-on-signal',
                    place.offset === at && 'outline-2 outline-offset-1 outline-compare',
                  )}
                >
                  {place.offset + 1}
                </span>
              ))}
            </div>
          </div>

          <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
            {here.clashes.length > 0
              ? `Under letter ${at + 1} the crib is impossible: ${here.clashes.map((i) => word[i]).join(', ')} would have to encrypt to ${here.clashes.length === 1 ? 'itself' : 'themselves'}.`
              : `Under letter ${at + 1} nothing clashes, so this place stays on the list.`}{' '}
            {survivors} of {places.length} places survive. At Bletchley Park each surviving place was tested on a bombe, an
            electrical machine that searched for rotor settings that fit the crib.
          </p>
        </div>
      )}
    </Card>
  );
}

/* ---------- the page ---------- */

export function EnigmaPage() {
  const [rotors, setRotors] = useState<Rotors>(['I', 'II', 'III']);
  const [rings, setRings] = useState('AAA');
  const [start, setStart] = useState('ADU');
  const [plugs, setPlugs] = useState('AV BS CG DL');
  const [text, setText] = useState('HELLO WORLD');

  const result = useMemo(() => runEnigma(text, { rotors, rings, start, plugs }), [text, rotors, rings, start, plugs]);
  const trace = result.trace;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  // The same steps as the player, written out as text.
  const log = useMemo(() => (trace ? enigmaTrace('enigma', trace) : undefined), [trace]);

  const done = trace ? trace.presses.slice(0, current ? current.press + 1 : 0) : [];
  const windows = trace ? (current ? trace.presses[current.press].after : trace.machine.start) : [];
  const setRotor = (i: number, name: RotorName) => setRotors((old) => old.map((value, j) => (j === i ? name : value)) as Rotors);

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Rotor machines']}
        title="Enigma machine"
        summary="The electric cipher machine of the German forces in the Second World War. Every key press turns the rotors, so the same letter is encrypted differently each time, and the same settings both encrypt and decrypt."
        stats={[
          { label: 'Rotors', value: '3 from 5' },
          { label: 'Settings with 10 cables', value: '1.6 × 10²⁰' },
          { label: 'In service', value: '1932 to 1945' },
          { label: 'Broken by', value: 'Rejewski, Turing' },
        ]}
      />

      <Card title="Settings and message">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
            {PLACES.map((place, i) => (
              <SelectField key={place} label={`${place} rotor`} value={rotors[i]} onChange={(name) => setRotor(i, name)} options={ROTOR_OPTIONS} />
            ))}
            <TextField label="Ring settings" tone="key" value={rings} onChange={setRings} className="w-36" help="Left to right" />
            <TextField label="Start positions" tone="key" value={start} onChange={setStart} className="w-36" help="Letters in the windows" />
          </div>
          <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
            <TextField
              label="Plugboard pairs"
              tone="key"
              value={plugs}
              onChange={setPlugs}
              className="min-w-0 flex-1 basis-64"
              help="Pairs of letters to swap, for example AV BS CG. Leave empty for no cables."
            />
            <TextField
              label="Message"
              tone="plain"
              value={text}
              onChange={setText}
              className="min-w-0 flex-1 basis-64"
              help={`Up to ${ENIGMA_MAX_LETTERS} letters. Spaces are dropped.`}
            />
          </div>
          {trace && (
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => setText(trace.output)}>Type the result back in</Button>
              <span className="text-sm text-muted">
                Same settings, so {trace.output.length > 12 ? `${trace.output.slice(0, 12)}...` : trace.output} turns back into the message.
              </span>
            </div>
          )}
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setRotors(preset.rotors);
                setRings(preset.rings);
                setStart(preset.start);
                setPlugs(preset.plugs);
                setText(preset.text);
              }}
            >
              {preset.label}
            </PresetButton>
          ))}
        </Examples>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Current going in</Swatch>
            <Swatch className="bg-cyan">Turned back by the reflector</Swatch>
            <Swatch className="bg-cipher">Current coming back</Swatch>
            <Swatch className="bg-swap">Rotor turned</Swatch>
            <Swatch className="bg-violet">Plugboard cable</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Enigma machine, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout code={<CodePanel sources={enigmaSources} pseudocode={ENIGMA_PSEUDOCODE} line={current ? current.line : -1} />}>
              <MachinePath trace={trace} step={current} />
              <StepNote>
                {current
                  ? current.note
                  : `Press play, or step forward. Each key press turns the rotors first, then sends a current from the key through the plugboard and the rotors to the reflector, and back to a lamp.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <Tape trace={trace} step={current} />
              <CounterRow>
                <Counter label="Lamps lit" value={`${current?.lit ?? 0} of ${trace.input.length}`} />
                <Counter label="Windows" value={windows.map(L).join(' ')} />
                <Counter label="Middle rotor turns" value={done.filter((press) => press.turned[1]).length} />
                <Counter label="Left rotor turns" value={done.filter((press) => press.turned[0]).length} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the settings or the message above to see the steps.</p>
        )}
      </Card>

      <CribCard />

      <HowItWorks
        steps={[
          'Pressing a key first turns the right rotor one place. When the right rotor passes its notch letter, the middle rotor turns too, and when the middle rotor reaches its own notch it turns again on the next press and takes the left rotor with it: the double step.',
          'Then a current flows from the key through the plugboard, where a cable may swap the letter for its partner.',
          'Each rotor is a disc of 26 crossed wires, so it turns one letter into another. Because the rotors have turned, the wiring the current meets is different on every key press.',
          'The reflector joins the letters in pairs and sends the current back through the three rotors by a different route, then through the plugboard again to light a lamp.',
          'The path works both ways: if A lights Q, then at the same settings Q lights A. So the receiver sets up the same rotors, rings, start letters and cables, types the ciphertext, and reads the message off the lamps.',
          'The reflector also means no letter ever becomes itself. That flaw, together with careless operators and guessable words, let Polish and British codebreakers read Enigma traffic.',
        ]}
      />
    </>
  );
}
