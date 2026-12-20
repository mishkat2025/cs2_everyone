// The previews for the web attack and memory safety topics. Each one is a miniature of the attack the topic's
// page opens with, taken from the page's own steps and run against no defence, so the picture shows what goes
// wrong: red is the attacker's part. Everything is the pretend data the generators already use (R7).
//
//   sql-injection    the query string on top, the four rows of the table under it
//   xss              the page read piece by piece on top, the session cookie leaving the browser under it
//   csrf             three parties, a packet going between them, the cookie riding along, the money at the bottom
//   buffer-overflow  the stack frame as three rows of eight bytes, and where the function returns to

import { runCsrf, type Party } from '../../packs/web/csrf';
import { runOverflow, type Region } from '../../packs/web/overflow';
import { runLogin, type SqlStep } from '../../packs/web/sqlInjection';
import { runXss } from '../../packs/web/xss';
import { MAX_FRAMES, sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, Line, PAD, WIDTH, slots, type Tone } from '../parts';

export const ids = ['sql-injection', 'xss', 'csrf', 'buffer-overflow'];

// ---------- SQL injection ----------

/** The page's own "always true" example: a password that closes the quote and adds OR '1'='1'. */
export const SQL_INPUT = { username: 'nobody', password: "' OR '1'='1" };

interface SqlFrame {
  kind: 'sql';
  /**
   * The query string, cut where the writer changes (the programmer, the username box, the password box): how
   * many characters each piece has, and its colour now. A typed piece is red once the database has read any
   * part of it as SQL instead of as a value.
   */
  pieces: { length: number; tone: Tone }[];
  /** One per row of the users table. */
  rows: Tone[];
}

function sqlFrames(): SqlFrame[] | undefined {
  const { trace } = runLogin(SQL_INPUT.username, SQL_INPUT.password, 'concat');
  if (!trace) return undefined;
  const breach = trace.outcome.kind === 'in' && trace.outcome.breach;
  const total = trace.outcome.kind === 'error' ? 0 : trace.steps[trace.steps.length - 1].verdicts.length;

  // Which characters the database read as SQL although the visitor typed them.
  const injected = [...trace.query].map(() => false);
  for (const token of trace.tokens) if (token.role === 'injected') for (let i = token.start; i < token.end; i++) injected[i] = true;
  // Cut the string wherever the writer changes. At this size a piece per character would be a sliver under a
  // pixel wide, so a typed piece is one box: red if any of it was read as SQL.
  const cuts = [0];
  for (let i = 1; i < trace.query.length; i++) if (trace.origins[i] !== trace.origins[i - 1]) cuts.push(i);

  const frameOf = (step: Pick<SqlStep, 'filled' | 'parsed' | 'row' | 'verdicts'>): SqlFrame => ({
    kind: 'sql',
    pieces: cuts.map((from, n) => {
      const origin = trace.origins[from];
      const to = cuts[n + 1] ?? trace.query.length;
      const length = to - from;
      let tone: Tone = 'idle';
      if (origin !== 'template') {
        const pasted = step.filled >= (origin === 'username' ? 1 : 2);
        tone = !pasted ? 'faint' : step.parsed && injected.slice(from, to).some(Boolean) ? 'danger' : 'plain';
      }
      return { length, tone };
    }),
    rows: Array.from({ length: total }, (_, row): Tone => {
      if (row < step.verdicts.length) return step.verdicts[row] ? (breach ? 'danger' : 'done') : 'faint';
      return step.row === row ? 'look' : 'idle';
    }),
  });
  // The first frame is the page before the first step: the query with nothing pasted in yet.
  const all = [frameOf({ filled: 0, parsed: false, verdicts: [] }), ...trace.steps.map(frameOf)];
  // Several steps compare one row column by column and look the same here: keep one frame for each look.
  const distinct = all.filter((frame, i) => i === 0 || JSON.stringify(frame) !== JSON.stringify(all[i - 1]));
  return sample(distinct);
}

/** How much room a piece of the query gets: the square root of its length, so the long fixed part does not crowd out what was typed. */
const room = (length: number) => Math.sqrt(Math.max(length, 1));

