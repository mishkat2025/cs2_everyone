// The AVL tree as pseudocode and as a small program in four languages.
// A line ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../../dsa/code';

export const pseudocode = [
  'insert(node, x):',
  '  if node = null: return a new leaf holding x (height 1)',
  '  if x < node.key: node.left ← insert(node.left, x)',
  '  else if x > node.key: node.right ← insert(node.right, x)',
  '  else: return node   (x is already in the tree)',
  '  return rebalance(node)',
  'delete(node, x):',
  '  if node = null: return null   (x is not in the tree)',
  '  if x < node.key: node.left ← delete(node.left, x)',
  '  else if x > node.key: node.right ← delete(node.right, x)',
  '  else if node has at most one child: return that child (or null)',
  '  else: s ← smallest key in node.right;  node.key ← s;  node.right ← delete(node.right, s)',
  '  return rebalance(node)',
  'rebalance(node):',
  '  node.height ← 1 + max(h(left), h(right));  b ← h(left) − h(right)',
  '  if b = 2 and balance(node.left) < 0: node.left ← rotateLeft(node.left)',
  '  if b = 2: return rotateRight(node)',
  '  if b = −2 and balance(node.right) > 0: node.right ← rotateRight(node.right)',
  '  if b = −2: return rotateLeft(node)',
  '  return node',
  'rotateRight(z):',
  '  y ← z.left;  z.left ← y.right;  y.right ← z',
  '  update the heights of z, then y;  return y',
  'rotateLeft(z):',
  '  y ← z.right;  z.right ← y.left;  y.left ← z',
  '  update the heights of z, then y;  return y',
  'search(x):',
  '  cur ← root',
  '  while cur ≠ null:',
  '    if x = cur.key: return found',
  '    if x < cur.key: cur ← cur.left, else: cur ← cur.right',
  '  return not found',
];

