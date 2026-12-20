// The cross-site scripting page: a comment is pasted into a pretend forum's
// HTML, the browser's tree of elements is drawn as it grows, and a script in
// that tree walks off with the reader's session. The typed comment is only
// ever shown as text and as boxes in a drawing, never put into the page.

import { useMemo, useState } from 'react';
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
import { COOKIE, EVIL, MAX_COMMENT, POLICY, SITE, runXss, visibleText, type Defence, type PageNode, type XssStep, type XssTrace } from './xss';
import { XSS_START, xssTrace } from './trace';
import { escapedPseudocode, escapedSources, policyPseudocode, policySources, rawPseudocode, rawSources } from './xssCode';

const PRESETS = [
  { label: 'A friendly comment', comment: 'Great post, thanks for sharing.' },
  { label: 'Bold text: <b>', comment: 'I <b>really</b> liked this' },
  { label: 'A script element', comment: 'Nice post. <script>send(document.cookie)</script>' },
  { label: 'Code in an attribute: onerror', comment: '<img src="x" onerror="send(document.cookie)">' },
  { label: 'A harmless less-than sign', comment: 'True when a < b & b > 2' },
];

const START: XssStep = XSS_START;

/** A box of typed text: the stored comment, the escaped comment. */
const textBox = 'm-0 rounded-md border px-3 py-2 font-mono text-base font-semibold break-all whitespace-pre-wrap text-ink transition-colors duration-200';

/** The same box before it has anything in it. */
function EmptyBox({ children }: { children: string }) {
  return (
    <p className={cx(textBox, 'h-full border-dashed border-line-strong')}>
      <span className="font-sans font-normal text-muted">{children}</span>
    </p>
  );
}

const CODE: Record<Defence, { sources: typeof rawSources; pseudocode: string[] }> = {
  none: { sources: rawSources, pseudocode: rawPseudocode },
  escape: { sources: escapedSources, pseudocode: escapedPseudocode },
  csp: { sources: policySources, pseudocode: policyPseudocode },
};

/** Turns the page's nodes into boxes for the tree picture, coloured for the step being shown. */
export function toDiagram(trace: XssTrace, step: XssStep): DiagramNode {
  const { nodes, created, closed } = trace.tree;
  // A node exists once the token that made it has been read.
  const madeBy = new Map<number, number>();
  created.forEach((id, token) => id !== undefined && madeBy.set(id, token));
  const now = step.token === undefined ? undefined : (created[step.token] ?? closed[step.token]);
  const ran = step.phase === 'run';

  const build = (node: PageNode): DiagramNode => {
    const parent = node.parent === undefined ? undefined : nodes[node.parent];
    const out: DiagramNode = {
      id: String(node.id),
      label: '',
      hidden: node.id === 0 ? !step.built : (madeBy.get(node.id) ?? 0) >= step.tokensRead,
      current: now === node.id,
      children: node.children.map((child) => build(nodes[child])),
    };
    if (node.type === 'text') {
      out.label = clip(`"${node.name}"`, 18);
      // The contents of a script are its code, not words on the screen. Code that will never run is grey.
      if (parent?.name === 'script') out.fill = parent.trigger && !step.blocked ? 'danger' : 'bar';
      else if (node.fromComment) out.fill = 'plain';
    } else if (node.type === 'comment') {
      out.label = '<!-- -->';
      out.dashed = true;
      out.fill = 'sunken';
    } else {
      const extra = node.trigger === 'handler' ? ` ${node.handler}` : node.trigger === 'link' ? ' javascript:' : '';
      out.label = clip(`<${node.name}${extra}>`, 20);
      if (node.fromComment) out.stroke = 'danger';
      if (node.trigger) {
        out.fill = step.blocked ? 'bar' : 'danger';
        out.dashed = step.blocked;
        if (step.blocked) out.flag = { text: 'refused', fill: 'raised' };
        else if (ran) out.flag = { text: 'runs', fill: 'raised' };
      } else if (node.inert) {
        out.dashed = true;
        if (step.final) out.flag = { text: 'never runs', fill: 'raised' };
      }
    }
    return out;
  };
  return build(nodes[0]);
}