function SqlPicture({ frame }: { frame: SqlFrame }) {
  const total = frame.pieces.reduce((sum, piece) => sum + room(piece.length), 0);
  const unit = (WIDTH - 2 * PAD) / Math.max(total, 1);
  let from = 0;
  const rowHeight = Math.min(6, 28 / Math.max(frame.rows.length, 1) - 2);
  return (
    <Canvas>
      {/* The query string: grey is the programmer's, blue the visitor's, red the visitor's text read as SQL. */}
      {frame.pieces.map((piece, i) => {
        const x = PAD + from * unit;
        const width = room(piece.length) * unit;
        from += room(piece.length);
        return <Box key={i} x={x} y={8} w={Math.max(width - 1, 1)} h={8} tone={piece.tone} />;
      })}
      {/* The table: each row is checked in turn, and kept or skipped. */}
      {frame.rows.map((tone, i) => (
        <Box key={i} x={PAD} y={22 + i * (rowHeight + 2)} w={WIDTH - 2 * PAD} h={rowHeight} tone={tone} />
      ))}
    </Canvas>
  );
}

// ---------- Cross-site scripting ----------

/** The page's own opening example: a comment with a script element in it. */
export const XSS_COMMENT = 'Nice post. <script>send(document.cookie)</script>';

interface XssFrame {
  kind: 'xss';
  /** One per piece of the page (a tag or a run of text), in page order. */
  tokens: Tone[];
  /** 0: the cookie is in the reader's browser. 1: the script has read it. 2: it has left. 3: the attacker uses it. */
  theft: 0 | 1 | 2 | 3;
}

function xssFrames(): XssFrame[] | undefined {
  const { trace } = runXss(XSS_COMMENT, 'none');
  if (!trace) return undefined;
  const { tree } = trace;
  const mine = (index: number) => trace.tokens[index].start >= trace.span[0] && trace.tokens[index].start < trace.span[1];
  // A piece is red when it came from the comment and is part of something that runs: the script's tags and its code.
  const runs = (index: number) => {
    const id = tree.created[index] ?? tree.closed[index];
    const node = id === undefined ? undefined : tree.nodes[id];
    const parent = node?.parent === undefined ? undefined : tree.nodes[node.parent];
    return !!node && (node.trigger !== undefined || parent?.trigger !== undefined);
  };
  const frames = trace.steps.map(
    (step): XssFrame => ({
      kind: 'xss',
      tokens: trace.tokens.map((_, index): Tone => {
        if (index >= step.tokensRead) return 'faint';
        if (index === step.token) return 'look';
        return mine(index) ? (runs(index) ? 'danger' : 'plain') : 'idle';
      }),
      theft: step.theft,
    }),
  );
  // Reading the page is thinned out. What happens once it has been read (the theft) is kept whole.
  const read = trace.steps.filter((step) => ['store', 'escape', 'build', 'policy', 'parse'].includes(step.phase)).length;
  const after = frames.slice(read);
  return after.length < MAX_FRAMES - 2 ? [...sample(frames.slice(0, read), MAX_FRAMES - after.length), ...after] : sample(frames);
}

function XssPicture({ frame }: { frame: XssFrame }) {
  const strip = slots(frame.tokens.length, 1);
  const cookieTone: Tone[] = ['key', 'look', 'move', 'danger'];
  const gone = frame.theft >= 2;
  return (
    <Canvas>
      {/* The page as the browser reads it: grey is the site's, blue the comment's text, red the comment's script. */}
      {frame.tokens.map((tone, i) => (
        <Box key={i} x={strip.x(i)} y={9} w={strip.width} h={11} tone={tone} />
      ))}
      {/* The reader's session cookie, and the attacker's server it ends up at. */}
      <Line from={[23, 41]} to={[59, 41]} tone={gone ? 'danger' : 'faint'} dashed />
      <Dot x={68} y={41} r={6} tone="danger" text="M" opacity={gone ? 1 : 0.4} />
      <Box w={14} h={10} tone={cookieTone[frame.theft]} text="id" size={7} slide={{ x: gone ? 46 : PAD, y: 36 }} />
    </Canvas>
  );
}

// ---------- Cross-site request forgery ----------

