// A singly linked list: every node holds a value and a link to the next node.
// The list itself only remembers the first node, `head`.

import { motion } from 'motion/react';
import { cx } from '../components/ui';
import { Stage, Tag, ValueBox } from './parts';
import { defineStructure, type Cell, type CellState, type Step } from './types';

interface ListState {
  /** The nodes in order, head first. A node that was just unlinked is kept for one step, marked 'removed'. */
  nodes: Cell[];
  /** The node the `cur` pointer is on, if a walk is in progress. */
  cur?: number;
}

// The sizes of a node, in pixels. They are fixed so that the link which skips
// a removed node can be drawn to measure.
/** The half of a node that holds the value (h-12 w-12). */
const BOX = 48;
/** The half that holds the link to the next node (w-8). */
const NEXT = 32;
/** The space between two nodes, crossed by the arrow. */
const GAP = 36;
/** From the left edge of one node to the left edge of the next. */
const UNIT = BOX + NEXT + GAP;
/** The row for the "head" tag over a node, and the space under that row (h-6 and gap-1.5). */
const TAG_ROW = 24 + 6;

/**
 * A link: a dot where it leaves the node, and an arrow to what it points at.
 * `cut` draws a link that is no longer followed. `loose` is for an arrow that
 * does not start inside a node.
 */
function LinkArrow({ cut, loose }: { cut?: boolean; loose?: boolean }) {
  // Inside a node the arrow starts on the middle of the "next" half, so it reaches back over that half.
  const reach = loose ? 0 : NEXT / 2 + 4;
  const width = reach + GAP;
  const tip = width - 2;
  const colour = cut ? 'var(--swap)' : 'var(--ink-2)';
  return (
    <svg
      width={width}
      height="16"
      viewBox={`0 0 ${width} 16`}
      className="relative shrink-0"
      style={{ marginLeft: -reach }}
      fill="none"
      stroke={colour}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="4" cy="8" r="3.5" fill={colour} stroke="none" />
      <path d={`M4 8H${tip}`} strokeDasharray={cut ? '3 5' : undefined} />
      <path d={`M${tip - 6} 3l6 5l-6 5`} />
    </svg>
  );
}

/** The new link of the node before a removed one: up from its dot, over the removed node, and down onto what follows. */
function SkipLink() {
  const from = BOX + NEXT / 2;
  const to = 2 * UNIT + BOX / 2;
  const dot = TAG_ROW + BOX / 2;
  const landing = TAG_ROW - 3;
  return (
    <svg
      width={to + 8}
      height={dot + 4}
      viewBox={`0 0 ${to + 8} ${dot + 4}`}
      className="pointer-events-none absolute top-0 left-0"
      fill="none"
      stroke="var(--ink)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={`M${from} ${dot}V16q0 -8 8 -8H${to - 8}q8 0 8 8V${landing}`} />
      <path d={`M${to - 5} ${landing - 6}l5 6l5 -6`} />
    </svg>
  );
}

function ListView({ state }: { state: ListState }) {
  const head = state.nodes.find((node) => node.state !== 'removed');
  return (
    <Stage caption="Each node holds a value and a link to the next node, drawn as a dot and an arrow. The last node links to null, which marks the end.">
      <div className="scroll-thin overflow-x-auto pb-1">
        <div className="mx-auto flex w-max items-center px-1">
          {state.nodes.length === 0 && (
            <span className="flex items-center gap-2">
              <Tag>head</Tag>
              <LinkArrow loose />
            </span>
          )}
          {state.nodes.map((node, index) => {
            const removed = node.state === 'removed';
            // When the next node has just been unlinked, this node's link now goes over it.
            const skips = !removed && state.nodes[index + 1]?.state === 'removed';
            return (
              // layout + a stable key make the nodes slide along when one is added or removed.
              <motion.div
                key={node.id}
                layout
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className="relative flex items-center"
              >
                <div className="flex flex-col gap-1.5">
                  {/* The pointer names sit over and under the value half of the node. */}
                  <span className="flex h-6 w-12 items-center justify-center">{node.id === head?.id && <Tag>head</Tag>}</span>
                  <span className="flex">
                    {/* The ! makes these sizes win over the ones ValueBox sets itself. */}
                    <ValueBox value={node.value} state={node.state} className="h-12! w-12 rounded-r-none text-xl!" />
                    {/* The second half of the box holds the "next" link. Its dot is drawn by the arrow. */}
                    <span
                      className={cx(
                        'h-12 w-8 rounded-r-lg border border-l-0 bg-surface',
                        removed ? 'border-dashed border-swap' : 'border-line-strong',
                      )}
                    />
                  </span>
                  <span className="flex h-6 w-12 items-center justify-center">{node.id === state.cur && <Tag>cur</Tag>}</span>
                </div>
                <LinkArrow cut={removed || skips} />
                {skips && <SkipLink />}
              </motion.div>
            );
          })}
          <motion.span
            layout
            className="flex h-12 items-center rounded-lg border border-dashed border-line-strong px-3 font-mono text-base text-muted"
          >
            null
          </motion.span>
        </div>
      </div>
    </Stage>
  );
}

