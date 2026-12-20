// The previews for the authentication topics. Each one is a miniature of the topic's own run:
//
//   totp           a key and the clock go into 20 bytes of HMAC, four of them are cut out, six digits come out
//   jwt            a token in three parts; the payload is edited, and the server's own signature no longer matches
//   timing-attack  sixteen bars of measured time; one is taller, and the secret falls one digit at a time
//   replay-attack  a message crosses from the client to the server, the listener sends her copy, the server refuses

import { runJwt, type JwtPhase } from '../../packs/auth/jwt';
import { runReplay, type MessageTone, type Party, type Row } from '../../packs/auth/replay';
import { ALPHABET, runTiming, type TimingKind } from '../../packs/auth/timing';
import { TOTP_STAGES, runTotp, type TotpStage } from '../../packs/auth/totp';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Label, Line, Dot, PAD, WIDTH, slots, type Tone } from '../parts';

export const ids = ['totp', 'jwt', 'timing-attack', 'replay-attack'];

/* ---------- One-time codes ---------- */

// The first example on the topic's page: a well-known demonstration secret, and a fixed clock.
export const TOTP_INPUT = { secret: 'JBSWY3DPEHPK3PXP', time: 1_700_000_000, digits: 6, period: 30 };

export interface TotpFrame {
  kind: 'totp';
  /** How far the run has got. */
  stage: TotpStage;
  /** Where in the 20 bytes the four bytes are cut from. */
  offset: number;
  code: string;
}

function totpFrames(): TotpFrame[] | undefined {
  const result = runTotp(TOTP_INPUT);
  if ('error' in result) return undefined;
  const { steps, offset, code } = result.trace;
  // The run has ten stages. "number" (the four bytes read as one number) looks the same as "four" at this
  // size, so it is the one left out.
  return sample(steps.filter((step) => step.stage !== 'number').map((step) => ({ kind: 'totp', stage: step.stage, offset, code })));
}

function TotpPicture({ stage, offset, code }: TotpFrame) {
  const reached = (name: TotpStage) => TOTP_STAGES.indexOf(stage) >= TOTP_STAGES.indexOf(name);
  const bytes = slots(20, 1);
  const digits = slots(code.length);
  const byteTone = (i: number): Tone => {
    if (reached('four') && i >= offset && i < offset + 4) return 'move';
    if (stage === 'offset' && i === 19) return 'look';
    if (reached('mac')) return 'cipher';
    return reached('inner') ? 'idle' : 'faint';
  };
  return (
    <Canvas>
      {/* The shared key and the clock: the two things that go in. */}
      <Box x={PAD} y={6} w={26} h={12} tone="key" text="K" />
      <Box x={WIDTH - PAD - 26} y={6} w={26} h={12} tone={reached('counter') ? 'plain' : 'faint'} text="t" />
      <Line from={[19, 19.5]} to={[30, 23]} opacity={reached('message') ? 1 : 0} />
      <Line from={[61, 19.5]} to={[50, 23]} opacity={reached('message') ? 1 : 0} />
      {/* The 20 bytes of HMAC-SHA1. */}
      {Array.from({ length: 20 }, (_, i) => (
        <Box key={i} x={bytes.x(i)} y={24} w={bytes.width} h={8} tone={byteTone(i)} />
      ))}
      {/* The code. */}
      {[...code].map((digit, i) => (
        <Box key={i} x={digits.x(i)} y={38} w={digits.width} h={12} tone={reached('check') ? 'done' : reached('code') ? 'cipher' : 'faint'} text={reached('code') ? digit : undefined} />
      ))}
    </Canvas>
  );
}

/* ---------- JSON Web Tokens ---------- */

// The page's example "Change the role to admin": the token comes back with an edited payload and the
// signature that was issued for the old one.
export const JWT_INPUT = {
  issuedHeader: '{"alg":"HS256","typ":"JWT"}',
  issuedPayload: '{"sub":"alice","role":"user","exp":1700003600}',
  serverKey: 'f3Zk9-Qm2x-Lw7T-p0Ha',
  sentHeader: '{"alg":"HS256","typ":"JWT"}',
  sentPayload: '{"sub":"alice","role":"admin","exp":1700003600}',
  signature: 'issued' as const,
  guessKey: '',
  allowNone: false,
  checkExpiry: true,
  now: 1_700_000_000,
};

