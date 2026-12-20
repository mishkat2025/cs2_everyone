// The SQL injection page: a pretend login form, the query built from it, the
// condition the database reads out of that query, and the rows it keeps.

import { useMemo, useState } from 'react';
import { GlideBand } from '../../components/GlideBand';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Label,
  Legend,
  PageHeader,
  Panel,
  PresetButton,
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { CodeCompare, Reserved, SwitchField, TreeDiagram, clip, type DiagramNode } from './shared';
import { gluedPseudocode, gluedSources, preparedPseudocode, preparedSources } from './sqlCode';
import {
  COLUMNS,
  MAX_INPUT,
  QUERY_PIECES,
  USERS,
  runLogin,
  type CondNode,
  type QueryMode,
  type SqlStep,
  type SqlTrace,
  type Token,
  type Value,
} from './sqlInjection';
import { SQL_START, sqlTrace } from './trace';

const PRESETS = [
  { label: 'A normal login', username: 'alice', password: 'tulip42' },
  { label: 'A wrong password', username: 'alice', password: 'letmein' },
  { label: "Always true: ' OR '1'='1", username: 'nobody', password: "' OR '1'='1" },
  { label: "Comment out the password check: admin'--", username: "admin'--", password: 'anything' },
  { label: "A name with a quote mark: o'brien", username: "o'brien", password: 'shamrock' },
];

const START: SqlStep = SQL_START;

const show = (value: Value) => (typeof value === 'string' ? `'${value}'` : String(value));

/** Turns the condition into boxes for the tree picture, coloured for the step being shown. */
export function toDiagram(node: CondNode, step: SqlStep, trace: SqlTrace, insideCompare = false): DiagramNode {
  const value = step.values[node.id];
  const out: DiagramNode = {
    id: String(node.id),
    label: clip(node.label, 20),
    current: step.focus === node.id,
    stroke: node.role === 'injected' ? 'danger' : 'line',
    // The tree keeps its place from the start, so nothing below it moves when the database reads the query.
    hidden: !step.parsed,
    children: node.children.map((child) => toDiagram(child, step, trace, node.kind === 'compare')),
  };
  if (node.kind === 'column') {
    out.sub = value === undefined ? 'from the row' : clip(show(value), 16);
  } else if (node.kind === 'slot') {
    const filled = step.filled > node.slot!;
    // A slot holds plain text, not SQL, so it is written in double quotes.
    out.sub = filled ? clip(`"${trace.bound[node.slot!]}"`, 16) : 'empty';
    out.fill = filled ? 'plain' : 'raised';
    out.dashed = !filled;
  } else if (node.kind === 'string' && node.role === 'data') {
    out.fill = 'plain';
  }
  // Anything that is true or false for this row shows its answer.
  if (!insideCompare && value !== undefined) {
    const yes = typeof value === 'number' ? value !== 0 : value === true;
    out.fill = yes ? 'done' : 'bar';
    out.flag = { text: yes ? 'true' : 'false', fill: yes ? 'done' : 'bar' };
  }
  return out;
}

// Written out in full so Tailwind can see the class names.
const tokenClass: Record<Token['role'], string> = {
  code: 'border-line-strong bg-raised',
  data: 'border-plain bg-plain-soft',
  injected: 'border-danger bg-danger-soft',
};
const tokenWord: Record<Token['kind'], string> = {
  keyword: 'keyword',
  name: 'name',
  string: 'text',
  number: 'number',
  symbol: 'symbol',
  comment: 'comment',
  slot: 'slot',
};

