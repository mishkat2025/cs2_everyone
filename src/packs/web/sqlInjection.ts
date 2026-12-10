// SQL injection against a pretend login form. No React here.
//
// The page has a tiny database of its own: a users table and an evaluator that
// understands just enough SQL for this lesson (one SELECT with a WHERE made of
// AND, OR, NOT, =, !=, brackets, string literals, numbers and -- comments).
// runLogin returns a trace: the query the server sends, how the database reads
// it, and which rows match, one small step at a time.
//
// Comparisons follow SQLite, which the tests use as the reference.

export interface UserRow {
  id: number;
  username: string;
  password: string;
  role: string;
}

/**
 * The pretend table. A real site stores a slow hash of each password, never
 * the password itself; they are kept readable here so the comparisons can be
 * followed by eye.
 */
export const USERS: UserRow[] = [
  { id: 1, username: 'admin', password: 'k9-walrus-77', role: 'admin' },
  { id: 2, username: 'alice', password: 'tulip42', role: 'member' },
  { id: 3, username: 'bob', password: 'hunter2', role: 'member' },
  { id: 4, username: 'carol', password: 'moonlight', role: 'member' },
];

export const COLUMNS = ['id', 'username', 'password', 'role'] as const;
export type Column = (typeof COLUMNS)[number];

/** How the server hands the visitor's input to the database. */
export type QueryMode = 'concat' | 'param';

/** Where a character of the query string came from. */
export type Origin = 'template' | 'username' | 'password';

export const MAX_INPUT = 40;

/** The query the fixed server sends: the question marks are slots for values. */
export const PARAM_QUERY = 'SELECT * FROM users WHERE username = ? AND password = ?';
/** The glued query: these three pieces with the username and the password pasted between them. */
export const QUERY_PIECES = ["SELECT * FROM users WHERE username = '", "' AND password = '", "'"];
const PIECES = QUERY_PIECES;

export type TokenKind = 'keyword' | 'name' | 'string' | 'number' | 'symbol' | 'comment' | 'slot';

export interface Token {
  kind: TokenKind;
  /** The characters exactly as they stand in the query. */
  text: string;
  start: number;
  end: number;
  /** For a string literal: the text between the quotes. */
  value?: string;
  /**
   * 'code': written by the programmer. 'data': the visitor's text, held safely
   * inside a string literal the programmer opened and closed. 'injected':
   * characters the visitor typed that the database reads as SQL.
   */
  role: 'code' | 'data' | 'injected';
}

export type NodeKind = 'or' | 'and' | 'not' | 'compare' | 'column' | 'string' | 'number' | 'bool' | 'slot';
export type Value = string | number | boolean;

/** One node of the WHERE condition, drawn as a tree. */
export interface CondNode {
  id: number;
  kind: NodeKind;
  /** What is written in the node: OR, =, username, 'alice', ?1 ... */
  label: string;
  children: CondNode[];
  role: Token['role'];
  /** compare: '=' or '!='. */
  op?: '=' | '!=';
  column?: Column;
  /** The value of a literal. */
  value?: Value;
  /** Which placeholder this is, counting from 0. */
  slot?: number;
}

export type Phase = 'build' | 'read' | 'bind' | 'compare' | 'verdict' | 'result';

export interface SqlStep {
  phase: Phase;
  /** Line of the pseudocode this step belongs to. */
  line: number;
  note: string;
  /** How many of the two inputs have reached the query so far (pasted in, or bound to a slot). */
  filled: number;
  /** Whether the database has split the string into tokens and built the condition yet. */
  parsed: boolean;
  /** The row being checked, if any. */
  row?: number;
  /** The node of the condition being worked out now. */
  focus?: number;
  /** The value of each node worked out so far for the current row. */
  values: Record<number, Value>;
  /** For every row checked so far: did it match? */
  verdicts: boolean[];
  /** True on the step where the outcome is known. */
  final?: boolean;
}

export type Outcome =
  | { kind: 'in'; user: UserRow; rows: number; /** Logged in without knowing that account's password. */ breach: boolean }
  | { kind: 'refused' }
  | { kind: 'error'; message: string };

