// Cross-site scripting on a pretend forum. No React here, and nothing the
// visitor types is ever put into the real page as markup.
//
// The server pastes a comment into an HTML template. A small tokenizer and
// tree builder, written for this lesson, then read that HTML the way a browser
// would and produce the tree of elements. The trace shows the tree growing one
// token at a time, and what a script in it could do with the reader's session.
//
// The parser follows the HTML standard for the cases it handles: tags,
// attributes, text, comments, the five escapes, void elements such as <img>,
// <script>, whose contents are taken as raw text up to </script>, and the
// paragraph rules (a <div> or <h1> closes an open <p>, and a </p> with no <p>
// makes an empty one). Tables, lists and misnested formatting tags are left out.

/** 'none': the comment is pasted in as typed. 'escape': special characters are replaced first. 'csp': pasted as typed, but the page carries a Content Security Policy. */
export type Defence = 'none' | 'escape' | 'csp';

export const MAX_COMMENT = 90;
export const MAX_NODES = 22;

/** The pretend people and places. */
export const SITE = 'forum.example';
export const EVIL = 'evil.example';
export const COOKIE = 'session=5f1c9e07';
export const POLICY = "Content-Security-Policy: script-src 'self'";

const BEFORE = '<article><b>mallory</b><p>';
const AFTER = '</p></article>';

const ESCAPES: [string, string][] = [
  ['&', '&amp;'],
  ['<', '&lt;'],
  ['>', '&gt;'],
  ['"', '&quot;'],
  ["'", '&#39;'],
];

/** Replaces the five characters that mean something in HTML with their harmless spellings. */
export function escapeHtml(text: string): string {
  let out = '';
  for (const ch of text) out += ESCAPES.find(([from]) => from === ch)?.[1] ?? ch;
  return out;
}

/** The reverse, as the browser does it when it shows text: &lt; becomes < again. */
export function decodeEntities(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|apos|#39|#x27|#(\d{1,6})|#x([0-9a-fA-F]{1,5}));/g, (whole, name: string, dec?: string, hex?: string) => {
    if (dec !== undefined || hex !== undefined) {
      const code = dec !== undefined ? Number(dec) : parseInt(hex!, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", '#x27': "'" }[name] ?? whole;
  });
}

export interface Attribute {
  name: string;
  value: string;
}

export type HtmlTokenKind = 'open' | 'close' | 'text' | 'comment' | 'dropped';

export interface HtmlToken {
  kind: HtmlTokenKind;
  start: number;
  end: number;
  /** Tag name in lowercase, for open and close tags. */
  name?: string;
  attributes?: Attribute[];
  /** For text: what is shown, with the escapes turned back into characters. */
  text?: string;
}

const VOID = ['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'];
/** Elements whose contents are not parsed as tags: everything up to the closing tag is text. */
const RAW = ['script', 'style', 'textarea', 'title'];

const isLetter = (ch: string | undefined) => ch !== undefined && /[A-Za-z]/.test(ch);
const isSpace = (ch: string | undefined) => ch !== undefined && /[ \t\n\f\r]/.test(ch);

