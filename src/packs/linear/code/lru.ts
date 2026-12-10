// The LRU cache as pseudocode and as a small program in four languages.
// A line ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../../dsa/code';

export const pseudocode = [
  'get(key):',
  '  if key not in map: return −1',
  '  node ← map[key]',
  '  moveToFront(node)',
  '  return node.value',
  'put(key, value):',
  '  if key in map:',
  '    node ← map[key], node.value ← value',
  '    moveToFront(node), return',
  '  if size of map = capacity:',
  '    lru ← tail.prev',
  '    unlink(lru), delete map[lru.key]',
  '  node ← new Node(key, value)',
  '  addFront(node), map[key] ← node',
  'moveToFront(node):',
  '  unlink(node), addFront(node)',
  'unlink(node):',
  '  node.prev.next ← node.next, node.next.prev ← node.prev',
  'addFront(node):',
  '  node.prev ← head, node.next ← head.next',
  '  head.next.prev ← node, head.next ← node',
];

export const sources: Sources = {
  python: `
class Node:
    def __init__(self, key=0, value=0):
        self.key, self.value = key, value
        self.prev = self.next = None

class LRUCache:
    def __init__(self, capacity=4):
        self.capacity = capacity
        self.map = {}  # key -> node
        self.head, self.tail = Node(), Node()  # sentinels at the two ends
        self.head.next, self.tail.prev = self.tail, self.head

    def get(self, key):  @@0
        if key not in self.map:  @@1
            return -1  @@1
        node = self.map[key]  @@2
        self.move_to_front(node)  @@3
        return node.value  @@4

    def put(self, key, value):  @@5
        if key in self.map:  @@6
            node = self.map[key]  @@7
            node.value = value  @@7
            self.move_to_front(node)  @@8
            return  @@8
        if len(self.map) == self.capacity:  @@9
            lru = self.tail.prev  @@10
            self.unlink(lru)  @@11
            del self.map[lru.key]  @@11
        node = Node(key, value)  @@12
        self.add_front(node)  @@13
        self.map[key] = node  @@13

    def move_to_front(self, node):  @@14
        self.unlink(node)  @@15
        self.add_front(node)  @@15

    def unlink(self, node):  @@16
        node.prev.next = node.next  @@17
        node.next.prev = node.prev  @@17

    def add_front(self, node):  @@18
        node.prev, node.next = self.head, self.head.next  @@19
        self.head.next.prev = node  @@20
        self.head.next = node  @@20`,
  java: `
import java.util.HashMap;

class Node {
    int key, value;
    Node prev, next;
    Node(int key, int value) { this.key = key; this.value = value; }
}

class LRUCache {
    int capacity;
    HashMap<Integer, Node> map = new HashMap<>();
    Node head = new Node(0, 0), tail = new Node(0, 0);  // sentinels

    LRUCache(int capacity) {
        this.capacity = capacity;
        head.next = tail;
        tail.prev = head;
    }

    int get(int key) {  @@0
        if (!map.containsKey(key)) return -1;  @@1
        Node node = map.get(key);  @@2
        moveToFront(node);  @@3
        return node.value;  @@4
    }

    void put(int key, int value) {  @@5
        if (map.containsKey(key)) {  @@6
            Node node = map.get(key);  @@7
            node.value = value;  @@7
            moveToFront(node);  @@8
            return;  @@8
        }
        if (map.size() == capacity) {  @@9
            Node lru = tail.prev;  @@10
            unlink(lru);  @@11
            map.remove(lru.key);  @@11
        }
        Node node = new Node(key, value);  @@12
        addFront(node);  @@13
        map.put(key, node);  @@13
    }

    void moveToFront(Node node) {  @@14
        unlink(node);  @@15
        addFront(node);  @@15
    }

    void unlink(Node node) {  @@16
        node.prev.next = node.next;  @@17
        node.next.prev = node.prev;  @@17
    }

    void addFront(Node node) {  @@18
        node.prev = head;  @@19
        node.next = head.next;  @@19
        head.next.prev = node;  @@20
        head.next = node;  @@20
    }
}`,
  cpp: `
struct Node {
    int key, value;
    Node* prev = nullptr;
    Node* next = nullptr;
    Node(int key, int value) : key(key), value(value) {}
};

struct LRUCache {
    int capacity;
    unordered_map<int, Node*> map;
    Node* head = new Node(0, 0);  // sentinels at the two ends
    Node* tail = new Node(0, 0);

    LRUCache(int capacity) : capacity(capacity) {
        head->next = tail;
        tail->prev = head;
    }

    int get(int key) {  @@0
        if (map.count(key) == 0) return -1;  @@1
        Node* node = map[key];  @@2
        moveToFront(node);  @@3
        return node->value;  @@4
    }

    void put(int key, int value) {  @@5
        if (map.count(key) > 0) {  @@6
            Node* node = map[key];  @@7
            node->value = value;  @@7
            moveToFront(node);  @@8
            return;  @@8
        }
        if ((int)map.size() == capacity) {  @@9
            Node* lru = tail->prev;  @@10
            unlink(lru);  @@11
            map.erase(lru->key);  @@11
            delete lru;
        }
        Node* node = new Node(key, value);  @@12
        addFront(node);  @@13
        map[key] = node;  @@13
    }

    void moveToFront(Node* node) {  @@14
        unlink(node);  @@15
        addFront(node);  @@15
    }

    void unlink(Node* node) {  @@16
        node->prev->next = node->next;  @@17
        node->next->prev = node->prev;  @@17
    }

    void addFront(Node* node) {  @@18
        node->prev = head;  @@19
        node->next = head->next;  @@19
        head->next->prev = node;  @@20
        head->next = node;  @@20
    }
};`,
  c: `
#define CAPACITY 4
#define MAX_KEY 100  // keys are 0 to 99, so an array indexed by key does the map's job

typedef struct Node {
    int key, value;
    struct Node *prev, *next;
} Node;

Node *map[MAX_KEY];  // map[key] is that key's node, or NULL
int size = 0;

// The two sentinels start out pointing at each other.
Node tail;
Node head = {0, 0, NULL, &tail};
Node tail = {0, 0, &head, NULL};

void unlink_node(Node *node) {  @@16
    node->prev->next = node->next;  @@17
    node->next->prev = node->prev;  @@17
}

void add_front(Node *node) {  @@18
    node->prev = &head;  @@19
    node->next = head.next;  @@19
    head.next->prev = node;  @@20
    head.next = node;  @@20
}

void move_to_front(Node *node) {  @@14
    unlink_node(node);  @@15
    add_front(node);  @@15
}

int get(int key) {  @@0
    if (map[key] == NULL) return -1;  @@1
    Node *node = map[key];  @@2
    move_to_front(node);  @@3
    return node->value;  @@4
}

void put(int key, int value) {  @@5
    if (map[key] != NULL) {  @@6
        map[key]->value = value;  @@7
        move_to_front(map[key]);  @@8
        return;  @@8
    }
    if (size == CAPACITY) {  @@9
        Node *lru = tail.prev;  @@10
        unlink_node(lru);  @@11
        map[lru->key] = NULL;  @@11
        free(lru);
        size--;
    }
    Node *node = malloc(sizeof(Node));  @@12
    node->key = key;  @@12
    node->value = value;  @@12
    add_front(node);  @@13
    map[key] = node;  @@13
    size++;  @@13
}`,
};