export const linkedList = defineStructure<ListState>({
  id: 'linked-list',
  name: 'Linked list',
  summary:
    'A chain of nodes, each holding a value and a link to the next node. Adding at the front is instant, but reaching a value means walking the chain from the start.',
  stats: [
    { label: 'Add first', value: 'O(1)' },
    { label: 'Add last', value: 'O(n)' },
    { label: 'Search', value: 'O(n)' },
    { label: 'Remove', value: 'O(n)' },
  ],
  howItWorks: [
    'The list only remembers "head", the first node. Every other node is reached by following links.',
    'Adding at the front makes a new node, points it at the old head, and makes it the new head. Nothing else moves.',
    'Adding at the end walks to the last node first, which is why it is slower. Keeping a "tail" pointer as well would make it O(1).',
    'Removing a value means making the node before it skip over it. The walk stops one node early so that node is in hand.',
    'Unlike an array there is no index: the fifth value cannot be reached without passing the first four.',
  ],
  pseudocode: [
    'addFirst(x):',
    '  node ← new Node(x)',
    '  node.next ← head',
    '  head ← node',
    'addLast(x):',
    '  if head = null: head ← new Node(x), done',
    '  cur ← head',
    '  while cur.next ≠ null: cur ← cur.next',
    '  cur.next ← new Node(x)',
    'search(x):',
    '  cur ← head',
    '  while cur ≠ null:',
    '    if cur.value = x: return found',
    '    cur ← cur.next',
    '  return not found',
    'remove(x):',
    '  if head = null: return',
    '  if head.value = x: head ← head.next, done',
    '  cur ← head',
    '  while cur.next ≠ null and cur.next.value ≠ x: cur ← cur.next',
    '  if cur.next ≠ null: cur.next ← cur.next.next',
  ],
  operations: [
    { name: 'addFirst', takesValue: true },
    { name: 'addLast', takesValue: true },
    { name: 'search', takesValue: true },
    { name: 'remove', takesValue: true },
  ],
  defaultOps: 'addFirst 12, addFirst 5, addLast 8, addLast 3, search 8, remove 12, remove 5',
  presets: [
    { label: 'Build, search, remove', ops: 'addFirst 12, addFirst 5, addLast 8, addLast 3, search 8, remove 12, remove 5' },
    { label: 'Add at the front', ops: 'addFirst 1, addFirst 2, addFirst 3, addFirst 4' },
    { label: 'Add at the end', ops: 'addLast 1, addLast 2, addLast 3, addLast 4' },
    { label: 'Value not there', ops: 'addLast 4, addLast 9, addLast 6, search 7, remove 7' },
  ],
  empty: { nodes: [] },

  run(ops) {
    const steps: Step<ListState>[] = [];
    let list: { id: number; value: number }[] = [];
    let nextId = 0;

    ops.forEach((op, index) => {
      const x = op.value!;
      const snap = (
        line: number,
        note: string,
        marks: Record<number, CellState> = {},
        extra: { cur?: number; result?: string; nodes?: { id: number; value: number }[] } = {},
      ) => {
        const nodes = (extra.nodes ?? list).map((node): Cell => ({ ...node, state: marks[node.id] ?? 'idle' }));
        steps.push({ op: index, line, note, result: extra.result, state: { nodes, cur: extra.cur } });
      };

      if (op.name === 'addFirst') {
        const node = { id: nextId++, value: x };
        list = [node, ...list];
        snap(
          3,
          list.length === 1
            ? `The list was empty, so the new node ${x} links to null and becomes head.`
            : `The new node ${x} links to the old head, ${list[1].value}, and becomes the new head.`,
          { [node.id]: 'new' },
        );
      } else if (op.name === 'addLast') {
        const node = { id: nextId++, value: x };
        if (list.length === 0) {
          list = [node];
          snap(5, `The list is empty, so the new node ${x} becomes head.`, { [node.id]: 'new' });
          return;
        }
        snap(6, `Start at head, ${list[0].value}, and walk to the last node.`, { [list[0].id]: 'active' }, { cur: list[0].id });
        for (let i = 1; i < list.length; i++) {
          snap(7, `${list[i - 1].value} has a next node, so cur moves on to ${list[i].value}.`, { [list[i].id]: 'active' }, { cur: list[i].id });
        }
        const last = list[list.length - 1];
        list = [...list, node];
        snap(8, `${last.value} is the last node. Its link now points to the new node ${x}.`, { [node.id]: 'new' }, { cur: last.id });
      } else if (op.name === 'search') {
        for (let i = 0; i < list.length; i++) {
          const node = list[i];
          if (node.value === x) {
            snap(12, `${node.value} is the value. Found after looking at ${i + 1} ${i === 0 ? 'node' : 'nodes'}.`, { [node.id]: 'found' }, {
              cur: node.id,
              result: `search ${x}: found`,
            });
            return;
          }
          snap(13, `${node.value} is not ${x}. Follow its link to the next node.`, { [node.id]: 'active' }, { cur: node.id });
        }
        snap(14, list.length === 0 ? `The list is empty, so ${x} is not in it.` : `cur reached null: every node was checked and ${x} is not in the list.`, {}, {
          result: `search ${x}: not found`,
        });
      } else {
        if (list.length === 0) {
          snap(16, 'The list is empty, so there is nothing to remove.', {}, { result: `remove ${x}: not found` });
          return;
        }
        const before = list;
        if (list[0].value === x) {
          const removed = list[0];
          list = list.slice(1);
          snap(
            17,
            list.length === 0 ? `head is ${x}. head now points to null and the list is empty.` : `head is ${x}. head now points to the next node, ${list[0].value}.`,
            { [removed.id]: 'removed' },
            { nodes: before, result: `remove ${x}: removed` },
          );
          return;
        }
        snap(18, `head is ${list[0].value}, not ${x}. Start at head and look one node ahead each time.`, { [list[0].id]: 'active' }, { cur: list[0].id });
        let i = 0;
        while (i + 1 < list.length && list[i + 1].value !== x) {
          i++;
          snap(19, `The node after ${list[i - 1].value} is ${list[i].value}, not ${x}. cur moves on to it.`, { [list[i].id]: 'active' }, { cur: list[i].id });
        }
        if (i + 1 < list.length) {
          const removed = list[i + 1];
          const cur = list[i];
          list = list.filter((node) => node.id !== removed.id);
          snap(
            20,
            `The node after ${cur.value} is ${x}. ${cur.value}'s link now skips over it, so it is out of the list.`,
            { [removed.id]: 'removed', [cur.id]: 'active' },
            { nodes: before, cur: cur.id, result: `remove ${x}: removed` },
          );
        } else {
          snap(20, `${list[i].value} is the last node, and ${x} was not found. Nothing is removed.`, {}, {
            cur: list[i].id,
            result: `remove ${x}: not found`,
          });
        }
      }
    });
    return steps;
  },

  View: ListView,

  sources: {
    python: `
class Node:
    def __init__(self, value):
        self.value = value
        self.next = None

class LinkedList:
    def __init__(self):
        self.head = None

    def add_first(self, x):  @@0
        node = Node(x)  @@1
        node.next = self.head  @@2
        self.head = node  @@3

    def add_last(self, x):  @@4
        if self.head is None:  @@5
            self.head = Node(x)  @@5
            return  @@5
        cur = self.head  @@6
        while cur.next is not None:  @@7
            cur = cur.next  @@7
        cur.next = Node(x)  @@8

    def search(self, x):  @@9
        cur = self.head  @@10
        while cur is not None:  @@11
            if cur.value == x:  @@12
                return True  @@12
            cur = cur.next  @@13
        return False  @@14

    def remove(self, x):  @@15
        if self.head is None:  @@16
            return  @@16
        if self.head.value == x:  @@17
            self.head = self.head.next  @@17
            return  @@17
        cur = self.head  @@18
        while cur.next is not None and cur.next.value != x:  @@19
            cur = cur.next  @@19
        if cur.next is not None:  @@20
            cur.next = cur.next.next  @@20`,
    java: `
class Node {
    int value;
    Node next;
    Node(int value) { this.value = value; }
}

class LinkedList {
    Node head;

    void addFirst(int x) {  @@0
        Node node = new Node(x);  @@1
        node.next = head;  @@2
        head = node;  @@3
    }

    void addLast(int x) {  @@4
        if (head == null) { head = new Node(x); return; }  @@5
        Node cur = head;  @@6
        while (cur.next != null) cur = cur.next;  @@7
        cur.next = new Node(x);  @@8
    }

    boolean search(int x) {  @@9
        Node cur = head;  @@10
        while (cur != null) {  @@11
            if (cur.value == x) return true;  @@12
            cur = cur.next;  @@13
        }
        return false;  @@14
    }

    void remove(int x) {  @@15
        if (head == null) return;  @@16
        if (head.value == x) { head = head.next; return; }  @@17
        Node cur = head;  @@18
        while (cur.next != null && cur.next.value != x) cur = cur.next;  @@19
        if (cur.next != null) cur.next = cur.next.next;  @@20
    }
}`,
    cpp: `
struct Node {
    int value;
    Node* next = nullptr;
    Node(int value) : value(value) {}
};

struct LinkedList {
    Node* head = nullptr;

    void addFirst(int x) {  @@0
        Node* node = new Node(x);  @@1
        node->next = head;  @@2
        head = node;  @@3
    }

    void addLast(int x) {  @@4
        if (head == nullptr) { head = new Node(x); return; }  @@5
        Node* cur = head;  @@6
        while (cur->next != nullptr) cur = cur->next;  @@7
        cur->next = new Node(x);  @@8
    }

    bool search(int x) {  @@9
        Node* cur = head;  @@10
        while (cur != nullptr) {  @@11
            if (cur->value == x) return true;  @@12
            cur = cur->next;  @@13
        }
        return false;  @@14
    }

    void remove(int x) {  @@15
        if (head == nullptr) return;  @@16
        if (head->value == x) {  @@17
            Node* old = head;
            head = head->next;  @@17
            delete old;
            return;
        }
        Node* cur = head;  @@18
        while (cur->next != nullptr && cur->next->value != x) cur = cur->next;  @@19
        if (cur->next != nullptr) {  @@20
            Node* old = cur->next;
            cur->next = old->next;  @@20
            delete old;
        }
    }
};`,
    c: `
typedef struct Node {
    int value;
    struct Node *next;
} Node;

Node *head = NULL;

Node *new_node(int x) {
    Node *node = malloc(sizeof(Node));
    node->value = x;
    node->next = NULL;
    return node;
}

void add_first(int x) {  @@0
    Node *node = new_node(x);  @@1
    node->next = head;  @@2
    head = node;  @@3
}

void add_last(int x) {  @@4
    if (head == NULL) { head = new_node(x); return; }  @@5
    Node *cur = head;  @@6
    while (cur->next != NULL) cur = cur->next;  @@7
    cur->next = new_node(x);  @@8
}

int search(int x) {  @@9
    Node *cur = head;  @@10
    while (cur != NULL) {  @@11
        if (cur->value == x) return 1;  @@12
        cur = cur->next;  @@13
    }
    return 0;  @@14
}

void remove_value(int x) {  @@15
    if (head == NULL) return;  @@16
    if (head->value == x) {  @@17
        Node *old = head;
        head = head->next;  @@17
        free(old);
        return;
    }
    Node *cur = head;  @@18
    while (cur->next != NULL && cur->next->value != x) cur = cur->next;  @@19
    if (cur->next != NULL) {  @@20
        Node *old = cur->next;
        cur->next = old->next;  @@20
        free(old);
    }
}`,
  },
});