/** Splits HTML into tags, text and comments. */
export function tokenizeHtml(html: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  let i = 0;
  let textStart = -1;

  const flushText = (end: number, raw = false) => {
    if (textStart >= 0 && end > textStart) {
      const source = html.slice(textStart, end);
      tokens.push({ kind: 'text', start: textStart, end, text: raw ? source : decodeEntities(source) });
    }
    textStart = -1;
  };

  while (i < html.length) {
    const next = html[i + 1];
    if (html[i] === '<' && html.startsWith('<!--', i)) {
      flushText(i);
      const close = html.indexOf('-->', i + 4);
      const end = close === -1 ? html.length : close + 3;
      tokens.push({ kind: 'comment', start: i, end, text: html.slice(i + 4, close === -1 ? html.length : close) });
      i = end;
    } else if (html[i] === '<' && (isLetter(next) || (next === '/' && isLetter(html[i + 2])))) {
      flushText(i);
      const closing = next === '/';
      let j = i + (closing ? 2 : 1);
      const nameStart = j;
      while (j < html.length && !isSpace(html[j]) && html[j] !== '/' && html[j] !== '>') j++;
      const name = html.slice(nameStart, j).toLowerCase();
      const attributes: Attribute[] = [];
      let complete = false;
      while (j < html.length) {
        if (html[j] === '>') {
          complete = true;
          j++;
          break;
        }
        if (isSpace(html[j]) || html[j] === '/') {
          j++;
          continue;
        }
        // An attribute: a name, then perhaps = and a value in quotes or bare.
        const attrStart = j;
        while (j < html.length && !isSpace(html[j]) && html[j] !== '=' && html[j] !== '>' && html[j] !== '/') j++;
        // The standard lets a name begin with "=" (a mistake it forgives), so always move on.
        if (j === attrStart) j++;
        const attrName = html.slice(attrStart, j).toLowerCase();
        while (isSpace(html[j])) j++;
        let value = '';
        if (html[j] === '=') {
          j++;
          while (isSpace(html[j])) j++;
          if (html[j] === '"' || html[j] === "'") {
            const quote = html[j];
            const close = html.indexOf(quote, j + 1);
            if (close === -1) {
              j = html.length;
              break;
            }
            value = html.slice(j + 1, close);
            j = close + 1;
          } else {
            const valueStart = j;
            while (j < html.length && !isSpace(html[j]) && html[j] !== '>') j++;
            value = html.slice(valueStart, j);
          }
        }
        if (!attributes.some((attribute) => attribute.name === attrName)) attributes.push({ name: attrName, value: decodeEntities(value) });
      }
      if (!complete) {
        // The page ended inside a tag. A browser throws the unfinished tag away.
        tokens.push({ kind: 'dropped', start: i, end: html.length });
        i = html.length;
        break;
      }
      tokens.push(closing ? { kind: 'close', start: i, end: j, name } : { kind: 'open', start: i, end: j, name, attributes });
      i = j;
      if (!closing && RAW.includes(name)) {
        // Inside <script> nothing is a tag until the matching </script>.
        const rest = html.slice(i).toLowerCase();
        const match = rest.search(new RegExp(`</${name}[ \\t\\n\\f\\r/>]`));
        const end = match === -1 ? html.length : i + match;
        textStart = i;
        flushText(end, name === 'script' || name === 'style');
        i = end;
      }
    } else {
      if (textStart < 0) textStart = i;
      i++;
    }
  }
  flushText(html.length);
  return tokens;
}

export type NodeType = 'element' | 'text' | 'comment';
/** How a node could run code: a script element, an event handler such as onerror, or a javascript: link. */
export type Trigger = 'script' | 'handler' | 'link';
/**
 * Why code in a node will never run: a script the page ended inside (a browser
 * only runs a script once it has read </script>), a script with nothing in it,
 * or an onerror or onload on an image with no address, which never loads or fails.
 */
export type Inert = 'unclosed' | 'empty' | 'no-src';

export interface PageNode {
  id: number;
  type: NodeType;
  /** Element name, or the text of a text node or comment. */
  name: string;
  attributes: Attribute[];
  parent?: number;
  children: number[];
  /** True when the characters that made this node came from the comment. */
  fromComment: boolean;
  trigger?: Trigger;
  /** For a handler: the attribute that holds the code, for example onerror. */
  handler?: string;
  /** Set when the node holds code that can never run. */
  inert?: Inert;
}

export interface TreeResult {
  /** All nodes. Node 0 is the page body. */
  nodes: PageNode[];
  /** For each token: the node it created, or undefined (a close tag usually creates none). */
  created: (number | undefined)[];
  /** For each close tag token: whether it matched an open element. */
  matched: boolean[];
  /** For each close tag token that matched: the element it closed. */
  closed: (number | undefined)[];
  /** For each start tag that cannot sit inside a paragraph: the open <p> it closed first. */
  closedFirst: (number | undefined)[];
}

/** Start tags that close an open <p> first, because a paragraph cannot hold them. */
const CLOSES_P = [
  'address', 'article', 'aside', 'blockquote', 'center', 'details', 'dialog', 'dir', 'div', 'dl', 'fieldset', 'figcaption', 'figure',
  'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'listing', 'main', 'menu', 'nav', 'ol', 'p', 'pre',
  'search', 'section', 'summary', 'ul', 'xmp',
];
/** Elements a search for an open <p> does not look past (the standard's "button scope"). */
const P_SCOPE = ['applet', 'button', 'caption', 'html', 'marquee', 'object', 'table', 'td', 'template', 'th'];
const isHeading = (name: string) => /^h[1-6]$/.test(name);

