// Cross-site request forgery against a pretend bank. No React here.
//
// Alice logs in to bank.example and gets a session cookie. Later she opens
// evil.example, whose page makes her browser send a transfer to the bank.
// runCsrf returns the whole exchange as a trace, one message or one check per
// step: what each request carries, whether the browser attaches the cookie,
// and what the bank decides.
//
// The cookie rules follow the SameSite part of the cookie standard (RFC 6265bis):
// None sends the cookie with every request, Lax only with a top-level GET from
// another site, Strict never with a request another site started.

export type SameSite = 'none' | 'lax' | 'strict';
/** How evil.example makes the browser send the transfer. */
export type Method = 'form' | 'image' | 'link';
export type Party = 'evil' | 'browser' | 'bank';

export interface CsrfOptions {
  /** The bank puts a secret token in its own forms and refuses a transfer without it. */
  token: boolean;
  sameSite: SameSite;
  method: Method;
  /** The amount the forged request asks for, in pounds, as typed. */
  amount: string;
}

export const BANK = 'bank.example';
export const EVIL = 'evil.example';
export const SESSION_ID = '7c41ab90';
export const CSRF_TOKEN = 'b81f4e2a';
/** Alice's own payment, made through the bank's real form before the attack. */
export const PAYMENT = 50;
export const MAX_AMOUNT = 1000;

export interface Balances {
  alice: number;
  bob: number;
  mallory: number;
}
export const START_BALANCES: Balances = { alice: 2000, bob: 0, mallory: 0 };

const SAME_SITE_WORD: Record<SameSite, string> = { none: 'None', lax: 'Lax', strict: 'Strict' };

/** The Set-Cookie header the bank sends when Alice logs in. */
export const setCookie = (sameSite: SameSite) => `session=${SESSION_ID}; Secure; HttpOnly; SameSite=${SAME_SITE_WORD[sameSite]}`;

/**
 * Does the browser attach the bank's cookie? `method` is how the request was
 * started, or 'own' for a request made from a bank.example page (same-site).
 */
export function sendsCookie(sameSite: SameSite, method: Method | 'own'): boolean {
  if (method === 'own' || sameSite === 'none') return true;
  // Lax lets the cookie through only when another site sends the browser to a new page with GET.
  if (sameSite === 'lax') return method === 'link';
  return false;
}

/**
 * The bank's decision for a request to /transfer: 401 when the cookie names no
 * session, 403 when the token check is on and the form's token is wrong or
 * missing, otherwise 200 and the money moves.
 */
export function bankAnswer(cookie: string | undefined, formToken: string | undefined, checkToken: boolean): 200 | 401 | 403 {
  if (cookie !== SESSION_ID) return 401;
  if (checkToken && formToken !== CSRF_TOKEN) return 403;
  return 200;
}

export interface Header {
  name: string;
  value: string;
  /** What the picture should point out about this line. */
  mark?: 'cookie' | 'missing' | 'token' | 'origin';
}

export interface Message {
  from: Party;
  to: Party;
  /** The words on the arrow. */
  label: string;
  /** The request line or the status line. */
  start: string;
  headers: Header[];
  /** The body, one line per entry. */
  body: string[];
  /** Which line of the body to point out, if any (the token, the trap). */
  bodyMark?: number;
  /**
   * own: Alice's own traffic. trap: evil.example's page. forged: the request
   * evil.example makes. refused / obeyed: the bank's answer to it.
   */
  kind: 'own' | 'trap' | 'forged' | 'refused' | 'obeyed';
  /** For requests to the bank: was the session cookie attached? */
  cookie?: boolean;
}

export interface Check {
  at: Party;
  /** A few words for the box in the picture. */
  title: string;
  rows: { label: string; value: string }[];
  /** The conclusion, one short sentence. */
  verdict: string;
  /** good: the attack is stopped here. bad: it gets through here. plain: an ordinary check. */
  tone: 'good' | 'bad' | 'plain';
}