/** How many bytes of the two signatures the picture compares. */
export const JWT_BYTES = 8;

const JWT_PHASES: JwtPhase[] = ['encode', 'sign', 'return', 'split', 'header', 'algorithm', 'expected', 'compare', 'payload', 'expiry', 'verdict'];

export interface JwtFrame {
  kind: 'jwt';
  phase: JwtPhase;
  /** The server stopped here and refused the token. */
  failed: boolean;
  /** Which parts came back different from the token the server issued. */
  changed: { header: boolean; payload: boolean; signature: boolean };
  /** For the first few bytes: is the signature that came back equal to the one the server works out? */
  same: boolean[];
  accepted: boolean;
}

function jwtFrames(): JwtFrame[] | undefined {
  const result = runJwt(JWT_INPUT);
  if ('error' in result) return undefined;
  const { steps, changed, check } = result.run;
  const same = Array.from({ length: JWT_BYTES }, (_, i) => check.expected !== undefined && check.sent !== undefined && check.expected[i] === check.sent[i]);
  return sample(steps.map((step) => ({ kind: 'jwt', phase: step.phase, failed: step.failed === true, changed, same, accepted: check.accepted })));
}

function JwtPicture({ phase, failed, changed, same, accepted }: JwtFrame) {
  const reached = (name: JwtPhase) => JWT_PHASES.indexOf(phase) >= JWT_PHASES.indexOf(name);
  const parts = slots(3, 4);
  const bytes = slots(same.length);
  const back = reached('return');
  // The server refuses at the part it was checking: the header (its algorithm), the payload (its expiry), or,
  // for everything else, the signature.
  const refusedAt = !failed ? undefined : phase === 'header' || phase === 'algorithm' ? 'header' : phase === 'payload' || phase === 'expiry' ? 'payload' : 'signature';
  // When the token is split at the dots, all three parts are looked at once. The header is yellow while it
  // is decoded and green once its algorithm has passed. A part that came back edited is pink in between.
  const header: Tone =
    refusedAt === 'header' ? 'danger' : phase === 'split' || phase === 'header' ? 'look' : reached('algorithm') ? 'done' : back && changed.header ? 'move' : 'plain';
  const payload: Tone =
    refusedAt === 'payload' ? 'danger' : phase === 'split' || phase === 'payload' || phase === 'expiry' ? 'look' : back && changed.payload ? 'move' : 'plain';
  const signature: Tone =
    refusedAt === 'signature' ? 'danger' : phase === 'verdict' && accepted ? 'done' : phase === 'split' || phase === 'compare' ? 'look' : reached('sign') ? 'key' : 'faint';
  const byteTone = (i: number): Tone => (reached('compare') ? (same[i] ? 'done' : 'danger') : reached('expected') ? 'key' : 'faint');
  return (
    <Canvas>
      {/* The token: header, payload, signature. */}
      <Box x={parts.x(0)} y={8} w={parts.width} h={16} tone={header} text="H" />
      <Box x={parts.x(1)} y={8} w={parts.width} h={16} tone={payload} text="P" />
      <Box x={parts.x(2)} y={8} w={parts.width} h={16} tone={signature} text={reached('sign') ? 'S' : undefined} />
      <Line from={[parts.x(2) + parts.width / 2, 26]} to={[parts.x(2) + parts.width / 2, 33]} dashed opacity={reached('expected') ? 1 : 0} />
      {/* The signature the server works out for itself, byte by byte against the one that came back. */}
      {same.map((_, i) => (
        <Box key={i} x={bytes.x(i)} y={36} w={bytes.width} h={10} tone={byteTone(i)} />
      ))}
    </Canvas>
  );
}

/* ---------- Timing attack ---------- */