/** The query string, with the characters the visitor typed marked. */
export function QueryString({ trace, filled }: { trace: SqlTrace; filled: number }) {
  const pieces: { kind: 'template' | 'typed' | 'hole'; text: string; key: string }[] = [];
  if (trace.mode === 'param') {
    pieces.push({ kind: 'template', text: trace.query, key: 'query' });
  } else {
    // Until an input has been pasted in, its place is drawn as an empty hole.
    const names = ['username', 'password'];
    QUERY_PIECES.forEach((text, index) => {
      pieces.push({ kind: 'template', text, key: `piece-${index}` });
      if (index < 2) {
        pieces.push(filled > index ? { kind: 'typed', text: trace.inputs[index], key: names[index] } : { kind: 'hole', text: names[index], key: names[index] });
      }
    });
  }
  return (
    <p className="m-0 font-mono text-base leading-9 font-semibold break-all whitespace-pre-wrap text-ink sm:text-lg sm:leading-10">
      {pieces.map((piece) =>
        piece.kind === 'template' ? (
          <span key={piece.key}>{piece.text}</span>
        ) : piece.kind === 'hole' ? (
          <span key={piece.key} className="rounded-sm border border-dashed border-line-strong px-2 py-0.5 font-normal text-muted">
            {piece.text}
          </span>
        ) : (
          piece.text.length > 0 && (
            <span key={piece.key} className="rounded-sm border border-danger bg-danger-soft px-0.5 py-0.5 transition-colors duration-200">
              {piece.text}
            </span>
          )
        ),
      )}
    </p>
  );
}