/** The page's own opening settings: no token, a cookie that goes everywhere, a hidden form asking for 500. */
export const CSRF_OPTIONS = { token: false, sameSite: 'none', method: 'form', amount: '500' } as const;

interface CsrfFrame {
  kind: 'csrf';
  /** The colour of each party's dot. */
  parties: Record<Party, Tone>;
  /** The message on this step, if there is one. */
  link?: { from: Party; to: Party };
  /** Where the last message arrived, what kind it was, and whether it carried the bank's cookie. */
  packet: { at: Party; tone: Tone; cookie: boolean };
  /** The bank's cookie: not set yet, in the browser's jar, or riding on a request to the bank. */
  cookie: 'none' | 'jar' | 'sent';
  balances: { alice: number; bob: number; mallory: number };
}

function csrfFrames(): CsrfFrame[] | undefined {
  const { trace } = runCsrf({ ...CSRF_OPTIONS });
  if (!trace) return undefined;
  let packet: CsrfFrame['packet'] = { at: 'browser', tone: 'faint', cookie: false };
  const frames = trace.steps.map((step): CsrfFrame => {
    const parties: Record<Party, Tone> = { evil: 'danger', browser: 'idle', bank: 'idle' };
    const { message, check } = step;
    if (message) {
      // Blue is Alice's own traffic. Red is the trap, the forged request and a bank that obeys it. Green is a refusal.
      const tone: Tone = message.kind === 'own' ? 'plain' : message.kind === 'refused' ? 'done' : 'danger';
      packet = { at: message.to, tone, cookie: !!message.cookie };
      if (message.kind === 'obeyed') parties.bank = 'danger';
      if (message.kind === 'refused') parties.bank = 'done';
    }
    if (check) parties[check.at] = check.tone === 'bad' ? 'danger' : check.tone === 'good' ? 'done' : 'look';
    return {
      kind: 'csrf',
      parties,
      link: message && { from: message.from, to: message.to },
      packet,
      // While the bank is looking at a request, the cookie that came with it is still shown at the bank.
      cookie: !step.jar ? 'none' : packet.cookie ? 'sent' : 'jar',
      balances: { ...step.balances },
    };
  });
  return sample(frames);
}

const PARTY_X: Record<Party, number> = { evil: 13, browser: 40, bank: 67 };
const PARTY_LETTER: Record<Party, string> = { evil: 'M', browser: 'A', bank: '£' };
const PARTIES: Party[] = ['evil', 'browser', 'bank'];

function CsrfPicture({ frame }: { frame: CsrfFrame }) {
  const { alice, bob, mallory } = frame.balances;
  const unit = (WIDTH - 2 * PAD) / Math.max(alice + bob + mallory, 1);
  return (
    <Canvas>
      {/* Mallory's site, Alice's browser and the bank. */}
      {PARTIES.map((party) => (
        <Dot key={party} x={PARTY_X[party]} y={13} r={7} tone={frame.parties[party]} text={PARTY_LETTER[party]} />
      ))}
      {/* The message on this step, and the packet that carries it. */}
      <Line
        from={[PARTY_X[frame.link?.from ?? 'browser'], 27]}
        to={[PARTY_X[frame.link?.to ?? 'browser'], 27]}
        tone={frame.packet.tone}
        opacity={frame.link ? 1 : 0}
      />
      <Box w={8} h={6} tone={frame.packet.tone} slide={{ x: PARTY_X[frame.packet.at] - 4, y: 24 }} />
      {/* The bank's cookie: it waits under the browser and rides along on requests to the bank. */}
      <Box w={5} h={5} tone="key" opacity={frame.cookie === 'none' ? 0 : 1} slide={{ x: PARTY_X[frame.cookie === 'sent' ? 'bank' : 'browser'] - 2.5, y: 32 }} />
      {/* The money: Alice's in blue, and what Mallory has got in red. */}
      <rect x={PAD} y={43} width={alice * unit} height={6} rx={1.5} className="fill-plain" />
      <rect x={PAD + alice * unit} y={43} width={bob * unit} height={6} className="fill-bar" />
      <rect x={PAD + (alice + bob) * unit} y={43} width={mallory * unit} height={6} rx={1.5} className="fill-danger" />
    </Canvas>
  );
}

