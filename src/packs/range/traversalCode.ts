// The four tree traversals (and the insert that builds the tree) as small
// programs in four languages. "@@N" ties a line to line N of the pseudocode in
// traversal.ts. Each traversal expects a tree that is not empty.

import type { Sources } from '../../dsa/code';

export const traversalSources: Sources = {
  python: `
from collections import deque

class Node:
    def __init__(self, value):
        self.value = value
        self.left = self.right = None

def insert(root, x):  @@0
    if root is None:  @@2
        return Node(x)  @@2
    if x < root.value:  @@1
        root.left = insert(root.left, x)  @@1
    elif x > root.value:  @@1
        root.right = insert(root.right, x)  @@1
    return root

def inorder(node, out):  @@3
    if node.left:  @@4
        inorder(node.left, out)  @@4
    out.append(node.value)  @@5
    if node.right:  @@6
        inorder(node.right, out)  @@6

def preorder(node, out):  @@7
    out.append(node.value)  @@8
    if node.left:  @@9
        preorder(node.left, out)  @@9
    if node.right:  @@10
        preorder(node.right, out)  @@10

def postorder(node, out):  @@11
    if node.left:  @@12
        postorder(node.left, out)  @@12
    if node.right:  @@13
        postorder(node.right, out)  @@13
    out.append(node.value)  @@14

def levelorder(root, out):  @@15
    queue = deque([root])  @@16
    while queue:  @@17
        node = queue.popleft()  @@18
        out.append(node.value)  @@18
        if node.left:  @@19
            queue.append(node.left)  @@19
        if node.right:  @@19
            queue.append(node.right)  @@19`,
  java: `
class Node {
    int value;
    Node left, right;
    Node(int value) { this.value = value; }
}

static Node insert(Node root, int x) {  @@0
    if (root == null) return new Node(x);  @@2
    if (x < root.value) root.left = insert(root.left, x);  @@1
    else if (x > root.value) root.right = insert(root.right, x);  @@1
    return root;
}

static void inorder(Node node, List<Integer> out) {  @@3
    if (node.left != null) inorder(node.left, out);  @@4
    out.add(node.value);  @@5
    if (node.right != null) inorder(node.right, out);  @@6
}

static void preorder(Node node, List<Integer> out) {  @@7
    out.add(node.value);  @@8
    if (node.left != null) preorder(node.left, out);  @@9
    if (node.right != null) preorder(node.right, out);  @@10
}

static void postorder(Node node, List<Integer> out) {  @@11
    if (node.left != null) postorder(node.left, out);  @@12
    if (node.right != null) postorder(node.right, out);  @@13
    out.add(node.value);  @@14
}

static void levelorder(Node root, List<Integer> out) {  @@15
    Deque<Node> queue = new ArrayDeque<>();  @@16
    queue.add(root);  @@16
    while (!queue.isEmpty()) {  @@17
        Node node = queue.poll();  @@18
        out.add(node.value);  @@18
        if (node.left != null) queue.add(node.left);  @@19
        if (node.right != null) queue.add(node.right);  @@19
    }
}`,
  cpp: `
struct Node {
    int value;
    Node *left = nullptr, *right = nullptr;
    Node(int v) : value(v) {}
};

Node* insert(Node* root, int x) {  @@0
    if (!root) return new Node(x);  @@2
    if (x < root->value) root->left = insert(root->left, x);  @@1
    else if (x > root->value) root->right = insert(root->right, x);  @@1
    return root;
}

void inorder(Node* node, vector<int>& out) {  @@3
    if (node->left) inorder(node->left, out);  @@4
    out.push_back(node->value);  @@5
    if (node->right) inorder(node->right, out);  @@6
}

void preorder(Node* node, vector<int>& out) {  @@7
    out.push_back(node->value);  @@8
    if (node->left) preorder(node->left, out);  @@9
    if (node->right) preorder(node->right, out);  @@10
}

void postorder(Node* node, vector<int>& out) {  @@11
    if (node->left) postorder(node->left, out);  @@12
    if (node->right) postorder(node->right, out);  @@13
    out.push_back(node->value);  @@14
}

void levelorder(Node* root, vector<int>& out) {  @@15
    queue<Node*> q;  @@16
    q.push(root);  @@16
    while (!q.empty()) {  @@17
        Node* node = q.front(); q.pop();  @@18
        out.push_back(node->value);  @@18
        if (node->left) q.push(node->left);  @@19
        if (node->right) q.push(node->right);  @@19
    }
}`,
  c: `
typedef struct Node {
    int value;
    struct Node *left, *right;
} Node;

Node *insert(Node *root, int x) {  @@0
    if (!root) {  @@2
        Node *node = calloc(1, sizeof(Node));  @@2
        node->value = x;  @@2
        return node;  @@2
    }
    if (x < root->value) root->left = insert(root->left, x);  @@1
    else if (x > root->value) root->right = insert(root->right, x);  @@1
    return root;
}

// Each traversal writes the values to out and counts them in *n.
void inorder(Node *node, int out[], int *n) {  @@3
    if (node->left) inorder(node->left, out, n);  @@4
    out[(*n)++] = node->value;  @@5
    if (node->right) inorder(node->right, out, n);  @@6
}

void preorder(Node *node, int out[], int *n) {  @@7
    out[(*n)++] = node->value;  @@8
    if (node->left) preorder(node->left, out, n);  @@9
    if (node->right) preorder(node->right, out, n);  @@10
}

void postorder(Node *node, int out[], int *n) {  @@11
    if (node->left) postorder(node->left, out, n);  @@12
    if (node->right) postorder(node->right, out, n);  @@13
    out[(*n)++] = node->value;  @@14
}

void levelorder(Node *root, int out[], int *n) {  @@15
    Node *queue[128];  @@16
    int front = 0, back = 0;  @@16
    queue[back++] = root;  @@16
    while (front < back) {  @@17
        Node *node = queue[front++];  @@18
        out[(*n)++] = node->value;  @@18
        if (node->left) queue[back++] = node->left;  @@19
        if (node->right) queue[back++] = node->right;  @@19
    }
}`,
};
