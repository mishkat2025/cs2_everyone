// Trace adapters of the web pack: each trace says the same as the page's own steps (the shared contract), its
// result is the generator's own answer, and the defences are checked by properties that must hold whatever the
// steps say: a bound value stays a literal, an escaped comment builds no element, a forged request without the
// token is refused, and a bounded copy or a canary keeps the return address untouched. There are no published
// vectors for these demonstrations, so the final state of the page default and of every preset is pinned too.

import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import { BANK, CSRF_TOKEN, START_BALANCES, runCsrf, type CsrfOptions, type Method, type SameSite } from './csrf';
import { RETURN_TO, readAddress, runOverflow, type CopyMode } from './overflow';
import { PARAM_QUERY, USERS, runLogin, type QueryMode } from './sqlInjection';
import { csrfTrace, overflowTrace, sqlTrace, xssTrace } from './trace';
import { escapeHtml, runXss, type Defence } from './xss';

const must = <T>(result: { trace?: T; error?: string }): T => {
  expect(result.error).toBeUndefined();
  return result.trace!;
};

// ---------------------------------------------------------------- SQL injection

// SqlInjectionPage.tsx PRESETS, in order. The page opens on the third.
const SQL_PRESETS: [string, string][] = [
  ['alice', 'tulip42'],
  ['alice', 'letmein'],
  ['nobody', "' OR '1'='1"],
  ["admin'--", 'anything'],
  ["o'brien", 'shamrock'],
];
const SQL_DEFAULT = SQL_PRESETS[2];

