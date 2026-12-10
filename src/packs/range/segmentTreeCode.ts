// The segment tree for range sums as a small program in four languages.
// "@@N" ties a line to line N of the pseudocode in segmentTree.ts. Node 1 is
// the root and node k has children 2k and 2k + 1, so 4n places are enough.

import type { Sources } from '../../dsa/code';

export const segSources: Sources = {
  python: `
class SegmentTree:
    def __init__(self, a):
        self.a = list(a)
        self.n = len(a)
        self.tree = [0] * (4 * self.n)
        self.build(1, 0, self.n - 1)

    def build(self, node, l, r):  @@0
        if l == r:  @@1
            self.tree[node] = self.a[l]  @@1
            return  @@1
        m = (l + r) // 2  @@2
        self.build(2 * node, l, m)  @@2
        self.build(2 * node + 1, m + 1, r)  @@2
        self.tree[node] = self.tree[2 * node] + self.tree[2 * node + 1]  @@3

    def query(self, node, l, r, ql, qr):  @@4
        if r < ql or qr < l:  @@5
            return 0  @@5
        if ql <= l and r <= qr:  @@6
            return self.tree[node]  @@6
        m = (l + r) // 2  @@7
        return (self.query(2 * node, l, m, ql, qr) +  @@8
                self.query(2 * node + 1, m + 1, r, ql, qr))  @@8

    def update(self, node, l, r, i, v):  @@9
        if l == r:  @@10
            self.tree[node] = v  @@10
            return  @@10
        m = (l + r) // 2  @@11
        if i <= m:  @@11
            self.update(2 * node, l, m, i, v)  @@11
        else:  @@11
            self.update(2 * node + 1, m + 1, r, i, v)  @@11
        self.tree[node] = self.tree[2 * node] + self.tree[2 * node + 1]  @@12

    def range_sum(self, ql, qr):
        return self.query(1, 0, self.n - 1, ql, qr)

    def set(self, i, v):
        self.update(1, 0, self.n - 1, i, v)`,
  java: `
class SegmentTree {
    int n;
    int[] a, tree;

    SegmentTree(int[] a) {
        this.a = a.clone();
        n = a.length;
        tree = new int[4 * n];
        build(1, 0, n - 1);
    }

    void build(int node, int l, int r) {  @@0
        if (l == r) { tree[node] = a[l]; return; }  @@1
        int m = (l + r) / 2;  @@2
        build(2 * node, l, m);  @@2
        build(2 * node + 1, m + 1, r);  @@2
        tree[node] = tree[2 * node] + tree[2 * node + 1];  @@3
    }

    int query(int node, int l, int r, int ql, int qr) {  @@4
        if (r < ql || qr < l) return 0;  @@5
        if (ql <= l && r <= qr) return tree[node];  @@6
        int m = (l + r) / 2;  @@7
        return query(2 * node, l, m, ql, qr)  @@8
             + query(2 * node + 1, m + 1, r, ql, qr);  @@8
    }

    void update(int node, int l, int r, int i, int v) {  @@9
        if (l == r) { tree[node] = v; return; }  @@10
        int m = (l + r) / 2;  @@11
        if (i <= m) update(2 * node, l, m, i, v);  @@11
        else update(2 * node + 1, m + 1, r, i, v);  @@11
        tree[node] = tree[2 * node] + tree[2 * node + 1];  @@12
    }

    int rangeSum(int ql, int qr) { return query(1, 0, n - 1, ql, qr); }
    void set(int i, int v) { update(1, 0, n - 1, i, v); }
}`,
  cpp: `
struct SegmentTree {
    int n;
    vector<int> a, tree;

    SegmentTree(const vector<int>& values) : n(values.size()), a(values), tree(4 * values.size()) {
        build(1, 0, n - 1);
    }

    void build(int node, int l, int r) {  @@0
        if (l == r) { tree[node] = a[l]; return; }  @@1
        int m = (l + r) / 2;  @@2
        build(2 * node, l, m);  @@2
        build(2 * node + 1, m + 1, r);  @@2
        tree[node] = tree[2 * node] + tree[2 * node + 1];  @@3
    }

    int query(int node, int l, int r, int ql, int qr) const {  @@4
        if (r < ql || qr < l) return 0;  @@5
        if (ql <= l && r <= qr) return tree[node];  @@6
        int m = (l + r) / 2;  @@7
        return query(2 * node, l, m, ql, qr)  @@8
             + query(2 * node + 1, m + 1, r, ql, qr);  @@8
    }

    void update(int node, int l, int r, int i, int v) {  @@9
        if (l == r) { tree[node] = v; return; }  @@10
        int m = (l + r) / 2;  @@11
        if (i <= m) update(2 * node, l, m, i, v);  @@11
        else update(2 * node + 1, m + 1, r, i, v);  @@11
        tree[node] = tree[2 * node] + tree[2 * node + 1];  @@12
    }

    int rangeSum(int ql, int qr) const { return query(1, 0, n - 1, ql, qr); }
    void set(int i, int v) { update(1, 0, n - 1, i, v); }
};`,
  c: `
#define MAXN 64
int a[MAXN], tree[4 * MAXN];
int n;

void build(int node, int l, int r) {  @@0
    if (l == r) { tree[node] = a[l]; return; }  @@1
    int m = (l + r) / 2;  @@2
    build(2 * node, l, m);  @@2
    build(2 * node + 1, m + 1, r);  @@2
    tree[node] = tree[2 * node] + tree[2 * node + 1];  @@3
}

int query(int node, int l, int r, int ql, int qr) {  @@4
    if (r < ql || qr < l) return 0;  @@5
    if (ql <= l && r <= qr) return tree[node];  @@6
    int m = (l + r) / 2;  @@7
    return query(2 * node, l, m, ql, qr)  @@8
         + query(2 * node + 1, m + 1, r, ql, qr);  @@8
}

void update(int node, int l, int r, int i, int v) {  @@9
    if (l == r) { tree[node] = v; return; }  @@10
    int m = (l + r) / 2;  @@11
    if (i <= m) update(2 * node, l, m, i, v);  @@11
    else update(2 * node + 1, m + 1, r, i, v);  @@11
    tree[node] = tree[2 * node] + tree[2 * node + 1];  @@12
}

// Call build(1, 0, n - 1) once a[] and n are filled in.
int range_sum(int ql, int qr) { return query(1, 0, n - 1, ql, qr); }
void set_value(int i, int v) { update(1, 0, n - 1, i, v); }`,
};
