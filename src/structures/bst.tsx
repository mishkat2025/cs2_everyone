// A binary search tree: every node has up to two children, smaller values go
// to the left and larger values to the right.

import { Stage, TreeSvg, type TreeNode } from './parts';
import { defineStructure, type CellState, type Step } from './types';

interface BstNode {
  id: number;
  value: number;
  left?: number;
  right?: number;
}

interface BstState {
  nodes: (BstNode & { state: CellState })[];
  root?: number;
}

/** Gives every node a column (its place in sorted order) and a level (its depth). */
function layout(state: BstState): TreeNode[] {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const out: TreeNode[] = [];
  const walk = (id: number | undefined, level: number, parent?: number) => {
    const node = id === undefined ? undefined : byId.get(id);
    if (!node) return;
    walk(node.left, level + 1, node.id);
    out.push({ key: node.id, value: node.value, state: node.state, column: out.length, level, parent });
    walk(node.right, level + 1, node.id);
  };
  walk(state.root, 0);
  return out;
}

const MIN_COLUMNS = 7;

function BstView({ state }: { state: BstState }) {
  const nodes = layout(state);
  // A small tree is centred instead of being stretched across the whole width.
  const columns = Math.max(nodes.length, MIN_COLUMNS);
  const shift = (columns - nodes.length) / 2;
  return (
    <Stage caption="Smaller values are in the left subtree, larger values in the right. Read left to right, the values are in sorted order.">
      {nodes.length === 0 ? (
        <p className="m-0 py-8 text-center text-base text-muted">The tree is empty: root is null.</p>
      ) : (
        <div className="scroll-thin overflow-x-auto">
          {/*
            TreeSvg keeps itself narrow. The last class lifts that limit, so the tree fills this box and its
            nodes grow with the board. On a narrow screen the box keeps a least width and scrolls.
          */}
          <div className="mx-auto max-w-4xl min-w-120 [&>svg]:max-w-none">
            <TreeSvg
              nodes={nodes.map((node) => ({ ...node, column: node.column + shift }))}
              columns={columns}
              label="The binary search tree"
            />
          </div>
        </div>
      )}
    </Stage>
  );
}

