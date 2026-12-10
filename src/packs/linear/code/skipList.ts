// The skip list as pseudocode and as a small program in four languages.
// A line ending in "@@N" belongs to line N of the pseudocode. Every version
// flips the same made-up coin as the page, so it builds the same towers.

import type { Sources } from '../../../dsa/code';

export const pseudocode = [
  'findPath(x):',
  '  node ← head',
  '  for level from top down to 0:',
  '    while node.next[level] ≠ null and node.next[level].value < x:',
  '      node ← node.next[level]',
  '    path[level] ← node',
  '  return path',
  'search(x):',
  '  path ← findPath(x)',
  '  node ← path[0].next[0]',
  '  return node ≠ null and node.value = x',
  'insert(x):',
  '  path ← findPath(x)',
  '  if path[0].next[0] holds x: return',
  '  height ← 1',
  '  while height < MAX and flip() is heads: height ← height + 1',
  '  node ← new Node(x, height)',
  '  for level from 0 to height − 1:',
  '    node.next[level] ← path[level].next[level]',
  '    path[level].next[level] ← node',
  'delete(x):',
  '  path ← findPath(x)',
  '  node ← path[0].next[0]',
  '  if node = null or node.value ≠ x: return',
  '  for level from 0 to node.height − 1:',
  '    path[level].next[level] ← node.next[level]',
];