export interface SqlTrace {
  mode: QueryMode;
  /** What the visitor typed: the username, then the password. */
  inputs: [string, string];
  /** The text the database receives. */
  query: string;
  /** For each character of the query: who wrote it. */
  origins: Origin[];
  /** The values sent beside the query in a parameterised query. */
  bound: string[];
  tokens: Token[];
  tree?: CondNode;
  steps: SqlStep[];
  matched: UserRow[];
  outcome: Outcome;
}

/** A query the small database cannot read. Caught inside this file and turned into a step. */
class SqlSyntaxError extends Error {}

const KEYWORDS = ['SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'TRUE', 'FALSE'];
/** Real SQL words this lesson leaves out. Named so the error can say so. */
const UNSUPPORTED = ['UNION', 'INSERT', 'UPDATE', 'DELETE', 'DROP', 'LIKE', 'IN', 'IS', 'NULL', 'ORDER', 'LIMIT', 'JOIN'];

/** Splits the query into tokens and works out who wrote each one. */
export function tokenize(query: string, origins: Origin[]): Token[] {
  const typed = (i: number) => origins[i] !== undefined && origins[i] !== 'template';
  const tokens: Token[] = [];

  const push = (kind: TokenKind, start: number, end: number, value?: string) => {
    let any = false;
    for (let i = start; i < end; i++) any ||= typed(i);
    let role: Token['role'] = any ? 'injected' : 'code';
    if (kind === 'string') {
      // A literal is safe data only when both of its quote marks are the programmer's.
      const ownQuotes = !typed(start) && !typed(end - 1);
      role = ownQuotes ? (any ? 'data' : 'code') : 'injected';
    }
    tokens.push({ kind, text: query.slice(start, end), start, end, value, role });
  };

  let i = 0;
  while (i < query.length) {
    const ch = query[i];
    if (/\s/.test(ch)) {
      i++;
    } else if (query.startsWith('--', i)) {
      // A comment runs to the end of the line, and the database ignores all of it.
      const end = query.indexOf('\n', i) === -1 ? query.length : query.indexOf('\n', i);
      push('comment', i, end);
      i = end;
    } else if (ch === "'") {
      let j = i + 1;
      let value = '';
      for (;;) {
        if (j >= query.length) {
          throw new SqlSyntaxError(`a string starts at character ${i + 1} and is never closed with a second quote mark`);
        }
        if (query[j] === "'") {
          // Two quote marks in a row stand for one quote mark inside the string.
          if (query[j + 1] === "'") {
            value += "'";
            j += 2;
            continue;
          }
          break;
        }
        value += query[j++];
      }
      push('string', i, j + 1, value);
      i = j + 1;
    } else if (/[0-9]/.test(ch)) {
      let j = i;
      while (j < query.length && /[0-9]/.test(query[j])) j++;
      if (j < query.length && /[A-Za-z_]/.test(query[j])) {
        throw new SqlSyntaxError(`"${query.slice(i, j + 1)}" is neither a number nor a name`);
      }
      push('number', i, j);
      i = j;
    } else if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < query.length && /[A-Za-z0-9_]/.test(query[j])) j++;
      push(KEYWORDS.includes(query.slice(i, j).toUpperCase()) ? 'keyword' : 'name', i, j);
      i = j;
    } else if (query.startsWith('!=', i) || query.startsWith('<>', i)) {
      push('symbol', i, i + 2);
      i += 2;
    } else if ('*=();'.includes(ch)) {
      push('symbol', i, i + 1);
      i++;
    } else if (ch === '?') {
      push('slot', i, i + 1);
      i++;
    } else {
      throw new SqlSyntaxError(`the character ${ch} at position ${i + 1} is not part of the SQL this small database knows`);
    }
  }
  return tokens;
}

