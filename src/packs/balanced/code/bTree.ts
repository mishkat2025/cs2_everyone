// The 2-3-4 tree (a B-tree of order 4) as pseudocode and as a small program
// in four languages. A line ending in "@@N" belongs to line N of the
// pseudocode.

import type { Sources } from '../../../dsa/code';

export const pseudocode = [
  'insert(x):',
  '  if root is full: split it, and put its middle key in a new root above',
  '  node ← root',
  '  repeat:',
  "    i ← how many of node's keys are smaller than x",
  '    if node.keys[i] = x: return   (x is already in the tree)',
  '    if node is a leaf: put x into node.keys at place i;  return',
  '    if node.child[i] is full (three keys):',
  '      split it: its middle key moves up into node at place i',
  '    else: node ← node.child[i]',
  'search(x):',
  '  node ← root',
  '  repeat:',
  "    i ← how many of node's keys are smaller than x",
  '    if node.keys[i] = x: return found',
  '    if node is a leaf: return not found',
  '    node ← node.child[i]',
];

export const sources: Sources = {
  python: `
class Node:
    def __init__(self, keys, kids):
        self.keys = keys  # up to 3 keys, in order
        self.kids = kids  # len(keys) + 1 children, or none for a leaf

root = Node([], [])

def split(p, i):  # p.kids[i] is full: its middle key moves up into p
    c = p.kids[i]
    right = Node(c.keys[2:], c.kids[2:])
    p.keys.insert(i, c.keys[1])
    p.kids.insert(i + 1, right)
    c.keys, c.kids = c.keys[:1], c.kids[:2]

def place(node, x):  # how many keys are smaller than x
    i = 0
    while i < len(node.keys) and node.keys[i] < x:
        i += 1
    return i

def insert(x):  @@0
    global root
    if len(root.keys) == 3:  @@1
        root = Node([], [root])  @@1
        split(root, 0)  @@1
    node = root  @@2
    while True:  @@3
        i = place(node, x)  @@4
        if i < len(node.keys) and node.keys[i] == x:  @@5
            return  @@5
        if not node.kids:  @@6
            node.keys.insert(i, x)  @@6
            return  @@6
        if len(node.kids[i].keys) == 3:  @@7
            split(node, i)  @@8
        else:  @@9
            node = node.kids[i]  @@9

def search(x):  @@10
    node = root  @@11
    while True:  @@12
        i = place(node, x)  @@13
        if i < len(node.keys) and node.keys[i] == x:  @@14
            return True  @@14
        if not node.kids:  @@15
            return False  @@15
        node = node.kids[i]  @@16`,
  java: `
class Node {
    int n;                    // keys in use, 0 to 3
    int[] keys = new int[3];
    Node[] kids = new Node[4];
    boolean leaf = true;
}

class BTree {
    static Node root = new Node();

    // p.kids[i] is full: its middle key moves up into p.
    static void split(Node p, int i) {
        Node c = p.kids[i], right = new Node();
        right.leaf = c.leaf;
        right.n = 1;
        right.keys[0] = c.keys[2];
        right.kids[0] = c.kids[2];
        right.kids[1] = c.kids[3];
        c.n = 1;
        for (int j = p.n; j > i; j--) {
            p.keys[j] = p.keys[j - 1];
            p.kids[j + 1] = p.kids[j];
        }
        p.keys[i] = c.keys[1];
        p.kids[i + 1] = right;
        p.n++;
    }

    static int place(Node node, int x) {
        int i = 0;
        while (i < node.n && node.keys[i] < x) i++;
        return i;
    }

    static void insert(int x) {  @@0
        if (root.n == 3) {  @@1
            Node top = new Node();  @@1
            top.leaf = false;  @@1
            top.kids[0] = root;  @@1
            split(top, 0);  @@1
            root = top;  @@1
        }
        Node node = root;  @@2
        while (true) {  @@3
            int i = place(node, x);  @@4
            if (i < node.n && node.keys[i] == x) return;  @@5
            if (node.leaf) {  @@6
                for (int j = node.n; j > i; j--) node.keys[j] = node.keys[j - 1];  @@6
                node.keys[i] = x;  @@6
                node.n++;  @@6
                return;  @@6
            }
            if (node.kids[i].n == 3)  @@7
                split(node, i);  @@8
            else  @@9
                node = node.kids[i];  @@9
        }
    }

    static boolean search(int x) {  @@10
        Node node = root;  @@11
        while (true) {  @@12
            int i = place(node, x);  @@13
            if (i < node.n && node.keys[i] == x) return true;  @@14
            if (node.leaf) return false;  @@15
            node = node.kids[i];  @@16
        }
    }
}`,
  cpp: `
struct Node {
    int n = 0;                // keys in use, 0 to 3
    int keys[3];
    Node* kids[4] = {};
    bool leaf = true;
};

Node* root = new Node();

// p->kids[i] is full: its middle key moves up into p.
void split(Node* p, int i) {
    Node *c = p->kids[i], *right = new Node();
    right->leaf = c->leaf;
    right->n = 1;
    right->keys[0] = c->keys[2];
    right->kids[0] = c->kids[2];
    right->kids[1] = c->kids[3];
    c->n = 1;
    for (int j = p->n; j > i; j--) {
        p->keys[j] = p->keys[j - 1];
        p->kids[j + 1] = p->kids[j];
    }
    p->keys[i] = c->keys[1];
    p->kids[i + 1] = right;
    p->n++;
}

int place(Node* node, int x) {
    int i = 0;
    while (i < node->n && node->keys[i] < x) i++;
    return i;
}

void insert(int x) {  @@0
    if (root->n == 3) {  @@1
        Node* top = new Node();  @@1
        top->leaf = false;  @@1
        top->kids[0] = root;  @@1
        split(top, 0);  @@1
        root = top;  @@1
    }
    Node* node = root;  @@2
    while (true) {  @@3
        int i = place(node, x);  @@4
        if (i < node->n && node->keys[i] == x) return;  @@5
        if (node->leaf) {  @@6
            for (int j = node->n; j > i; j--) node->keys[j] = node->keys[j - 1];  @@6
            node->keys[i] = x;  @@6
            node->n++;  @@6
            return;  @@6
        }
        if (node->kids[i]->n == 3)  @@7
            split(node, i);  @@8
        else  @@9
            node = node->kids[i];  @@9
    }
}

bool search(int x) {  @@10
    Node* node = root;  @@11
    while (true) {  @@12
        int i = place(node, x);  @@13
        if (i < node->n && node->keys[i] == x) return true;  @@14
        if (node->leaf) return false;  @@15
        node = node->kids[i];  @@16
    }
}`,
  c: `
typedef struct Node {
    int n, leaf;              /* keys in use (0 to 3), and whether it is a leaf */
    int keys[3];
    struct Node *kids[4];
} Node;

Node *new_node(int leaf) {
    Node *node = calloc(1, sizeof(Node));
    node->leaf = leaf;
    return node;
}

Node first = {.leaf = 1};     /* the tree starts as one empty leaf */
Node *root = &first;

/* p->kids[i] is full: its middle key moves up into p. */
void split(Node *p, int i) {
    Node *c = p->kids[i], *right = new_node(c->leaf);
    right->n = 1;
    right->keys[0] = c->keys[2];
    right->kids[0] = c->kids[2];
    right->kids[1] = c->kids[3];
    c->n = 1;
    for (int j = p->n; j > i; j--) {
        p->keys[j] = p->keys[j - 1];
        p->kids[j + 1] = p->kids[j];
    }
    p->keys[i] = c->keys[1];
    p->kids[i + 1] = right;
    p->n++;
}

int place(Node *node, int x) {
    int i = 0;
    while (i < node->n && node->keys[i] < x) i++;
    return i;
}

void insert(int x) {  @@0
    if (root->n == 3) {  @@1
        Node *top = new_node(0);  @@1
        top->kids[0] = root;  @@1
        split(top, 0);  @@1
        root = top;  @@1
    }
    Node *node = root;  @@2
    while (1) {  @@3
        int i = place(node, x);  @@4
        if (i < node->n && node->keys[i] == x) return;  @@5
        if (node->leaf) {  @@6
            for (int j = node->n; j > i; j--) node->keys[j] = node->keys[j - 1];  @@6
            node->keys[i] = x;  @@6
            node->n++;  @@6
            return;  @@6
        }
        if (node->kids[i]->n == 3)  @@7
            split(node, i);  @@8
        else  @@9
            node = node->kids[i];  @@9
    }
}

int search(int x) {  @@10
    Node *node = root;  @@11
    while (1) {  @@12
        int i = place(node, x);  @@13
        if (i < node->n && node->keys[i] == x) return 1;  @@14
        if (node->leaf) return 0;  @@15
        node = node->kids[i];  @@16
    }
}`,
};
