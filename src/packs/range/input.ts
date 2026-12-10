// Reading what the visitor typed on this pack's own pages: a list of values,
// and a list of commands such as "query 2 5, update 3 10, extractMax". No
// React here.

/** A typed minus sign can arrive as a hyphen or as a real minus. Both mean the same. */
const tidy = (text: string) => text.replace(/[−–]/g, '-');

export interface ValueRule {
  min: number;
  max: number;
  minCount: number;
  maxCount: number;
}

/** Reads "4, -1, 2" into numbers, or explains what is wrong with it. */
export function parseValues(text: string, rule: ValueRule): { values?: number[]; error?: string } {
  const parts = tidy(text).split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0) return { error: `Enter between ${rule.minCount} and ${rule.maxCount} whole numbers, separated by commas.` };
  if (parts.length < rule.minCount) return { error: `Enter at least ${rule.minCount} numbers.` };
  if (parts.length > rule.maxCount) return { error: `Use at most ${rule.maxCount} numbers so the picture fits.` };
  const values: number[] = [];
  for (const part of parts) {
    const value = Number(part);
    if (!/^[+-]?\d+$/.test(part) || value < rule.min || value > rule.max) {
      return { error: `"${part}" is not a whole number from ${rule.min} to ${rule.max}.` };
    }
    values.push(value === 0 ? 0 : value);
  }
  return { values };
}

/** One number a command takes. Its limits can depend on n, the number of values. */
export interface ArgRule {
  name: string;
  min: (n: number) => number;
  max: (n: number) => number;
}

/** A command the page understands, for example query with two positions. */
export interface CommandDef {
  name: string;
  args: ArgRule[];
  /** Extra checks once the numbers are in range, for example "the first position must not be after the second". */
  check?: (args: number[], n: number) => string | undefined;
}

export interface Command {
  name: string;
  args: number[];
}

export const MAX_COMMANDS = 12;

/** How a command is written in the list: "query 2 5" or "extractMax". */
export const commandText = (command: Command) => [command.name, ...command.args].join(' ');

/** An example of how to write a command, using numbers that are allowed. */
function example(def: CommandDef, n: number) {
  return [def.name, ...def.args.map((arg) => Math.max(arg.min(n), Math.min(arg.max(n), arg.min(n) + 1)))].join(' ');
}

/**
 * Reads "query 2 5, update 3 10" into commands, or explains what is wrong.
 * An empty list is allowed: the page then only builds the structure.
 */
export function parseCommands(text: string, defs: CommandDef[], n: number): { commands?: Command[]; error?: string } {
  const parts = tidy(text)
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length > MAX_COMMANDS) return { error: `Use at most ${MAX_COMMANDS} operations.` };
  const names = defs.map((def) => def.name).join(', ');
  const commands: Command[] = [];
  for (const part of parts) {
    // "query 2 5" and "query(2 5)" are both accepted. A comma always starts a
    // new command, so the numbers of one command are separated by spaces.
    const words = part.replace(/[()]/g, ' ').split(/\s+/).filter(Boolean);
    if (words.length === 0) return { error: `"${part}" is not an operation. Use: ${names}.` };
    const def = defs.find((d) => d.name.toLowerCase() === words[0].toLowerCase());
    if (!def) return { error: `"${part}" is not an operation. Use: ${names}.` };
    const raw = words.slice(1);
    if (raw.length !== def.args.length) {
      return {
        error:
          def.args.length === 0
            ? `"${def.name}" does not take a number.`
            : `"${def.name}" needs ${def.args.length === 1 ? 'one number' : `${def.args.length} numbers`} (${def.args
                .map((arg) => arg.name)
                .join(', ')}), for example "${example(def, n)}".`,
      };
    }
    const args: number[] = [];
    for (let k = 0; k < raw.length; k++) {
      const rule = def.args[k];
      const value = Number(raw[k]);
      if (!/^[+-]?\d+$/.test(raw[k]) || value < rule.min(n) || value > rule.max(n)) {
        return { error: `In "${part}", ${rule.name} must be a whole number from ${rule.min(n)} to ${rule.max(n)}.` };
      }
      args.push(value === 0 ? 0 : value);
    }
    const problem = def.check?.(args, n);
    if (problem) return { error: `In "${part}", ${problem}` };
    commands.push({ name: def.name, args });
  }
  return { commands };
}

/** A pseudo-random number generator with a seed, so the random examples can be repeated in tests. */
export function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Negative numbers are written with a real minus sign, which is easier to read than a hyphen. */
export const show = (value: number) => (value < 0 ? `−${-value}` : `${value}`);