/** Builds the element tree from the tokens, keeping a stack of the elements that are still open. */
export function buildTree(tokens: HtmlToken[], isFromComment: (offset: number) => boolean): TreeResult {
  const nodes: PageNode[] = [{ id: 0, type: 'element', name: 'body', attributes: [], children: [], fromComment: false }];
  const open = [0];
  const created: (number | undefined)[] = [];
  const matched: boolean[] = [];
  const closed: (number | undefined)[] = [];
  const closedFirst: (number | undefined)[] = [];

  const add = (node: Omit<PageNode, 'id' | 'children' | 'parent'>): PageNode => {
    const parent = open.at(-1)!;
    const full: PageNode = { ...node, id: nodes.length, children: [], parent };
    nodes.push(full);
    nodes[parent].children.push(full.id);
    return full;
  };
  /** Where the nearest open <p> sits on the stack, or -1 when there is none within reach. */
  const openParagraph = () => {
    for (let at = open.length - 1; at > 0; at--) {
      const name = nodes[open[at]].name;
      if (name === 'p') return at;
      if (P_SCOPE.includes(name)) return -1;
    }
    return -1;
  };

  tokens.forEach((token, index) => {
    matched[index] = true;
    created[index] = undefined;
    const fromComment = isFromComment(token.start);
    if (token.kind === 'text') {
      created[index] = add({ type: 'text', name: token.text ?? '', attributes: [], fromComment }).id;
    } else if (token.kind === 'comment') {
      created[index] = add({ type: 'comment', name: token.text ?? '', attributes: [], fromComment }).id;
    } else if (token.kind === 'open') {
      const name = token.name!;
      if (CLOSES_P.includes(name)) {
        const at = openParagraph();
        if (at > 0) {
          closedFirst[index] = open[at];
          open.length = at;
        }
        // A heading straight inside another heading closes that one.
        if (isHeading(name) && isHeading(nodes[open.at(-1)!].name)) open.pop();
      }
      const attributes = token.attributes ?? [];
      const handlers = attributes.filter((attribute) => /^on[a-z]+$/.test(attribute.name));
      const hasAddress = attributes.some((attribute) => attribute.name === 'src' || attribute.name === 'srcset');
      const live = handlers.filter((attribute) => !(name === 'img' && ['onerror', 'onload'].includes(attribute.name) && !hasAddress));
      // A handler that fires by itself is the one an attacker counts on.
      const handler = live.find((attribute) => attribute.name === 'onerror' || attribute.name === 'onload') ?? live[0];
      const link = attributes.find(
        (attribute) => ['href', 'src', 'action', 'formaction'].includes(attribute.name) && /^\s*javascript:/i.test(attribute.value.replace(/[\t\n\r]/g, '')),
      );
      const trigger: Trigger | undefined = name === 'script' ? 'script' : handler ? 'handler' : link ? 'link' : undefined;
      const inert: Inert | undefined = !trigger && handlers.length > 0 ? 'no-src' : undefined;
      const node = add({ type: 'element', name, attributes, fromComment, trigger, handler: handler?.name, inert });
      created[index] = node.id;
      if (!VOID.includes(name)) open.push(node.id);
    } else if (token.kind === 'close') {
      if (token.name === 'p') {
        const at = openParagraph();
        if (at > 0) {
          closed[index] = open[at];
          open.length = at;
        } else {
          // A </p> with no <p> to close: the standard says to make an empty <p> and close it at once.
          created[index] = add({ type: 'element', name: 'p', attributes: [], fromComment }).id;
        }
      } else {
        // Close the nearest open element with this name. If there is none, the tag is ignored.
        let at = open.length - 1;
        while (at > 0 && nodes[open[at]].name !== token.name) at--;
        if (at <= 0) matched[index] = false;
        else {
          closed[index] = open[at];
          open.length = at;
        }
      }
    }
  });

  for (const node of nodes) {
    if (node.trigger !== 'script' || node.attributes.some((attribute) => attribute.name === 'src')) continue;
    const code = node.children.map((child) => nodes[child].name).join('');
    if (code.trim() === '') {
      node.trigger = undefined;
      node.inert = 'empty';
    }
  }
  // Whatever is still open ran into the end of the page. A script in that state never runs.
  for (const id of open) {
    if (nodes[id].trigger === 'script' || nodes[id].inert === 'empty') {
      nodes[id].trigger = undefined;
      nodes[id].inert = 'unclosed';
    }
  }
  return { nodes, created, matched, closed, closedFirst };
}