describe('sql-injection trace', () => {
  it.each([
    ['default, glued', SQL_DEFAULT, 'concat'],
    ['default, parameterised', SQL_DEFAULT, 'param'],
    ['comment trick, glued', SQL_PRESETS[3], 'concat'],
    ['syntax error, glued', SQL_PRESETS[4], 'concat'],
    ['normal login, parameterised', SQL_PRESETS[0], 'param'],
  ] as [string, [string, string], QueryMode][])('keeps the contract: %s', (_, [username, password], mode) => {
    const run = must(runLogin(username, password, mode));
    expectTraceContract(sqlTrace(run), 'sql-injection', run.steps);
  });

  it('pins the final state of every preset, both ways (matches the SQLite answers in web.test.tsx)', () => {
    const got = SQL_PRESETS.map(([u, p]) =>
      (['concat', 'param'] as const).map((mode) => {
        const { outcome, matched } = must(runLogin(u, p, mode));
        return [outcome.kind, matched.map((row) => row.id), outcome.kind === 'in' ? outcome.breach : null];
      }),
    );
    expect(got).toEqual([
      [['in', [2], false], ['in', [2], false]],
      [['refused', [], null], ['refused', [], null]],
      [['in', [1, 2, 3, 4], true], ['refused', [], null]],
      [['in', [1], true], ['refused', [], null]],
      [['error', [], null], ['refused', [], null]],
    ]);
  });

  it('with a parameterised query the injected text stays a literal', () => {
    for (const [username, password] of SQL_PRESETS) {
      const run = must(runLogin(username, password, 'param'));
      // The query text is the fixed one, whatever was typed, and every token of it is the programmer's.
      expect(run.query).toBe(PARAM_QUERY);
      expect(run.tokens.every((token) => token.role === 'code')).toBe(true);
      // The typed text travels beside the query, character for character, quote marks included.
      expect(run.bound).toEqual([username, password]);
      // It can only match a row whose fields are exactly that text.
      const exact = USERS.filter((row) => row.username === username && row.password === password).map((row) => row.id);
      expect(run.matched.map((row) => row.id)).toEqual(exact);
    }
  });

  it('without the defence the same text is read as SQL', () => {
    const run = must(runLogin(...SQL_DEFAULT, 'concat'));
    expect(run.tokens.some((token) => token.role === 'injected')).toBe(true);
    expect(run.query).toBe("SELECT * FROM users WHERE username = 'nobody' AND password = '' OR '1'='1'");
  });

  it("the result is the generator's own answer", () => {
    for (const [username, password] of SQL_PRESETS) {
      for (const mode of ['concat', 'param'] as const) {
        const run = must(runLogin(username, password, mode));
        const trace = sqlTrace(run);
        const last = trace.steps.at(-1)!;
        expect(last.change.phase).toBe('result');
        expect(last.change.final).toBe(true);
        expect(trace.result.stats.rowsKept).toBe(run.matched.length);
        if (run.outcome.kind === 'in') expect(trace.result.summary).toContain(`logged in as ${run.outcome.user.username}`);
        if (run.outcome.kind === 'refused') expect(trace.result.summary).toContain('Wrong username or password');
        if (run.outcome.kind === 'error') expect(trace.result.summary).toContain(run.outcome.message);
      }
    }
  });

  it('too long or multi-line input gives a message and no steps', () => {
    for (const [u, p] of [['x'.repeat(41), ''], ['a\tb', 'x']]) {
      const result = runLogin(u, p, 'concat');
      expect(result.error).toBeTruthy();
      expect(result.trace).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------- Cross-site scripting

// XssPage.tsx PRESETS, in order. The page opens on the third.
const XSS_PRESETS = [
  'Great post, thanks for sharing.',
  'I <b>really</b> liked this',
  'Nice post. <script>send(document.cookie)</script>',
  '<img src="x" onerror="send(document.cookie)">',
  'True when a < b & b > 2',
];
const XSS_DEFAULT = XSS_PRESETS[2];

describe('xss trace', () => {
  it.each([
    ['default, pasted in', XSS_DEFAULT, 'none'],
    ['default, escaped', XSS_DEFAULT, 'escape'],
    ['default, policy', XSS_DEFAULT, 'csp'],
    ['onerror, pasted in', XSS_PRESETS[3], 'none'],
    ['bold, pasted in', XSS_PRESETS[1], 'none'],
  ] as [string, string, Defence][])('keeps the contract: %s', (_, comment, defence) => {
    const run = must(runXss(comment, defence));
    expectTraceContract(xssTrace(run), 'xss', run.steps);
  });

  it('pins the outcome of every preset with each defence', () => {
    const got = XSS_PRESETS.map((comment) => (['none', 'escape', 'csp'] as const).map((defence) => must(runXss(comment, defence)).outcome));
    expect(got).toEqual([
      ['text', 'escaped', 'text'],
      ['markup', 'escaped', 'markup'],
      ['stolen', 'escaped', 'blocked'],
      ['stolen', 'escaped', 'blocked'],
      ['text', 'escaped', 'text'],
    ]);
  });

  it('with output encoding the page holds &lt;script as text and no element is made from the comment', () => {
    for (const comment of XSS_PRESETS) {
      const run = must(runXss(comment, 'escape'));
      // An independent spelling of the escape, character by character.
      const expected = [...comment].map((ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch).join('');
      expect(run.pasted).toBe(expected);
      expect(run.pasted).toBe(escapeHtml(comment));
      expect(run.pasted).not.toMatch(/[<>"']/);
      expect(run.tree.nodes.filter((node) => node.fromComment && node.type === 'element')).toEqual([]);
      expect(run.executable).toEqual([]);
      // What the reader is shown is the comment as typed, as text.
      const shown = run.tree.nodes.filter((node) => node.type === 'text' && node.fromComment).map((node) => node.name);
      expect(shown).toEqual([comment]);
      expect(run.steps.every((step) => step.theft === 0)).toBe(true);
    }
    const script = must(runXss(XSS_DEFAULT, 'escape'));
    expect(script.html).toContain('&lt;script&gt;');
    expect(script.tree.nodes.some((node) => node.type === 'element' && node.name === 'script')).toBe(false);
  });

  it('without the defence the same comment makes a script element and the cookie is stolen', () => {
    const run = must(runXss(XSS_DEFAULT, 'none'));
    expect(run.tree.nodes.some((node) => node.fromComment && node.type === 'element' && node.name === 'script')).toBe(true);
    expect(run.steps.at(-1)!.theft).toBe(3);
  });

  it("the result is the generator's own answer", () => {
    for (const comment of XSS_PRESETS) {
      for (const defence of ['none', 'escape', 'csp'] as const) {
        const run = must(runXss(comment, defence));
        const trace = xssTrace(run);
        const last = trace.steps.at(-1)!.change;
        expect(last.final).toBe(true);
        expect(trace.result.stats.tokensRead).toBe(run.tokens.length);
        expect(trace.result.summary.includes('Mallory now holds')).toBe(run.outcome === 'stolen');
        expect(last.theft === 3).toBe(run.outcome === 'stolen');
        expect(last.blocked).toBe(run.outcome === 'blocked');
      }
    }
  });

  it("each step's 'next' names what the following step does", () => {
    const run = must(runXss(XSS_DEFAULT, 'csp'));
    const steps = xssTrace(run).steps;
    const blocked = steps.findIndex((step) => step.change.phase === 'blocked');
    // The last token is followed by the policy check, and the check by the closing step, which checks nothing.
    expect(steps[blocked - 1].explain.next).toBe('Next, the browser checks the policy.');
    expect(steps[blocked].explain.next).toBe('Next, the browser finishes the page.');
    expect(steps.at(-1)!.explain.next).toBeUndefined();
  });

  it('empty, too long or multi-line comments give a message and no steps', () => {
    for (const bad of ['', '   ', 'x'.repeat(91), 'a\nb']) {
      const result = runXss(bad, 'none');
      expect(result.error).toBeTruthy();
      expect(result.trace).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------- Cross-site request forgery

// CsrfPage.tsx PRESETS, in order; the page opens on the first, with £500.
const CSRF_PRESETS: [boolean, SameSite, Method][] = [
  [false, 'none', 'form'],
  [true, 'none', 'form'],
  [false, 'lax', 'form'],
  [false, 'lax', 'link'],
  [false, 'strict', 'link'],
  [false, 'none', 'image'],
];
const csrfOptions = ([token, sameSite, method]: [boolean, SameSite, Method], amount = '500'): CsrfOptions => ({ token, sameSite, method, amount });

describe('csrf trace', () => {
  it.each([
    ['default, no defence', csrfOptions(CSRF_PRESETS[0])],
    ['token on', csrfOptions(CSRF_PRESETS[1])],
    ['SameSite=Strict, link', csrfOptions(CSRF_PRESETS[4])],
    ['hidden image, £1000', csrfOptions(CSRF_PRESETS[5], '1000')],
  ])('keeps the contract: %s', (_, options) => {
    const run = must(runCsrf(options));
    expectTraceContract(csrfTrace(run), 'csrf', run.steps);
  });

  it('pins the final state of every preset', () => {
    const got = CSRF_PRESETS.map((preset) => {
      const run = must(runCsrf(csrfOptions(preset)));
      return [run.outcome, run.cookieOnForged, run.steps.at(-1)!.balances];
    });
    const robbed = { alice: 1450, bob: 50, mallory: 500 };
    const safe = { alice: 1950, bob: 50, mallory: 0 };
    expect(got).toEqual([
      ['robbed', true, robbed],
      ['bad-token', true, safe],
      ['no-cookie', false, safe],
      ['robbed', true, robbed],
      ['no-cookie', false, safe],
      ['robbed', true, robbed],
    ]);
  });

  it('with the CSRF token the forged request is refused, cookie and all', () => {
    for (const sameSite of ['none', 'lax', 'strict'] as const) {
      for (const method of ['form', 'image', 'link'] as const) {
        const run = must(runCsrf({ token: true, sameSite, method, amount: '750' }));
        const forged = run.steps.find((step) => step.message?.kind === 'forged')!.message!;
        // The forged request never carries the token: evil.example cannot read the bank's page.
        expect(JSON.stringify(forged)).not.toContain(CSRF_TOKEN);
        expect(forged.headers.find((h) => h.name === 'Host')!.value).toBe(BANK);
        expect(run.outcome).not.toBe('robbed');
        const last = run.steps.at(-1)!;
        expect(last.message!.kind).toBe('refused');
        expect(last.balances.mallory).toBe(0);
        expect(last.message!.start).toBe(run.cookieOnForged ? 'HTTP/1.1 403 Forbidden' : 'HTTP/1.1 401 Unauthorized');
      }
    }
  });

  it('without the token and with a cookie that always goes, the money moves', () => {
    const run = must(runCsrf({ token: false, sameSite: 'none', method: 'form', amount: '750' }));
    expect(run.outcome).toBe('robbed');
    expect(run.steps.at(-1)!.balances).toEqual({ alice: START_BALANCES.alice - 50 - 750, bob: 50, mallory: 750 });
  });

  it("the result is the generator's own answer", () => {
    for (const preset of CSRF_PRESETS) {
      const run = must(runCsrf(csrfOptions(preset)));
      const trace = csrfTrace(run);
      const last = trace.steps.at(-1)!.change;
      expect(last.final).toBe(true);
      expect(trace.result.stats.malloryPounds).toBe(last.balances.mallory);
      expect(trace.result.summary).toContain(`£${last.balances.alice.toLocaleString('en-GB')}`);
      expect(trace.result.summary).toContain({ robbed: 'moved £500', 'no-cookie': '401', 'bad-token': '403' }[run.outcome]);
    }
  });

  it('an empty, fractional or out-of-range amount gives a message and no steps', () => {
    for (const amount of ['', ' ', '0', '1001', '2.5', 'abc', '-3']) {
      const result = runCsrf(csrfOptions(CSRF_PRESETS[0], amount));
      expect(result.error).toBeTruthy();
      expect(result.trace).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------- Buffer overflow

// OverflowPage.tsx PRESETS, in order. The page opens on the last, unchecked, canary off.
const OVERFLOW_PRESETS = ['tulip42', 'hello', 'password', 'tulip42xyz', 'A'.repeat(28), 'AAAAAAAABBBBBBBBRA@'];
const OVERFLOW_DEFAULT = OVERFLOW_PRESETS[5];

const returnBytes = (run: NonNullable<ReturnType<typeof runOverflow>['trace']>, memory: number[]) => {
  const from = run.layout.start.return!;
  return memory.slice(from, from + 8);
};

describe('buffer-overflow trace', () => {
  it.each([
    ['default, unchecked', OVERFLOW_DEFAULT, 'unchecked', false],
    ['default, bounded', OVERFLOW_DEFAULT, 'bounded', false],
    ['default, canary', OVERFLOW_DEFAULT, 'unchecked', true],
    ['long input, unchecked', OVERFLOW_PRESETS[4], 'unchecked', false],
    ['empty input', '', 'unchecked', false],
  ] as [string, string, CopyMode, boolean][])('keeps the contract: %s', (_, input, mode, canary) => {
    const run = must(runOverflow(input, mode, canary));
    expectTraceContract(overflowTrace(run), 'buffer-overflow', run.steps);
  });

  it('pins the outcome of every preset with each defence', () => {
    const got = OVERFLOW_PRESETS.map((input) =>
      ([['unchecked', false], ['bounded', false], ['unchecked', true]] as const).map(([mode, canary]) => {
        const run = must(runOverflow(input, mode, canary));
        return [run.outcome.kind, run.output];
      }),
    );
    expect(got).toEqual([
      [['accepted', 'Vault open.'], ['accepted', 'Vault open.'], ['accepted', 'Vault open.']],
      [['refused', 'Wrong password.'], ['refused', 'Wrong password.'], ['refused', 'Wrong password.']],
      [['refused', 'Wrong password.'], ['refused', 'Wrong password.'], ['refused', 'Wrong password.']],
      [['refused', 'Wrong password.'], ['accepted', 'Vault open.'], ['detected', '*** stack smashing detected ***: terminated']],
      [['crashed', 'Segmentation fault'], ['refused', 'Wrong password.'], ['detected', '*** stack smashing detected ***: terminated']],
      [['hijacked', 'Vault open.'], ['refused', 'Wrong password.'], ['detected', '*** stack smashing detected ***: terminated']],
    ]);
  });

  it('with the bounds check or the canary the overflow is stopped and the return address is unchanged', () => {
    for (const input of OVERFLOW_PRESETS) {
      // Bounds check: nothing is written past buf, at any step.
      const bounded = must(runOverflow(input, 'bounded', false));
      expect(bounded.past).toBe(0);
      for (const step of bounded.steps) {
        expect(step.written.every((was, i) => !was || bounded.layout.cells[i] === 'buffer')).toBe(true);
        expect(readAddress(returnBytes(bounded, step.memory))).toBe(`0x${RETURN_TO.toString(16)}`);
      }
      expect(['accepted', 'refused']).toContain(bounded.outcome.kind);

      // Canary: an overflow that reaches the return address is caught before the return happens.
      const guarded = must(runOverflow(input, 'unchecked', true));
      expect(['accepted', 'refused', 'detected']).toContain(guarded.outcome.kind);
      expect(guarded.steps.some((step) => step.phase === 'return' && readAddress(returnBytes(guarded, step.memory)) !== `0x${RETURN_TO.toString(16)}`)).toBe(false);
      if (guarded.outcome.kind === 'detected') expect(guarded.steps.at(-1)!.phase).toBe('canary');
    }
  });

  it('without a defence the aimed input changes the return address to open_vault', () => {
    const run = must(runOverflow(OVERFLOW_DEFAULT, 'unchecked', false));
    expect(readAddress(returnBytes(run, run.steps.at(-1)!.memory))).toBe('0x404152');
    // An independent check: 'R', 'A', '@' are 0x52, 0x41, 0x40, the address lowest byte first.
    expect([...'RA@'].map((ch) => ch.charCodeAt(0))).toEqual([0x52, 0x41, 0x40]);
  });

  it("the result is the generator's own answer", () => {
    for (const input of OVERFLOW_PRESETS) {
      for (const [mode, canary] of [['unchecked', false], ['bounded', false], ['unchecked', true]] as const) {
        const run = must(runOverflow(input, mode, canary));
        const trace = overflowTrace(run);
        expect(trace.steps.at(-1)!.change.final).toBe(true);
        expect(trace.result.stats).toEqual({ bytesWritten: run.written, pastBuf: run.past });
        if (run.outcome.kind !== 'hijacked') expect(trace.result.summary).toContain(run.output);
        if (run.outcome.kind === 'hijacked') expect(trace.result.summary).toContain('open_vault');
      }
    }
  });

  it('too long or non-keyboard input gives a message and no steps', () => {
    for (const bad of ['x'.repeat(33), 'caf\u00e9', 'a\tb']) {
      const result = runOverflow(bad, 'unchecked', false);
      expect(result.error).toBeTruthy();
      expect(result.trace).toBeUndefined();
    }
  });
});

// ---------------------------------------------------------------- The pages

describe('the pages show the steps as text', () => {
  it('each page renders its step list inside the step-by-step region, and no markup from the input', async () => {
    const { renderToString } = await import('react-dom/server');
    const { topics } = await import('./index');
    const names: Record<string, string> = {
      'sql-injection': 'SQL injection',
      xss: 'Cross-site scripting',
      csrf: 'Cross-site request forgery',
      'buffer-overflow': 'Buffer overflow',
    };
    for (const topic of topics) {
      const html = renderToString(topic.render());
      expect(html).toContain(`role="region" aria-label="${names[topic.id]}, step by step"`);
      expect(html).toMatch(/All (<!-- -->)?\d+(<!-- -->)? steps as text/);
      expect(html).toContain('Simplified for learning.');
      // The XSS payload only ever appears escaped: no script element is put into the page.
      expect(html).not.toMatch(/<script/i);
    }
  });
});