/** Turns the tokens of "SELECT * FROM users WHERE ..." into the tree of the condition. */
export function parse(tokens: Token[]): CondNode {
  const list = tokens.filter((token) => token.kind !== 'comment');
  let at = 0;
  let nextId = 0;
  let nextSlot = 0;

  const peek = (): Token | undefined => list[at];
  const isWord = (token: Token | undefined, word: string) =>
    token !== undefined && (token.kind === 'keyword' || token.kind === 'name') && token.text.toUpperCase() === word;
  const isSymbol = (token: Token | undefined, text: string) => token?.kind === 'symbol' && token.text === text;
  const found = (token: Token | undefined) => (token ? `"${token.text}"` : 'the end of the query');

  const expectWord = (word: string) => {
    if (!isWord(peek(), word)) throw new SqlSyntaxError(`expected ${word} but found ${found(peek())}`);
    at++;
  };

  const operand = (): CondNode => {
    const token = peek();
    if (!token) throw new SqlSyntaxError('the condition stops where a value was expected');
    const base = { id: nextId++, children: [], role: token.role };
    if (token.kind === 'string') {
      at++;
      return { ...base, kind: 'string', label: token.text, value: token.value ?? '' };
    }
    if (token.kind === 'number') {
      at++;
      return { ...base, kind: 'number', label: token.text, value: Number(token.text) };
    }
    if (token.kind === 'slot') {
      at++;
      const slot = nextSlot++;
      return { ...base, kind: 'slot', label: `?${slot + 1}`, slot };
    }
    if (isWord(token, 'TRUE') || isWord(token, 'FALSE')) {
      at++;
      return { ...base, kind: 'bool', label: token.text.toUpperCase(), value: isWord(token, 'TRUE') };
    }
    if (token.kind === 'name') {
      const column = COLUMNS.find((name) => name === token.text.toLowerCase());
      if (UNSUPPORTED.includes(token.text.toUpperCase())) {
        throw new SqlSyntaxError(`${token.text.toUpperCase()} is real SQL, but this small database only knows AND, OR, NOT, = and !=`);
      }
      if (!column) throw new SqlSyntaxError(`there is no column called ${token.text}`);
      at++;
      return { ...base, kind: 'column', label: column, column };
    }
    throw new SqlSyntaxError(`expected a value but found ${found(token)}`);
  };

  const primary = (): CondNode => {
    if (isSymbol(peek(), '(')) {
      at++;
      const inner = or();
      if (!isSymbol(peek(), ')')) throw new SqlSyntaxError(`expected ) but found ${found(peek())}`);
      at++;
      return inner;
    }
    const left = operand();
    const token = peek();
    if (token && token.kind === 'symbol' && ['=', '!=', '<>'].includes(token.text)) {
      at++;
      const id = nextId++;
      const right = operand();
      const op = token.text === '=' ? '=' : '!=';
      return { id, kind: 'compare', label: op, op, children: [left, right], role: token.role };
    }
    // A value on its own counts as true or false: "OR 1" keeps every row.
    if (left.kind === 'number' || left.kind === 'bool') return left;
    throw new SqlSyntaxError(`expected = after ${left.label} but found ${found(token)}`);
  };

  const not = (): CondNode => {
    const token = peek();
    if (token && isWord(token, 'NOT')) {
      at++;
      const id = nextId++;
      return { id, kind: 'not', label: 'NOT', children: [not()], role: token.role };
    }
    return primary();
  };

  // AND is worked out before OR, the same way times comes before plus.
  const and = (): CondNode => {
    let left = not();
    for (let token = peek(); token && isWord(token, 'AND'); token = peek()) {
      at++;
      const id = nextId++;
      left = { id, kind: 'and', label: 'AND', children: [left, not()], role: token.role };
    }
    return left;
  };

  const or = (): CondNode => {
    let left = and();
    for (let token = peek(); token && isWord(token, 'OR'); token = peek()) {
      at++;
      const id = nextId++;
      left = { id, kind: 'or', label: 'OR', children: [left, and()], role: token.role };
    }
    return left;
  };

  expectWord('SELECT');
  if (!isSymbol(peek(), '*')) throw new SqlSyntaxError(`expected * but found ${found(peek())}`);
  at++;
  expectWord('FROM');
  if (!isWord(peek(), 'USERS')) throw new SqlSyntaxError(`there is no table called ${peek()?.text ?? '(nothing)'}`);
  at++;
  expectWord('WHERE');
  const tree = or();
  if (isSymbol(peek(), ';')) {
    at++;
    if (peek()) throw new SqlSyntaxError('this database runs one statement at a time, and more text follows the semicolon');
  }
  if (peek()) throw new SqlSyntaxError(`${found(peek())} is not expected after the condition`);
  return tree;
}