/** The two values of a parameterised query, which travel beside the query text. */
export function Slots({ trace, filled }: { trace: SqlTrace; filled: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {trace.bound.map((text, index) => {
        const here = filled > index;
        return (
          <div
            key={index}
            className={cx(
              'min-w-0 rounded-lg border px-3 py-2 transition-colors duration-200',
              here ? 'border-plain bg-plain-soft' : 'border-dashed border-line-strong bg-sunken',
            )}
          >
            <div className="mb-1 flex items-center gap-2 text-sm text-ink-2">
              <Tag>?{index + 1}</Tag>
              {index === 0 ? 'username' : 'password'}
            </div>
            <p className="m-0 min-h-7 font-mono text-base font-semibold break-all whitespace-pre-wrap text-ink">
              {here ? (text.length > 0 ? text : <span className="font-normal text-muted">(empty text)</span>) : <span className="font-normal text-muted">not sent yet</span>}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export function Tokens({ tokens }: { tokens: Token[] }) {
  return (
    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {tokens.map((token) => (
        <li
          key={token.start}
          className={cx(
            'flex max-w-full min-w-9 flex-col items-center rounded-md border px-2 py-1',
            tokenClass[token.role],
            token.kind === 'comment' && 'border-dashed',
          )}
        >
          <span className={cx('font-mono text-base font-semibold break-all whitespace-pre-wrap text-ink', token.kind === 'comment' && 'line-through')}>
            {token.text}
          </span>
          <span className="text-xs text-ink-2">
            {token.kind === 'comment' ? 'ignored' : token.role === 'data' ? 'data' : token.role === 'injected' ? `${tokenWord[token.kind]}, typed` : tokenWord[token.kind]}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function UsersTable({ step }: { step: SqlStep }) {
  return (
    <div className="scroll-thin relative isolate overflow-x-auto">
      {/* The yellow outline marks the row being checked. It lies over the row's own border; the row keeps its tint. */}
      <GlideBand watch={`${step.row}:${USERS.length}`} over className="rounded-md border-2 border-compare" />
      <div className="grid min-w-[23rem] gap-1.5" role="table" aria-label="The users table">
        <div className="grid grid-cols-[2rem_minmax(3rem,1fr)_minmax(6.5rem,1.4fr)_minmax(3.5rem,0.9fr)_4.25rem] gap-2 px-2.5 text-sm text-muted" role="row">
          {COLUMNS.map((column) => (
            <span key={column} role="columnheader" className="font-mono">
              {column}
            </span>
          ))}
          <span role="columnheader">result</span>
        </div>
        {USERS.map((row, index) => {
          const verdict: boolean | undefined = step.verdicts[index];
          const current = step.row === index;
          return (
            <div
              key={row.id}
              role="row"
              data-now={current ? '' : undefined}
              className={cx(
                'grid h-11 grid-cols-[2rem_minmax(3rem,1fr)_minmax(6.5rem,1.4fr)_minmax(3.5rem,0.9fr)_4.25rem] items-center gap-2 rounded-md border-2 px-2 font-mono text-sm font-semibold text-ink transition-colors duration-200',
                verdict ? 'border-done' : 'border-line',
                verdict ? 'bg-done/15' : current ? 'bg-compare/15' : verdict === false ? 'bg-sunken' : 'bg-raised',
              )}
            >
              <span role="cell">{row.id}</span>
              <span role="cell">{row.username}</span>
              <span role="cell" className="truncate">
                {row.password}
              </span>
              <span role="cell">{row.role}</span>
              <span role="cell" className="font-sans font-medium text-ink-2">
                {verdict === undefined ? (current ? 'checking' : '') : verdict ? 'kept' : 'skipped'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SqlInjectionPage() {
  const [username, setUsername] = useState(PRESETS[2].username);
  const [password, setPassword] = useState(PRESETS[2].password);
  const [mode, setMode] = useState<QueryMode>('concat');

  const { trace, error } = useMemo(() => runLogin(username, password, mode), [username, password, mode]);
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? sqlTrace(trace) : undefined), [trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const shown = current ?? START;
  const outcome = trace?.outcome;
  const done = current?.final === true;
  const unsafe = done && outcome !== undefined && (outcome.kind === 'error' || (outcome.kind === 'in' && outcome.breach));
  const injected = trace ? trace.tokens.filter((token) => token.role === 'injected').length : 0;

  const reply = !done || !outcome
    ? 'No reply yet'
    : outcome.kind === 'in'
      ? `Welcome back, ${outcome.user.username}.`
      : outcome.kind === 'refused'
        ? 'Wrong username or password.'
        : 'Error 500: the database reported a syntax error.';

  return (
    <>
      <PageHeader
        tags={['Security', 'Web attacks']}
        title="SQL injection"
        aka="SQLi"
        summary="A login form that glues what you type into a database query lets you rewrite the query. One quote mark is enough to log in without a password, and one change to the code is enough to stop it."
        simplified="The database is a small one written for this page: it reads one SELECT with AND, OR, NOT, = and !=, and no real database is ever queried. The passwords are kept readable so the comparisons can be followed; a real site stores only a slow hash of each one."
        stats={[
          { label: 'Known since', value: '1998' },
          { label: 'Weakness', value: 'CWE-89' },
          { label: 'Cause', value: 'Input glued into SQL' },
          { label: 'Fix', value: 'Placeholders' },
        ]}
      />

      <Card title="The login form of shop.example" subtitle="A pretend shop with four pretend accounts. Nothing leaves this page.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField label="Username" value={username} onChange={setUsername} maxLength={MAX_INPUT + 20} className="min-w-0 flex-1 basis-56" />
          <TextField
            label="Password"
            value={password}
            onChange={setPassword}
            maxLength={MAX_INPUT + 20}
            className="min-w-0 flex-1 basis-56"
            help="Shown as you type, so you can see exactly what is sent."
          />
          <SwitchField label="How the server builds the query" help="The second choice is the defence. Switch it on and run the same input again.">
            <Segmented
              label="How the server builds the query"
              current={mode}
              onChange={setMode}
              options={[
                { id: 'concat', label: 'Glue the input in' },
                { id: 'param', label: 'Parameterised query' },
              ]}
            />
          </SwitchField>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="mt-5 border-t border-line pt-4">
          <p className="m-0 mb-2 text-sm font-medium text-ink-2">Try an input</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <PresetButton
                key={preset.label}
                onClick={() => {
                  setUsername(preset.username);
                  setPassword(preset.password);
                }}
              >
                {preset.label}
              </PresetButton>
            ))}
          </div>
        </div>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-danger">Typed by the visitor</Swatch>
            <Swatch className="bg-plain">Kept as data</Swatch>
            <Swatch className="bg-compare">Being checked</Swatch>
            <Swatch className="bg-done">True, row kept</Swatch>
            <Swatch className="bg-bar">False</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="SQL injection, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout
              code={
                <CodePanel
                  sources={mode === 'concat' ? gluedSources : preparedSources}
                  pseudocode={mode === 'concat' ? gluedPseudocode : preparedPseudocode}
                  line={shown.line}
                />
              }
            >
              <div className="stage-grid flex min-w-0 flex-col gap-5 rounded-xl border border-line p-4 sm:p-5">
                <div>
                  <Label>{mode === 'concat' ? 'The query string the server builds' : 'The query text, sent first'}</Label>
                  <QueryString trace={trace} filled={shown.filled} />
                </div>
                {mode === 'param' && (
                  <div>
                    <Label>The values, sent beside it</Label>
                    <Slots trace={trace} filled={shown.filled} />
                  </div>
                )}
                <div>
                  <Label>How the database splits it up</Label>
                  {trace.tree ? (
                    <Reserved show={shown.parsed} placeholder={<p className="m-0 text-sm text-muted">The database has not read the string yet.</p>}>
                      <Tokens tokens={trace.tokens} />
                    </Reserved>
                  ) : (
                    <p className="m-0 text-sm text-muted">
                      {done ? 'It gave up: the string is not valid SQL.' : 'The database has not read the string yet.'}
                    </p>
                  )}
                </div>
              </div>

              {/* One above the other: side by side, both would have to scroll inside the column beside the code. */}
              <div className="stage-grid min-w-0 rounded-xl border border-line p-4">
                <Label>The condition after WHERE, as the database understands it</Label>
                {trace.tree ? (
                  <div className="relative">
                    <TreeDiagram root={toDiagram(trace.tree, shown, trace)} label="The condition of the query drawn as a tree" />
                    {!shown.parsed && <p className="absolute top-0 left-0 m-0 text-sm text-muted">Nothing yet. It appears when the database reads the query.</p>}
                  </div>
                ) : (
                  <p className="m-0 py-6 text-sm text-muted">
                    {done ? 'There is no condition, because the query could not be read.' : 'Nothing yet. It appears when the database reads the query.'}
                  </p>
                )}
              </div>
              <div className="stage-grid min-w-0 rounded-xl border border-line p-4">
                <Label>The users table</Label>
                <UsersTable step={shown} />
              </div>

              <StepNote error={unsafe}>
                {current ? current.note : 'Press play, or step forward, to watch the server build the query and the database check it against every row.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start xl:grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
                <CounterRow>
                  <Counter label="Rows checked" value={`${shown.verdicts.length} of ${USERS.length}`} />
                  <Counter label="Rows kept" value={shown.verdicts.filter(Boolean).length} />
                  <Counter label="Typed pieces read as SQL" value={shown.parsed || done ? injected : 0} />
                </CounterRow>
                <Panel title="What the visitor sees" hint="shop.example">
                  <p className="m-0 text-base font-semibold text-ink">{reply}</p>
                </Panel>
              </div>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Change the input above to see the steps.</p>
        )}
      </Card>

      <CodeCompare
        title="The bug and the fix, side by side"
        subtitle="The only difference is how the two inputs reach the database."
        versions={[
          {
            title: 'Vulnerable: the input is glued into the query',
            note: "The visitor's text becomes part of the SQL string, so the visitor can write SQL.",
            sources: gluedSources,
            safe: false,
          },
          {
            title: 'Fixed: placeholders and bound values',
            note: 'The SQL is a constant with a question mark for each value. The input is handed over separately and can only ever be a value.',
            sources: preparedSources,
            safe: true,
          },
        ]}
      />

      <HowItWorks
        steps={[
          'A login form sends two pieces of text to the server. The server asks its database one question: is there a row with this username and this password?',
          'If the server writes that question by gluing the text into a string of SQL, the database receives one long string. It has no way to tell which characters the programmer wrote and which the visitor typed.',
          'A quote mark in the input closes the string early. Whatever follows is read as SQL: an OR that is always true, or two dashes that turn the rest of the query into a comment.',
          'The condition now keeps rows it should not, and the server logs the visitor in as the first of them, which is often the administrator.',
          'The fix is a parameterised query. The SQL is sent first with a question mark for each value, and the database works out what it means before any input arrives.',
          "The input then fills the slots. A value in a slot can be compared but never run, so the same attack matches nothing, and a real name such as O'Brien stops causing errors.",
          'Blocking quote marks or escaping them by hand is easy to get wrong. Placeholders remove the problem instead of patching it.',
        ]}
      />
    </>
  );
}
