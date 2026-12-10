// Tests for the web and memory safety pages. The logic is checked against
// answers worked out independently (SQLite for the queries, the HTML and
// cookie standards for the rest), and every page is drawn once.

import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CookieJar, Inspector, Ledger, SequenceDiagram } from './CsrfPage';
import { topics } from './index';
import { CodeMap, Memory } from './OverflowPage';
import { TreeDiagram } from './shared';
import { QueryString, Slots, Tokens, UsersTable, toDiagram as sqlDiagram } from './SqlInjectionPage';
import { PageSource, SessionBoard, toDiagram as xssDiagram } from './XssPage';
import { USERS, runLogin } from './sqlInjection';
import { MAX_COMMENT, decodeEntities, escapeHtml, runXss, tokenizeHtml, visibleText, type HtmlToken } from './xss';
import { bankAnswer, runCsrf, sendsCookie, setCookie, type Method, type SameSite } from './csrf';
import { frameLayout, readAddress, runOverflow, type CopyMode } from './overflow';

/**
 * [username, password, rows the glued query returns, or 'error'].
 * The answers come from running the same query in SQLite 3.50 through Python.
 * With a parameterised query SQLite returns no rows for every line except the first.
 */
const SQLITE: [string, string, number[] | 'error'][] = [
  ['alice', 'tulip42', [2]],
  ['alice', 'guess', []],
  ['nobody', "' OR '1'='1", [1, 2, 3, 4]],
  ["admin'--", 'anything', [1]],
  ["o'brien", 'x', 'error'],
  ["' OR '1'='1", 'x', []],
  ["' OR 1=1 --", 'x', [1, 2, 3, 4]],
  ["' OR 1 --", '', [1, 2, 3, 4]],
  ['', "' OR id = '2", [2]],
  ['', "' OR id = 3 --", [3]],
  ["bob' AND NOT role = 'admin' --", '', [3]],
  ["x' OR (role = 'member' AND id != 2) --", '', [3, 4]],
  ["' OR 1 = '1' --", '', []],
  ["' OR username = 5 --", '', []],
  ["' OR id = '02' --", '', [2]],
  ["' OR TRUE --", '', [1, 2, 3, 4]],
  ["' OR FALSE --", '', []],
  ["o''brien", 'x', []],
  ["' OR role <> 'admin' --", '', [2, 3, 4]],
  ["' OR id = '2x' --", '', []],
  ['', "' OR '' = '", [1, 2, 3, 4]],
  ['ALICE', 'tulip42', []],
  ["' or 0 or id=4 --", '', [4]],
  ["' OR 'a'='a' AND username='bob", 'hunter2', [3]],
  ["' OR NOT id = 1 AND NOT id = 2 --", '', [3, 4]],
];