export const sources: Sources = {
  python: `
class Node:
    def __init__(self, key):
        self.key = key
        self.left = self.right = None
        self.height = 1

def h(node):
    return node.height if node else 0

def balance(node):
    return h(node.left) - h(node.right)

def update(node):
    node.height = 1 + max(h(node.left), h(node.right))

def insert(node, x):  @@0
    if node is None:  @@1
        return Node(x)  @@1
    if x < node.key:  @@2
        node.left = insert(node.left, x)  @@2
    elif x > node.key:  @@3
        node.right = insert(node.right, x)  @@3
    else:  @@4
        return node  @@4
    return rebalance(node)  @@5

def delete(node, x):  @@6
    if node is None:  @@7
        return None  @@7
    if x < node.key:  @@8
        node.left = delete(node.left, x)  @@8
    elif x > node.key:  @@9
        node.right = delete(node.right, x)  @@9
    elif node.left is None or node.right is None:  @@10
        return node.left or node.right  @@10
    else:  @@11
        s = node.right  @@11
        while s.left:  @@11
            s = s.left  @@11
        node.key = s.key  @@11
        node.right = delete(node.right, s.key)  @@11
    return rebalance(node)  @@12

def rebalance(node):  @@13
    update(node)  @@14
    b = balance(node)  @@14
    if b == 2 and balance(node.left) < 0:  @@15
        node.left = rotate_left(node.left)  @@15
    if b == 2:  @@16
        return rotate_right(node)  @@16
    if b == -2 and balance(node.right) > 0:  @@17
        node.right = rotate_right(node.right)  @@17
    if b == -2:  @@18
        return rotate_left(node)  @@18
    return node  @@19

def rotate_right(z):  @@20
    y = z.left  @@21
    z.left, y.right = y.right, z  @@21
    update(z)  @@22
    update(y)  @@22
    return y  @@22

def rotate_left(z):  @@23
    y = z.right  @@24
    z.right, y.left = y.left, z  @@24
    update(z)  @@25
    update(y)  @@25
    return y  @@25

def search(root, x):  @@26
    cur = root  @@27
    while cur:  @@28
        if x == cur.key:  @@29
            return True  @@29
        cur = cur.left if x < cur.key else cur.right  @@30
    return False  @@31`,
  java: `
class Node {
    int key, height = 1;
    Node left, right;
    Node(int key) { this.key = key; }
}

class AVL {
    static int h(Node n) { return n == null ? 0 : n.height; }
    static int balance(Node n) { return h(n.left) - h(n.right); }
    static void update(Node n) { n.height = 1 + Math.max(h(n.left), h(n.right)); }

    static Node insert(Node node, int x) {  @@0
        if (node == null) return new Node(x);  @@1
        if (x < node.key) node.left = insert(node.left, x);  @@2
        else if (x > node.key) node.right = insert(node.right, x);  @@3
        else return node;  @@4
        return rebalance(node);  @@5
    }

    static Node delete(Node node, int x) {  @@6
        if (node == null) return null;  @@7
        if (x < node.key) node.left = delete(node.left, x);  @@8
        else if (x > node.key) node.right = delete(node.right, x);  @@9
        else if (node.left == null || node.right == null)  @@10
            return node.left != null ? node.left : node.right;  @@10
        else {
            Node s = node.right;  @@11
            while (s.left != null) s = s.left;  @@11
            node.key = s.key;  @@11
            node.right = delete(node.right, s.key);  @@11
        }
        return rebalance(node);  @@12
    }

    static Node rebalance(Node node) {  @@13
        update(node);  @@14
        int b = balance(node);  @@14
        if (b == 2 && balance(node.left) < 0) node.left = rotateLeft(node.left);  @@15
        if (b == 2) return rotateRight(node);  @@16
        if (b == -2 && balance(node.right) > 0) node.right = rotateRight(node.right);  @@17
        if (b == -2) return rotateLeft(node);  @@18
        return node;  @@19
    }

    static Node rotateRight(Node z) {  @@20
        Node y = z.left;  @@21
        z.left = y.right;  @@21
        y.right = z;  @@21
        update(z);  @@22
        update(y);  @@22
        return y;  @@22
    }

    static Node rotateLeft(Node z) {  @@23
        Node y = z.right;  @@24
        z.right = y.left;  @@24
        y.left = z;  @@24
        update(z);  @@25
        update(y);  @@25
        return y;  @@25
    }

    static boolean search(Node root, int x) {  @@26
        Node cur = root;  @@27
        while (cur != null) {  @@28
            if (x == cur.key) return true;  @@29
            cur = x < cur.key ? cur.left : cur.right;  @@30
        }
        return false;  @@31
    }
}`,
  cpp: `
struct Node {
    int key, height = 1;
    Node *left = nullptr, *right = nullptr;
    Node(int key) : key(key) {}
};

int h(Node* n) { return n ? n->height : 0; }
int balance(Node* n) { return h(n->left) - h(n->right); }
void update(Node* n) { n->height = 1 + max(h(n->left), h(n->right)); }
Node* rebalance(Node* node);

Node* insert(Node* node, int x) {  @@0
    if (!node) return new Node(x);  @@1
    if (x < node->key) node->left = insert(node->left, x);  @@2
    else if (x > node->key) node->right = insert(node->right, x);  @@3
    else return node;  @@4
    return rebalance(node);  @@5
}

// delete is a keyword in C++, so this one is called erase.
Node* erase(Node* node, int x) {  @@6
    if (!node) return nullptr;  @@7
    if (x < node->key) node->left = erase(node->left, x);  @@8
    else if (x > node->key) node->right = erase(node->right, x);  @@9
    else if (!node->left || !node->right) {  @@10
        Node* child = node->left ? node->left : node->right;  @@10
        delete node;  @@10
        return child;  @@10
    } else {
        Node* s = node->right;  @@11
        while (s->left) s = s->left;  @@11
        node->key = s->key;  @@11
        node->right = erase(node->right, s->key);  @@11
    }
    return rebalance(node);  @@12
}

Node* rotateRight(Node* z) {  @@20
    Node* y = z->left;  @@21
    z->left = y->right;  @@21
    y->right = z;  @@21
    update(z);  @@22
    update(y);  @@22
    return y;  @@22
}

Node* rotateLeft(Node* z) {  @@23
    Node* y = z->right;  @@24
    z->right = y->left;  @@24
    y->left = z;  @@24
    update(z);  @@25
    update(y);  @@25
    return y;  @@25
}

Node* rebalance(Node* node) {  @@13
    update(node);  @@14
    int b = balance(node);  @@14
    if (b == 2 && balance(node->left) < 0) node->left = rotateLeft(node->left);  @@15
    if (b == 2) return rotateRight(node);  @@16
    if (b == -2 && balance(node->right) > 0) node->right = rotateRight(node->right);  @@17
    if (b == -2) return rotateLeft(node);  @@18
    return node;  @@19
}

bool search(Node* root, int x) {  @@26
    Node* cur = root;  @@27
    while (cur) {  @@28
        if (x == cur->key) return true;  @@29
        cur = x < cur->key ? cur->left : cur->right;  @@30
    }
    return false;  @@31
}`,
  c: `
typedef struct Node {
    int key, height;
    struct Node *left, *right;
} Node;

int h(Node *n) { return n ? n->height : 0; }
int balance(Node *n) { return h(n->left) - h(n->right); }
void update(Node *n) {
    int a = h(n->left), b = h(n->right);
    n->height = 1 + (a > b ? a : b);
}
Node *rebalance(Node *node);

Node *insert(Node *node, int x) {  @@0
    if (node == NULL) {  @@1
        node = malloc(sizeof(Node));  @@1
        node->key = x, node->height = 1, node->left = node->right = NULL;  @@1
        return node;  @@1
    }
    if (x < node->key) node->left = insert(node->left, x);  @@2
    else if (x > node->key) node->right = insert(node->right, x);  @@3
    else return node;  @@4
    return rebalance(node);  @@5
}

Node *erase(Node *node, int x) {  @@6
    if (node == NULL) return NULL;  @@7
    if (x < node->key) node->left = erase(node->left, x);  @@8
    else if (x > node->key) node->right = erase(node->right, x);  @@9
    else if (node->left == NULL || node->right == NULL) {  @@10
        Node *child = node->left ? node->left : node->right;  @@10
        free(node);  @@10
        return child;  @@10
    } else {
        Node *s = node->right;  @@11
        while (s->left) s = s->left;  @@11
        node->key = s->key;  @@11
        node->right = erase(node->right, s->key);  @@11
    }
    return rebalance(node);  @@12
}

Node *rotate_right(Node *z) {  @@20
    Node *y = z->left;  @@21
    z->left = y->right;  @@21
    y->right = z;  @@21
    update(z);  @@22
    update(y);  @@22
    return y;  @@22
}

Node *rotate_left(Node *z) {  @@23
    Node *y = z->right;  @@24
    z->right = y->left;  @@24
    y->left = z;  @@24
    update(z);  @@25
    update(y);  @@25
    return y;  @@25
}

Node *rebalance(Node *node) {  @@13
    update(node);  @@14
    int b = balance(node);  @@14
    if (b == 2 && balance(node->left) < 0) node->left = rotate_left(node->left);  @@15
    if (b == 2) return rotate_right(node);  @@16
    if (b == -2 && balance(node->right) > 0) node->right = rotate_right(node->right);  @@17
    if (b == -2) return rotate_left(node);  @@18
    return node;  @@19
}

int search(Node *root, int x) {  @@26
    Node *cur = root;  @@27
    while (cur) {  @@28
        if (x == cur->key) return 1;  @@29
        cur = x < cur->key ? cur->left : cur->right;  @@30
    }
    return 0;  @@31
}`,
};
