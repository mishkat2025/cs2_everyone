// Small building blocks shared by the bigger components.

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { isAnyPlaying, subscribePlaying } from '../engine/player';
import type { Mode } from '../ciphers/types';

/** The three colour roles: plaintext (blue), ciphertext (orange), key (green). */
export type Tone = 'plain' | 'cipher' | 'key';

// Tailwind only generates classes it can see written out in full,
// so the class names are listed here instead of being built from strings.
export const softTone: Record<Tone, string> = {
  plain: 'bg-plain-soft border-plain',
  cipher: 'bg-cipher-soft border-cipher',
  key: 'bg-key-soft border-key',
};
export const ringTone: Record<Tone, string> = {
  plain: 'ring-plain',
  cipher: 'ring-cipher',
  key: 'ring-key',
};
export const dotTone: Record<Tone, string> = {
  plain: 'bg-plain',
  cipher: 'bg-cipher',
  key: 'bg-key',
};

/** When encrypting, the input is plaintext and the output is ciphertext. Decrypting swaps them. */
export const inputTone = (mode: Mode): Tone => (mode === 'encrypt' ? 'plain' : 'cipher');
export const outputTone = (mode: Mode): Tone => (mode === 'encrypt' ? 'cipher' : 'plain');
export const inputName = (mode: Mode) => (mode === 'encrypt' ? 'Plaintext' : 'Ciphertext');
export const outputName = (mode: Mode) => (mode === 'encrypt' ? 'Ciphertext' : 'Plaintext');

/** Joins class names, skipping any that are false or undefined. */
export const cx = (...classes: (string | false | undefined)[]) => classes.filter(Boolean).join(' ');

/** The look shared by every text box, number box and dropdown. Add a width (w-28, w-full ...) beside it. */
export const inputClass =
  'h-10 rounded-lg border border-line-strong bg-sunken px-3 font-mono text-sm text-ink placeholder:text-muted';

export function Card({
  title,
  subtitle,
  action,
  bodyClassName,
  children,
}: {
  title?: string;
  /** One short line under the title. */
  subtitle?: string;
  action?: ReactNode;
  /** Extra classes for the area under the title, for example to lay it out in columns. */
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-surface">
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3 sm:px-6">
          <div className="min-w-0">
            {title && <h2 className="m-0 text-base font-bold tracking-tight text-ink">{title}</h2>}
            {subtitle && <p className="m-0 mt-0.5 text-sm text-muted">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cx('p-5 sm:p-6', bodyClassName)}>{children}</div>
    </section>
  );
}

/** A small heading inside a card. */
export function Label({ children }: { children: ReactNode }) {
  return <h3 className="m-0 mb-2 text-sm font-semibold text-ink-2">{children}</h3>;
}

/** A letter (or pair of letters) in a coloured box. */
export function Chip({ tone, children, large }: { tone: Tone; children: ReactNode; large?: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex items-center justify-center rounded-md border font-mono font-semibold text-ink',
        large ? 'h-10 min-w-10 px-2 text-xl' : 'h-7 min-w-7 px-1.5 text-sm',
        softTone[tone],
      )}
    >
      {children}
    </span>
  );
}

