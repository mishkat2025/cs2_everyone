import type { KeyValues, ParamDef } from '../ciphers/types';
import { ALPHABET } from '../ciphers/util';
import { Button, Field, cx, inputClass } from './ui';

/** A random arrangement of the alphabet, for the substitution cipher's key table. */
function shuffledAlphabet(): string {
  const letters = ALPHABET.toUpperCase().split('');
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  return letters.join('');
}

/** One form field for each part of the cipher's key. */
export function KeyInputs({
  params,
  values,
  onChange,
}: {
  params: ParamDef[];
  values: KeyValues;
  onChange: (id: string, value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
      {params.map((param) => {
        const value = values[param.id] ?? '';
        return (
          // A text key (a keyword, a whole alphabet) gets the full width. Numbers and dropdowns stay small.
          <Field
            key={param.id}
            label={param.label}
            tone="key"
            help={param.help}
            className={param.kind === 'text' ? 'flex-1 basis-72' : undefined}
          >
            {param.kind === 'select' ? (
              <select value={value} onChange={(event) => onChange(param.id, event.target.value)} className={cx(inputClass, 'min-w-28')}>
                {param.options!.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : param.kind === 'number' ? (
              <input
                type="number"
                value={value}
                min={param.min}
                max={param.max}
                onChange={(event) => onChange(param.id, event.target.value)}
                className={cx(inputClass, 'w-28')}
              />
            ) : (
              <span className="flex items-center gap-2">
                <input
                  type="text"
                  value={value}
                  placeholder={param.placeholder}
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(event) => onChange(param.id, event.target.value)}
                  className={cx(inputClass, 'w-full min-w-0')}
                />
                {param.randomAlphabet && <Button onClick={() => onChange(param.id, shuffledAlphabet())}>Random</Button>}
              </span>
            )}
          </Field>
        );
      })}
    </div>
  );
}
