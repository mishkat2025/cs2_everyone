import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { START_BALANCES, PAYMENT, bankAnswer, runCsrf, sendsCookie, SESSION_ID } from '../../packs/web/csrf';
import { OPEN_VAULT, hex, readAddress, runOverflow } from '../../packs/web/overflow';
import { USERS, runLogin } from '../../packs/web/sqlInjection';
import { runXss, tokenizeHtml } from '../../packs/web/xss';
import { MAX_FRAMES } from '../index';
import { CSRF_OPTIONS, OVERFLOW_INPUT, SQL_INPUT, XSS_COMMENT, ids, kit, type WebFrame } from './web';

const framesOf = (id: string) => kit.frames(id) as WebFrame[];
const lastOf = <K extends WebFrame['kind']>(id: string, kind: K) => {
  const frames = framesOf(id);
  const last = frames[frames.length - 1];
  expect(last.kind).toBe(kind);
  return last as Extract<WebFrame, { kind: K }>;
};
const count = <T,>(items: T[], wanted: T) => items.filter((item) => item === wanted).length;

describe('the web previews', () => {
  it('draws the four web topics and nothing else', () => {
    expect(ids).toEqual(['sql-injection', 'xss', 'csrf', 'buffer-overflow']);
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with almost no text', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(html.replace(/<[^>]*>/g, '').length).toBeLessThanOrEqual(16);
    }
  });

  it.each(ids)('%s: the same frames every time', (id) => {
    expect(kit.frames(id)).toEqual(kit.frames(id));
  });
});

