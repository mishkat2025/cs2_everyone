// The dynamic array as pseudocode and as a small program in four languages.
// A line ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../../dsa/code';

export const pseudocode = [
  'append(x):',
  '  if size = capacity: grow()',
  '  data[size] ← x, size ← size + 1',
  'grow():',
  '  capacity ← capacity × 2',
  '  bigger ← new array of capacity slots',
  '  for i from 0 to size − 1: bigger[i] ← data[i]',
  '  data ← bigger',
  'pop():',
  '  if size = 0: error "array is empty"',
  '  size ← size − 1',
  '  return data[size]',
  'get(i):',
  '  if i ≥ size: error "index out of range"',
  '  return data[i]',
  'insert(i, x):',
  '  if i > size: error "index out of range"',
  '  if size = capacity: grow()',
  '  for j from size down to i + 1: data[j] ← data[j − 1]',
  '  data[i] ← x, size ← size + 1',
];

export const sources: Sources = {
  python: `
class DynamicArray:
    def __init__(self):
        self.capacity = 2
        self.size = 0
        self.data = [None] * self.capacity

    def append(self, x):  @@0
        if self.size == self.capacity:  @@1
            self.grow()  @@1
        self.data[self.size] = x  @@2
        self.size += 1  @@2

    def grow(self):  @@3
        self.capacity *= 2  @@4
        bigger = [None] * self.capacity  @@5
        for i in range(self.size):  @@6
            bigger[i] = self.data[i]  @@6
        self.data = bigger  @@7

    def pop(self):  @@8
        if self.size == 0:  @@9
            raise IndexError("array is empty")  @@9
        self.size -= 1  @@10
        return self.data[self.size]  @@11

    def get(self, i):  @@12
        if i >= self.size:  @@13
            raise IndexError("index out of range")  @@13
        return self.data[i]  @@14

    def insert(self, i, x):  @@15
        if i > self.size:  @@16
            raise IndexError("index out of range")  @@16
        if self.size == self.capacity:  @@17
            self.grow()  @@17
        for j in range(self.size, i, -1):  @@18
            self.data[j] = self.data[j - 1]  @@18
        self.data[i] = x  @@19
        self.size += 1  @@19`,
  java: `
class DynamicArray {
    int capacity = 2;
    int size = 0;
    int[] data = new int[capacity];

    void append(int x) {  @@0
        if (size == capacity) grow();  @@1
        data[size] = x;  @@2
        size++;  @@2
    }

    void grow() {  @@3
        capacity *= 2;  @@4
        int[] bigger = new int[capacity];  @@5
        for (int i = 0; i < size; i++)  @@6
            bigger[i] = data[i];  @@6
        data = bigger;  @@7
    }

    int pop() {  @@8
        if (size == 0)  @@9
            throw new RuntimeException("array is empty");  @@9
        size--;  @@10
        return data[size];  @@11
    }

    int get(int i) {  @@12
        if (i >= size)  @@13
            throw new RuntimeException("index out of range");  @@13
        return data[i];  @@14
    }

    void insert(int i, int x) {  @@15
        if (i > size)  @@16
            throw new RuntimeException("index out of range");  @@16
        if (size == capacity) grow();  @@17
        for (int j = size; j > i; j--)  @@18
            data[j] = data[j - 1];  @@18
        data[i] = x;  @@19
        size++;  @@19
    }
}`,
  cpp: `
struct DynamicArray {
    int capacity = 2;
    int size = 0;
    int* data = new int[capacity];

    void append(int x) {  @@0
        if (size == capacity) grow();  @@1
        data[size] = x;  @@2
        size++;  @@2
    }

    void grow() {  @@3
        capacity *= 2;  @@4
        int* bigger = new int[capacity];  @@5
        for (int i = 0; i < size; i++)  @@6
            bigger[i] = data[i];  @@6
        delete[] data;
        data = bigger;  @@7
    }

    int pop() {  @@8
        if (size == 0)  @@9
            throw underflow_error("array is empty");  @@9
        size--;  @@10
        return data[size];  @@11
    }

    int get(int i) {  @@12
        if (i >= size)  @@13
            throw out_of_range("index out of range");  @@13
        return data[i];  @@14
    }

    void insert(int i, int x) {  @@15
        if (i > size)  @@16
            throw out_of_range("index out of range");  @@16
        if (size == capacity) grow();  @@17
        for (int j = size; j > i; j--)  @@18
            data[j] = data[j - 1];  @@18
        data[i] = x;  @@19
        size++;  @@19
    }
};`,
  c: `
int capacity = 2;
int size = 0;
int *data;  // Set up once with: data = malloc(capacity * sizeof(int));

void grow(void) {  @@3
    capacity *= 2;  @@4
    int *bigger = malloc(capacity * sizeof(int));  @@5
    for (int i = 0; i < size; i++)  @@6
        bigger[i] = data[i];  @@6
    free(data);
    data = bigger;  @@7
}

void append(int x) {  @@0
    if (size == capacity) grow();  @@1
    data[size] = x;  @@2
    size++;  @@2
}

// The next three return 1 if it worked and 0 if it could not be done.
int pop(int *x) {  @@8
    if (size == 0) return 0;  @@9
    size--;  @@10
    *x = data[size];  @@11
    return 1;
}

int get(int i, int *x) {  @@12
    if (i >= size) return 0;  @@13
    *x = data[i];  @@14
    return 1;
}

int insert(int i, int x) {  @@15
    if (i > size) return 0;  @@16
    if (size == capacity) grow();  @@17
    for (int j = size; j > i; j--)  @@18
        data[j] = data[j - 1];  @@18
    data[i] = x;  @@19
    size++;  @@19
    return 1;
}`,
};