const looksNumeric = (text: string) => /^\s*-?\d+(\.\d+)?\s*$/.test(text);

/**
 * Are two values equal, the way SQLite decides it? Text against text is exact
 * and case matters. When a column meets a literal of the other type, the
 * literal is converted to the column's type. Two literals of different types
 * are never equal.
 */
function sqlEquals(left: CondNode, a: Value, right: CondNode, b: Value): boolean {
  if (typeof a === typeof b) return a === b;
  const num = (value: Value) => (typeof value === 'boolean' ? Number(value) : value);
  const [x, y] = [num(a), num(b)];
  if (typeof x === typeof y) return x === y;
  const numberSide = typeof x === 'number' ? left : right;
  const textSide = typeof x === 'number' ? right : left;
  const n = (typeof x === 'number' ? x : y) as number;
  const text = (typeof x === 'number' ? y : x) as string;
  // A number column against text: the text is read as a number if it looks like one.
  if (numberSide.kind === 'column') return looksNumeric(text) && Number(text) === n;
  // A text column against a number: the number is turned into text.
  if (textSide.kind === 'column') return text === String(n);
  return false;
}

const truthy = (value: Value) => (typeof value === 'number' ? value !== 0 : value === true);

/** Works out every node of the condition for one row. Returns the value of each node by id. */
export function evaluate(tree: CondNode, row: UserRow, bound: string[] = []): Record<number, Value> {
  const values: Record<number, Value> = {};
  const visit = (node: CondNode): Value => {
    let value: Value;
    if (node.kind === 'column') value = row[node.column!];
    else if (node.kind === 'slot') value = bound[node.slot!] ?? '';
    else if (node.kind === 'compare') {
      const [left, right] = node.children;
      const equal = sqlEquals(left, visit(left), right, visit(right));
      value = node.op === '=' ? equal : !equal;
    } else if (node.kind === 'not') value = !truthy(visit(node.children[0]));
    else if (node.kind === 'and' || node.kind === 'or') {
      const [a, b] = node.children.map((child) => truthy(visit(child)));
      value = node.kind === 'and' ? a && b : a || b;
    } else value = node.value!;
    values[node.id] = value;
    return value;
  };
  visit(tree);
  return values;
}

export const matches = (tree: CondNode, row: UserRow, bound: string[] = []) => truthy(evaluate(tree, row, bound)[tree.id]);

/** The condition written on one line, with brackets showing which parts belong together. */
export function conditionText(node: CondNode, bound?: string[]): string {
  const wrap = (child: CondNode) =>
    child.kind === 'and' || child.kind === 'or' ? `(${conditionText(child, bound)})` : conditionText(child, bound);
  if (node.kind === 'and' || node.kind === 'or') return `${wrap(node.children[0])} ${node.label} ${wrap(node.children[1])}`;
  if (node.kind === 'not') return `NOT ${wrap(node.children[0])}`;
  if (node.kind === 'compare') return `${conditionText(node.children[0], bound)} ${node.op} ${conditionText(node.children[1], bound)}`;
  return node.label;
}

/** The comparisons of the condition, left to right. */
function comparisons(node: CondNode): CondNode[] {
  if (node.kind === 'compare') return [node];
  return node.children.flatMap(comparisons);
}