/** The HTML of the page, token by token, with the characters of the comment underlined. */
export function PageSource({ trace, step }: { trace: XssTrace; step: XssStep }) {
  const [from, to] = trace.span;
  const escaped = trace.defence === 'escape';
  const mark = escaped ? 'bg-plain-soft decoration-plain' : 'bg-danger-soft decoration-danger';
  return (
    <p className="m-0 font-mono text-base leading-9 font-semibold break-all whitespace-pre-wrap text-ink">
      {trace.tokens.map((token, index) => {
        const current = step.token === index;
        // A token can start in the template and end in the comment, so it is cut where the comment begins and ends.
        const cuts = [token.start, ...[from, to].filter((at) => at > token.start && at < token.end), token.end];
        return (
          <span
            key={token.start}
            className={cx('rounded-sm py-1 transition-colors duration-200', current ? 'bg-compare text-on-signal' : index >= step.tokensRead && 'text-ink-2')}
          >
            {cuts.slice(0, -1).map((start, i) => {
              const mine = start >= from && start < to;
              return (
                <span
                  key={start}
                  className={cx(mine && 'underline decoration-2 underline-offset-4', mine && (current ? (escaped ? 'decoration-plain' : 'decoration-danger') : mark))}
                >
                  {trace.html.slice(start, cuts[i + 1])}
                </span>
              );
            })}
          </span>
        );
      })}
    </p>
  );
}

/** Where Alice's session cookie is: in her browser, on Mallory's server, in Mallory's browser. */
export function SessionBoard({ step, safe }: { step: XssStep; safe: boolean }) {
  const cookie = (stolen: boolean) => (
    <span className={cx('inline-block rounded-md px-2 py-1 font-mono text-sm font-semibold break-all text-on-signal', stolen ? 'bg-danger' : 'bg-key')}>{COOKIE}</span>
  );
  const box = 'min-w-0 rounded-lg border-2 bg-raised px-3 py-3 transition-colors duration-200';
  return (
    <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
      <div className={cx(box, step.theft === 1 ? 'border-compare' : safe ? 'border-done' : 'border-line')}>
        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
          Alice's browser <Tag>logged in</Tag>
        </div>
        <p className="m-0 mb-2 text-sm text-ink-2">Cookie jar for {SITE}</p>
        {cookie(false)}
        <p className="m-0 mt-2 min-h-5 text-sm text-ink-2">
          {step.blocked ? 'The script was refused.' : step.theft >= 1 ? 'Read by the injected code.' : safe ? 'Untouched.' : ''}
        </p>
      </div>
      <div className={cx(box, step.theft === 2 ? 'border-compare' : step.theft > 2 ? 'border-danger' : 'border-line')}>
        <div className="mb-2 text-sm font-semibold text-ink">{EVIL}</div>
        <p className="m-0 mb-2 text-sm text-ink-2">Mallory's server has received</p>
        {step.theft >= 2 ? cookie(true) : <span className="inline-block rounded-md border border-dashed border-line-strong px-2 py-1 text-sm text-muted">nothing</span>}
      </div>
      <div className={cx(box, step.theft === 3 ? 'border-danger' : 'border-line')}>
        <div className="mb-2 text-sm font-semibold text-ink">Mallory's browser</div>
        <p className="m-0 mb-2 text-sm text-ink-2">{SITE} thinks this is</p>
        <span
          className={cx(
            'inline-block rounded-md px-2 py-1 text-sm font-semibold',
            step.theft === 3 ? 'bg-danger text-on-signal' : 'border border-dashed border-line-strong text-muted',
          )}
        >
          {step.theft === 3 ? 'Alice' : 'a stranger'}
        </span>
      </div>
    </div>
  );
}

