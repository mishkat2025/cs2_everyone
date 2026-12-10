// Open addressing with linear probing as pseudocode and as a small program in
// Python, Java, C++ and C. A line ending in "@@N" belongs to pseudocode line N.
// EMPTY and TOMB are two values no key can have (keys are 0 or more).

import type { Sources } from '../../dsa/code';

export const probingPseudocode = [
  'insert(key):',
  '  i ← key mod m; free ← none',
  '  repeat m times, while slot[i] is not empty:',
  '    if slot[i] = key: return  (already there)',
  '    if slot[i] is a tombstone and free = none: free ← i',
  '    i ← (i + 1) mod m',
  '  if free = none and slot[i] is not empty: error "table is full"',
  '  if free = none: free ← i',
  '  slot[free] ← key',
  'search(key):',
  '  i ← key mod m',
  '  repeat m times, while slot[i] is not empty:',
  '    if slot[i] = key: return i',
  '    i ← (i + 1) mod m',
  '  return not found',
  'delete(key):',
  '  i ← search(key)',
  '  if i was found: slot[i] ← tombstone',
  'erase(key):  (the wrong way)',
  '  i ← search(key)',
  '  if i was found: slot[i] ← empty',
];

export const probingSources: Sources = {
  python: `
EMPTY, TOMB = -1, -2

class LinearProbingTable:
    def __init__(self, m=10):
        self.slots = [EMPTY] * m

    def insert(self, key):  @@0
        m = len(self.slots)
        i, free = key % m, -1  @@1
        for _ in range(m):  @@2
            if self.slots[i] == EMPTY:  @@2
                break  @@2
            if self.slots[i] == key:  @@3
                return  @@3
            if self.slots[i] == TOMB and free == -1:  @@4
                free = i  @@4
            i = (i + 1) % m  @@5
        if free == -1 and self.slots[i] != EMPTY:  @@6
            raise OverflowError("table is full")  @@6
        if free == -1:  @@7
            free = i  @@7
        self.slots[free] = key  @@8

    def search(self, key):  @@9
        m = len(self.slots)
        i = key % m  @@10
        for _ in range(m):  @@11
            if self.slots[i] == EMPTY:  @@11
                break  @@11
            if self.slots[i] == key:  @@12
                return i  @@12
            i = (i + 1) % m  @@13
        return -1  @@14

    def delete(self, key):  @@15
        i = self.search(key)  @@16
        if i != -1:  @@17
            self.slots[i] = TOMB  @@17

    def erase(self, key):  # the wrong way  @@18
        i = self.search(key)  @@19
        if i != -1:  @@20
            self.slots[i] = EMPTY  @@20`,

  java: `
class LinearProbingTable {
    static final int EMPTY = -1, TOMB = -2;
    int[] slots = new int[10];

    LinearProbingTable() { java.util.Arrays.fill(slots, EMPTY); }

    void insert(int key) {  @@0
        int m = slots.length;
        int i = key % m, free = -1;  @@1
        for (int p = 0; p < m; p++) {  @@2
            if (slots[i] == EMPTY) break;  @@2
            if (slots[i] == key) return;  @@3
            if (slots[i] == TOMB && free == -1) free = i;  @@4
            i = (i + 1) % m;  @@5
        }
        if (free == -1 && slots[i] != EMPTY)  @@6
            throw new IllegalStateException("table is full");  @@6
        if (free == -1) free = i;  @@7
        slots[free] = key;  @@8
    }

    int search(int key) {  @@9
        int m = slots.length;
        int i = key % m;  @@10
        for (int p = 0; p < m; p++) {  @@11
            if (slots[i] == EMPTY) break;  @@11
            if (slots[i] == key) return i;  @@12
            i = (i + 1) % m;  @@13
        }
        return -1;  @@14
    }

    void delete(int key) {  @@15
        int i = search(key);  @@16
        if (i != -1) slots[i] = TOMB;  @@17
    }

    void erase(int key) {  // the wrong way  @@18
        int i = search(key);  @@19
        if (i != -1) slots[i] = EMPTY;  @@20
    }
}`,

  cpp: `
const int EMPTY = -1, TOMB = -2;

struct LinearProbingTable {
    vector<int> slots = vector<int>(10, EMPTY);

    void insert(int key) {  @@0
        int m = slots.size();
        int i = key % m, free = -1;  @@1
        for (int p = 0; p < m; p++) {  @@2
            if (slots[i] == EMPTY) break;  @@2
            if (slots[i] == key) return;  @@3
            if (slots[i] == TOMB && free == -1) free = i;  @@4
            i = (i + 1) % m;  @@5
        }
        if (free == -1 && slots[i] != EMPTY)  @@6
            throw overflow_error("table is full");  @@6
        if (free == -1) free = i;  @@7
        slots[free] = key;  @@8
    }

    int search(int key) {  @@9
        int m = slots.size();
        int i = key % m;  @@10
        for (int p = 0; p < m; p++) {  @@11
            if (slots[i] == EMPTY) break;  @@11
            if (slots[i] == key) return i;  @@12
            i = (i + 1) % m;  @@13
        }
        return -1;  @@14
    }

    void remove(int key) {  // "delete" is taken in C++  @@15
        int i = search(key);  @@16
        if (i != -1) slots[i] = TOMB;  @@17
    }

    void erase(int key) {  // the wrong way  @@18
        int i = search(key);  @@19
        if (i != -1) slots[i] = EMPTY;  @@20
    }
};`,

  c: `
#define M 10
#define EMPTY (-1)
#define TOMB (-2)

int slots[M] = {EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY};

// Returns 1 if the key is in the table afterwards, 0 if the table was full.
int insert(int key) {  @@0
    int i = key % M, free = -1;  @@1
    for (int p = 0; p < M; p++) {  @@2
        if (slots[i] == EMPTY) break;  @@2
        if (slots[i] == key) return 1;  @@3
        if (slots[i] == TOMB && free == -1) free = i;  @@4
        i = (i + 1) % M;  @@5
    }
    if (free == -1 && slots[i] != EMPTY)  @@6
        return 0;  @@6
    if (free == -1) free = i;  @@7
    slots[free] = key;  @@8
    return 1;
}

int search(int key) {  @@9
    int i = key % M;  @@10
    for (int p = 0; p < M; p++) {  @@11
        if (slots[i] == EMPTY) break;  @@11
        if (slots[i] == key) return i;  @@12
        i = (i + 1) % M;  @@13
    }
    return -1;  @@14
}

void delete_key(int key) {  @@15
    int i = search(key);  @@16
    if (i != -1) slots[i] = TOMB;  @@17
}

void erase(int key) {  // the wrong way  @@18
    int i = search(key);  @@19
    if (i != -1) slots[i] = EMPTY;  @@20
}`,
};