describe('the web previews come from the topics\' own steps', () => {
  it('sql-injection: the rows left red are the rows the query really returned', () => {
    const trace = runLogin(SQL_INPUT.username, SQL_INPUT.password, 'concat').trace!;
    expect(trace.outcome.kind === 'in' && trace.outcome.breach).toBe(true);
    const frames = framesOf('sql-injection') as Extract<WebFrame, { kind: 'sql' }>[];
    const last = lastOf('sql-injection', 'sql');
    expect(last.rows).toHaveLength(USERS.length);
    const kept = USERS.filter((_, i) => last.rows[i] === 'danger');
    expect(kept).toEqual(trace.matched);
    expect(kept.length).toBeGreaterThan(0);
    // The strip is the whole query, and the red in it is exactly what the database read as SQL.
    expect(last.pieces.reduce((sum, piece) => sum + piece.length, 0)).toBe(trace.query.length);
    // One piece per writer, in order: the programmer's stay grey, and a typed one is red exactly when the
    // database read some of it as SQL (worked out here from the trace's own tokens).
    const expected: { length: number; tone: string }[] = [];
    let writer = '';
    [...trace.query].forEach((_, i) => {
      const origin = trace.origins[i];
      if (origin !== writer) expected.push({ length: 0, tone: origin === 'template' ? 'idle' : 'plain' });
      writer = origin;
      const piece = expected[expected.length - 1];
      piece.length++;
      if (origin !== 'template' && trace.tokens.some((token) => token.role === 'injected' && i >= token.start && i < token.end)) piece.tone = 'danger';
    });
    expect(last.pieces).toEqual(expected);
    // Here the username is read as a value (blue) and the password as SQL (red).
    expect(expected.map((piece) => piece.tone)).toEqual(['idle', 'plain', 'idle', 'danger', 'idle']);
    // Every frame differs from the one before it.
    frames.slice(1).forEach((frame, i) => expect(frame).not.toEqual(frames[i]));
    // Each row is seen being checked (yellow) or just kept, in table order, before the end.
    expect(frames.some((frame) => frame.rows.includes('look'))).toBe(true);
    // It starts with nothing pasted in and no row checked.
    const typed = SQL_INPUT.username.length + SQL_INPUT.password.length;
    expect(frames[0].pieces.filter((piece) => piece.tone === 'faint').reduce((sum, piece) => sum + piece.length, 0)).toBe(typed);
    expect(frames[0].rows.every((tone) => tone === 'idle')).toBe(true);
    expect(frames[0].pieces.some((piece) => piece.tone === 'danger')).toBe(false);
  });

  it('xss: the page is read piece by piece, and the cookie ends where the trace says', () => {
    const trace = runXss(XSS_COMMENT, 'none').trace!;
    expect(trace.outcome).toBe('stolen');
    const frames = framesOf('xss') as Extract<WebFrame, { kind: 'xss' }>[];
    const last = lastOf('xss', 'xss');
    expect(last.theft).toBe(trace.steps[trace.steps.length - 1].theft);
    expect(last.theft).toBe(3);
    expect(last.tokens).toHaveLength(tokenizeHtml(trace.html).length);
    // Nothing is left unread, and the red pieces are the script: its two tags and its code.
    expect(count(last.tokens, 'faint')).toBe(0);
    const script = trace.executable[0];
    expect(script.name).toBe('script');
    expect(count(last.tokens, 'danger')).toBe(2 + script.children.length);
    // It starts with the page unread and the cookie at home, and the theft never goes backwards.
    expect(frames[0].tokens.every((tone) => tone === 'faint')).toBe(true);
    expect(frames[0].theft).toBe(0);
    expect(frames.map((frame) => frame.theft)).toEqual([...frames.map((frame) => frame.theft)].sort());
    expect(new Set(frames.map((frame) => frame.theft)).size).toBe(4);
  });

  it('csrf: the money ends where the bank really moved it', () => {
    const trace = runCsrf({ ...CSRF_OPTIONS }).trace!;
    expect(trace.outcome).toBe('robbed');
    const frames = framesOf('csrf') as Extract<WebFrame, { kind: 'csrf' }>[];
    const last = lastOf('csrf', 'csrf');
    expect(last.balances).toEqual(trace.steps[trace.steps.length - 1].balances);
    expect(last.balances).toEqual({
      alice: START_BALANCES.alice - PAYMENT - trace.amount,
      bob: START_BALANCES.bob + PAYMENT,
      mallory: START_BALANCES.mallory + trace.amount,
    });
    // The bank obeyed: the same answer its own check gives for a request with the cookie and no token check.
    expect(sendsCookie(CSRF_OPTIONS.sameSite, CSRF_OPTIONS.method)).toBe(true);
    expect(bankAnswer(SESSION_ID, undefined, CSRF_OPTIONS.token)).toBe(200);
    expect(last.parties.bank).toBe('danger');
    expect(last.packet).toEqual({ at: 'browser', tone: 'danger', cookie: false });
    // It starts with Alice logging in: no cookie yet, all the money hers.
    expect(frames[0].cookie).toBe('none');
    expect(frames[0].balances).toEqual(START_BALANCES);
    expect(frames[0].link).toEqual({ from: 'browser', to: 'bank' });
    // The cookie rides on a request made by the attacker's page.
    expect(frames.some((frame) => frame.cookie === 'sent' && frame.packet.tone === 'danger')).toBe(true);
    // The cookie is only ever shown at the bank, and only when the trace has a request to the bank that carried it.
    const carried = trace.steps.some((step) => step.message?.kind === 'forged' && step.message.cookie && step.message.to === 'bank');
    expect(carried).toBe(true);
    for (const frame of frames) if (frame.cookie === 'sent') expect(frame.packet.at).toBe('bank');
  });

  it('buffer-overflow: the red bytes are the ones written past buf, and the return goes where the trace says', () => {
    const trace = runOverflow(OVERFLOW_INPUT, 'unchecked', false).trace!;
    expect(trace.outcome.kind).toBe('hijacked');
    const frames = framesOf('buffer-overflow') as Extract<WebFrame, { kind: 'overflow' }>[];
    const last = lastOf('buffer-overflow', 'overflow');
    expect(last.target).toBe('vault');
    const end = trace.steps[trace.steps.length - 1];
    const from = trace.layout.start.return!;
    expect(readAddress(end.memory.slice(from, from + 8))).toBe(hex(OPEN_VAULT));
    expect(count(last.cells, 'danger')).toBe(trace.past);
    expect(count(last.cells, 'plain')).toBe(trace.written - trace.past);
    expect(last.cells).toHaveLength(trace.layout.cells.filter((region) => region !== 'caller').length);
    // It starts with the frame untouched, and the function has not returned before the last frame.
    expect(frames[0].cells.some((tone) => tone === 'plain' || tone === 'danger' || tone === 'look')).toBe(false);
    for (const frame of frames.slice(0, -1)) expect(frame.target).toBe('none');
  });
});