export function XssPage() {
  const [comment, setComment] = useState(PRESETS[2].comment);
  const [defence, setDefence] = useState<Defence>('none');

  const { trace, error } = useMemo(() => runXss(comment, defence), [comment, defence]);
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? xssTrace(trace) : undefined), [trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const shown = current ?? START;
  const done = current?.final === true;
  const stolen = shown.theft > 0;
  const safe = done && !stolen;

  // What has been built so far, for the counters.
  const visible = trace ? trace.tree.created.slice(0, shown.tokensRead).filter((id): id is number => id !== undefined).map((id) => trace.tree.nodes[id]) : [];
  const parsed = trace !== undefined && shown.tokensRead === trace.tokens.length && shown.built;
  const escapedAt = steps.findIndex((step) => step.phase === 'escape') + 1;
  const policyAt = steps.findIndex((step) => step.phase === 'policy') + 1;

  return (
    <>
      <PageHeader
        tags={['Security', 'Web attacks']}
        title="Cross-site scripting"
        aka="XSS"
        summary="A site that pastes a visitor's comment into its own page lets that visitor add to the page. If the comment holds a script, every reader's browser runs it as if the site had written it."
        simplified="The browser here is a small HTML reader written for this page. It follows the HTML standard for tags, attributes, text, comments, the five escapes, script and paragraphs, and leaves out tables, lists and misnested tags. Nothing you type is put into the real page or run."
        stats={[
          { label: 'Named in', value: '2000' },
          { label: 'Weakness', value: 'CWE-79' },
          { label: 'Cause', value: 'Input pasted into HTML' },
          { label: 'Fix', value: 'Escape on output' },
        ]}
      />

      <Card title={`A comment box on ${SITE}`} subtitle="Mallory writes the comment. Alice, who is logged in, reads the page. Both are pretend, and nothing you type is run.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Mallory's comment"
            value={comment}
            onChange={setComment}
            maxLength={MAX_COMMENT + 30}
            className="min-w-0 flex-1 basis-96"
            help={`Up to ${MAX_COMMENT} characters. Tags are welcome: that is the point.`}
          />
          <SwitchField label="What the server does with it" help="The second and third choices are defences. Switch one on and run the same comment again.">
            <Segmented
              label="What the server does with the comment"
              current={defence}
              onChange={setDefence}
              options={[
                { id: 'none', label: 'Paste it in' },
                { id: 'escape', label: 'Escape it first' },
                { id: 'csp', label: 'Add a policy' },
              ]}
            />
          </SwitchField>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="mt-5 border-t border-line pt-4">
          <p className="m-0 mb-2 text-sm font-medium text-ink-2">Try a comment</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <PresetButton key={preset.label} onClick={() => setComment(preset.comment)}>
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
            <Swatch className="bg-compare">Being read now</Swatch>
            <Swatch className="bg-plain">Mallory's text, only shown</Swatch>
            <Swatch className="border-2 border-danger">Mallory's markup</Swatch>
            <Swatch className="bg-danger">Can run code</Swatch>
            <Swatch className="bg-bar">Refused, or never runs</Swatch>
            <Swatch className="bg-key">Session cookie</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Cross-site scripting, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout code={<CodePanel sources={CODE[defence].sources} pseudocode={CODE[defence].pseudocode} line={shown.line} />}>
              <div className="stage-grid flex min-w-0 flex-col gap-4 rounded-xl border border-line p-4 sm:p-5">
                {/* Each box keeps the room it will need from step 0, so the pictures below never jump. */}
                <div>
                  <Label>The comment in the forum's database</Label>
                  <Reserved show={current !== undefined} placeholder={<EmptyBox>Nothing stored yet.</EmptyBox>}>
                    <p className={cx(textBox, 'border-plain bg-plain-soft')}>{trace.comment}</p>
                  </Reserved>
                </div>
                {defence === 'escape' && (
                  <div>
                    <Label>After escaping</Label>
                    <Reserved show={player.step >= escapedAt} placeholder={<EmptyBox>Not escaped yet.</EmptyBox>}>
                      <p className={cx(textBox, 'border-done bg-key-soft')}>{trace.pasted}</p>
                    </Reserved>
                  </div>
                )}
                <div>
                  <Label>The page sent to Alice's browser</Label>
                  {defence === 'csp' && (
                    <Reserved show={player.step >= policyAt} placeholder={null}>
                      <p className="m-0 mb-2 flex flex-wrap items-center gap-2 font-mono text-sm font-semibold break-all text-ink">
                        <Tag>header</Tag>
                        {POLICY}
                      </p>
                    </Reserved>
                  )}
                  <Reserved
                    show={shown.built}
                    placeholder={
                      <p className="m-0 font-mono text-base leading-9 font-semibold break-all text-ink-2">
                        {'<article><b>mallory</b><p>'}
                        <span className="rounded-sm border border-dashed border-line-strong px-2 py-0.5 font-normal text-muted">comment</span>
                        {'</p></article>'}
                      </p>
                    }
                  >
                    <PageSource trace={trace} step={shown} />
                  </Reserved>
                </div>
              </div>

              <div className="stage-grid min-w-0 rounded-xl border border-line p-4">
                <Label>The tree of elements Alice's browser builds from it</Label>
                <div className="relative">
                  <TreeDiagram root={toDiagram(trace, shown)} label="The elements of the page drawn as a tree" />
                  {!shown.built && <p className="absolute top-0 left-0 m-0 text-sm text-muted">Nothing yet. The tree grows as the browser reads the page.</p>}
                </div>
              </div>

              <div className="stage-grid min-w-0 rounded-xl border border-line p-4">
                <Label>Alice's session</Label>
                <SessionBoard step={shown} safe={safe} />
              </div>

              <StepNote error={stolen}>
                {current ? current.note : 'Press play, or step forward, to follow the comment from the database into the page and into the browser.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start xl:grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
                <CounterRow>
                  <Counter label="Nodes in the tree" value={shown.built ? visible.length + 1 : 0} />
                  <Counter label="Made by the comment" value={visible.filter((node) => node.fromComment).length} />
                  <Counter label="Able to run code" value={visible.filter((node) => node.trigger).length} />
                </CounterRow>
                <Panel title="What Alice sees on the screen" hint={SITE}>
                  {parsed ? (
                    <p className="m-0 text-base break-words whitespace-pre-wrap text-ink">
                      <span className="font-bold">mallory</span> {visibleText(trace.tree) || <span className="text-muted">(no words at all)</span>}
                    </p>
                  ) : (
                    <p className="m-0 text-base text-muted">The page is still loading.</p>
                  )}
                </Panel>
              </div>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Change the comment above to see the steps.</p>
        )}
      </Card>

      <CodeCompare
        title="The bug and the fix, side by side"
        subtitle="The fix is one function, called at the moment the text goes into HTML."
        versions={[
          {
            title: 'Vulnerable: the comment is pasted in as typed',
            note: 'Whatever the visitor wrote becomes part of the page, tags and all.',
            sources: rawSources,
            safe: false,
          },
          {
            title: 'Fixed: the comment is escaped first',
            note: 'The five characters that mean something in HTML are replaced, so the browser shows them instead of obeying them.',
            sources: escapedSources,
            safe: true,
          },
        ]}
      />

      <HowItWorks
        steps={[
          'A site that shows what visitors write, such as comments, names or search words, has to put their text into its own HTML.',
          "If the text is pasted in as typed, the browser cannot tell it from the site's own markup. A tag in a comment becomes a real element in the page.",
          "A script element, or an attribute such as onerror, makes the browser run the attacker's code inside the reader's session, with every right the real page has.",
          "That code can read the session cookie, change what the page shows, or send requests in the reader's name. A stored comment attacks everyone who opens the page.",
          'The fix is to escape on output. Whenever text goes into HTML, replace & < > " and \' with &amp; &lt; &gt; &quot; and &#39;. The browser then shows the characters and builds no element.',
          'A Content Security Policy is a second line of defence: a header that tells the browser which scripts may run, so an injected one is refused even where an escape was forgotten.',
          'Marking the session cookie HttpOnly hides it from scripts. That limits the damage, but injected code can still act as the reader, so it is no substitute for escaping.',
        ]}
      />
    </>
  );
}
