// The red-black tree as pseudocode and as a small program in four languages.
// A line ending in "@@N" belongs to line N of the pseudocode.
//
// Each node keeps its two children in a pair, kid[0] (left) and kid[1]
// (right), so one rotate function and one fix-up loop cover both mirror
// images: s is the side p hangs on, 1 - s the other side.

import type { Sources } from '../../../dsa/code';

export const pseudocode = [
  'insert(x):',
  '  cur ← root;  parent ← null',
  '  while cur ≠ null:',
  '    if x = cur.key: return   (x is already in the tree)',
  '    parent ← cur;  cur ← cur.left if x < cur.key, else cur.right',
  '  z ← a new red node holding x, hung under parent (or made the root)',
  '  fixUp(z)',
  'fixUp(x):',
  '  while x.parent is red:',
  "    p ← x.parent;  g ← p.parent;  u ← g's other child (the uncle)",
  '    if u is red:',
  '      p and u turn black;  g turns red;  x ← g',
  '    else:   (u is black, or empty, which counts as black)',
  '      if x is the inner grandchild (g, p and x make a bend):',
  '        rotate at p to straighten the bend;  swap the names x and p',
  '      p turns black;  g turns red;  rotate at g, lifting p into its place',
  '  root turns black',
  'search(x):',
  '  cur ← root',
  '  while cur ≠ null:',
  '    if x = cur.key: return found',
  '    cur ← cur.left if x < cur.key, else cur.right',
  '  return not found',
];