export interface CsrfStep {
  /** Line of the server's pseudocode, or -1 when the step happens away from the bank. */
  line: number;
  note: string;
  message?: Message;
  check?: Check;
  /** Whether the browser holds the bank's cookie by now. */
  jar: boolean;
  /** What happens to the cookie on this step: put in the jar, attached to a request, or held back. */
  jarUse?: 'stored' | 'sent' | 'kept';
  balances: Balances;
  /** Whose balance changed on this step. */
  changed?: (keyof Balances)[];
  final?: boolean;
}

export type Outcome = 'robbed' | 'no-cookie' | 'bad-token';

export interface CsrfTrace {
  options: CsrfOptions;
  amount: number;
  steps: CsrfStep[];
  outcome: Outcome;
  /** Did the forged request carry the cookie? */
  cookieOnForged: boolean;
  /** The page evil.example serves, line by line. */
  trap: string[];
}

/** The address the forged request goes to, with the fields in it when it is a GET. */
const transferQuery = (amount: number) => `/transfer?to=mallory&amount=${amount}`;

/** The page evil.example serves. It is only ever shown as text. */
export function trapPage(method: Method, amount: number): string[] {
  if (method === 'form') {
    return [
      '<h1>You have won a prize</h1>',
      `<form action="https://${BANK}/transfer" method="post">`,
      '  <input type="hidden" name="to" value="mallory">',
      `  <input type="hidden" name="amount" value="${amount}">`,
      '</form>',
      '<script>document.forms[0].submit()</script>',
    ];
  }
  if (method === 'image') {
    return ['<h1>Funny cat pictures</h1>', `<img src="https://${BANK}${transferQuery(amount)}" width="0" height="0">`];
  }
  return ['<h1>You have won a prize</h1>', `<a href="https://${BANK}${transferQuery(amount)}">Claim it here</a>`];
}

const PSEUDO_LINE = {
  vulnerable: { login: 0, request: 1, cookie: 2, noSession: 3, token: -1, move: 4 },
  fixed: { login: 0, request: 1, cookie: 2, noSession: 3, token: 4, move: 5 },
};

const pounds = (n: number) => `£${n.toLocaleString('en-GB')}`;

/**
 * Plays one attack against the pretend bank.
 * `error` is set, with no trace, when the amount cannot be used.
 */