/** The code a node would run: a script's text, a handler's value or a javascript: address. */
export function codeOf(tree: TreeResult, node: PageNode): string {
  if (node.trigger === 'script' || node.inert === 'unclosed' || node.inert === 'empty') {
    const src = node.attributes.find((attribute) => attribute.name === 'src');
    if (src) return `the file at ${src.value}`;
    return node.children.map((child) => tree.nodes[child].name).join('');
  }
  if (node.trigger === 'handler') return node.attributes.find((attribute) => attribute.name === node.handler)?.value ?? '';
  if (node.inert === 'no-src') return node.attributes.find((attribute) => /^on[a-z]+$/.test(attribute.name))?.value ?? '';
  return node.attributes.find((attribute) => /^\s*javascript:/i.test(attribute.value))?.value ?? '';
}

/** The words of the comment that a reader sees on the screen: its text nodes, apart from code and styles. */
export function visibleText(tree: TreeResult): string {
  return tree.nodes
    .filter((node) => node.type === 'text' && node.fromComment && !['script', 'style', 'title'].includes(tree.nodes[node.parent ?? 0].name))
    .map((node) => node.name)
    .join('');
}

export type Phase = 'store' | 'escape' | 'build' | 'policy' | 'parse' | 'run' | 'blocked' | 'safe';

export interface XssStep {
  phase: Phase;
  /** Line of the pseudocode this step belongs to. */
  line: number;
  note: string;
  /** Whether the finished HTML exists yet. */
  built: boolean;
  /** How many tokens the browser has read. */
  tokensRead: number;
  /** The token being read on this step, if any. */
  token?: number;
  /** 0: the cookie is only in Alice's browser. 1: the script has read it. 2: it has reached evil.example. 3: Mallory is using it. */
  theft: 0 | 1 | 2 | 3;
  /** True once the browser has refused to run the script. */
  blocked: boolean;
  final?: boolean;
}

export type XssOutcome = 'text' | 'markup' | 'stolen' | 'blocked' | 'escaped';

export interface XssTrace {
  defence: Defence;
  comment: string;
  /** What is pasted into the template: the comment itself, or its escaped form. */
  pasted: string;
  html: string;
  /** The part of html that came from the comment: from index a up to, not including, b. */
  span: [number, number];
  tokens: HtmlToken[];
  tree: TreeResult;
  /** The nodes that could run code, in page order. */
  executable: PageNode[];
  /** How many of each special character the escaping replaced. */
  replaced: { from: string; to: string; count: number }[];
  steps: XssStep[];
  outcome: XssOutcome;
}

const PSEUDO = {
  none: { store: 0, build: 1, parse: 2, run: 3 },
  escape: { store: 0, escape: 1, build: 2, parse: 3, run: 4 },
  csp: { store: 0, build: 1, policy: 2, parse: 3, run: 4 },
};

