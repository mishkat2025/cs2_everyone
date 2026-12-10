// The doubly linked list as pseudocode and as a small program in four
// languages. A line ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../../dsa/code';

export const pseudocode = [
  'addFirst(x):',
  '  node ← new Node(x)',
  '  node.next ← head',
  '  if head ≠ null: head.prev ← node',
  '  else: tail ← node',
  '  head ← node',
  'addLast(x):',
  '  node ← new Node(x)',
  '  node.prev ← tail',
  '  if tail ≠ null: tail.next ← node',
  '  else: head ← node',
  '  tail ← node',
  'search(x):',
  '  cur ← head',
  '  while cur ≠ null and cur.value ≠ x: cur ← cur.next',
  '  return cur',
  'removeFirst():',
  '  if head = null: error "list is empty"',
  '  return unlink(head)',
  'removeLast():',
  '  if tail = null: error "list is empty"',
  '  return unlink(tail)',
  'remove(x):',
  '  node ← search(x)',
  '  if node ≠ null: unlink(node)',
  'unlink(node):',
  '  if node.prev ≠ null: node.prev.next ← node.next',
  '  else: head ← node.next',
  '  if node.next ≠ null: node.next.prev ← node.prev',
  '  else: tail ← node.prev',
];

export const sources: Sources = {
  python: `
class Node:
    def __init__(self, value):
        self.value = value
        self.next = None
        self.prev = None

class DoublyLinkedList:
    def __init__(self):
        self.head = None
        self.tail = None

    def add_first(self, x):  @@0
        node = Node(x)  @@1
        node.next = self.head  @@2
        if self.head is not None:  @@3
            self.head.prev = node  @@3
        else:  @@4
            self.tail = node  @@4
        self.head = node  @@5

    def add_last(self, x):  @@6
        node = Node(x)  @@7
        node.prev = self.tail  @@8
        if self.tail is not None:  @@9
            self.tail.next = node  @@9
        else:  @@10
            self.head = node  @@10
        self.tail = node  @@11

    def search(self, x):  @@12
        cur = self.head  @@13
        while cur is not None and cur.value != x:  @@14
            cur = cur.next  @@14
        return cur  @@15

    def remove_first(self):  @@16
        if self.head is None:  @@17
            raise IndexError("list is empty")  @@17
        return self.unlink(self.head)  @@18

    def remove_last(self):  @@19
        if self.tail is None:  @@20
            raise IndexError("list is empty")  @@20
        return self.unlink(self.tail)  @@21

    def remove(self, x):  @@22
        node = self.search(x)  @@23
        if node is not None:  @@24
            self.unlink(node)  @@24

    def unlink(self, node):  @@25
        if node.prev is not None:  @@26
            node.prev.next = node.next  @@26
        else:  @@27
            self.head = node.next  @@27
        if node.next is not None:  @@28
            node.next.prev = node.prev  @@28
        else:  @@29
            self.tail = node.prev  @@29
        return node.value`,
  java: `
class Node {
    int value;
    Node next, prev;
    Node(int value) { this.value = value; }
}

class DoublyLinkedList {
    Node head, tail;

    void addFirst(int x) {  @@0
        Node node = new Node(x);  @@1
        node.next = head;  @@2
        if (head != null) head.prev = node;  @@3
        else tail = node;  @@4
        head = node;  @@5
    }

    void addLast(int x) {  @@6
        Node node = new Node(x);  @@7
        node.prev = tail;  @@8
        if (tail != null) tail.next = node;  @@9
        else head = node;  @@10
        tail = node;  @@11
    }

    Node search(int x) {  @@12
        Node cur = head;  @@13
        while (cur != null && cur.value != x) cur = cur.next;  @@14
        return cur;  @@15
    }

    int removeFirst() {  @@16
        if (head == null) throw new RuntimeException("list is empty");  @@17
        return unlink(head);  @@18
    }

    int removeLast() {  @@19
        if (tail == null) throw new RuntimeException("list is empty");  @@20
        return unlink(tail);  @@21
    }

    void remove(int x) {  @@22
        Node node = search(x);  @@23
        if (node != null) unlink(node);  @@24
    }

    int unlink(Node node) {  @@25
        if (node.prev != null) node.prev.next = node.next;  @@26
        else head = node.next;  @@27
        if (node.next != null) node.next.prev = node.prev;  @@28
        else tail = node.prev;  @@29
        return node.value;
    }
}`,
  cpp: `
struct Node {
    int value;
    Node* next = nullptr;
    Node* prev = nullptr;
    Node(int value) : value(value) {}
};

struct DoublyLinkedList {
    Node* head = nullptr;
    Node* tail = nullptr;

    void addFirst(int x) {  @@0
        Node* node = new Node(x);  @@1
        node->next = head;  @@2
        if (head != nullptr) head->prev = node;  @@3
        else tail = node;  @@4
        head = node;  @@5
    }

    void addLast(int x) {  @@6
        Node* node = new Node(x);  @@7
        node->prev = tail;  @@8
        if (tail != nullptr) tail->next = node;  @@9
        else head = node;  @@10
        tail = node;  @@11
    }

    Node* search(int x) {  @@12
        Node* cur = head;  @@13
        while (cur != nullptr && cur->value != x) cur = cur->next;  @@14
        return cur;  @@15
    }

    int removeFirst() {  @@16
        if (head == nullptr) throw underflow_error("list is empty");  @@17
        return unlink(head);  @@18
    }

    int removeLast() {  @@19
        if (tail == nullptr) throw underflow_error("list is empty");  @@20
        return unlink(tail);  @@21
    }

    void remove(int x) {  @@22
        Node* node = search(x);  @@23
        if (node != nullptr) unlink(node);  @@24
    }

    int unlink(Node* node) {  @@25
        if (node->prev != nullptr) node->prev->next = node->next;  @@26
        else head = node->next;  @@27
        if (node->next != nullptr) node->next->prev = node->prev;  @@28
        else tail = node->prev;  @@29
        int value = node->value;
        delete node;
        return value;
    }
};`,
  c: `
typedef struct Node {
    int value;
    struct Node *next, *prev;
} Node;

Node *head = NULL, *tail = NULL;

Node *new_node(int x) {
    Node *node = malloc(sizeof(Node));
    node->value = x;
    node->next = node->prev = NULL;
    return node;
}

void add_first(int x) {  @@0
    Node *node = new_node(x);  @@1
    node->next = head;  @@2
    if (head != NULL) head->prev = node;  @@3
    else tail = node;  @@4
    head = node;  @@5
}

void add_last(int x) {  @@6
    Node *node = new_node(x);  @@7
    node->prev = tail;  @@8
    if (tail != NULL) tail->next = node;  @@9
    else head = node;  @@10
    tail = node;  @@11
}

Node *search(int x) {  @@12
    Node *cur = head;  @@13
    while (cur != NULL && cur->value != x) cur = cur->next;  @@14
    return cur;  @@15
}

int unlink_node(Node *node) {  @@25
    if (node->prev != NULL) node->prev->next = node->next;  @@26
    else head = node->next;  @@27
    if (node->next != NULL) node->next->prev = node->prev;  @@28
    else tail = node->prev;  @@29
    int value = node->value;
    free(node);
    return value;
}

// These two return 1 if a value was removed and 0 if the list was empty.
int remove_first(int *x) {  @@16
    if (head == NULL) return 0;  @@17
    *x = unlink_node(head);  @@18
    return 1;
}

int remove_last(int *x) {  @@19
    if (tail == NULL) return 0;  @@20
    *x = unlink_node(tail);  @@21
    return 1;
}

void remove_value(int x) {  @@22
    Node *node = search(x);  @@23
    if (node != NULL) unlink_node(node);  @@24
}`,
};