describe('SQL injection', () => {
  it('returns the rows SQLite returns when the input is glued into the query', () => {
    for (const [username, password, expected] of SQLITE) {
      const { trace } = runLogin(username, password, 'concat');
      const got = trace!.outcome.kind === 'error' ? 'error' : trace!.matched.map((row) => row.id);
      expect(got, `${username} / ${password}`).toEqual(expected);
    }
  });

  it('matches nothing but the real login when the query is parameterised', () => {
    for (const [username, password] of SQLITE) {
      const { trace } = runLogin(username, password, 'param');
      const real = USERS.filter((row) => row.username === username && row.password === password).map((row) => row.id);
      expect(trace!.matched.map((row) => row.id), `${username} / ${password}`).toEqual(real);
      expect(trace!.query).toBe('SELECT * FROM users WHERE username = ? AND password = ?');
      expect(trace!.tokens.every((token) => token.role === 'code')).toBe(true);
    }
  });

  it('builds the query string character for character', () => {
    const { trace } = runLogin("admin'--", 'x', 'concat');
    expect(trace!.query).toBe("SELECT * FROM users WHERE username = 'admin'--' AND password = 'x'");
    expect(trace!.origins.filter((origin) => origin === 'username')).toHaveLength(8);
    expect(trace!.origins.filter((origin) => origin === 'password')).toHaveLength(1);
    // The comment swallows the rest of the programmer's query.
    expect(trace!.tokens.at(-1)).toMatchObject({ kind: 'comment', text: "--' AND password = 'x'", role: 'injected' });
  });

  it('tells data from injected code', () => {
    const fair = runLogin('alice', 'tulip42', 'concat').trace!;
    expect(fair.tokens.filter((token) => token.role === 'injected')).toEqual([]);
    expect(fair.tokens.filter((token) => token.role === 'data').map((token) => token.value)).toEqual(['alice', 'tulip42']);
    expect(fair.outcome).toMatchObject({ kind: 'in', breach: false });

    const attack = runLogin('nobody', "' OR '1'='1", 'concat').trace!;
    expect(attack.tokens.filter((token) => token.role === 'injected').map((token) => token.text)).toEqual(["''", 'OR', "'1'", '=', "'1'"]);
    expect(attack.outcome).toMatchObject({ kind: 'in', breach: true, rows: 4 });
    expect((attack.outcome as { user: { username: string } }).user.username).toBe('admin');
  });

  it('gives every step a note and a sensible number of steps', () => {
    for (const mode of ['concat', 'param'] as const) {
      for (const [username, password] of SQLITE) {
        const { trace } = runLogin(username, password, mode);
        expect(trace!.steps.length).toBeGreaterThan(2);
        expect(trace!.steps.length).toBeLessThan(120);
        expect(trace!.steps.at(-1)!.final).toBe(true);
        for (const step of trace!.steps) expect(step.note.length).toBeGreaterThan(20);
      }
    }
    expect(runLogin('alice', 'tulip42', 'concat').trace!.steps).toHaveLength(3 + 4 * 3 + 1);
  });

  it('walks the pseudocode in order and writes slot values as text', () => {
    const lines = (mode: 'concat' | 'param') => [...new Set(runLogin('alice', 'guess', mode).trace!.steps.map((step) => step.line))];
    expect(lines('concat')).toEqual([0, 1, 2, 4]);
    expect(lines('param')).toEqual([0, 1, 2, 3, 5]);
    const param = runLogin('nobody', "' OR '1'='1", 'param').trace!;
    expect(param.steps[0]).toMatchObject({ phase: 'build', filled: 0, parsed: false });
    expect(param.steps.find((step) => step.phase === 'compare' && step.focus !== undefined && /slot 2/.test(step.note))!.note).toContain(
      `the text in slot 2, "' OR '1'='1"`,
    );
    expect(runLogin('alice', 'tulip42', 'concat').trace!.steps[3].note).toBe(
      "Row 1 (admin): is username, which is 'admin' in this row, the same as 'alice'? No, so this part is false.",
    );
  });

  it('turns bad input into a message instead of throwing', () => {
    expect(runLogin('a'.repeat(41), '', 'concat').error).toMatch(/40 characters/);
    expect(runLogin('a\nb', '', 'param').error).toMatch(/single line/);
    expect(runLogin('', '', 'concat').trace!.outcome.kind).toBe('refused');
    expect(runLogin("' UNION SELECT 1 --", '', 'concat').trace!.outcome).toMatchObject({ kind: 'error' });
    expect(runLogin("'; DROP TABLE users --", '', 'concat').trace!.outcome).toMatchObject({ kind: 'error' });
    // Odd characters are harmless inside the quotes, and a syntax error outside them.
    expect(runLogin('"#$%^&*', '~', 'concat').trace!.outcome.kind).toBe('refused');
    expect(runLogin("' @ ", '~', 'concat').trace!.outcome.kind).toBe('error');
  });
});

/**
 * [comment, the tokens a browser reads out of it]. The answers come from
 * Python's html.parser, an independent tokenizer, fed the same page.
 */