// The page's first example: four hex digits, checked by the comparison that stops at the first wrong byte.
export const TIMING_SECRET = 'c0de';

export interface TimingFrame {
  kind: 'timing';
  step: TimingKind;
  /** How many digits the secret has. */
  length: number;
  /** The digits the attacker is sure of so far. */
  known: string;
  /** The position being worked on, and the digit being tried or chosen there. */
  position: number;
  candidate: string;
  /** The time measured for each of the sixteen digits at this position, or nothing if not tried yet. */
  costs: (number | null)[];
}

function timingFrames(): TimingFrame[] | undefined {
  const result = runTiming(TIMING_SECRET, false);
  if ('error' in result) return undefined;
  const { steps, secret } = result.trace;
  // The run has 67 steps. Kept: the first guess, and every step where the attacker settles a digit. The
  // places left over go to guesses spread evenly over the rest of the run.
  const settled = steps.map((step, i) => (i === 0 || i === steps.length - 1 || step.kind !== 'try' ? i : -1)).filter((i) => i >= 0);
  const tries = steps.map((_, i) => i).filter((i) => !settled.includes(i));
  // sample() keeps the first and the last of the tries. The inner ones are the ones wanted here.
  const spread = sample(tries, 9 - settled.length + 2).slice(1, -1);
  return [...settled, ...spread]
    .sort((a, b) => a - b)
    .map((i) => steps[i])
    .map((step) => ({ kind: 'timing', step: step.kind, length: secret.length, known: step.known, position: step.position, candidate: step.candidate, costs: step.costs }));
}

function TimingPicture({ step, length, known, position, candidate, costs }: TimingFrame) {
  const digits = slots(length, 4);
  const bars = slots(costs.length, 1);
  const tried = ALPHABET.indexOf(candidate);
  const FLOOR = 50;
  const TALLEST = 26;
  return (
    <Canvas>
      {/* The secret: a digit turns red when the attacker has it. */}
      {Array.from({ length }, (_, i) => {
        const has = i < known.length;
        const trying = !has && i === position && step === 'try';
        return <Box key={i} x={digits.x(i)} y={6} w={digits.width} h={12} tone={has ? 'danger' : trying ? 'look' : 'faint'} text={has ? known[i] : trying ? candidate : undefined} />;
      })}
      {/* The time each of the sixteen digits took at this position. The right one takes one comparison longer. */}
      {costs.map((cost, i) => {
        const height = cost === null ? 2 : (cost / length) * TALLEST;
        const tone: Tone = cost === null ? 'faint' : i !== tried ? 'idle' : step === 'try' ? 'look' : 'danger';
        return <Box key={i} x={bars.x(i)} y={FLOOR - height} w={bars.width} h={height} tone={tone} />;
      })}
    </Canvas>
  );
}

/* ---------- Replay attack ---------- */

// The page's door scenario and key, with the nonce defence on, so the picture has both the attack and what
// stops it. The seed is the one the page starts with.
export const REPLAY_INPUT = { scenario: 'door' as const, key: 'fob-key-2291', defences: { nonce: true, timestamp: false, counter: false }, delay: 60, seed: 7 };

export interface ReplayFrame {
  kind: 'replay';
  /** The message in flight: who it has reached, what it is, and whether the server has just thrown it away. */
  packet: { at: Party; tone: MessageTone; thrown: boolean };
  /** The listener holds a copy of the real message. */
  recorded: boolean;
  /** What the server has just decided, if this step is a decision. */
  verdict?: { accepted: boolean; from: Party };
}