const show = (value: Value) => (typeof value === 'string' ? `'${value}'` : String(value));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** One sentence for one comparison on one row. */
function compareNote(node: CondNode, row: UserRow, index: number, values: Record<number, Value>): string {
  const [left, right] = node.children;
  const [a, b] = [values[left.id], values[right.id]];
  const result = values[node.id] === true;
  const who = `Row ${index + 1} (${row.username})`;
  // A slot holds plain text rather than SQL, so its value is written in double quotes.
  const side = (child: CondNode, value: Value, pause: string) =>
    child.kind === 'column'
      ? `${child.label}, which is ${show(value)} in this row${pause}`
      : child.kind === 'slot'
        ? `the text in slot ${child.slot! + 1}, "${value}"`
        : show(value);
  const usesRow = left.kind === 'column' || right.kind === 'column';
  const verdict = result ? 'Yes, so this part is true.' : 'No, so this part is false.';
  const question = node.op === '=' ? 'the same as' : 'different from';
  const asked = `${who}: is ${side(left, a, ',')} ${question} ${side(right, b, '')}? ${verdict}`;
  return usesRow ? asked : `${asked} This part never looks at the row, so it gives the same answer every time.`;
}

const PSEUDO_LINE = {
  concat: { build: 0, read: 1, rows: 2, accept: 3, refuse: 4 },
  param: { build: 0, read: 1, bind: 2, rows: 3, accept: 4, refuse: 5 },
};

/**
 * Runs one login attempt against the pretend table.
 * `error` is set, with no trace, when the input itself cannot be used.
 */