const HTML_TOKENS: [string, unknown[]][] = [
  ["Great post, thanks.", [["text", "Great post, thanks."]]],
  ["I <b>love</b> this", [["text", "I "], ["open", "b", []], ["text", "love"], ["close", "b"], ["text", " this"]]],
  ["Nice! <script>send(document.cookie)</script>", [["text", "Nice! "], ["open", "script", []], ["text", "send(document.cookie)"], ["close", "script"]]],
  ["<img src=x onerror=\"steal(document.cookie)\">", [["open", "img", [["src", "x"], ["onerror", "steal(document.cookie)"]]]]],
  ["if a < b then 3 > 2 & so on", [["text", "if a < b then 3 > 2 & so on"]]],
  ["<a href='javascript:go()'>click</a>", [["open", "a", [["href", "javascript:go()"]]], ["text", "click"], ["close", "a"]]],
  ["Tom &amp; Jerry &lt;3 &#39;quoted&#39; &quot;x&quot;", [["text", "Tom & Jerry <3 'quoted' \"x\""]]],
  ["<!-- hidden --> shown", [["comment", " hidden "], ["text", " shown"]]],
  ["<script>if (a<b) { x = \"</p>\" }</script>after", [["open", "script", []], ["text", "if (a<b) { x = \"</p>\" }"], ["close", "script"], ["text", "after"]]],
  ["</p></article><h1>Mine</h1>", [["close", "p"], ["close", "article"], ["open", "h1", []], ["text", "Mine"], ["close", "h1"]]],
  ["<IMG SRC=x OnError=go()>", [["open", "img", [["src", "x"], ["onerror", "go()"]]]]],
  ["<i>one<br>two</i>", [["open", "i", []], ["text", "one"], ["open", "br", []], ["text", "two"], ["close", "i"]]],
  ["<input value=a disabled>", [["open", "input", [["value", "a"], ["disabled", ""]]]]],
  ["a</b>c", [["text", "a"], ["close", "b"], ["text", "c"]]],
  ["<p title=\"x>y\">z</p>", [["open", "p", [["title", "x>y"]]], ["text", "z"], ["close", "p"]]],
  ["<div/>x", [["open", "div", []], ["text", "x"]]],
  ["5 <3 and <= ok", [["text", "5 <3 and <= ok"]]],
  ["&lt;script&gt;send(document.cookie)&lt;/script&gt;", [["text", "<script>send(document.cookie)</script>"]]],
];

/** A token in the form the table above uses. */
const plain = (token: HtmlToken) =>
  token.kind === 'open'
    ? ['open', token.name, token.attributes!.map((attribute) => [attribute.name, attribute.value])]
    : token.kind === 'close'
      ? ['close', token.name]
      : [token.kind, token.text];

