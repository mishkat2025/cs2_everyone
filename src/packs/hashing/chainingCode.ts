// The chained hash table as pseudocode and as a small program in Python,
// Java, C++ and C. A line ending in "@@N" belongs to pseudocode line N.

import type { Sources } from '../../dsa/code';

export const chainingPseudocode = [
  'insert(key):',
  '  b ← key mod m',
  '  for each node in bucket[b]:',
  '    if node.key = key: return  (already there)',
  '  put a new node for key at the front of bucket[b]; n ← n + 1',
  '  if n / m > 1: resize(2m + 1)',
  'resize(newM):',
  '  for each node in the old buckets:',
  '    move it to the front of new bucket[node.key mod newM]',
  'search(key):',
  '  b ← key mod m',
  '  for each node in bucket[b]:',
  '    if node.key = key: return true',
  '  return false',
  'delete(key):',
  '  b ← key mod m',
  '  for each node in bucket[b]:',
  '    if node.key = key: unlink it; n ← n − 1; return true',
  '  return false',
];

export const chainingSources: Sources = {
  python: `
class Node:
    def __init__(self, key, next):
        self.key = key
        self.next = next

class ChainedHashTable:
    def __init__(self, m=5):
        self.buckets = [None] * m
        self.n = 0

    def insert(self, key):  @@0
        b = key % len(self.buckets)  @@1
        node = self.buckets[b]  @@2
        while node is not None:  @@2
            if node.key == key:  @@3
                return  @@3
            node = node.next
        self.buckets[b] = Node(key, self.buckets[b])  @@4
        self.n += 1  @@4
        if self.n / len(self.buckets) > 1:  @@5
            self.resize(2 * len(self.buckets) + 1)  @@5

    def resize(self, new_m):  @@6
        old = self.buckets
        self.buckets = [None] * new_m
        for node in old:  @@7
            while node is not None:  @@7
                after = node.next
                b = node.key % new_m  @@8
                node.next = self.buckets[b]  @@8
                self.buckets[b] = node  @@8
                node = after

    def search(self, key):  @@9
        node = self.buckets[key % len(self.buckets)]  @@10
        while node is not None:  @@11
            if node.key == key:  @@12
                return True  @@12
            node = node.next
        return False  @@13

    def delete(self, key):  @@14
        b = key % len(self.buckets)  @@15
        prev, node = None, self.buckets[b]  @@16
        while node is not None:  @@16
            if node.key == key:  @@17
                if prev is None:  @@17
                    self.buckets[b] = node.next  @@17
                else:  @@17
                    prev.next = node.next  @@17
                self.n -= 1  @@17
                return True  @@17
            prev, node = node, node.next
        return False  @@18`,

  java: `
class ChainedHashTable {
    static class Node {
        int key;
        Node next;
        Node(int key, Node next) { this.key = key; this.next = next; }
    }

    Node[] buckets = new Node[5];
    int n = 0;

    void insert(int key) {  @@0
        int b = key % buckets.length;  @@1
        for (Node node = buckets[b]; node != null; node = node.next) {  @@2
            if (node.key == key) return;  @@3
        }
        buckets[b] = new Node(key, buckets[b]);  @@4
        n++;  @@4
        if ((double) n / buckets.length > 1) {  @@5
            resize(2 * buckets.length + 1);  @@5
        }
    }

    void resize(int newM) {  @@6
        Node[] old = buckets;
        buckets = new Node[newM];
        for (Node node : old) {  @@7
            while (node != null) {  @@7
                Node after = node.next;
                int b = node.key % newM;  @@8
                node.next = buckets[b];  @@8
                buckets[b] = node;  @@8
                node = after;
            }
        }
    }

    boolean search(int key) {  @@9
        int b = key % buckets.length;  @@10
        for (Node node = buckets[b]; node != null; node = node.next) {  @@11
            if (node.key == key) return true;  @@12
        }
        return false;  @@13
    }

    boolean delete(int key) {  @@14
        int b = key % buckets.length;  @@15
        Node prev = null;
        for (Node node = buckets[b]; node != null; prev = node, node = node.next) {  @@16
            if (node.key == key) {  @@17
                if (prev == null) buckets[b] = node.next;  @@17
                else prev.next = node.next;  @@17
                n--;  @@17
                return true;  @@17
            }
        }
        return false;  @@18
    }
}`,

  cpp: `
struct Node {
    int key;
    Node* next;
};

struct ChainedHashTable {
    vector<Node*> buckets = vector<Node*>(5, nullptr);
    int n = 0;

    void insert(int key) {  @@0
        int b = key % (int)buckets.size();  @@1
        for (Node* node = buckets[b]; node; node = node->next) {  @@2
            if (node->key == key) return;  @@3
        }
        buckets[b] = new Node{key, buckets[b]};  @@4
        n++;  @@4
        if ((double)n / buckets.size() > 1) {  @@5
            resize(2 * (int)buckets.size() + 1);  @@5
        }
    }

    void resize(int newM) {  @@6
        vector<Node*> old = buckets;
        buckets.assign(newM, nullptr);
        for (Node* node : old) {  @@7
            while (node) {  @@7
                Node* after = node->next;
                int b = node->key % newM;  @@8
                node->next = buckets[b];  @@8
                buckets[b] = node;  @@8
                node = after;
            }
        }
    }

    bool search(int key) {  @@9
        int b = key % (int)buckets.size();  @@10
        for (Node* node = buckets[b]; node; node = node->next) {  @@11
            if (node->key == key) return true;  @@12
        }
        return false;  @@13
    }

    bool remove(int key) {  // "delete" is taken in C++  @@14
        int b = key % (int)buckets.size();  @@15
        Node* prev = nullptr;
        for (Node* node = buckets[b]; node; prev = node, node = node->next) {  @@16
            if (node->key == key) {  @@17
                if (prev) prev->next = node->next;  @@17
                else buckets[b] = node->next;  @@17
                delete node;  @@17
                n--;  @@17
                return true;  @@17
            }
        }
        return false;  @@18
    }
};`,

  c: `
typedef struct Node {
    int key;
    struct Node *next;
} Node;

int m = 5, n = 0;
Node **buckets;  // set up first with calloc(m, sizeof(Node *))

void resize(int new_m);

void insert(int key) {  @@0
    int b = key % m;  @@1
    for (Node *node = buckets[b]; node; node = node->next) {  @@2
        if (node->key == key) return;  @@3
    }
    Node *fresh = malloc(sizeof(Node));  @@4
    fresh->key = key;  @@4
    fresh->next = buckets[b];  @@4
    buckets[b] = fresh;  @@4
    n++;  @@4
    if ((double)n / m > 1) resize(2 * m + 1);  @@5
}

void resize(int new_m) {  @@6
    Node **old = buckets;
    int old_m = m;
    buckets = calloc(new_m, sizeof(Node *));
    m = new_m;
    for (int i = 0; i < old_m; i++) {  @@7
        Node *node = old[i];  @@7
        while (node) {  @@7
            Node *after = node->next;
            int b = node->key % m;  @@8
            node->next = buckets[b];  @@8
            buckets[b] = node;  @@8
            node = after;
        }
    }
    free(old);
}

int search(int key) {  @@9
    int b = key % m;  @@10
    for (Node *node = buckets[b]; node; node = node->next) {  @@11
        if (node->key == key) return 1;  @@12
    }
    return 0;  @@13
}

int delete_key(int key) {  @@14
    int b = key % m;  @@15
    Node *prev = NULL;
    for (Node *node = buckets[b]; node; prev = node, node = node->next) {  @@16
        if (node->key == key) {  @@17
            if (prev) prev->next = node->next;  @@17
            else buckets[b] = node->next;  @@17
            free(node);  @@17
            n--;  @@17
            return 1;  @@17
        }
    }
    return 0;  @@18
}`,
};