export const sources: Sources = {
  python: `
class Node:
    def __init__(self, key, parent):
        self.key, self.red, self.parent = key, True, parent
        self.kid = [None, None]  # left, right

root = None

def is_red(n):
    return n is not None and n.red

def side(n):  # 0 if n is a left child, 1 if a right child
    return 0 if n.parent.kid[0] is n else 1

def rotate(x, d):  # x's child on side 1 - d moves up, x goes down to side d
    global root
    y = x.kid[1 - d]
    x.kid[1 - d] = y.kid[d]
    if y.kid[d]:
        y.kid[d].parent = x
    y.parent = x.parent
    if x.parent is None:
        root = y
    else:
        x.parent.kid[side(x)] = y
    y.kid[d], x.parent = x, y

def insert(x):  @@0
    global root
    cur, parent = root, None  @@1
    while cur:  @@2
        if x == cur.key:  @@3
            return  @@3
        parent, cur = cur, cur.kid[0 if x < cur.key else 1]  @@4
    z = Node(x, parent)  @@5
    if parent is None:  @@5
        root = z  @@5
    else:  @@5
        parent.kid[0 if x < parent.key else 1] = z  @@5
    fix_up(z)  @@6

def fix_up(x):  @@7
    while is_red(x.parent):  @@8
        p = x.parent; g = p.parent; s = side(p)  @@9
        u = g.kid[1 - s]  @@9
        if is_red(u):  @@10
            p.red = u.red = False; g.red = True; x = g  @@11
        else:  @@12
            if side(x) != s:  @@13
                rotate(p, s); x, p = p, x  @@14
            p.red = False; g.red = True; rotate(g, 1 - s)  @@15
    root.red = False  @@16

def search(x):  @@17
    cur = root  @@18
    while cur:  @@19
        if x == cur.key:  @@20
            return True  @@20
        cur = cur.kid[0 if x < cur.key else 1]  @@21
    return False  @@22`,
  java: `
class Node {
    int key;
    boolean red = true;
    Node parent;
    Node[] kid = new Node[2]; // left, right
    Node(int key, Node parent) { this.key = key; this.parent = parent; }
}

class RedBlack {
    static Node root;

    static boolean isRed(Node n) { return n != null && n.red; }
    static int side(Node n) { return n.parent.kid[0] == n ? 0 : 1; }

    // x's child on side 1 - d moves up, x goes down to side d.
    static void rotate(Node x, int d) {
        Node y = x.kid[1 - d];
        x.kid[1 - d] = y.kid[d];
        if (y.kid[d] != null) y.kid[d].parent = x;
        y.parent = x.parent;
        if (x.parent == null) root = y;
        else x.parent.kid[side(x)] = y;
        y.kid[d] = x;
        x.parent = y;
    }

    static void insert(int x) {  @@0
        Node cur = root, parent = null;  @@1
        while (cur != null) {  @@2
            if (x == cur.key) return;  @@3
            parent = cur;  @@4
            cur = cur.kid[x < cur.key ? 0 : 1];  @@4
        }
        Node z = new Node(x, parent);  @@5
        if (parent == null) root = z;  @@5
        else parent.kid[x < parent.key ? 0 : 1] = z;  @@5
        fixUp(z);  @@6
    }

    static void fixUp(Node x) {  @@7
        while (isRed(x.parent)) {  @@8
            Node p = x.parent, g = p.parent;  @@9
            int s = side(p);  @@9
            Node u = g.kid[1 - s];  @@9
            if (isRed(u)) {  @@10
                p.red = u.red = false; g.red = true; x = g;  @@11
            } else {  @@12
                if (side(x) != s) {  @@13
                    rotate(p, s); Node t = x; x = p; p = t;  @@14
                }
                p.red = false; g.red = true; rotate(g, 1 - s);  @@15
            }
        }
        root.red = false;  @@16
    }

    static boolean search(int x) {  @@17
        Node cur = root;  @@18
        while (cur != null) {  @@19
            if (x == cur.key) return true;  @@20
            cur = cur.kid[x < cur.key ? 0 : 1];  @@21
        }
        return false;  @@22
    }
}`,
  cpp: `
struct Node {
    int key;
    bool red = true;
    Node* parent;
    Node* kid[2] = {nullptr, nullptr}; // left, right
    Node(int key, Node* parent) : key(key), parent(parent) {}
};

Node* root = nullptr;

bool isRed(Node* n) { return n && n->red; }
int side(Node* n) { return n->parent->kid[0] == n ? 0 : 1; }

// x's child on side 1 - d moves up, x goes down to side d.
void rotate(Node* x, int d) {
    Node* y = x->kid[1 - d];
    x->kid[1 - d] = y->kid[d];
    if (y->kid[d]) y->kid[d]->parent = x;
    y->parent = x->parent;
    if (!x->parent) root = y;
    else x->parent->kid[side(x)] = y;
    y->kid[d] = x;
    x->parent = y;
}

void fixUp(Node* x) {  @@7
    while (isRed(x->parent)) {  @@8
        Node *p = x->parent, *g = p->parent;  @@9
        int s = side(p);  @@9
        Node* u = g->kid[1 - s];  @@9
        if (isRed(u)) {  @@10
            p->red = u->red = false; g->red = true; x = g;  @@11
        } else {  @@12
            if (side(x) != s) {  @@13
                rotate(p, s); swap(x, p);  @@14
            }
            p->red = false; g->red = true; rotate(g, 1 - s);  @@15
        }
    }
    root->red = false;  @@16
}

void insert(int x) {  @@0
    Node *cur = root, *parent = nullptr;  @@1
    while (cur) {  @@2
        if (x == cur->key) return;  @@3
        parent = cur;  @@4
        cur = cur->kid[x < cur->key ? 0 : 1];  @@4
    }
    Node* z = new Node(x, parent);  @@5
    if (!parent) root = z;  @@5
    else parent->kid[x < parent->key ? 0 : 1] = z;  @@5
    fixUp(z);  @@6
}

bool search(int x) {  @@17
    Node* cur = root;  @@18
    while (cur) {  @@19
        if (x == cur->key) return true;  @@20
        cur = cur->kid[x < cur->key ? 0 : 1];  @@21
    }
    return false;  @@22
}`,
  c: `
typedef struct Node {
    int key, red;
    struct Node *parent, *kid[2]; /* left, right */
} Node;

Node *root = NULL;

int is_red(Node *n) { return n && n->red; }
int side(Node *n) { return n->parent->kid[0] == n ? 0 : 1; }

/* x's child on side 1 - d moves up, x goes down to side d. */
void rotate(Node *x, int d) {
    Node *y = x->kid[1 - d];
    x->kid[1 - d] = y->kid[d];
    if (y->kid[d]) y->kid[d]->parent = x;
    y->parent = x->parent;
    if (!x->parent) root = y;
    else x->parent->kid[side(x)] = y;
    y->kid[d] = x;
    x->parent = y;
}

void fix_up(Node *x) {  @@7
    while (is_red(x->parent)) {  @@8
        Node *p = x->parent, *g = p->parent;  @@9
        int s = side(p);  @@9
        Node *u = g->kid[1 - s];  @@9
        if (is_red(u)) {  @@10
            p->red = u->red = 0; g->red = 1; x = g;  @@11
        } else {  @@12
            if (side(x) != s) {  @@13
                rotate(p, s); Node *t = x; x = p; p = t;  @@14
            }
            p->red = 0; g->red = 1; rotate(g, 1 - s);  @@15
        }
    }
    root->red = 0;  @@16
}

void insert(int x) {  @@0
    Node *cur = root, *parent = NULL;  @@1
    while (cur) {  @@2
        if (x == cur->key) return;  @@3
        parent = cur;  @@4
        cur = cur->kid[x < cur->key ? 0 : 1];  @@4
    }
    Node *z = calloc(1, sizeof(Node));  @@5
    z->key = x, z->red = 1, z->parent = parent;  @@5
    if (!parent) root = z;  @@5
    else parent->kid[x < parent->key ? 0 : 1] = z;  @@5
    fix_up(z);  @@6
}

int search(int x) {  @@17
    Node *cur = root;  @@18
    while (cur) {  @@19
        if (x == cur->key) return 1;  @@20
        cur = cur->kid[x < cur->key ? 0 : 1];  @@21
    }
    return 0;  @@22
}`,
};
