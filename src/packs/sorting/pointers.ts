// Pointer names that land on the same bar are joined into one label ("lo, j").
// The shared bar picture stacks one label per name, and two stacked labels are
// taller than the space it keeps for them, so everything below would jump.

export function joinPointers(pointers: Record<string, number>): Record<string, number> {
  const names = new Map<number, string[]>();
  for (const [name, position] of Object.entries(pointers)) names.set(position, [...(names.get(position) ?? []), name]);
  return Object.fromEntries([...names].map(([position, list]) => [list.join(', '), position]));
}