export const sources: Sources = {
  python: `
MAX_LEVEL = 4
seed = 7

def flip():  # a made-up coin that flips the same way on every run
    global seed
    seed = (seed * 75 + 74) % 65537
    return seed % 2 == 1

class Node:
    def __init__(self, value, height):
        self.value = value
        self.next = [None] * height

class SkipList:
    def __init__(self):
        self.head = Node(None, MAX_LEVEL)

    def find_path(self, x):  @@0
        path = [None] * MAX_LEVEL
        node = self.head  @@1
        for level in range(MAX_LEVEL - 1, -1, -1):  @@2
            while node.next[level] is not None and node.next[level].value < x:  @@3
                node = node.next[level]  @@4
            path[level] = node  @@5
        return path  @@6

    def search(self, x):  @@7
        path = self.find_path(x)  @@8
        node = path[0].next[0]  @@9
        return node is not None and node.value == x  @@10

    def insert(self, x):  @@11
        path = self.find_path(x)  @@12
        there = path[0].next[0]  @@13
        if there is not None and there.value == x:  @@13
            return  @@13
        height = 1  @@14
        while height < MAX_LEVEL and flip():  @@15
            height += 1  @@15
        node = Node(x, height)  @@16
        for level in range(height):  @@17
            node.next[level] = path[level].next[level]  @@18
            path[level].next[level] = node  @@19

    def delete(self, x):  @@20
        path = self.find_path(x)  @@21
        node = path[0].next[0]  @@22
        if node is None or node.value != x:  @@23
            return  @@23
        for level in range(len(node.next)):  @@24
            path[level].next[level] = node.next[level]  @@25`,
  java: `
class Node {
    int value;
    Node[] next;
    Node(int value, int height) { this.value = value; next = new Node[height]; }
}

class SkipList {
    static final int MAX_LEVEL = 4;
    static int seed = 7;
    Node head = new Node(0, MAX_LEVEL);

    // A made-up coin that flips the same way on every run.
    static boolean flip() {
        seed = (seed * 75 + 74) % 65537;
        return seed % 2 == 1;
    }

    Node[] findPath(int x) {  @@0
        Node[] path = new Node[MAX_LEVEL];
        Node node = head;  @@1
        for (int level = MAX_LEVEL - 1; level >= 0; level--) {  @@2
            while (node.next[level] != null && node.next[level].value < x)  @@3
                node = node.next[level];  @@4
            path[level] = node;  @@5
        }
        return path;  @@6
    }

    boolean search(int x) {  @@7
        Node[] path = findPath(x);  @@8
        Node node = path[0].next[0];  @@9
        return node != null && node.value == x;  @@10
    }

    void insert(int x) {  @@11
        Node[] path = findPath(x);  @@12
        Node there = path[0].next[0];  @@13
        if (there != null && there.value == x) return;  @@13
        int height = 1;  @@14
        while (height < MAX_LEVEL && flip()) height++;  @@15
        Node node = new Node(x, height);  @@16
        for (int level = 0; level < height; level++) {  @@17
            node.next[level] = path[level].next[level];  @@18
            path[level].next[level] = node;  @@19
        }
    }

    void delete(int x) {  @@20
        Node[] path = findPath(x);  @@21
        Node node = path[0].next[0];  @@22
        if (node == null || node.value != x) return;  @@23
        for (int level = 0; level < node.next.length; level++)  @@24
            path[level].next[level] = node.next[level];  @@25
    }
}`,
  cpp: `
const int MAX_LEVEL = 4;
int seed = 7;

// A made-up coin that flips the same way on every run.
bool flip() {
    seed = (seed * 75 + 74) % 65537;
    return seed % 2 == 1;
}

struct Node {
    int value;
    vector<Node*> next;
    Node(int value, int height) : value(value), next(height, nullptr) {}
};

struct SkipList {
    Node* head = new Node(0, MAX_LEVEL);

    vector<Node*> findPath(int x) {  @@0
        vector<Node*> path(MAX_LEVEL);
        Node* node = head;  @@1
        for (int level = MAX_LEVEL - 1; level >= 0; level--) {  @@2
            while (node->next[level] != nullptr && node->next[level]->value < x)  @@3
                node = node->next[level];  @@4
            path[level] = node;  @@5
        }
        return path;  @@6
    }

    bool search(int x) {  @@7
        vector<Node*> path = findPath(x);  @@8
        Node* node = path[0]->next[0];  @@9
        return node != nullptr && node->value == x;  @@10
    }

    void insert(int x) {  @@11
        vector<Node*> path = findPath(x);  @@12
        Node* there = path[0]->next[0];  @@13
        if (there != nullptr && there->value == x) return;  @@13
        int height = 1;  @@14
        while (height < MAX_LEVEL && flip()) height++;  @@15
        Node* node = new Node(x, height);  @@16
        for (int level = 0; level < height; level++) {  @@17
            node->next[level] = path[level]->next[level];  @@18
            path[level]->next[level] = node;  @@19
        }
    }

    void erase(int x) {  @@20
        vector<Node*> path = findPath(x);  @@21
        Node* node = path[0]->next[0];  @@22
        if (node == nullptr || node->value != x) return;  @@23
        for (int level = 0; level < (int)node->next.size(); level++)  @@24
            path[level]->next[level] = node->next[level];  @@25
        delete node;
    }
};`,
  c: `
#define MAX_LEVEL 4

typedef struct Node {
    int value, height;
    struct Node *next[MAX_LEVEL];
} Node;

Node head = {0, MAX_LEVEL, {NULL}};
int seed = 7;

// A made-up coin that flips the same way on every run.
int flip(void) {
    seed = (seed * 75 + 74) % 65537;
    return seed % 2 == 1;
}

void find_path(int x, Node *path[]) {  @@0
    Node *node = &head;  @@1
    for (int level = MAX_LEVEL - 1; level >= 0; level--) {  @@2
        while (node->next[level] != NULL && node->next[level]->value < x)  @@3
            node = node->next[level];  @@4
        path[level] = node;  @@5
    }
}

int search(int x) {  @@7
    Node *path[MAX_LEVEL];
    find_path(x, path);  @@8
    Node *node = path[0]->next[0];  @@9
    return node != NULL && node->value == x;  @@10
}

void insert(int x) {  @@11
    Node *path[MAX_LEVEL];
    find_path(x, path);  @@12
    Node *there = path[0]->next[0];  @@13
    if (there != NULL && there->value == x) return;  @@13
    int height = 1;  @@14
    while (height < MAX_LEVEL && flip()) height++;  @@15
    Node *node = calloc(1, sizeof(Node));  @@16
    node->value = x;  @@16
    node->height = height;  @@16
    for (int level = 0; level < height; level++) {  @@17
        node->next[level] = path[level]->next[level];  @@18
        path[level]->next[level] = node;  @@19
    }
}

void delete_value(int x) {  @@20
    Node *path[MAX_LEVEL];
    find_path(x, path);  @@21
    Node *node = path[0]->next[0];  @@22
    if (node == NULL || node->value != x) return;  @@23
    for (int level = 0; level < node->height; level++)  @@24
        path[level]->next[level] = node->next[level];  @@25
    free(node);
}`,
};