export function runLogin(username: string, password: string, mode: QueryMode): { trace?: SqlTrace; error?: string } {
  for (const [name, text] of [['username', username], ['password', password]] as const) {
    if (text.length > MAX_INPUT) return { error: `Keep the ${name} to ${MAX_INPUT} characters or fewer so the query fits in the picture.` };
    if (/[\r\n\t]/.test(text)) return { error: `The ${name} must be a single line of text, with no tabs or line breaks.` };
  }

  const steps: SqlStep[] = [];
  const lines = PSEUDO_LINE[mode];
  let query: string;
  let origins: Origin[];
  const bound = mode === 'param' ? [username, password] : [];

  if (mode === 'concat') {
    query = PIECES[0] + username + PIECES[1] + password + PIECES[2];
    origins = [
      ...Array<Origin>(PIECES[0].length).fill('template'),
      ...Array<Origin>(username.length).fill('username'),
      ...Array<Origin>(PIECES[1].length).fill('template'),
      ...Array<Origin>(password.length).fill('password'),
      ...Array<Origin>(PIECES[2].length).fill('template'),
    ];
  } else {
    query = PARAM_QUERY;
    origins = Array<Origin>(query.length).fill('template');
  }

  let tokens: Token[] = [];
  let tree: CondNode | undefined;
  let problem: string | undefined;
  try {
    tokens = tokenize(query, origins);
    tree = parse(tokens);
  } catch (caught) {
    if (!(caught instanceof SqlSyntaxError)) throw caught;
    problem = caught.message;
  }

  const base = { values: {}, verdicts: [] as boolean[] };
  const injected = tokens.filter((token) => token.role === 'injected');

  if (mode === 'concat') {
    steps.push({
      ...base,
      phase: 'build',
      line: lines.build,
      filled: 1,
      parsed: false,
      note:
        username.length === 0
          ? 'The server starts the query string and pastes the username in between two quote marks. The box was left empty, so nothing is added.'
          : `The server starts the query string and pastes the username in between two quote marks. Those ${plural(username.length, 'character')} are now part of the query.`,
    });
    steps.push({
      ...base,
      phase: 'build',
      line: lines.build,
      filled: 2,
      parsed: false,
      note: `It does the same with the password${password.length === 0 ? ', which is empty' : ''}. The finished string is ${plural(query.length, 'character')} long, and ${username.length + password.length} of them were typed by the visitor.`,
    });
    if (tree) {
      const comment = tokens.find((token) => token.kind === 'comment');
      steps.push({
        ...base,
        phase: 'read',
        line: lines.read,
        filled: 2,
        parsed: true,
        note:
          injected.length === 0
            ? `The database reads the string and finds this condition: ${conditionText(tree)}. Everything the visitor typed landed inside the two string literals, so this time it is only data.`
            : `The database reads the string. It sees only characters and cannot tell who typed which, so ${plural(injected.length, 'piece')} of the visitor's input ${injected.length === 1 ? 'is' : 'are'} read as SQL. ${
                comment ? 'Everything after -- is a comment and is thrown away. ' : ''
              }The condition is now: ${conditionText(tree)}.`,
      });
    }
  } else {
    steps.push({
      ...base,
      phase: 'build',
      line: lines.build,
      filled: 0,
      parsed: false,
      note: 'The server writes its query as a fixed string, with a question mark in each place where a value will go. Nothing the visitor typed is pasted into it.',
    });
    steps.push({
      ...base,
      phase: 'read',
      line: lines.read,
      filled: 0,
      parsed: true,
      note: `The server sends the query text on its own, and the database works out the condition now, before it has seen any input: ${tree ? conditionText(tree) : ''}.`,
    });
    for (const [index, name] of (['username', 'password'] as const).entries()) {
      const text = bound[index];
      steps.push({
        ...base,
        phase: 'bind',
        line: PSEUDO_LINE.param.bind,
        filled: index + 1,
        parsed: true,
        note:
          `The ${name} travels beside the query and goes into slot ${index + 1} as a value. ` +
          (/['\-;]/.test(text)
            ? 'Its quote marks, dashes and semicolons are ordinary characters there: the query has already been read, so nothing in a slot can become SQL.'
            : 'The query has already been read, so whatever is in a slot can only ever be compared, never run.'),
      });
    }
  }

  let matched: UserRow[] = [];
  let outcome: Outcome;

  if (!tree) {
    outcome = { kind: 'error', message: problem ?? 'the query could not be read' };
    steps.push({
      ...base,
      phase: 'result',
      line: lines.read,
      filled: 2,
      parsed: false,
      final: true,
      note: `The database cannot read the query: ${outcome.message}. The server shows an error page. No one is logged in, but an error caused by a quote mark tells an attacker that this form pastes input straight into SQL.`,
    });
  } else {
    const verdicts: boolean[] = [];
    USERS.forEach((row, index) => {
      const all = evaluate(tree, row, bound);
      const seen: Record<number, Value> = {};
      const reveal = (node: CondNode) => {
        seen[node.id] = all[node.id];
        node.children.forEach(reveal);
      };
      for (const node of comparisons(tree)) {
        reveal(node);
        steps.push({
          phase: 'compare',
          line: lines.rows,
          filled: 2,
          parsed: true,
          row: index,
          focus: node.id,
          values: { ...seen },
          verdicts: [...verdicts],
          note: compareNote(node, row, index, all),
        });
      }
      const keep = truthy(all[tree.id]);
      verdicts.push(keep);
      steps.push({
        phase: 'verdict',
        line: lines.rows,
        filled: 2,
        parsed: true,
        row: index,
        focus: tree.id,
        values: all,
        verdicts: [...verdicts],
        note: `Row ${index + 1} (${row.username}): put together, the whole condition is ${keep ? 'true' : 'false'}, so the row is ${keep ? 'kept' : 'skipped'}.`,
      });
    });
    matched = USERS.filter((_, index) => verdicts[index]);

    if (matched.length === 0) {
      outcome = { kind: 'refused' };
      steps.push({
        phase: 'result',
        line: lines.refuse,
        filled: 2,
        parsed: true,
        values: {},
        verdicts,
        final: true,
        note:
          mode === 'param' && /'/.test(username + password)
            ? 'No row matched, so the server answers "Wrong username or password". The input that fooled the first version was compared letter for letter, quote marks included, and no account has such a name or password.'
            : 'No row matched, so the server answers "Wrong username or password".',
      });
    } else {
      const user = matched[0];
      // A fair login names an account and gives that account's password.
      const breach = !(user.username === username && user.password === password);
      outcome = { kind: 'in', user, rows: matched.length, breach };
      steps.push({
        phase: 'result',
        line: lines.accept,
        filled: 2,
        parsed: true,
        values: {},
        verdicts,
        final: true,
        note: breach
          ? `The query returns ${plural(matched.length, 'row')}. The server takes the first one and logs the visitor in as ${user.username}, although ${user.username}'s password was never typed.`
          : `The query returns ${plural(matched.length, 'row')}: the username and the password both belong to ${user.username}. The server logs the visitor in.`,
      });
    }
  }

  return { trace: { mode, inputs: [username, password], query, origins, bound, tokens, tree, steps, matched, outcome } };
}
