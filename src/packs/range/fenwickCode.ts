// The Fenwick tree as a small program in four languages. "@@N" ties a line to
// line N of the pseudocode in fenwick.ts. Positions run from 1 to n, so the
// arrays have one unused place at index 0.

import type { Sources } from '../../dsa/code';

export const fenwickSources: Sources = {
  python: `
class Fenwick:
    def __init__(self, a):  @@0
        self.n = len(a)
        self.tree = [0] + list(a)  @@1
        for i in range(1, self.n + 1):  @@2
            j = i + (i & -i)  @@3
            if j <= self.n:  @@3
                self.tree[j] += self.tree[i]  @@3

    def prefix(self, i):  @@4
        total = 0  @@5
        while i > 0:  @@6
            total += self.tree[i]  @@7
            i -= i & -i  @@8
        return total  @@9

    def range_sum(self, l, r):  @@10
        return self.prefix(r) - self.prefix(l - 1)  @@11

    def add(self, i, v):  @@12
        while i <= self.n:  @@13
            self.tree[i] += v  @@14
            i += i & -i  @@15`,
  java: `
class Fenwick {
    int n;
    int[] tree;

    Fenwick(int[] a) {  @@0
        n = a.length;
        tree = new int[n + 1];
        for (int i = 1; i <= n; i++) tree[i] = a[i - 1];  @@1
        for (int i = 1; i <= n; i++) {  @@2
            int j = i + (i & -i);  @@3
            if (j <= n) tree[j] += tree[i];  @@3
        }
    }

    int prefix(int i) {  @@4
        int sum = 0;  @@5
        while (i > 0) {  @@6
            sum += tree[i];  @@7
            i -= i & -i;  @@8
        }
        return sum;  @@9
    }

    int rangeSum(int l, int r) {  @@10
        return prefix(r) - prefix(l - 1);  @@11
    }

    void add(int i, int v) {  @@12
        while (i <= n) {  @@13
            tree[i] += v;  @@14
            i += i & -i;  @@15
        }
    }
}`,
  cpp: `
struct Fenwick {
    int n;
    vector<int> tree;

    Fenwick(const vector<int>& a) : n(a.size()), tree(a.size() + 1) {  @@0
        for (int i = 1; i <= n; i++) tree[i] = a[i - 1];  @@1
        for (int i = 1; i <= n; i++) {  @@2
            int j = i + (i & -i);  @@3
            if (j <= n) tree[j] += tree[i];  @@3
        }
    }

    int prefix(int i) const {  @@4
        int sum = 0;  @@5
        while (i > 0) {  @@6
            sum += tree[i];  @@7
            i -= i & -i;  @@8
        }
        return sum;  @@9
    }

    int rangeSum(int l, int r) const {  @@10
        return prefix(r) - prefix(l - 1);  @@11
    }

    void add(int i, int v) {  @@12
        while (i <= n) {  @@13
            tree[i] += v;  @@14
            i += i & -i;  @@15
        }
    }
};`,
  c: `
#define MAXN 64
int tree[MAXN + 1];
int n;

void build(const int a[], int count) {  @@0
    n = count;
    for (int i = 1; i <= n; i++) tree[i] = a[i - 1];  @@1
    for (int i = 1; i <= n; i++) {  @@2
        int j = i + (i & -i);  @@3
        if (j <= n) tree[j] += tree[i];  @@3
    }
}

int prefix(int i) {  @@4
    int sum = 0;  @@5
    while (i > 0) {  @@6
        sum += tree[i];  @@7
        i -= i & -i;  @@8
    }
    return sum;  @@9
}

int range_sum(int l, int r) {  @@10
    return prefix(r) - prefix(l - 1);  @@11
}

void add(int i, int v) {  @@12
    while (i <= n) {  @@13
        tree[i] += v;  @@14
        i += i & -i;  @@15
    }
}`,
};