export const bst = defineStructure<BstState>({
  id: 'binary-search-tree',
  name: 'Binary search tree',
  summary:
    'A tree where everything to the left of a node is smaller and everything to the right is larger. Each comparison throws away a whole subtree, like binary search on a structure that can grow.',
  stats: [
    { label: 'Search', value: 'O(log n)' },
    { label: 'Insert', value: 'O(log n)' },
    { label: 'Worst case', value: 'O(n)' },
    { label: 'In-order walk', value: 'O(n)' },
  ],
  howItWorks: [
    'Start at the root. If the value is smaller than the node, go left; if larger, go right.',
    'Insert follows that path until it falls off the tree, and puts the new node in that empty spot.',
    'Search follows the same path. Reaching an empty spot means the value is not in the tree.',
    'An in-order walk visits the left subtree, then the node, then the right subtree. That reads the values in sorted order.',
    'The tree is only fast while it stays bushy. Inserting values in sorted order makes a chain, and every operation slows to O(n). Balanced trees such as AVL and red-black trees fix this.',
  ],
  pseudocode: [
    'insert(x):',
    '  if root = null: root ← new Node(x), done',
    '  cur ← root',
    '  loop:',
    '    if x < cur.value: go left, or put x there if it is empty',
    '    else if x > cur.value: go right, or put x there if it is empty',
    '    else: x is already in the tree, done',
    'search(x):',
    '  cur ← root',
    '  while cur ≠ null:',
    '    if x = cur.value: return found',
    '    if x < cur.value: cur ← cur.left',
    '    else: cur ← cur.right',
    '  return not found',
    'inorder(node):   (does nothing when node = null)',
    '  inorder(node.left)',
    '  visit node',
    '  inorder(node.right)',
  ],
  operations: [
    { name: 'insert', takesValue: true },
    { name: 'search', takesValue: true },
    { name: 'inorder', takesValue: false },
  ],
  defaultOps: 'insert 50, insert 30, insert 70, insert 20, insert 40, insert 60, insert 80, search 60, search 45, inorder',
  presets: [
    { label: 'Balanced tree', ops: 'insert 50, insert 30, insert 70, insert 20, insert 40, insert 60, insert 80, search 60, search 45, inorder' },
    { label: 'Sorted input (a chain)', ops: 'insert 10, insert 20, insert 30, insert 40, insert 50, insert 60, search 60' },
    { label: 'Duplicate value', ops: 'insert 8, insert 3, insert 10, insert 3' },
    { label: 'In-order walk', ops: 'insert 41, insert 20, insert 65, insert 11, insert 29, insert 50, insert 91, inorder' },
  ],
  empty: { nodes: [] },

  run(ops) {
    const steps: Step<BstState>[] = [];
    const tree = new Map<number, BstNode>();
    let root: number | undefined;
    let nextId = 0;

    ops.forEach((op, index) => {
      const x = op.value!;
      const snap = (line: number, note: string, marks: Record<number, CellState> = {}, result?: string) => {
        const nodes = [...tree.values()].map((node) => ({ ...node, state: marks[node.id] ?? ('idle' as CellState) }));
        steps.push({ op: index, line, note, result, state: { nodes, root } });
      };
      const add = () => {
        const node: BstNode = { id: nextId++, value: x };
        tree.set(node.id, node);
        return node;
      };

      if (op.name === 'insert') {
        if (root === undefined) {
          root = add().id;
          snap(1, `The tree is empty, so ${x} becomes the root.`, { [root]: 'new' });
          return;
        }
        let cur = tree.get(root)!;
        for (;;) {
          if (x === cur.value) {
            snap(6, `${x} is already in the tree. A binary search tree keeps each value once, so nothing changes.`, { [cur.id]: 'found' });
            return;
          }
          const side = x < cur.value ? 'left' : 'right';
          const line = side === 'left' ? 4 : 5;
          const compare = `${x} is ${side === 'left' ? 'smaller' : 'larger'} than ${cur.value}`;
          const child = cur[side];
          if (child === undefined) {
            const node = add();
            cur[side] = node.id;
            snap(line, `${compare}, and ${cur.value} has no ${side} child. ${x} goes there.`, { [cur.id]: 'active', [node.id]: 'new' });
            return;
          }
          snap(line, `${compare}, so go ${side}.`, { [cur.id]: 'active' });
          cur = tree.get(child)!;
        }
      } else if (op.name === 'search') {
        let cur = root === undefined ? undefined : tree.get(root);
        let looked = 0;
        while (cur) {
          looked++;
          if (x === cur.value) {
            snap(10, `${cur.value} is the value. Found after ${looked} ${looked === 1 ? 'comparison' : 'comparisons'}.`, { [cur.id]: 'found' }, `search ${x}: found`);
            return;
          }
          const side = x < cur.value ? 'left' : 'right';
          const next = cur[side];
          snap(
            side === 'left' ? 11 : 12,
            `${x} is ${side === 'left' ? 'smaller' : 'larger'} than ${cur.value}, so go ${side}.` +
              (next === undefined ? ` There is nothing there.` : ''),
            { [cur.id]: 'active' },
          );
          cur = next === undefined ? undefined : tree.get(next);
        }
        snap(13, root === undefined ? `The tree is empty, so ${x} is not in it.` : `The path ran off the tree, so ${x} is not in it.`, {}, `search ${x}: not found`);
      } else {
        if (root === undefined) {
          snap(14, 'The tree is empty, so there is nothing to visit.', {}, 'inorder: (nothing)');
          return;
        }
        const visited: BstNode[] = [];
        const walk = (id: number | undefined) => {
          if (id === undefined) return;
          const node = tree.get(id)!;
          walk(node.left);
          const marks: Record<number, CellState> = { [node.id]: 'active' };
          for (const earlier of visited) marks[earlier.id] = 'new';
          visited.push(node);
          snap(
            16,
            `Everything to the left of ${node.value} has been visited, so visit ${node.value}. Then walk its right subtree.`,
            marks,
            `inorder: ${visited.map((v) => v.value).join(' ')}`,
          );
          walk(node.right);
        };
        walk(root);
      }
    });
    return steps;
  },

  View: BstView,

  sources: {
    python: `
class Node:
    def __init__(self, value):
        self.value = value
        self.left = None
        self.right = None

class BST:
    def __init__(self):
        self.root = None

    def insert(self, x):  @@0
        if self.root is None:  @@1
            self.root = Node(x)  @@1
            return  @@1
        cur = self.root  @@2
        while True:  @@3
            if x < cur.value:  @@4
                if cur.left is None:  @@4
                    cur.left = Node(x)  @@4
                    return  @@4
                cur = cur.left  @@4
            elif x > cur.value:  @@5
                if cur.right is None:  @@5
                    cur.right = Node(x)  @@5
                    return  @@5
                cur = cur.right  @@5
            else:  @@6
                return  @@6

    def search(self, x):  @@7
        cur = self.root  @@8
        while cur is not None:  @@9
            if x == cur.value:  @@10
                return True  @@10
            if x < cur.value:  @@11
                cur = cur.left  @@11
            else:  @@12
                cur = cur.right  @@12
        return False  @@13

    def inorder(self, node):  @@14
        if node is None:  @@14
            return  @@14
        self.inorder(node.left)  @@15
        print(node.value, end=" ")  @@16
        self.inorder(node.right)  @@17`,
    java: `
class Node {
    int value;
    Node left, right;
    Node(int value) { this.value = value; }
}

class BST {
    Node root;

    void insert(int x) {  @@0
        if (root == null) { root = new Node(x); return; }  @@1
        Node cur = root;  @@2
        while (true) {  @@3
            if (x < cur.value) {  @@4
                if (cur.left == null) { cur.left = new Node(x); return; }  @@4
                cur = cur.left;  @@4
            } else if (x > cur.value) {  @@5
                if (cur.right == null) { cur.right = new Node(x); return; }  @@5
                cur = cur.right;  @@5
            } else {
                return;  @@6
            }
        }
    }

    boolean search(int x) {  @@7
        Node cur = root;  @@8
        while (cur != null) {  @@9
            if (x == cur.value) return true;  @@10
            if (x < cur.value) cur = cur.left;  @@11
            else cur = cur.right;  @@12
        }
        return false;  @@13
    }

    void inorder(Node node) {  @@14
        if (node == null) return;  @@14
        inorder(node.left);  @@15
        System.out.print(node.value + " ");  @@16
        inorder(node.right);  @@17
    }
}`,
    cpp: `
struct Node {
    int value;
    Node* left = nullptr;
    Node* right = nullptr;
    Node(int value) : value(value) {}
};

struct BST {
    Node* root = nullptr;

    void insert(int x) {  @@0
        if (root == nullptr) { root = new Node(x); return; }  @@1
        Node* cur = root;  @@2
        while (true) {  @@3
            if (x < cur->value) {  @@4
                if (cur->left == nullptr) { cur->left = new Node(x); return; }  @@4
                cur = cur->left;  @@4
            } else if (x > cur->value) {  @@5
                if (cur->right == nullptr) { cur->right = new Node(x); return; }  @@5
                cur = cur->right;  @@5
            } else {
                return;  @@6
            }
        }
    }

    bool search(int x) {  @@7
        Node* cur = root;  @@8
        while (cur != nullptr) {  @@9
            if (x == cur->value) return true;  @@10
            if (x < cur->value) cur = cur->left;  @@11
            else cur = cur->right;  @@12
        }
        return false;  @@13
    }

    void inorder(Node* node) {  @@14
        if (node == nullptr) return;  @@14
        inorder(node->left);  @@15
        cout << node->value << " ";  @@16
        inorder(node->right);  @@17
    }
};`,
    c: `
typedef struct Node {
    int value;
    struct Node *left, *right;
} Node;

Node *root = NULL;

Node *new_node(int x) {
    Node *node = malloc(sizeof(Node));
    node->value = x;
    node->left = node->right = NULL;
    return node;
}

void insert(int x) {  @@0
    if (root == NULL) { root = new_node(x); return; }  @@1
    Node *cur = root;  @@2
    while (1) {  @@3
        if (x < cur->value) {  @@4
            if (cur->left == NULL) { cur->left = new_node(x); return; }  @@4
            cur = cur->left;  @@4
        } else if (x > cur->value) {  @@5
            if (cur->right == NULL) { cur->right = new_node(x); return; }  @@5
            cur = cur->right;  @@5
        } else {
            return;  @@6
        }
    }
}

int search(int x) {  @@7
    Node *cur = root;  @@8
    while (cur != NULL) {  @@9
        if (x == cur->value) return 1;  @@10
        if (x < cur->value) cur = cur->left;  @@11
        else cur = cur->right;  @@12
    }
    return 0;  @@13
}

void inorder(Node *node) {  @@14
    if (node == NULL) return;  @@14
    inorder(node->left);  @@15
    printf("%d ", node->value);  @@16
    inorder(node->right);  @@17
}`,
  },
});