/** Does this address point at the forum itself? Anything without a host of its own does. */
const sameSite = (address: string) => {
  const host = address.trim().match(/^(?:[a-z][a-z0-9+.-]*:)?\/\/([^/?#]*)/i);
  if (host) return host[1].toLowerCase() === SITE;
  return !/^[a-z][a-z0-9+.-]*:/i.test(address.trim());
};

/** The file a script element asks the browser to load, if it names one. */
const fileOf = (node: PageNode) => (node.trigger === 'script' ? node.attributes.find((attribute) => attribute.name === 'src')?.value : undefined);

/** "a" or "an" before a tag name, the way it is read aloud: an <img>, an <h1>, a <p>. */
const an = (name: string) => (/^([aeio]|h[1-6]$)/.test(name) ? 'an' : 'a');
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const quote = (text: string, max = 24) => `"${text.length > max ? `${text.slice(0, max - 1)}…` : text}"`;

/**
 * Posts one comment to the pretend forum and shows the page a reader gets.
 * `error` is set, with no trace, when the comment cannot be used.
 */
export function runXss(comment: string, defence: Defence): { trace?: XssTrace; error?: string } {
  if (comment.trim().length === 0) return { error: 'Type a comment first, for example: Great post, thanks.' };
  if (comment.length > MAX_COMMENT) return { error: `Keep the comment to ${MAX_COMMENT} characters or fewer so the page fits in the picture.` };
  if (/[\r\n\t]/.test(comment)) return { error: 'Keep the comment on one line, with no tabs or line breaks.' };

  const pasted = defence === 'escape' ? escapeHtml(comment) : comment;
  const html = BEFORE + pasted + AFTER;
  const span: [number, number] = [BEFORE.length, BEFORE.length + pasted.length];
  const fromComment = (offset: number) => offset >= span[0] && offset < span[1];
  const tokens = tokenizeHtml(html);
  const tree = buildTree(tokens, fromComment);
  if (tree.nodes.length > MAX_NODES) {
    return { error: `That comment makes ${tree.nodes.length} nodes, too many to draw. Use fewer tags (the picture holds ${MAX_NODES} nodes).` };
  }

  const executable = tree.nodes.filter((node) => node.trigger !== undefined);
  const injectedElements = tree.nodes.filter((node) => node.fromComment && node.type === 'element');
  const replaced = ESCAPES.map(([from, to]) => ({ from, to, count: [...comment].filter((ch) => ch === from).length })).filter((entry) => entry.count > 0);
  const lines = PSEUDO[defence];
  const steps: XssStep[] = [];
  const base = { built: false, tokensRead: 0, theft: 0 as const, blocked: false };

  steps.push({
    ...base,
    phase: 'store',
    line: lines.store,
    note: `Mallory posts her comment on ${SITE}. The server saves all ${plural(comment.length, 'character')} exactly as she typed them.`,
  });

  if (defence === 'escape') {
    steps.push({
      ...base,
      phase: 'escape',
      line: PSEUDO.escape.escape,
      note:
        replaced.length === 0
          ? 'Alice asks for the page. Before the comment goes in, the server looks for the five characters that mean something in HTML: & < > " and \'. This comment has none, so it is left as it is.'
          : `Alice asks for the page. Before the comment goes in, the server replaces the characters that mean something in HTML: ${replaced
              .map((entry) => `${entry.from} becomes ${entry.to} (${entry.count} of them)`)
              .join(', ')}.`,
    });
  }

  steps.push({
    ...base,
    built: true,
    phase: 'build',
    line: lines.build,
    note:
      defence === 'escape'
        ? `The server pastes the escaped comment into its template and sends the page to Alice. The page is ${html.length} characters long and ${pasted.length} of them come from the comment.`
        : `Alice asks for the page. The server pastes the comment into its template, just as it was stored, and sends the result. The page is ${html.length} characters long and ${pasted.length} of them were written by Mallory.`,
  });

  if (defence === 'csp') {
    steps.push({
      ...base,
      built: true,
      phase: 'policy',
      line: PSEUDO.csp.policy,
      note: `Along with the page the server sends a header, ${POLICY}. It tells the browser to run script only from files on ${SITE} itself, and nothing written inside the page.`,
    });
  }

  tokens.forEach((token, index) => {
    const node = tree.created[index] === undefined ? undefined : tree.nodes[tree.created[index]];
    const parent = node?.parent === undefined ? undefined : tree.nodes[node.parent];
    const source = html.slice(token.start, token.end);
    const mine = fromComment(token.start);
    let note: string;
    if (token.kind === 'open' && node) {
      const shut = tree.closedFirst[index];
      note =
        shut === undefined
          ? `The browser reads ${quote(source, 40)} and adds ${an(node.name)} <${node.name}> element inside <${parent!.name}>.`
          : `The browser reads ${quote(source, 40)}. A paragraph cannot hold ${an(node.name)} <${node.name}>, so the browser first closes the open <p>${
              tree.nodes[shut].fromComment ? '' : ", one of the page's own elements,"
            } and then adds the <${node.name}> inside <${parent!.name}>.`;
      if (mine && node.name === 'script') note += ' These characters came from the comment, but the browser cannot know that. To the browser this is a script that belongs to the page.';
      else if (mine && node.trigger === 'handler') note += ` It came from the comment, and its ${node.handler} attribute holds code that runs when that event happens.`;
      else if (mine && node.trigger === 'link') note += ' It came from the comment, and its address starts with javascript:, so following it runs code.';
      else if (mine && node.inert === 'no-src') note += ' It came from the comment and carries code in an event attribute, but an image with no src never loads or fails, so that event never happens.';
      else if (mine) note += ' It came from the comment: Mallory has added an element of her own to the page.';
    } else if (token.kind === 'text' && node) {
      const inScript = parent?.name === 'script';
      const decoded = token.text !== source;
      note = !inScript
        ? `The browser reads ${plural(source.length, 'character')} of text and adds a text node inside <${parent!.name}>. Text is shown on the screen and never run.`
        : parent!.inert === 'unclosed'
          ? `No </script> follows, so everything to the end of the page, ${plural(source.length, 'character')}, becomes the code of the script, the page's own closing tags included.`
          : `Everything up to </script> is taken as the code of the script, ${plural(source.length, 'character')} of it.`;
      if (decoded && !inScript) note += ` For display it turns each escape back into its character, so the reader sees ${quote(token.text ?? '', 30)}. It is still only text.`;
    } else if (token.kind === 'close' && node) {
      note = `${quote(source)} has no open <p> to close. For this one tag the standard says to add an empty <p> inside <${parent!.name}> and close it at once, so an empty paragraph appears.`;
    } else if (token.kind === 'close') {
      note = tree.matched[index]
        ? `${quote(source)} closes the <${token.name}> element. What follows goes outside it.`
        : `${quote(source)} has no open <${token.name}> to close, so the browser ignores it.`;
      if (mine && tree.matched[index] && !injectedElements.some((element) => element.name === token.name)) {
        note += " This closing tag came from the comment: it has ended one of the page's own elements early.";
      }
    } else if (token.kind === 'comment') {
      note = `The browser reads an HTML comment, ${plural(source.length, 'character')} long. It is kept in the tree but never shown.`;
    } else {
      note = `The page ends in the middle of a tag: ${quote(source, 30)} never reaches its closing >. The browser throws the unfinished tag away.`;
    }
    steps.push({ ...base, built: true, phase: 'parse', line: lines.parse, tokensRead: index + 1, token: index, note });
  });

  const after = { built: true, tokensRead: tokens.length, blocked: false };
  // The first node that will really do something. A script file on the forum itself loads nothing (there is
  // no such file), so any other code in the tree comes first.
  const first = executable.find((node) => !(fileOf(node) !== undefined && sameSite(fileOf(node)!))) ?? executable[0];
  let outcome: XssOutcome;
  const how = first
    ? first.trigger === 'script'
      ? 'a script element'
      : first.trigger === 'handler'
        ? `an ${first.handler} handler on <${first.name}>`
        : `a javascript: link on <${first.name}>`
    : '';
  const when = first
    ? first.trigger === 'script'
      ? 'The browser runs it as soon as it is read.'
      : first.trigger === 'handler'
        ? first.handler === 'onerror' || first.handler === 'onload'
          ? 'The event happens by itself while the page loads.'
          : 'It runs when Alice sets off the event, and an attacker picks an event that is hard to avoid.'
        : first.name === 'iframe' || first.name === 'frame'
          ? 'A frame opens its address as soon as the page loads, so the code runs at once.'
          : first.name === 'a' || first.name === 'area'
            ? 'It runs when Alice follows the link.'
            : 'It runs when Alice clicks it.'
    : '';

  // A script element may name a file to load instead of holding its code.
  const scriptFile = first ? fileOf(first) : undefined;
  const ownFile = scriptFile !== undefined && sameSite(scriptFile);
  // The theft below is what an attacker's code does. Say so plainly when the typed code does something else.
  const code = first ? codeOf(tree, first) : '';
  const readsCookie = scriptFile !== undefined || /cookie/i.test(code);
  const dud = tree.nodes.find((node) => node.fromComment && node.inert !== undefined);
  const dudNote: Record<Inert, string> = {
    unclosed:
      "The <script> never runs. A browser runs a script only once it has read the closing </script>, and the page ended first. On the way, Mallory's tag swallowed the rest of the page. With a closing tag in the comment, the script would have run.",
    empty: "The <script> is empty, so there is nothing to run. Mallory's tags still got into the page: with code between them, the script would have run.",
    'no-src':
      "The code in the image's event attribute never runs: with no src, the image never loads or fails, so the event never happens. Mallory's tag still got into the page, and with an address that fails to load the code would run at once.",
  };

  if (defence === 'escape') {
    outcome = 'escaped';
    steps.push({
      ...after,
      theft: 0,
      phase: 'safe',
      line: PSEUDO.escape.run,
      final: true,
      note: 'The whole comment is one text node. Alice sees it on the screen exactly as Mallory typed it, and there is nothing in the tree to run. Her session cookie stays where it is.',
    });
  } else if (!first) {
    outcome = injectedElements.length > 0 ? 'markup' : 'text';
    steps.push({
      ...after,
      theft: 0,
      phase: 'safe',
      line: lines.run,
      final: true,
      note: dud
        ? dudNote[dud.inert!]
        : injectedElements.length > 0
          ? `Nothing here runs, but ${plural(injectedElements.length, 'element')} in the tree ${injectedElements.length === 1 ? 'was' : 'were'} written by Mallory, not by the site. A script would have got in the same way.`
          : 'This comment had no markup in it, so it became one text node and nothing ran. The page is still unsafe: it would have accepted a script just as readily.',
    });
  } else if (ownFile) {
    // A script file on the forum itself: the policy allows it, and there is no such file to run.
    outcome = 'markup';
    steps.push({
      ...after,
      theft: 0,
      phase: 'safe',
      line: lines.run,
      final: true,
      note:
        defence === 'csp'
          ? `The script asks for a file on ${SITE} itself, and the policy allows files from there. No such file exists on this pretend forum, so nothing runs. If Mallory could also upload a file to the site, this policy would not stop her.`
          : `The script asks for the file ${quote(scriptFile ?? '', 30)} on ${SITE} itself. No such file exists on this pretend forum, so nothing runs this time. If Mallory could upload a file there, it would run with every right the page has.`,
    });
  } else if (defence === 'csp') {
    outcome = 'blocked';
    steps.push({
      ...after,
      theft: 0,
      blocked: true,
      phase: 'blocked',
      line: PSEUDO.csp.run,
      note:
        scriptFile !== undefined
          ? `The tree holds ${how} that the site never wrote. It asks for a script file from another site. The policy allows script files from ${SITE} only, so the browser refuses to fetch it.`
          : `The tree holds ${how} that the site never wrote. Before running it the browser checks the policy. Code written inside the page is not a script file from ${SITE}, so the browser refuses to run it.`,
    });
    steps.push({
      ...after,
      theft: 0,
      blocked: true,
      phase: 'blocked',
      line: PSEUDO.csp.run,
      final: true,
      note: "Nothing ran and the cookie never left. Mallory's markup is still in the page, though. The policy is a safety net for the day escaping is forgotten somewhere, not a replacement for it.",
    });
  } else {
    outcome = 'stolen';
    steps.push({
      ...after,
      theft: 0,
      phase: 'run',
      line: lines.run,
      note: `The tree holds ${how} that the site never wrote. ${when} It runs inside Alice's browser with every right the real ${SITE} page has.`,
    });
    steps.push({
      ...after,
      theft: 1,
      phase: 'run',
      line: lines.run,
      note: readsCookie
        ? `Code on a page can read what the page can read. This code reads Alice's session cookie, ${COOKIE}, the value that tells ${SITE} she is logged in.`
        : `This code only says ${quote(code.trim(), 30)}, but Mallory can write anything there, and code on a page can read what the page can read. A real attack reads Alice's session cookie, ${COOKIE}, the value that tells ${SITE} she is logged in.`,
    });
    steps.push({
      ...after,
      theft: 2,
      phase: 'run',
      line: lines.run,
      note: `It sends the cookie to ${EVIL}, a server Mallory controls. Alice sees an ordinary comment and notices nothing.`,
    });
    steps.push({
      ...after,
      theft: 3,
      phase: 'run',
      line: lines.run,
      final: true,
      note: `Mallory puts the cookie into her own browser. ${SITE} now treats her as Alice: she can read Alice's messages and post in her name, without ever learning the password.`,
    });
  }

  return { trace: { defence, comment, pasted, html, span, tokens, tree, executable, replaced, steps, outcome } };
}
