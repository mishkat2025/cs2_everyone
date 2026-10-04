import { describe, expect, it } from 'vitest';
import { LANGUAGES, parseCode, type Language } from '../dsa/code';
import { bfs, dfs, parseGraph, traversals } from './traversals';

const graphOf = (text: string) => parseGraph(text).graph!;
const orderOf = (steps: { order: string[] }[]) => steps.at(-1)!.order.join('');

const branching = 'A-B, A-C, B-D, B-E, C-F, E-F, F-G';

describe('reading a graph', () => {
  it('builds sorted neighbour lists in both directions', () => {
    expect(graphOf('b-a, A-C, c-b')).toEqual({ A: ['B', 'C'], B: ['A', 'C'], C: ['A', 'B'] });
  });

  it('ignores an edge written twice', () => {
    expect(parseGraph('A-B, B-A, A-B').edges).toEqual([['A', 'B']]);
  });

  it('explains what is wrong', () => {
    expect(parseGraph('').error).toMatch(/Enter some edges/);
    expect(parseGraph('A-B, C').error).toMatch(/not an edge/);
    expect(parseGraph('A-A').error).toMatch(/itself/);
    expect(parseGraph('A-B, C-D, E-F, G-H, I-J, K-L').error).toMatch(/at most 10/);
  });
});

describe('breadth-first search', () => {
  it('visits nodes ring by ring', () => {
    expect(orderOf(bfs.run(graphOf(branching), 'A'))).toBe('ABCDEFG');
    expect(orderOf(bfs.run(graphOf(branching), 'F'))).toBe('FCEGAB' + 'D');
  });

  it('reaches every node by a shortest path', () => {
    // In a ring of six, the node opposite the start is three edges away either way.
    const steps = bfs.run(graphOf('A-B, B-C, C-D, D-E, E-F, F-A'), 'A');
    expect(orderOf(steps)).toBe('ABFCED');
    expect(steps.at(-1)!.tree).toHaveLength(5);
  });

  it('never puts a node in the queue twice', () => {
    for (const step of bfs.run(graphOf('A-B, A-C, B-C, B-D, C-D'), 'A')) {
      expect(new Set(step.frontier).size).toBe(step.frontier.length);
    }
  });
});

describe('depth-first search', () => {
  it('follows one path to its end before backing up', () => {
    expect(orderOf(dfs.run(graphOf(branching), 'A'))).toBe('ABDEFCG');
  });

  it('visits each node once even when it is pushed twice', () => {
    const steps = dfs.run(graphOf('A-B, A-C, B-C'), 'A');
    expect(orderOf(steps)).toBe('ABC');
    // C is pushed by both A and B, and the spare copy is thrown away after popping.
    expect(steps.some((step) => step.line === 4)).toBe(true);
  });
});

describe.each(traversals.map((traversal) => [traversal.name, traversal] as const))('%s', (_name, traversal) => {
  const separate = graphOf('A-B, B-C, A-C, C-D, E-F, F-G');

  it('only visits what can be reached from the start', () => {
    expect([...orderOf(traversal.run(separate, 'A'))].sort().join('')).toBe('ABCD');
    expect([...orderOf(traversal.run(separate, 'F'))].sort().join('')).toBe('EFG');
  });

  it('ends with nothing left to visit', () => {
    expect(traversal.run(separate, 'A').at(-1)!.frontier).toEqual([]);
  });

  const usedLines = new Set([branching, 'A-B, A-C, B-C'].flatMap((text) => traversal.run(graphOf(text), 'A').map((step) => step.line)));

  it.each(LANGUAGES.filter((language) => language.id !== 'pseudocode'))('has $label code that marks every step', ({ id }) => {
    const lines = parseCode(traversal.sources[id as Exclude<Language, 'pseudocode'>]);
    const marked = new Set(lines.flatMap((line) => (line.step === undefined ? [] : [line.step])));
    for (const step of marked) expect(step).toBeLessThan(traversal.pseudocode.length);
    for (const line of usedLines) expect(marked, `pseudocode line ${line}`).toContain(line);
    expect(lines.some((line) => line.text.includes('@@'))).toBe(false);
  });
});