// ---------- Buffer overflow ----------

/** The page's own opening example: 16 filler letters, then three bytes that spell the address of open_vault. */
export const OVERFLOW_INPUT = 'AAAAAAAABBBBBBBBRA@';

interface OverflowFrame {
  kind: 'overflow';
  /** One per byte of the frame, lowest address first: buf, then what lies above it up to the return address. */
  cells: Tone[];
  /** Where the function returned to, once it has: back into main, into open_vault, or nowhere sensible. */
  target: 'none' | 'main' | 'vault' | 'crash';
}

/** What each part of the frame looks like before the copy touches it. */
const UNTOUCHED: Record<Region, Tone> = { buffer: 'faint', canary: 'key', frame: 'idle', return: 'key', caller: 'idle' };

function overflowFrames(): OverflowFrame[] | undefined {
  const { trace } = runOverflow(OVERFLOW_INPUT, 'unchecked', false);
  if (!trace) return undefined;
  // main's own variables, above the return address, are left out: the picture has room for the frame only.
  const shown = trace.layout.cells.map((region, index) => ({ region, index })).filter((cell) => cell.region !== 'caller');
  const frames = trace.steps.map((step): OverflowFrame => {
    let target: OverflowFrame['target'] = 'none';
    if (step.final && step.phase === 'return') {
      const kind = trace.outcome.kind;
      target = kind === 'hijacked' ? 'vault' : kind === 'crashed' ? 'crash' : 'main';
    }
    return {
      kind: 'overflow',
      cells: shown.map(({ region, index }): Tone => {
        if (step.at === index) return 'look';
        if (!step.written[index]) return UNTOUCHED[region];
        // Blue while the input is where it belongs, red once it is past the end of buf.
        return region === 'buffer' ? 'plain' : 'danger';
      }),
      target,
    };
  });
  return sample(frames);
}

const PER_ROW = 8;

function OverflowPicture({ frame }: { frame: OverflowFrame }) {
  const column = slots(PER_ROW, 1);
  const rows = Math.ceil(frame.cells.length / PER_ROW);
  const height = Math.min(8, 30 / Math.max(rows, 1) - 2);
  const safe = frame.target === 'none' || frame.target === 'main';
  return (
    <Canvas>
      {/* The frame, eight bytes to a row: buf on top, the return address at the bottom. */}
      {frame.cells.map((tone, i) => (
        <Box key={i} x={column.x(i % PER_ROW)} y={PAD + Math.floor(i / PER_ROW) * (height + 2)} w={column.width} h={height} tone={tone} />
      ))}
      {/* Where the function returns to: back into main (left), or wherever the attacker's bytes say (right). */}
      <Line from={[WIDTH / 2, 36]} to={[PAD + 16, 40]} tone={frame.target === 'main' ? 'done' : 'idle'} opacity={safe ? 1 : 0} dashed={frame.target === 'none'} />
      <Line from={[WIDTH / 2, 36]} to={[WIDTH - PAD - 16, 40]} tone="danger" opacity={safe ? 0 : 1} />
      <Box x={PAD} y={41} w={32} h={9} tone={frame.target === 'main' ? 'done' : frame.target === 'none' ? 'idle' : 'faint'} />
      <Box x={WIDTH - PAD - 32} y={41} w={32} h={9} tone={frame.target === 'vault' || frame.target === 'crash' ? 'danger' : 'faint'} />
    </Canvas>
  );
}

// ---------- The kit ----------

export type WebFrame = SqlFrame | XssFrame | CsrfFrame | OverflowFrame;

const runs: Record<string, () => WebFrame[] | undefined> = {
  'sql-injection': sqlFrames,
  xss: xssFrames,
  csrf: csrfFrames,
  'buffer-overflow': overflowFrames,
};

function frames(id: string): WebFrame[] | undefined {
  return ids.includes(id) ? runs[id]() : undefined;
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as WebFrame;
  switch (one.kind) {
    case 'sql':
      return <SqlPicture frame={one} />;
    case 'xss':
      return <XssPicture frame={one} />;
    case 'csrf':
      return <CsrfPicture frame={one} />;
    case 'overflow':
      return <OverflowPicture frame={one} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
