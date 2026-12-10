// The circular queue as pseudocode and as a small program in four languages.
// A line ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../../dsa/code';

export const pseudocode = [
  'enqueue(x):',
  '  if (rear + 1) mod capacity = front: error "queue is full"',
  '  data[rear] ← x',
  '  rear ← (rear + 1) mod capacity',
  'dequeue():',
  '  if front = rear: error "queue is empty"',
  '  x ← data[front]',
  '  front ← (front + 1) mod capacity',
  '  return x',
  'peek():',
  '  if front = rear: error "queue is empty"',
  '  return data[front]',
];

export const sources: Sources = {
  python: `
class CircularQueue:
    # One slot is always left free, so 8 slots hold at most 7 values.
    def __init__(self, capacity=8):
        self.data = [None] * capacity
        self.front = 0  # slot of the oldest value
        self.rear = 0   # slot the next value goes into

    def enqueue(self, x):  @@0
        if (self.rear + 1) % len(self.data) == self.front:  @@1
            raise OverflowError("queue is full")  @@1
        self.data[self.rear] = x  @@2
        self.rear = (self.rear + 1) % len(self.data)  @@3

    def dequeue(self):  @@4
        if self.front == self.rear:  @@5
            raise IndexError("queue is empty")  @@5
        x = self.data[self.front]  @@6
        self.front = (self.front + 1) % len(self.data)  @@7
        return x  @@8

    def peek(self):  @@9
        if self.front == self.rear:  @@10
            raise IndexError("queue is empty")  @@10
        return self.data[self.front]  @@11`,
  java: `
class CircularQueue {
    // One slot is always left free, so 8 slots hold at most 7 values.
    int[] data = new int[8];
    int front = 0;  // slot of the oldest value
    int rear = 0;   // slot the next value goes into

    void enqueue(int x) {  @@0
        if ((rear + 1) % data.length == front)  @@1
            throw new RuntimeException("queue is full");  @@1
        data[rear] = x;  @@2
        rear = (rear + 1) % data.length;  @@3
    }

    int dequeue() {  @@4
        if (front == rear)  @@5
            throw new RuntimeException("queue is empty");  @@5
        int x = data[front];  @@6
        front = (front + 1) % data.length;  @@7
        return x;  @@8
    }

    int peek() {  @@9
        if (front == rear)  @@10
            throw new RuntimeException("queue is empty");  @@10
        return data[front];  @@11
    }
}`,
  cpp: `
struct CircularQueue {
    // One slot is always left free, so 8 slots hold at most 7 values.
    static const int CAPACITY = 8;
    int data[CAPACITY];
    int front = 0;  // slot of the oldest value
    int rear = 0;   // slot the next value goes into

    void enqueue(int x) {  @@0
        if ((rear + 1) % CAPACITY == front)  @@1
            throw overflow_error("queue is full");  @@1
        data[rear] = x;  @@2
        rear = (rear + 1) % CAPACITY;  @@3
    }

    int dequeue() {  @@4
        if (front == rear)  @@5
            throw underflow_error("queue is empty");  @@5
        int x = data[front];  @@6
        front = (front + 1) % CAPACITY;  @@7
        return x;  @@8
    }

    int peek() {  @@9
        if (front == rear)  @@10
            throw underflow_error("queue is empty");  @@10
        return data[front];  @@11
    }
};`,
  c: `
#define CAPACITY 8

// One slot is always left free, so 8 slots hold at most 7 values.
int data[CAPACITY];
int front = 0;  // slot of the oldest value
int rear = 0;   // slot the next value goes into

// Each function returns 1 if it worked and 0 if it could not be done.
int enqueue(int x) {  @@0
    if ((rear + 1) % CAPACITY == front) return 0;  @@1
    data[rear] = x;  @@2
    rear = (rear + 1) % CAPACITY;  @@3
    return 1;
}

int dequeue(int *x) {  @@4
    if (front == rear) return 0;  @@5
    *x = data[front];  @@6
    front = (front + 1) % CAPACITY;  @@7
    return 1;  @@8
}

int peek(int *x) {  @@9
    if (front == rear) return 0;  @@10
    *x = data[front];  @@11
    return 1;
}`,
};