describe('cross-site scripting', () => {
  it('splits a page into the same tokens as an independent HTML parser', () => {
    for (const [comment, expected] of HTML_TOKENS) {
      const tokens = tokenizeHtml(`<article><b>mallory</b><p>${comment}</p></article>`);
      expect(tokens.slice(5, -2).map(plain), comment).toEqual(expected);
      // The tokens cover the page from end to end with no gaps.
      expect(tokens[0].start).toBe(0);
      tokens.forEach((token, i) => expect(token.start).toBe(i === 0 ? 0 : tokens[i - 1].end));
    }
  });

  it('follows the HTML standard on the odd cases', () => {
    // A repeated attribute is dropped, and a tag the page ends inside is thrown away.
    expect(plain(tokenizeHtml("<b class='a' class='b'>")[0])).toEqual(['open', 'b', [['class', 'a']]]);
    expect(tokenizeHtml('hello <b cla').map((token) => token.kind)).toEqual(['text', 'dropped']);
    expect(tokenizeHtml('<script>a</b><b>').map((token) => token.kind)).toEqual(['open', 'text']);
  });

  it('escapes the five special characters and nothing else', () => {
    // Python: html.escape(text, quote=True), which writes the quote mark as &#x27; instead of &#39;.
    expect(escapeHtml(`Tom's "quote" & <tag>`)).toBe('Tom&#39;s &quot;quote&quot; &amp; &lt;tag&gt;');
    expect(escapeHtml('plain text 123')).toBe('plain text 123');
    expect(escapeHtml('&lt;')).toBe('&amp;lt;');
    for (const [comment] of HTML_TOKENS) expect(decodeEntities(escapeHtml(comment))).toBe(comment);
  });

  it('builds a script element from an unescaped comment and steals the session', () => {
    const { trace } = runXss('Nice! <script>send(document.cookie)</script>', 'none');
    const names = trace!.tree.nodes.map((node) => `${node.type}:${node.name}`);
    expect(names).toEqual([
      'element:body', 'element:article', 'element:b', 'text:mallory', 'element:p', 'text:Nice! ', 'element:script', 'text:send(document.cookie)',
    ]);
    expect(trace!.executable.map((node) => [node.name, node.trigger, node.fromComment])).toEqual([['script', 'script', true]]);
    expect(trace!.outcome).toBe('stolen');
    expect(trace!.steps.at(-1)).toMatchObject({ theft: 3, final: true });
    expect(visibleText(trace!.tree)).toBe('Nice! ');
    expect(trace!.steps).toHaveLength(2 + trace!.tokens.length + 4);
  });

  it('spots code in event handlers and javascript: links too', () => {
    expect(runXss('<img src=x onerror="steal()">', 'none').trace!.executable[0]).toMatchObject({ name: 'img', trigger: 'handler', handler: 'onerror' });
    expect(runXss("<a href='JaVaScRiPt:go()'>x</a>", 'none').trace!.executable[0]).toMatchObject({ name: 'a', trigger: 'link' });
    expect(runXss('I <b>love</b> this', 'none').trace!.outcome).toBe('markup');
    expect(runXss('if a < b then 3 > 2', 'none').trace!.outcome).toBe('text');
  });

  it('turns every comment into one harmless text node once it is escaped', () => {
    for (const [comment] of HTML_TOKENS) {
      const { trace } = runXss(comment, 'escape');
      const mine = trace!.tree.nodes.filter((node) => node.fromComment);
      expect(mine.map((node) => [node.type, node.name]), comment).toEqual([['text', comment]]);
      expect(trace!.executable).toEqual([]);
      expect(trace!.outcome).toBe('escaped');
      expect(trace!.steps.every((step) => step.theft === 0)).toBe(true);
      expect(visibleText(trace!.tree)).toBe(comment);
    }
  });

  it('lets a content security policy refuse the script without fixing the page', () => {
    const { trace } = runXss('Nice! <script>send(document.cookie)</script>', 'csp');
    expect(trace!.executable).toHaveLength(1);
    expect(trace!.outcome).toBe('blocked');
    expect(trace!.steps.every((step) => step.theft === 0)).toBe(true);
    expect(trace!.steps.at(-1)).toMatchObject({ blocked: true, final: true });
    expect(runXss('<script src="https://evil.example/x.js"></script>', 'csp').trace!.outcome).toBe('blocked');
    // script-src 'self' allows files from the site itself.
    expect(runXss('<script src="/uploads/x.js"></script>', 'csp').trace!.outcome).toBe('markup');
  });

  /** The tree written out as nested text, for example "body(article(b("mallory")p))". */
  const outline = (trace: NonNullable<ReturnType<typeof runXss>['trace']>) => {
    const write = (id: number): string => {
      const node = trace.tree.nodes[id];
      if (node.type !== 'element') return JSON.stringify(node.name);
      return node.children.length ? `${node.name}(${node.children.map(write).join(' ')})` : node.name;
    };
    return write(0);
  };

  it('follows the paragraph rules of the HTML standard', () => {
    // A heading cannot sit in a paragraph: <h1> closes the page's <p>, and the page's own </p>
    // then finds nothing open, so the browser makes an empty <p> (HTML standard, "in body" insertion mode).
    const heading = runXss('<h1>Hacked</h1>', 'none').trace!;
    expect(outline(heading)).toBe('body(article(b("mallory") p h1("Hacked") p))');
    expect(heading.steps.some((step) => /first closes the open <p>, one of the page's own elements/.test(step.note))).toBe(true);
    expect(heading.steps.some((step) => /add an empty <p>/.test(step.note))).toBe(true);
    // </div> closes the <p> inside it, and text after it lands in the article.
    expect(outline(runXss('<div>a<p>b</div>c', 'none').trace!)).toBe('body(article(b("mallory") p div("a" p("b")) "c" p))');
    // Inline tags such as <b> stay inside the paragraph.
    expect(outline(runXss('I <b>love</b> this', 'none').trace!)).toBe('body(article(b("mallory") p("I " b("love") " this")))');
  });

  it('knows when injected code can never run', () => {
    // A script the page ends inside is never run: the standard marks it "already started" at the end of the file.
    const unclosed = runXss('<script>steal(document.cookie)', 'none').trace!;
    expect(unclosed.executable).toEqual([]);
    expect(unclosed.tree.nodes.find((node) => node.name === 'script')!.inert).toBe('unclosed');
    expect(unclosed.outcome).toBe('markup');
    expect(unclosed.steps.at(-1)!.note).toMatch(/never runs/);
    // An empty script has nothing to run, and an image with no src never fires onerror.
    expect(runXss('<script></script>', 'none').trace!.outcome).toBe('markup');
    expect(runXss('<img onerror="steal(document.cookie)">', 'none').trace!.outcome).toBe('markup');
    expect(runXss('<img src="" onerror="steal(document.cookie)">', 'none').trace!.outcome).toBe('stolen');
    // A script file on the forum itself does not exist here, with or without the policy, so other code comes first.
    expect(runXss('<script src="/x.js"></script>', 'none').trace!.outcome).toBe('markup');
    expect(runXss('<script src="/x.js"></script><img src=x onerror=go()>', 'none').trace!.outcome).toBe('stolen');
    expect(runXss('<script src="https://evil.example/x.js"></script>', 'none').trace!.outcome).toBe('stolen');
  });

  it('only says the code reads the cookie when it does', () => {
    const reads = runXss('<script>send(document.cookie)</script>', 'none').trace!;
    expect(reads.steps.find((step) => step.theft === 1)!.note).toMatch(/^Code on a page/);
    const alert = runXss('<script>alert(1)</script>', 'none').trace!;
    expect(alert.steps.find((step) => step.theft === 1)!.note).toMatch(/only says "alert\(1\)"/);
  });

  it('turns bad input into a message instead of throwing', () => {
    expect(runXss('   ', 'none').error).toMatch(/Type a comment/);
    expect(runXss('x'.repeat(MAX_COMMENT + 1), 'none').error).toMatch(/characters or fewer/);
    expect(runXss('<i>'.repeat(25), 'none').error).toMatch(/too many to draw/);
    for (const odd of ['<', '<<<>>>', '</', '<!--', '<a b=', '<a b="', '<script>', '&#0;&#x110000;&bogus;', '<=x>']) {
      for (const defence of ['none', 'escape', 'csp'] as const) {
        const { trace, error } = runXss(odd, defence);
        expect(error).toBeUndefined();
        expect(trace!.steps.at(-1)!.final).toBe(true);
        for (const step of trace!.steps) expect(step.note.length).toBeGreaterThan(20);
      }
    }
  });
});

describe('cross-site request forgery', () => {
  // When a cross-site request carries a SameSite cookie (RFC 6265bis, section 5.6.7.1):
  // None always, Lax only on a top-level GET navigation, Strict never.
  const RULES: [SameSite, Method, boolean][] = [
    ['none', 'form', true],
    ['none', 'image', true],
    ['none', 'link', true],
    ['lax', 'form', false],
    ['lax', 'image', false],
    ['lax', 'link', true],
    ['strict', 'form', false],
    ['strict', 'image', false],
    ['strict', 'link', false],
  ];

  it('follows the SameSite rules of the cookie standard', () => {
    for (const [sameSite, method, sent] of RULES) {
      expect(sendsCookie(sameSite, method), `${sameSite} ${method}`).toBe(sent);
      // A request from the bank's own page is same-site and always carries the cookie.
      expect(sendsCookie(sameSite, 'own')).toBe(true);
    }
    expect(setCookie('lax')).toBe('session=7c41ab90; Secure; HttpOnly; SameSite=Lax');
  });

  it('robs Alice only when the cookie arrives and no token is checked', () => {
    for (const [sameSite, method, sent] of RULES) {
      for (const token of [false, true]) {
        const trace = runCsrf({ token, sameSite, method, amount: '500' }).trace!;
        const label = `${sameSite} ${method} token=${token}`;
        expect(trace.cookieOnForged, label).toBe(sent);
        expect(trace.outcome, label).toBe(!sent ? 'no-cookie' : token ? 'bad-token' : 'robbed');
        const last = trace.steps.at(-1)!;
        expect(last.final, label).toBe(true);
        expect(last.message?.start, label).toBe(
          { robbed: 'HTTP/1.1 200 OK', 'no-cookie': 'HTTP/1.1 401 Unauthorized', 'bad-token': 'HTTP/1.1 403 Forbidden' }[trace.outcome],
        );
        // Alice's own payment of 50 always goes through; the forged 500 only when she is robbed.
        expect(last.balances, label).toEqual(
          trace.outcome === 'robbed' ? { alice: 1450, bob: 50, mallory: 500 } : { alice: 1950, bob: 50, mallory: 0 },
        );
        expect(trace.steps.length, label).toBeGreaterThanOrEqual(10);
        expect(trace.steps.length, label).toBeLessThanOrEqual(14);
        for (const step of trace.steps) expect(step.note.length, label).toBeGreaterThan(30);
      }
    }
  });

  it('draws each request with the headers a browser sends', () => {
    const form = runCsrf({ token: false, sameSite: 'none', method: 'form', amount: '500' }).trace!;
    const forged = form.steps.find((step) => step.message?.kind === 'forged')!.message!;
    expect(forged.start).toBe('POST /transfer HTTP/1.1');
    expect(forged.headers).toEqual([
      { name: 'Host', value: 'bank.example' },
      { name: 'Origin', value: 'https://evil.example', mark: 'origin' },
      { name: 'Cookie', value: 'session=7c41ab90', mark: 'cookie' },
    ]);
    expect(forged.body).toEqual(['to=mallory&amount=500']);

    // A GET sends no Origin header, and a cookie that stays home leaves no Cookie header.
    const link = runCsrf({ token: false, sameSite: 'strict', method: 'link', amount: '75' }).trace!;
    const get = link.steps.find((step) => step.message?.kind === 'forged')!.message!;
    expect(get.start).toBe('GET /transfer?to=mallory&amount=75 HTTP/1.1');
    expect(get.headers.map((header) => header.name)).toEqual(['Host', 'Cookie']);
    expect(get.headers[1].mark).toBe('missing');

    // The token is in the bank's own form and in Alice's own payment, never in anything evil.example makes.
    const guarded = runCsrf({ token: true, sameSite: 'none', method: 'form', amount: '500' }).trace!;
    const text = (step: (typeof guarded.steps)[number]) => JSON.stringify(step.message ?? {});
    expect(guarded.steps.filter((step) => text(step).includes('b81f4e2a') && step.message!.kind === 'own')).toHaveLength(2);
    expect(guarded.steps.some((step) => ['trap', 'forged'].includes(step.message?.kind ?? '') && text(step).includes('b81f4e2a'))).toBe(false);
  });

  it('says what Alice could see after a successful forgery', () => {
    const last = (method: Method) => runCsrf({ token: false, sameSite: 'none', method, amount: '500' }).trace!.steps.at(-1)!.note;
    // A form submission and a link both open the bank's answer in Alice's tab. Only the image stays hidden.
    expect(last('image')).toMatch(/never saw a bank page/);
    expect(last('form')).not.toMatch(/never saw a bank page/);
    expect(last('link')).not.toMatch(/never saw a bank page/);
    expect(last('link')).toMatch(/bank's answer/);
  });

  it('answers the way the bank code does', () => {
    expect(bankAnswer('7c41ab90', undefined, false)).toBe(200);
    expect(bankAnswer('7c41ab90', undefined, true)).toBe(403);
    expect(bankAnswer('7c41ab90', 'b81f4e2b', true)).toBe(403);
    expect(bankAnswer('7c41ab90', 'b81f4e2a', true)).toBe(200);
    expect(bankAnswer(undefined, 'b81f4e2a', true)).toBe(401);
    expect(bankAnswer('deadbeef', undefined, false)).toBe(401);
  });

  it('turns a bad amount into a message instead of throwing', () => {
    for (const amount of ['', '0', '1001', '2.5', '-3', 'lots', '1e3']) {
      expect(runCsrf({ token: false, sameSite: 'none', method: 'form', amount }).error, amount).toMatch(/whole number/);
    }
    expect(runCsrf({ token: false, sameSite: 'none', method: 'form', amount: ' 1000 ' }).trace!.amount).toBe(1000);
  });
});

/**
 * [input, copy, canary, outcome, frame pointer after, return address after].
 * The frame bytes were rebuilt independently in C (strcpy or snprintf into a
 * byte array holding the same frame, read back with memcpy on x86-64), and the
 * canary case was confirmed by building the vulnerable C with
 * -fstack-protector-all, which stopped with "stack smashing detected".
 */
const FRAMES: [string, CopyMode, boolean, string, string, string][] = [
  ['tulip42', 'unchecked', false, 'accepted', '0x8010', '0x40118a'],
  ['hello', 'unchecked', false, 'refused', '0x8010', '0x40118a'],
  ['password', 'unchecked', false, 'refused', '0x8000', '0x40118a'],
  ['password', 'unchecked', true, 'refused', '0x8010', '0x40118a'],
  ['AAAAAAAABBBBBBB', 'unchecked', false, 'refused', '0x42424242424242', '0x40118a'],
  ['AAAAAAAABBBBBBBB', 'unchecked', false, 'crashed', '0x4242424242424242', '0x401100'],
  ['AAAAAAAABBBBBBBBC', 'unchecked', false, 'crashed', '0x4242424242424242', '0x400043'],
  ['AAAAAAAABBBBBBBBRA@', 'unchecked', false, 'hijacked', '0x4242424242424242', '0x404152'],
  // With the canary in the way, the same bytes land one slot lower: RA@ ends up in the saved frame pointer.
  ['AAAAAAAABBBBBBBBRA@', 'unchecked', true, 'detected', '0x404152', '0x40118a'],
  ['AAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'unchecked', false, 'crashed', '0x4141414141414141', '0x4141414141414141'],
  ['AAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'unchecked', true, 'detected', '0x4141414141414141', '0x41414141'],
  ['tulip42xyz', 'bounded', false, 'accepted', '0x8010', '0x40118a'],
  ['AAAAAAAABBBBBBBBRA@', 'bounded', false, 'refused', '0x8010', '0x40118a'],
  ['x'.repeat(32), 'bounded', true, 'refused', '0x8010', '0x40118a'],
  ['', 'bounded', false, 'refused', '0x8010', '0x40118a'],
];

describe('buffer overflow', () => {
  it('leaves the frame exactly as the independent C model does', () => {
    for (const [input, mode, canary, kind, frame, ret] of FRAMES) {
      const trace = runOverflow(input, mode, canary).trace!;
      const label = `${input} ${mode} canary=${canary}`;
      const memory = trace.steps.at(-1)!.memory;
      const slot = (region: 'frame' | 'return') => memory.slice(trace.layout.start[region]!, trace.layout.start[region]! + 8);
      expect(trace.outcome.kind, label).toBe(kind);
      expect(readAddress(slot('frame')), label).toBe(frame);
      expect(readAddress(slot('return')), label).toBe(ret);
    }
  });

  it('lays the frame out with the canary between buf and the saved frame pointer', () => {
    expect(frameLayout(false).start).toEqual({ buffer: 0, frame: 8, return: 16, caller: 24 });
    expect(frameLayout(true).start).toEqual({ buffer: 0, canary: 8, frame: 16, return: 24, caller: 32 });
    // main's variables sit at 0x7ff0 either way.
    expect(frameLayout(false).base + 24).toBe(0x7ff0);
    expect(frameLayout(true).base + 32).toBe(0x7ff0);
    expect(readAddress([0x8a, 0x11, 0x40, 0, 0, 0, 0, 0])).toBe('0x40118a');
  });

  it('writes one byte per step and never past buf when the copy is bounded', () => {
    for (const [input, mode, canary] of FRAMES) {
      const trace = runOverflow(input, mode, canary).trace!;
      const writes = trace.steps.filter((step) => step.phase === 'write');
      const expected = mode === 'bounded' ? Math.min(input.length, 7) + 1 : input.length + 1;
      expect(writes).toHaveLength(expected);
      expect(writes.map((step) => step.at)).toEqual(Array.from({ length: expected }, (_, i) => i));
      expect(trace.past).toBe(Math.max(0, expected - 8));
      if (mode === 'bounded') expect(trace.past).toBe(0);
      expect(trace.cut).toBe(mode === 'bounded' ? Math.max(0, input.length - 7) : 0);
      expect(trace.steps.at(-1)!.final).toBe(true);
      expect(trace.steps.length).toBeLessThan(45);
      for (const step of trace.steps) expect(step.note.length).toBeGreaterThan(30);
    }
  });

  it('notices a zero written over the zero byte of the canary', () => {
    // Eight letters put the closing zero on the canary's first byte, which is zero already.
    const trace = runOverflow('password', 'unchecked', true).trace!;
    expect(trace.past).toBe(1);
    expect(trace.steps.find((step) => step.phase === 'canary')!.canary).toBe('intact');
  });

  it('turns bad input into a message instead of throwing', () => {
    expect(runOverflow('x'.repeat(33), 'unchecked', false).error).toMatch(/32 characters/);
    expect(runOverflow('café', 'unchecked', false).error).toMatch(/one byte/);
    expect(runOverflow('tab\there', 'bounded', true).error).toMatch(/one byte/);
  });
});

describe('the notes', () => {
  // Every note of many runs, checked for slips a reader would trip over.
  const notes: string[] = [];
  for (const mode of ['concat', 'param'] as const) for (const [u, p] of SQLITE) notes.push(...runLogin(u, p, mode).trace!.steps.map((s) => s.note));
  for (const defence of ['none', 'escape', 'csp'] as const) for (const [c] of HTML_TOKENS) notes.push(...runXss(c, defence).trace!.steps.map((s) => s.note));
  for (const sameSite of ['none', 'lax', 'strict'] as const)
    for (const method of ['form', 'image', 'link'] as const)
      for (const token of [false, true]) notes.push(...runCsrf({ token, sameSite, method, amount: '500' }).trace!.steps.map((s) => s.note));
  for (const [input, mode, canary] of FRAMES) notes.push(...runOverflow(input, mode, canary).trace!.steps.map((s) => s.note));

  it('have no doubled full stops, stray capitals or empty values', () => {
    for (const note of notes) {
      expect(note, note).not.toMatch(/\.\.|"\."|\s,|\s\.|so All|undefined|NaN| {2}/);
      expect(note, note).not.toMatch(/\ba <(article|img|input|em|i|iframe|h\d)>/);
    }
  });
});

describe('the pages', () => {
  it('lists the four topics under their groups', () => {
    expect(topics.map((topic) => [topic.id, topic.group])).toEqual([
      ['sql-injection', 'Web attacks'],
      ['xss', 'Web attacks'],
      ['csrf', 'Web attacks'],
      ['buffer-overflow', 'Memory safety'],
    ]);
    for (const topic of topics) expect(topic.summary.length).toBeLessThan(190);
  });

  for (const topic of topics) {
    it(`draws ${topic.id}`, () => {
      const html = renderToString(topic.render());
      expect(html.length).toBeGreaterThan(200);
      expect(html).not.toMatch(/NaN|undefined|\[object/);
    });
  }

  // The pages open on step 0, so the pictures are also drawn at every later step.
  const drawn = (node: ReactNode) => {
    const html = renderToString(node);
    expect(html.length).toBeGreaterThan(100);
    expect(html).not.toMatch(/NaN|undefined|\[object/);
  };

  it('draws every step of the SQL injection picture', () => {
    for (const mode of ['concat', 'param'] as const) {
      for (const [username, password] of SQLITE.slice(0, 12)) {
        const trace = runLogin(username, password, mode).trace!;
        for (const step of trace.steps) {
          drawn(
            <>
              <QueryString trace={trace} filled={step.filled} />
              {mode === 'param' && <Slots trace={trace} filled={step.filled} />}
              {step.parsed && <Tokens tokens={trace.tokens} />}
              {trace.tree && step.parsed && <TreeDiagram root={sqlDiagram(trace.tree, step, trace)} label="condition" />}
              <UsersTable step={step} />
            </>,
          );
        }
      }
    }
  });

  it('draws every step of the cross-site scripting picture', () => {
    for (const defence of ['none', 'escape', 'csp'] as const) {
      for (const [comment] of HTML_TOKENS) {
        const trace = runXss(comment, defence).trace!;
        for (const step of trace.steps) {
          drawn(
            <>
              <PageSource trace={trace} step={step} />
              <TreeDiagram root={xssDiagram(trace, step)} label="page" />
              <SessionBoard step={step} safe={step.final === true} />
            </>,
          );
        }
      }
    }
  });

  it('draws every step of the request forgery picture', () => {
    for (const sameSite of ['none', 'lax', 'strict'] as const) {
      for (const method of ['form', 'image', 'link'] as const) {
        for (const token of [false, true]) {
          const trace = runCsrf({ token, sameSite, method, amount: '500' }).trace!;
          trace.steps.forEach((step, index) => {
            drawn(
              <>
                <SequenceDiagram steps={trace.steps} shown={index + 1} />
                <Inspector step={step} />
                <CookieJar step={step} sameSite={sameSite} />
                <Ledger step={step} robbed={trace.outcome === 'robbed'} />
              </>,
            );
          });
        }
      }
    }
  });

  it('draws every step of the buffer overflow picture', () => {
    for (const [input, mode, canary] of FRAMES) {
      const trace = runOverflow(input, mode, canary).trace!;
      for (const step of trace.steps) {
        drawn(
          <>
            <Memory trace={trace} step={step} />
            <CodeMap trace={trace} step={step} />
          </>,
        );
      }
    }
  });
});