export function runCsrf(options: CsrfOptions): { trace?: CsrfTrace; error?: string } {
  const text = options.amount.trim();
  if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > MAX_AMOUNT) {
    return { error: `Type a whole number of pounds from 1 to ${MAX_AMOUNT} for the forged transfer, for example 500.` };
  }
  const amount = Number(text);
  const { token, sameSite, method } = options;
  const lines = token ? PSEUDO_LINE.fixed : PSEUDO_LINE.vulnerable;
  const cookieHeader: Header = { name: 'Cookie', value: `session=${SESSION_ID}`, mark: 'cookie' };
  const steps: CsrfStep[] = [];
  let balances = { ...START_BALANCES };
  let jar = false;
  const push = (step: Omit<CsrfStep, 'jar' | 'balances'>) => steps.push({ jar, balances, ...step });

  // 1. Alice logs in.
  push({
    line: -1,
    message: {
      from: 'browser',
      to: 'bank',
      label: 'POST /login',
      start: 'POST /login HTTP/1.1',
      headers: [
        { name: 'Host', value: BANK },
        { name: 'Origin', value: `https://${BANK}`, mark: 'origin' },
        { name: 'Content-Type', value: 'application/x-www-form-urlencoded' },
      ],
      body: ['username=alice&password=********'],
      kind: 'own',
    },
    note: `Alice logs in to ${BANK}. Her browser sends her username and password to the bank.`,
  });

  // 2. The bank answers with a session cookie, and the token if it uses one.
  jar = true;
  const accountPage = token
    ? ['<h1>Hello Alice</h1>', '<form action="/transfer" method="post">', `  <input type="hidden" name="csrf_token" value="${CSRF_TOKEN}">`, '  ...', '</form>']
    : ['<h1>Hello Alice</h1>', '<form action="/transfer" method="post">', '  ...', '</form>'];
  push({
    line: lines.login,
    jarUse: 'stored',
    message: {
      from: 'bank',
      to: 'browser',
      label: '200 OK, Set-Cookie',
      start: 'HTTP/1.1 200 OK',
      headers: [
        { name: 'Set-Cookie', value: setCookie(sameSite), mark: 'cookie' },
        { name: 'Content-Type', value: 'text/html' },
      ],
      body: accountPage,
      bodyMark: token ? 2 : undefined,
      kind: 'own',
    },
    note:
      `The password is right, so the bank makes a session and sends its id in a cookie: session=${SESSION_ID}, marked SameSite=${SAME_SITE_WORD[sameSite]}. The browser keeps it in its cookie jar and will show it to ${BANK} from now on, so Alice stays logged in.` +
      (token ? ` The bank also writes a secret token, ${CSRF_TOKEN}, into a hidden field of its own transfer form.` : ''),
  });

  // 3 to 5. Alice pays Bob through the bank's own form: a same-site request.
  const ownBody = `to=bob&amount=${PAYMENT}${token ? `&csrf_token=${CSRF_TOKEN}` : ''}`;
  push({
    line: lines.request,
    jarUse: 'sent',
    message: {
      from: 'browser',
      to: 'bank',
      label: 'POST /transfer',
      start: 'POST /transfer HTTP/1.1',
      headers: [{ name: 'Host', value: BANK }, { name: 'Origin', value: `https://${BANK}`, mark: 'origin' }, cookieHeader],
      body: [ownBody],
      bodyMark: token ? 0 : undefined,
      kind: 'own',
      cookie: true,
    },
    note: `Alice pays Bob ${pounds(PAYMENT)} using the form on the bank's own page. The request goes from ${BANK} to ${BANK}, so it is same-site and the browser attaches the cookie whatever its SameSite setting.${
      token ? ' The form sends the hidden token along with the other fields.' : ''
    }`,
  });
  push({
    line: lines.cookie,
    check: {
      at: 'bank',
      title: 'reads the cookie',
      rows: [
        { label: 'Cookie', value: `session=${SESSION_ID}` },
        { label: 'Session', value: 'belongs to alice' },
      ],
      verdict: 'The request comes from Alice.',
      tone: 'plain',
    },
    note: `The bank looks up session ${SESSION_ID} and finds that it belongs to Alice, so it treats the request as hers.`,
  });
  if (token) {
    push({
      line: lines.token,
      check: {
        at: 'bank',
        title: 'checks the token',
        rows: [
          { label: 'Token in the form', value: CSRF_TOKEN },
          { label: "Session's token", value: CSRF_TOKEN },
        ],
        verdict: 'They match.',
        tone: 'plain',
      },
      note: `The token in the form, ${CSRF_TOKEN}, matches the one the bank stored with Alice's session. Only a page the bank itself served could have known it.`,
    });
  }
  balances = { ...balances, alice: balances.alice - PAYMENT, bob: balances.bob + PAYMENT };
  push({
    line: lines.move,
    changed: ['alice', 'bob'],
    message: {
      from: 'bank',
      to: 'browser',
      label: '200 OK',
      start: 'HTTP/1.1 200 OK',
      headers: [{ name: 'Content-Type', value: 'text/html' }],
      body: [`<p>Sent ${pounds(PAYMENT)} to bob.</p>`],
      kind: 'own',
    },
    note: `The bank moves ${pounds(PAYMENT)} from Alice to Bob and says so. This is the bank working as it should.`,
  });

  // 6 and 7. Alice, still logged in, opens evil.example.
  push({
    line: -1,
    message: {
      from: 'browser',
      to: 'evil',
      label: 'GET /',
      start: 'GET / HTTP/1.1',
      headers: [{ name: 'Host', value: EVIL }],
      body: [],
      kind: 'own',
    },
    note: `Later, in another tab and still logged in to the bank, Alice opens a link to ${EVIL}. Her bank cookie is not sent here: a cookie only ever goes to the site that set it.`,
  });
  const trap = trapPage(method, amount);
  const trapNote = {
    form: `${EVIL} sends back a page with a hidden form aimed at ${BANK}/transfer, filled in with Mallory's account and ${pounds(amount)}, and a line of script that submits it at once. Alice sees only the heading.`,
    image: `${EVIL} sends back a page with an invisible image. Its address is not a picture at all: it is ${BANK}${transferQuery(amount)}. This bank also accepts transfers by GET, a mistake of its own.`,
    link: `${EVIL} sends back a page with a tempting link. It points at ${BANK}${transferQuery(amount)}. This bank also accepts transfers by GET, a mistake of its own.`,
  }[method];
  push({
    line: -1,
    message: {
      from: 'evil',
      to: 'browser',
      label: '200 OK, the trap page',
      start: 'HTTP/1.1 200 OK',
      headers: [{ name: 'Content-Type', value: 'text/html' }],
      body: trap,
      bodyMark: method === 'form' ? 5 : 1,
      kind: 'trap',
    },
    note: trapNote,
  });

  // 8. The browser prepares the forged request and decides about the cookie.
  const cookieOnForged = sendsCookie(sameSite, method);
  const how = {
    form: 'The script submits the hidden form: a POST to bank.example.',
    image: 'To draw the image the browser fetches its address: a GET inside the page.',
    link: 'Alice clicks "Claim it here", so the browser opens the address as a new page: a top-level GET.',
  }[method];
  const rule = {
    none:
      method === 'image'
        ? 'SameSite=None: the cookie goes with every request, whoever started it. (Some browsers now also hold back cookies on fetches inside another site\'s page. This one, like Chrome by default, does not.)'
        : 'SameSite=None: the cookie goes with every request, whoever started it.',
    lax: cookieOnForged
      ? 'SameSite=Lax: another site may send the cookie when it opens a new page with GET. This is exactly that.'
      : `SameSite=Lax: another site may send the cookie only when it opens a new page with GET. ${method === 'form' ? 'This is a POST' : 'This is a fetch inside the page'}, so the cookie stays.`,
    strict: 'SameSite=Strict: the cookie never goes with a request that another site started.',
  }[sameSite];
  push({
    line: -1,
    jarUse: cookieOnForged ? 'sent' : 'kept',
    check: {
      at: 'browser',
      title: 'checks the cookie jar',
      rows: [
        { label: 'Request', value: method === 'form' ? `POST https://${BANK}/transfer` : `GET https://${BANK}${transferQuery(amount)}` },
        { label: 'Started by', value: `a page on ${EVIL}: cross-site` },
        { label: 'Cookie found', value: `session=${SESSION_ID}, SameSite=${SAME_SITE_WORD[sameSite]}` },
      ],
      verdict: cookieOnForged ? 'The cookie is attached.' : 'The cookie stays in the jar.',
      tone: cookieOnForged ? 'bad' : 'good',
    },
    note: `${how} The browser finds a cookie for ${BANK} in its jar. ${rule}`,
  });

  // 9. The forged request reaches the bank.
  const forgedHeaders: Header[] = [{ name: 'Host', value: BANK }];
  if (method === 'form') forgedHeaders.push({ name: 'Origin', value: `https://${EVIL}`, mark: 'origin' });
  forgedHeaders.push(cookieOnForged ? cookieHeader : { name: 'Cookie', value: '(not sent)', mark: 'missing' });
  push({
    line: lines.request,
    jarUse: cookieOnForged ? 'sent' : undefined,
    message: {
      from: 'browser',
      to: 'bank',
      label: method === 'form' ? 'POST /transfer' : 'GET /transfer',
      start: method === 'form' ? 'POST /transfer HTTP/1.1' : `GET ${transferQuery(amount)} HTTP/1.1`,
      headers: forgedHeaders,
      body: method === 'form' ? [`to=mallory&amount=${amount}`] : [],
      kind: 'forged',
      cookie: cookieOnForged,
    },
    note: cookieOnForged
      ? `The forged request arrives at ${BANK} with Alice's cookie on it. To the bank it looks just like the payment Alice made a moment ago.${token ? ' One thing is missing: the token.' : ''}`
      : `The forged request arrives at ${BANK} with no cookie. It still asks for ${pounds(amount)} to go to Mallory, but nothing in it says who is asking.`,
  });

  // 10 and 11. The bank checks the request and answers.
  const answer = bankAnswer(cookieOnForged ? SESSION_ID : undefined, undefined, token);
  let outcome: Outcome;
  push({
    line: cookieOnForged ? lines.cookie : lines.noSession,
    check: {
      at: 'bank',
      title: 'reads the cookie',
      rows: [
        { label: 'Cookie', value: cookieOnForged ? `session=${SESSION_ID}` : 'none' },
        { label: 'Session', value: cookieOnForged ? 'belongs to alice' : 'unknown visitor' },
      ],
      verdict: cookieOnForged ? "The bank takes the request to be Alice's." : 'No session, so no one to take money from.',
      tone: cookieOnForged ? (token ? 'plain' : 'bad') : 'good',
    },
    note: cookieOnForged
      ? `The bank looks up session ${SESSION_ID}: it belongs to Alice. The cookie proves which browser sent the request, but not that Alice meant to send it.`
      : 'With no cookie the bank sees an unknown visitor who is not logged in, so it refuses to move any money.',
  });

  if (answer === 401) {
    outcome = 'no-cookie';
    push({
      line: lines.noSession,
      final: true,
      message: {
        from: 'bank',
        to: 'browser',
        label: '401 Unauthorized',
        start: 'HTTP/1.1 401 Unauthorized',
        headers: [{ name: 'Content-Type', value: 'text/html' }],
        body: ['<p>Please log in first.</p>'],
        kind: 'refused',
      },
      note: `The bank answers 401: please log in. Alice still has ${pounds(balances.alice)} and Mallory gets nothing. The SameSite setting kept the cookie at home, so the forged request had no power.`,
    });
  } else {
    if (token) {
      push({
        line: lines.token,
        check: {
          at: 'bank',
          title: 'checks the token',
          rows: [
            { label: 'Token in the request', value: 'none' },
            { label: "Session's token", value: CSRF_TOKEN },
          ],
          verdict: 'The token is missing.',
          tone: 'good',
        },
        note: `The bank looks for the token it gave Alice's session, ${CSRF_TOKEN}. The request has none: ${EVIL} could not read the bank's page to copy it, because a browser never lets one site read another site's pages.`,
      });
    }
    if (answer === 403) {
      outcome = 'bad-token';
      push({
        line: lines.token,
        final: true,
        message: {
          from: 'bank',
          to: 'browser',
          label: '403 Forbidden',
          start: 'HTTP/1.1 403 Forbidden',
          headers: [{ name: 'Content-Type', value: 'text/html' }],
          body: ['<p>The form token is missing or wrong.</p>'],
          kind: 'refused',
        },
        note: `The bank answers 403 Forbidden and moves nothing. Alice keeps her ${pounds(balances.alice)}. The cookie came along, but the token, which only the bank's own pages carry, did not.`,
      });
    } else {
      outcome = 'robbed';
      balances = { ...balances, alice: balances.alice - amount, mallory: balances.mallory + amount };
      push({
        line: lines.move,
        final: true,
        changed: ['alice', 'mallory'],
        message: {
          from: 'bank',
          to: 'browser',
          label: '200 OK',
          start: 'HTTP/1.1 200 OK',
          headers: [{ name: 'Content-Type', value: 'text/html' }],
          body: [`<p>Sent ${pounds(amount)} to mallory.</p>`],
          kind: 'obeyed',
        },
        note: `The bank moves ${pounds(amount)} from Alice to Mallory. ${
          {
            form: "Alice never pressed a bank button: the form sent itself, and her tab landed on the bank's answer only once the money had gone. A real attacker hides even that inside an invisible frame.",
            image: 'Alice never saw a bank page and never pressed a bank button. The answer is not even an image, so all she could notice is a picture that failed to load.',
            link: "Alice clicked what looked like a prize, not a payment. Only the bank's answer showed her what the click had done.",
          }[method]
        } The browser did what browsers do, and the bank trusted the cookie alone.`,
      });
    }
  }

  return { trace: { options, amount, steps, outcome, cookieOnForged, trap } };
}
