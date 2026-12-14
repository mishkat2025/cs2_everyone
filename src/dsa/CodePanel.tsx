// The code beside the animation: pseudocode or real code in Python, Java,
// C++ or C. The lines that belong to the current step are highlighted.

import { Fragment, useEffect, useRef, useState } from 'react';
import { getMotionPreference } from '../motion';
import { CheckIcon, CopyIcon } from '../components/Icons';
import { cx } from '../components/ui';
import { LANGUAGES, parseCode, type CodeLine, type Language, type Sources } from './code';

const KEYWORDS: Record<Language, string[]> = {
  pseudocode: ['for', 'from', 'to', 'down', 'while', 'if', 'else', 'return', 'and', 'or', 'stop', 'swap', 'loop', 'error', 'each'],
  python: [
    'class', 'def', 'return', 'if', 'elif', 'else', 'for', 'in', 'while', 'and', 'or', 'not', 'is', 'break', 'continue', 'raise',
    'True', 'False', 'None',
  ],
  java: ['class', 'static', 'return', 'if', 'else', 'for', 'while', 'break', 'continue', 'new', 'throw', 'this', 'true', 'false', 'null'],
  cpp: [
    'struct', 'static', 'return', 'if', 'else', 'for', 'while', 'break', 'continue', 'new', 'delete', 'throw', 'true', 'false',
    'nullptr', 'const', 'auto',
  ],
  c: ['struct', 'typedef', 'return', 'if', 'else', 'for', 'while', 'break', 'continue', 'const', 'NULL'],
};
const TYPES = [
  'int', 'long', 'char', 'void', 'boolean', 'bool', 'byte', 'string', 'String', 'StringBuilder', 'vector', 'Node',
  'uint8_t', 'uint32_t', 'uint64_t', 'size_t',
];

/** Splits one line into coloured pieces: comments, numbers, keywords, types and function names. */
function highlight(line: string, language: Language) {
  const comment = language === 'python' ? '#' : language === 'pseudocode' ? null : '//';
  const at = comment ? line.indexOf(comment) : -1;
  const body = at >= 0 ? line.slice(0, at) : line;
  const pieces: { text: string; className?: string }[] = [];
  const token = /("[^"]*")|\b(0x[0-9a-fA-F]+|\d+)\b|\b([A-Za-z_]\w*)\b(\s*\()?/g;
  let last = 0;
  for (let match = token.exec(body); match; match = token.exec(body)) {
    if (match.index > last) pieces.push({ text: body.slice(last, match.index) });
    const [whole, text, number, word, call] = match;
    if (text) pieces.push({ text, className: 'tok-string' });
    else if (number) pieces.push({ text: number, className: 'tok-number' });
    else if (KEYWORDS[language].includes(word)) pieces.push({ text: whole, className: 'tok-keyword' });
    else if (TYPES.includes(word) && language !== 'pseudocode') pieces.push({ text: whole, className: 'tok-type' });
    else if (call) {
      pieces.push({ text: word, className: 'tok-fn' });
      pieces.push({ text: call });
    } else pieces.push({ text: whole });
    last = match.index + whole.length;
  }
  if (last < body.length) pieces.push({ text: body.slice(last) });
  if (at >= 0) pieces.push({ text: line.slice(at), className: 'tok-comment' });
  return pieces;
}

/** The language the visitor picked last time, remembered across topics. */
function savedLanguage(): Language {
  try {
    const saved = localStorage.getItem('code-language');
    if (LANGUAGES.some((language) => language.id === saved)) return saved as Language;
  } catch {
    // Storage can be blocked. Fall back to the default.
  }
  return 'pseudocode';
}

export function CodePanel({
  sources,
  pseudocode,
  line,
  tall,
}: {
  /** The real code, one snippet per language, with "@@N" markers. */
  sources: Sources;
  /** Left out on pages that have no pseudocode: the Pseudocode tab is then hidden. */
  pseudocode?: string[];
  /** The pseudocode line of the step being shown, or -1 when nothing is highlighted. */
  line: number;
  /** Gives the code more room, for pages where it is read on its own rather than beside an animation. */
  tall?: boolean;
}) {
  const [saved, setLanguage] = useState<Language>(savedLanguage);
  // Without pseudocode, a visitor whose last choice was "Pseudocode" sees the first real language.
  const options = pseudocode ? LANGUAGES : LANGUAGES.filter((option) => option.id !== 'pseudocode');
  const language = options.some((option) => option.id === saved) ? saved : options[0].id;
  const [copied, setCopied] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  const lines: CodeLine[] =
    language === 'pseudocode'
      ? (pseudocode ?? []).map((text, index) => ({ text, step: index }))
      : parseCode(sources[language]);

  const choose = (next: Language) => {
    setLanguage(next);
    try {
      localStorage.setItem('code-language', next);
    } catch {
      // Not remembered this time; the choice still applies.
    }
  };

  const copy = () => {
    navigator.clipboard.writeText(lines.map((l) => l.text).join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  // Scroll the code box (not the page) so the highlighted line stays in view.
  useEffect(() => {
    const box = scroller.current;
    const first = box?.querySelector<HTMLElement>('[data-current="true"]');
    if (!box || !first) return;
    const top = first.offsetTop;
    if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 40) {
      box.scrollTo({ top: Math.max(0, top - box.clientHeight / 3), behavior: getMotionPreference() === 'full' ? 'smooth' : 'auto' });
    }
  }, [line, language]);

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-sunken">
      <div className="flex items-center justify-between gap-2 border-b border-line px-2">
        <div className="scroll-thin flex gap-1 overflow-x-auto" role="tablist" aria-label="Code language">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={language === option.id}
              onClick={() => choose(option.id)}
              className={cx(
                '-mb-px border-b-[3px] px-2.5 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors',
                language === option.id ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={copy}
          aria-label="Copy the code"
          title="Copy the code"
          className="flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium text-muted transition-colors hover:bg-raised hover:text-ink"
        >
          {copied ? <CheckIcon /> : <CopyIcon />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <div ref={scroller} className={cx('scroll-thin relative overflow-auto py-2', tall ? 'max-h-[38rem]' : 'max-h-[30rem]')}>
        <table className="w-full border-collapse font-mono text-[0.8125rem] leading-6">
          <tbody>
            {lines.map((codeLine, index) => {
              const current = codeLine.step !== undefined && codeLine.step === line;
              return (
                <tr key={index} data-current={current} className={cx('transition-colors', current && 'bg-accent-soft')}>
                  <td
                    className={cx(
                      'w-9 border-l-[3px] pr-3 pl-2 text-right align-top text-xs text-muted tabular-nums select-none',
                      current ? 'border-accent' : 'border-transparent',
                    )}
                  >
                    {index + 1}
                  </td>
                  <td
                    className={cx(
                      'pr-4',
                      // Pseudocode is prose-like, so it wraps. Real code keeps its indentation and scrolls.
                      language === 'pseudocode' ? 'whitespace-pre-wrap' : 'whitespace-pre',
                      current ? 'text-ink' : 'text-ink-2',
                    )}
                  >
                    {highlight(codeLine.text, language).map((piece, i) => (
                      <Fragment key={i}>
                        {piece.className ? <span className={piece.className}>{piece.text}</span> : piece.text}
                      </Fragment>
                    ))}
                    {codeLine.text === '' && ' '}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
