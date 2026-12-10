// The max-heap with a bottom-up build, as a small program in four languages.
// "@@N" ties a line to line N of the pseudocode in maxHeap.ts.

import type { Sources } from '../../dsa/code';

export const heapSources: Sources = {
  python: `
class MaxHeap:
    def __init__(self, values):  @@0
        self.a = list(values)
        for i in range(len(self.a) // 2 - 1, -1, -1):  @@1
            self.sift_down(i)  @@2

    def sift_down(self, i):  @@3
        a, n = self.a, len(self.a)
        while 2 * i + 1 < n:  @@4
            c = 2 * i + 1  @@5
            if c + 1 < n and a[c + 1] > a[c]:  @@5
                c += 1  @@5
            if a[i] >= a[c]:  @@6
                return  @@6
            a[i], a[c] = a[c], a[i]  @@7
            i = c  @@7

    def insert(self, x):  @@8
        a = self.a
        a.append(x)  @@9
        i = len(a) - 1
        while i > 0 and a[i] > a[(i - 1) // 2]:  @@10
            p = (i - 1) // 2
            a[i], a[p] = a[p], a[i]  @@10
            i = p

    def extract_max(self):  @@11
        if not self.a:  @@12
            raise IndexError("heap is empty")  @@12
        top = self.a[0]  @@13
        last = self.a.pop()  @@13
        if self.a:
            self.a[0] = last  @@13
            self.sift_down(0)  @@14
        return top  @@15`,
  java: `
class MaxHeap {
    int[] a = new int[64];
    int n;

    MaxHeap(int[] values) {  @@0
        n = values.length;
        System.arraycopy(values, 0, a, 0, n);
        for (int i = n / 2 - 1; i >= 0; i--)  @@1
            siftDown(i);  @@2
    }

    void siftDown(int i) {  @@3
        while (2 * i + 1 < n) {  @@4
            int c = 2 * i + 1;  @@5
            if (c + 1 < n && a[c + 1] > a[c]) c++;  @@5
            if (a[i] >= a[c]) return;  @@6
            int t = a[i]; a[i] = a[c]; a[c] = t;  @@7
            i = c;  @@7
        }
    }

    void insert(int x) {  @@8
        a[n++] = x;  @@9
        int i = n - 1;
        while (i > 0 && a[i] > a[(i - 1) / 2]) {  @@10
            int p = (i - 1) / 2;
            int t = a[i]; a[i] = a[p]; a[p] = t;  @@10
            i = p;
        }
    }

    int extractMax() {  @@11
        if (n == 0) throw new RuntimeException("heap is empty");  @@12
        int top = a[0];  @@13
        a[0] = a[--n];  @@13
        siftDown(0);  @@14
        return top;  @@15
    }
}`,
  cpp: `
struct MaxHeap {
    vector<int> a;

    MaxHeap(const vector<int>& values) : a(values) {  @@0
        for (int i = (int)a.size() / 2 - 1; i >= 0; i--)  @@1
            siftDown(i);  @@2
    }

    void siftDown(int i) {  @@3
        int n = a.size();
        while (2 * i + 1 < n) {  @@4
            int c = 2 * i + 1;  @@5
            if (c + 1 < n && a[c + 1] > a[c]) c++;  @@5
            if (a[i] >= a[c]) return;  @@6
            swap(a[i], a[c]);  @@7
            i = c;  @@7
        }
    }

    void insert(int x) {  @@8
        a.push_back(x);  @@9
        int i = a.size() - 1;
        while (i > 0 && a[i] > a[(i - 1) / 2]) {  @@10
            swap(a[i], a[(i - 1) / 2]);  @@10
            i = (i - 1) / 2;
        }
    }

    int extractMax() {  @@11
        if (a.empty()) throw underflow_error("heap is empty");  @@12
        int top = a[0];  @@13
        a[0] = a.back();  @@13
        a.pop_back();  @@13
        siftDown(0);  @@14
        return top;  @@15
    }
};`,
  c: `
int a[64];
int n = 0;

void sift_down(int i) {  @@3
    while (2 * i + 1 < n) {  @@4
        int c = 2 * i + 1;  @@5
        if (c + 1 < n && a[c + 1] > a[c]) c++;  @@5
        if (a[i] >= a[c]) return;  @@6
        int t = a[i]; a[i] = a[c]; a[c] = t;  @@7
        i = c;  @@7
    }
}

void build_heap(const int values[], int count) {  @@0
    n = count;
    for (int i = 0; i < n; i++) a[i] = values[i];
    for (int i = n / 2 - 1; i >= 0; i--)  @@1
        sift_down(i);  @@2
}

void insert(int x) {  @@8
    a[n++] = x;  @@9
    int i = n - 1;
    while (i > 0 && a[i] > a[(i - 1) / 2]) {  @@10
        int p = (i - 1) / 2;
        int t = a[i]; a[i] = a[p]; a[p] = t;  @@10
        i = p;
    }
}

// Returns 1 and stores the largest value in *top, or 0 if the heap is empty.
int extract_max(int *top) {  @@11
    if (n == 0) return 0;  @@12
    *top = a[0];  @@13
    a[0] = a[--n];  @@13
    sift_down(0);  @@14
    return 1;  @@15
}`,
};