/** A coloured square with a label: shows which colour means what. */
export function LegendDot({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <Swatch className={dotTone[tone]}>{children}</Swatch>;
}

/**
 * One entry of a colour key. Pass the fill as a class written out in full,
 * for example <Swatch className="bg-compare">Comparing</Swatch>.
 */
export function Swatch({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-ink-2">
      <span className={cx('h-3 w-3 rounded-sm', className)} />
      {children}
    </span>
  );
}

/** A row of swatches, used as the `action` of a card. */
export function Legend({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-x-4 gap-y-1">{children}</div>;
}

export function Button({
  children,
  onClick,
  disabled,
  label,
  primary,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Extra classes, for example a larger size on touch screens. */
  className?: string;
  /** Read by screen readers and shown as a tooltip. Needed for icon-only buttons. */
  label?: string;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cx(
        // A button dips slightly while it is pressed, so a tap is felt even when nothing else changes.
        'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-semibold transition-[color,background-color,border-color,scale] duration-(--duration-fast) ease-(--ease-standard) enabled:active:scale-[0.96] enabled:active:duration-(--duration-instant) disabled:opacity-35',
        primary
          ? 'border-accent bg-accent text-on-accent hover:brightness-105'
          : 'border-line-strong bg-raised text-ink hover:border-muted hover:bg-sunken',
        className,
      )}
    >
      {children}
    </button>
  );
}

/** The top of every topic page: where it sits, title, summary and key facts. */
export function PageHeader({
  tags,
  title,
  aka,
  summary,
  stats,
  simplified,
}: {
  /** The area and group, shown as a breadcrumb trail. */
  tags: string[];
  title: string;
  aka?: string;
  summary: string;
  /** Short facts shown beside the summary, for example the running time. */
  stats?: { label: string; value: string }[];
  /**
   * What this teaching version leaves out or makes smaller than the real thing, in one or two sentences.
   * Every toy demonstration says it, so a small number is never mistaken for a safe one.
   */
  simplified?: string;
}) {
  return (
    <header className="grid gap-x-12 gap-y-6 pb-1 2xl:grid-cols-[minmax(42rem,1fr)_auto] 2xl:items-end">
      <div className="min-w-0">
        <p className="m-0 flex flex-wrap items-center gap-2 text-sm font-medium text-muted">
          {/* The square takes the colour of the area this page belongs to. */}
          <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-area" />
          {tags.map((tag, i) => (
            <span key={tag} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              <span className={i === tags.length - 1 ? 'text-ink-2' : undefined}>{tag}</span>
            </span>
          ))}
        </p>
        <h1 className="mt-3 mb-0 text-4xl leading-[1.05] font-extrabold tracking-tight text-ink sm:text-5xl">{title}</h1>
        {aka && <p className="mt-2 mb-0 text-sm text-muted">Also called: {aka}</p>}
        <p className="mt-4 mb-0 max-w-[68ch] text-lg leading-relaxed text-ink-2">{summary}</p>
        {simplified && (
          <p className="mt-4 mb-0 max-w-[68ch] rounded-lg border-l-4 border-compare bg-sunken px-4 py-2.5 text-sm leading-relaxed text-ink-2">
            <span className="font-semibold text-ink">Simplified for learning. </span>
            {simplified}
          </p>
        )}
      </div>
      {stats && stats.length > 0 && (
        <dl className="m-0 flex flex-wrap gap-x-7 gap-y-4">
          {stats.map((stat) => (
            <div key={stat.label} className="border-l-2 border-line-strong pl-3">
              <dt className="text-sm text-muted">{stat.label}</dt>
              <dd className="m-0 mt-0.5 font-mono text-lg leading-tight font-semibold text-ink">{stat.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </header>
  );
}

export function Tabs<T extends string>({
  tabs,
  current,
  onChange,
}: {
  tabs: { id: T; label: string }[];
  current: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-x-6 border-b border-line" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={current === tab.id}
          onClick={() => onChange(tab.id)}
          className={cx(
            '-mb-px border-b-[3px] py-2.5 text-base font-semibold transition-colors',
            current === tab.id ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink',
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A row of two or three choices where exactly one is on, for example
 * Encrypt / Decrypt. For more choices use a <select>.
 */
export function Segmented<T extends string>({
  options,
  current,
  onChange,
  label,
}: {
  options: { id: T; label: string }[];
  current: T;
  onChange: (id: T) => void;
  /** Read by screen readers: what is being chosen. */
  label: string;
}) {
  return (
    <div className="inline-flex rounded-lg border border-line-strong bg-sunken p-0.5" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={current === option.id}
          onClick={() => onChange(option.id)}
          className={cx(
            'h-8 rounded-md px-3.5 text-sm font-semibold transition-colors',
            current === option.id ? 'bg-accent text-on-accent' : 'text-muted hover:text-ink',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A form control with its label above and an optional hint below. */
export function Field({
  label,
  help,
  tone,
  className,
  children,
}: {
  label: string;
  help?: string;
  /** Shows a coloured square beside the label: which colour this value has in the picture. */
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cx('block min-w-0', className)}>
      <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink">
        {tone && <span className={cx('h-3 w-3 rounded-sm', dotTone[tone])} />}
        {label}
      </span>
      {children}
      {help && <span className="mt-1.5 block text-sm text-muted">{help}</span>}
    </label>
  );
}

/** A labelled number input. The value stays a string so it can be empty while the user types. */
export function NumberField({
  label,
  value,
  onChange,
  tone = 'key',
  help,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  tone?: Tone;
  help?: string;
}) {
  return (
    <Field label={label} tone={tone} help={help} className="max-w-52">
      <input type="number" value={value} onChange={(event) => onChange(event.target.value)} className={cx(inputClass, 'w-28')} />
    </Field>
  );
}

/** A labelled one-line text input. */
export function TextField({
  label,
  value,
  onChange,
  tone,
  help,
  placeholder,
  className,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  tone?: Tone;
  help?: string;
  placeholder?: string;
  /** Sizes the whole field, for example "flex-1 basis-72". The input fills it. */
  className?: string;
  maxLength?: number;
}) {
  return (
    <Field label={label} tone={tone} help={help} className={className}>
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        spellCheck={false}
        autoComplete="off"
        className={cx(inputClass, 'w-full min-w-0')}
      />
    </Field>
  );
}

/** A labelled dropdown. */
export function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
  help,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { id: T; label: string }[];
  help?: string;
}) {
  return (
    <Field label={label} help={help}>
      <select value={value} onChange={(event) => onChange(event.target.value as T)} className={cx(inputClass, 'font-sans')}>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** A small button used for presets and examples. */
export function PresetButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border border-line-strong bg-raised px-2.5 py-1.5 text-left text-sm font-medium text-ink-2 transition-colors hover:border-accent-ink hover:text-ink"
    >
      {children}
    </button>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-3 mb-0 rounded-lg border border-danger bg-danger-soft px-3 py-2 text-sm text-ink">
      {children}
    </p>
  );
}

/**
 * The sentence that says what the current step is doing. It sits under the
 * picture and is read out by screen readers when it changes, except while the simulation is playing by itself.
 */
export function StepNote({ children, error }: { children: ReactNode; error?: boolean }) {
  // Screen readers are told about a new explanation when the visitor steps, pauses or reaches the end.
  // While a simulation plays by itself they are left in peace: reading every step aloud would never stop.
  const playing = useSyncExternalStore(subscribePlaying, isAnyPlaying, () => false);
  const note = useRef<HTMLParagraphElement>(null);
  const heard = useRef<string | undefined>(undefined);
  const [spoken, setSpoken] = useState('');
  useEffect(() => {
    if (playing) {
      // Forget what was read out, so the step the playing stops on is news even if it was read before.
      heard.current = '';
      setSpoken('');
      return;
    }
    const text = note.current?.textContent ?? '';
    // The text a page opens with is not news, so it is not read out.
    if (heard.current !== undefined && heard.current !== text) setSpoken(text);
    heard.current = text;
  });
  // Once it has been read out, the hidden copy is emptied, so the sentence is not on the page twice.
  useEffect(() => {
    if (!spoken) return;
    const timer = setTimeout(() => setSpoken(''), 1000);
    return () => clearTimeout(timer);
  }, [spoken]);

  return (
    <>
      {/* Before the paragraph and out of the layout, so the spacing of the page does not change. */}
      <span role="status" aria-live="polite" className="sr-only">
        {spoken}
      </span>
      <p
        ref={note}
        className={cx(
          'm-0 min-h-[3.25rem] rounded-lg border-l-4 px-4 py-3 text-base leading-relaxed text-ink',
          error ? 'border-danger bg-danger-soft' : 'border-accent bg-accent-soft',
        )}
      >
        {children}
      </p>
    </>
  );
}

/** A running total, for example the number of comparisons so far. Put several in a <CounterRow>. */
export function Counter({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 border-l-2 border-line-strong pl-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="m-0 font-mono text-2xl leading-tight font-semibold text-ink tabular-nums">{value}</dd>
    </div>
  );
}

export function CounterRow({ children }: { children: ReactNode }) {
  return <dl className="m-0 flex flex-wrap gap-x-8 gap-y-3">{children}</dl>;
}

/** A titled box inside a picture, for example "Queue" or "Results so far". */
export function Panel({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-sunken px-4 py-3">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="m-0 text-sm font-semibold text-ink-2">{title}</h3>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/**
 * The two-column body of a "Step by step" card: the picture on the left and
 * the code on the right. Below 2xl (1536px) the code drops underneath, so the
 * picture always gets the whole width of a laptop screen.
 */
export function SimLayout({ children, code }: { children: ReactNode; code?: ReactNode }) {
  if (!code) return <div className="flex min-w-0 flex-col gap-4">{children}</div>;
  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] min-[1800px]:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
      {code}
    </div>
  );
}

/** The closing card of a topic page: the idea in a few numbered steps. */
export function HowItWorks({ steps, title = 'How it works', children }: { steps: string[]; title?: string; children?: ReactNode }) {
  return (
    <Card title={title} bodyClassName={children ? 'lg:flex lg:items-start lg:gap-10' : undefined}>
      {children}
      <ol className="m-0 max-w-[72ch] flex-1 list-decimal space-y-2.5 pl-5 text-base leading-relaxed text-ink-2 marker:font-semibold marker:text-accent-ink">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </Card>
  );
}