function replayFrames(): ReplayFrame[] | undefined {
  const result = runReplay(REPLAY_INPUT);
  if ('error' in result) return undefined;
  const frames: ReplayFrame[] = [];
  for (const step of result.trace.steps) {
    const row = step.rows.find((one) => one.id === step.current);
    if (!row) continue;
    const recorded = step.recorded !== null && step.rows.some((one) => one.kind === 'message' && one.recorded === true);
    // Kept: every message, and every decision of the server. The listener's own "hello" is left out to fit
    // the nine frames: the challenge the server answers it with is still shown.
    if (row.kind === 'message' && row.id !== 'hello-2') {
      frames.push({ kind: 'replay', packet: { at: row.to, tone: row.tone, thrown: false }, recorded });
    } else if (row.kind === 'work' && row.verdict) {
      // The message being judged is the last one that was sent.
      const sent = step.rows.filter((one): one is Extract<Row, { kind: 'message' }> => one.kind === 'message').pop();
      if (!sent) continue;
      const { accepted } = row.verdict;
      frames.push({ kind: 'replay', packet: { at: accepted ? 'server' : sent.from, tone: sent.tone, thrown: !accepted }, recorded, verdict: { accepted, from: sent.from } });
    }
  }
  return sample(frames);
}

const PARTY: Record<Party, { x: number; y: number; letter: string }> = {
  client: { x: 12, y: 16, letter: 'C' },
  server: { x: 68, y: 16, letter: 'S' },
  attacker: { x: 40, y: 44, letter: 'E' },
};
/** Where a message rests when it has reached each party. */
const BESIDE: Record<Party, { x: number; y: number }> = { client: { x: 25, y: 16 }, server: { x: 55, y: 16 }, attacker: { x: 40, y: 30 } };
const MESSAGE: Record<MessageTone, Tone> = { request: 'plain', genuine: 'plain', challenge: 'accent', replay: 'danger', forged: 'danger' };

function ReplayPicture({ packet, recorded, verdict }: ReplayFrame) {
  const fooled = verdict?.accepted === true && verdict.from === 'attacker';
  // The server turns green when it lets the real client in or turns the listener away, red when it is fooled.
  const server: Tone = !verdict ? 'idle' : fooled ? 'danger' : verdict.accepted ? 'done' : 'key';
  const message: Tone = packet.thrown ? 'move' : verdict?.accepted ? (fooled ? 'danger' : 'done') : MESSAGE[packet.tone];
  return (
    <Canvas>
      <Line from={[18, 16]} to={[62, 16]} />
      {/* The listener's tap on the line. */}
      <Line from={[40, 17]} to={[40, 37]} tone="danger" dashed />
      <Dot x={PARTY.client.x} y={PARTY.client.y} tone="plain" text={PARTY.client.letter} />
      <Dot x={PARTY.server.x} y={PARTY.server.y} tone={server} text={PARTY.server.letter} />
      <Dot x={PARTY.attacker.x} y={PARTY.attacker.y} tone="danger" text={PARTY.attacker.letter} />
      {/* Her copy of the real message. */}
      <Box x={50} y={40} w={10} h={8} tone="danger" opacity={recorded ? 1 : 0} />
      {/* The message in flight. It is one box in every frame, so it glides from party to party. */}
      <Box key="message" x={-5} y={-4} w={10} h={8} tone={message} slide={BESIDE[packet.at]} opacity={packet.thrown ? 0.55 : 1} />
      {verdict && <Label x={PARTY.server.x} y={36} text={verdict.accepted ? '✓' : '×'} tone={fooled ? 'danger' : verdict.accepted ? 'done' : 'move'} size={9} />}
    </Canvas>
  );
}

/* ---------- The kit ---------- */

export type AuthFrame = TotpFrame | JwtFrame | TimingFrame | ReplayFrame;

function frames(id: string): AuthFrame[] | undefined {
  if (id === 'totp') return totpFrames();
  if (id === 'jwt') return jwtFrames();
  if (id === 'timing-attack') return timingFrames();
  if (id === 'replay-attack') return replayFrames();
  return undefined;
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as AuthFrame;
  if (one.kind === 'totp') return <TotpPicture {...one} />;
  if (one.kind === 'jwt') return <JwtPicture {...one} />;
  if (one.kind === 'timing') return <TimingPicture {...one} />;
  return <ReplayPicture {...one} />;
}

// At rest the outcome shows: the six digits, the signature that does not match, the recovered secret, the
// refused replay. The first half of each run says less about what the topic is.
export const kit: PreviewKit = { frames, Picture, rest: 'last' };
