// The deque as pseudocode and as a small program in four languages.
// A line ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../../dsa/code';

export const pseudocode = [
  'pushFront(x):',
  '  if size = capacity: error "deque is full"',
  '  front ← (front − 1 + capacity) mod capacity',
  '  data[front] ← x, size ← size + 1',
  'pushBack(x):',
  '  if size = capacity: error "deque is full"',
  '  data[back] ← x, size ← size + 1',
  '  back ← (back + 1) mod capacity',
  'popFront():',
  '  if size = 0: error "deque is empty"',
  '  x ← data[front]',
  '  front ← (front + 1) mod capacity, size ← size − 1',
  '  return x',
  'popBack():',
  '  if size = 0: error "deque is empty"',
  '  back ← (back − 1 + capacity) mod capacity',
  '  x ← data[back], size ← size − 1',
  '  return x',
];

export const sources: Sources = {
  python: `
class CircularDeque:
    def __init__(self, capacity=8):
        self.data = [None] * capacity
        self.front = 0  # index of the first value
        self.back = 0   # index just after the last value
        self.size = 0

    def push_front(self, x):  @@0
        if self.size == len(self.data):  @@1
            raise OverflowError("deque is full")  @@1
        self.front = (self.front - 1 + len(self.data)) % len(self.data)  @@2
        self.data[self.front] = x  @@3
        self.size += 1  @@3

    def push_back(self, x):  @@4
        if self.size == len(self.data):  @@5
            raise OverflowError("deque is full")  @@5
        self.data[self.back] = x  @@6
        self.size += 1  @@6
        self.back = (self.back + 1) % len(self.data)  @@7

    def pop_front(self):  @@8
        if self.size == 0:  @@9
            raise IndexError("deque is empty")  @@9
        x = self.data[self.front]  @@10
        self.front = (self.front + 1) % len(self.data)  @@11
        self.size -= 1  @@11
        return x  @@12

    def pop_back(self):  @@13
        if self.size == 0:  @@14
            raise IndexError("deque is empty")  @@14
        self.back = (self.back - 1 + len(self.data)) % len(self.data)  @@15
        x = self.data[self.back]  @@16
        self.size -= 1  @@16
        return x  @@17`,
  java: `
class CircularDeque {
    int[] data = new int[8];
    int front = 0;  // index of the first value
    int back = 0;   // index just after the last value
    int size = 0;

    void pushFront(int x) {  @@0
        if (size == data.length)  @@1
            throw new RuntimeException("deque is full");  @@1
        front = (front - 1 + data.length) % data.length;  @@2
        data[front] = x;  @@3
        size++;  @@3
    }

    void pushBack(int x) {  @@4
        if (size == data.length)  @@5
            throw new RuntimeException("deque is full");  @@5
        data[back] = x;  @@6
        size++;  @@6
        back = (back + 1) % data.length;  @@7
    }

    int popFront() {  @@8
        if (size == 0)  @@9
            throw new RuntimeException("deque is empty");  @@9
        int x = data[front];  @@10
        front = (front + 1) % data.length;  @@11
        size--;  @@11
        return x;  @@12
    }

    int popBack() {  @@13
        if (size == 0)  @@14
            throw new RuntimeException("deque is empty");  @@14
        back = (back - 1 + data.length) % data.length;  @@15
        int x = data[back];  @@16
        size--;  @@16
        return x;  @@17
    }
}`,
  cpp: `
struct CircularDeque {
    static const int CAPACITY = 8;
    int data[CAPACITY];
    int front = 0;  // index of the first value
    int back = 0;   // index just after the last value
    int size = 0;

    void pushFront(int x) {  @@0
        if (size == CAPACITY)  @@1
            throw overflow_error("deque is full");  @@1
        front = (front - 1 + CAPACITY) % CAPACITY;  @@2
        data[front] = x;  @@3
        size++;  @@3
    }

    void pushBack(int x) {  @@4
        if (size == CAPACITY)  @@5
            throw overflow_error("deque is full");  @@5
        data[back] = x;  @@6
        size++;  @@6
        back = (back + 1) % CAPACITY;  @@7
    }

    int popFront() {  @@8
        if (size == 0)  @@9
            throw underflow_error("deque is empty");  @@9
        int x = data[front];  @@10
        front = (front + 1) % CAPACITY;  @@11
        size--;  @@11
        return x;  @@12
    }

    int popBack() {  @@13
        if (size == 0)  @@14
            throw underflow_error("deque is empty");  @@14
        back = (back - 1 + CAPACITY) % CAPACITY;  @@15
        int x = data[back];  @@16
        size--;  @@16
        return x;  @@17
    }
};`,
  c: `
#define CAPACITY 8

int data[CAPACITY];
int front = 0;  // index of the first value
int back = 0;   // index just after the last value
int size = 0;

// Each function returns 1 if it worked and 0 if it could not be done.
int push_front(int x) {  @@0
    if (size == CAPACITY) return 0;  @@1
    front = (front - 1 + CAPACITY) % CAPACITY;  @@2
    data[front] = x;  @@3
    size++;  @@3
    return 1;
}

int push_back(int x) {  @@4
    if (size == CAPACITY) return 0;  @@5
    data[back] = x;  @@6
    size++;  @@6
    back = (back + 1) % CAPACITY;  @@7
    return 1;
}

int pop_front(int *x) {  @@8
    if (size == 0) return 0;  @@9
    *x = data[front];  @@10
    front = (front + 1) % CAPACITY;  @@11
    size--;  @@11
    return 1;  @@12
}

int pop_back(int *x) {  @@13
    if (size == 0) return 0;  @@14
    back = (back - 1 + CAPACITY) % CAPACITY;  @@15
    *x = data[back];  @@16
    size--;  @@16
    return 1;  @@17
}`,
};
