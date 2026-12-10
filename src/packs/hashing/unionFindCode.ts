// Union-find as pseudocode and as a small program in Python, Java, C++ and C.
// A line ending in "@@N" belongs to pseudocode line N. "union" is a keyword in
// C and C++, so there the function is called unite.

import type { Sources } from '../../dsa/code';

export const unionFindPseudocode = [
  'find(x):',
  '  root ← x',
  '  while parent[root] ≠ root: root ← parent[root]',
  '  while parent[x] ≠ root:  (path compression)',
  '    next ← parent[x]; parent[x] ← root; x ← next',
  '  return root',
  'union(a, b):',
  '  ra ← find(a); rb ← find(b)',
  '  if ra = rb: return  (already in the same set)',
  '  if rank[ra] < rank[rb]: swap ra and rb',
  '  parent[rb] ← ra',
  '  if rank[ra] = rank[rb]: rank[ra] ← rank[ra] + 1',
  'connected(a, b):',
  '  return find(a) = find(b)',
];

export const unionFindSources: Sources = {
  python: `
class UnionFind:
    def __init__(self, n=10):
        self.parent = list(range(n))
        self.rank = [0] * n

    def find(self, x):  @@0
        root = x  @@1
        while self.parent[root] != root:  @@2
            root = self.parent[root]  @@2
        while self.parent[x] != root:  @@3
            nxt = self.parent[x]  @@4
            self.parent[x] = root  @@4
            x = nxt  @@4
        return root  @@5

    def union(self, a, b):  @@6
        ra, rb = self.find(a), self.find(b)  @@7
        if ra == rb:  @@8
            return  @@8
        if self.rank[ra] < self.rank[rb]:  @@9
            ra, rb = rb, ra  @@9
        self.parent[rb] = ra  @@10
        if self.rank[ra] == self.rank[rb]:  @@11
            self.rank[ra] += 1  @@11

    def connected(self, a, b):  @@12
        return self.find(a) == self.find(b)  @@13`,

  java: `
class UnionFind {
    int[] parent = new int[10];
    int[] rank = new int[10];

    UnionFind() {
        for (int i = 0; i < parent.length; i++) parent[i] = i;
    }

    int find(int x) {  @@0
        int root = x;  @@1
        while (parent[root] != root) root = parent[root];  @@2
        while (parent[x] != root) {  @@3
            int next = parent[x];  @@4
            parent[x] = root;  @@4
            x = next;  @@4
        }
        return root;  @@5
    }

    void union(int a, int b) {  @@6
        int ra = find(a), rb = find(b);  @@7
        if (ra == rb) return;  @@8
        if (rank[ra] < rank[rb]) {  @@9
            int t = ra; ra = rb; rb = t;  @@9
        }
        parent[rb] = ra;  @@10
        if (rank[ra] == rank[rb]) rank[ra]++;  @@11
    }

    boolean connected(int a, int b) {  @@12
        return find(a) == find(b);  @@13
    }
}`,

  cpp: `
struct UnionFind {
    vector<int> parent, rank;

    UnionFind(int n = 10) : parent(n), rank(n, 0) {
        for (int i = 0; i < n; i++) parent[i] = i;
    }

    int find(int x) {  @@0
        int root = x;  @@1
        while (parent[root] != root) root = parent[root];  @@2
        while (parent[x] != root) {  @@3
            int next = parent[x];  @@4
            parent[x] = root;  @@4
            x = next;  @@4
        }
        return root;  @@5
    }

    void unite(int a, int b) {  @@6
        int ra = find(a), rb = find(b);  @@7
        if (ra == rb) return;  @@8
        if (rank[ra] < rank[rb]) {  @@9
            swap(ra, rb);  @@9
        }
        parent[rb] = ra;  @@10
        if (rank[ra] == rank[rb]) rank[ra]++;  @@11
    }

    bool connected(int a, int b) {  @@12
        return find(a) == find(b);  @@13
    }
};`,

  c: `
#define N 10

int parent[N], rank[N];

void init(void) {
    for (int i = 0; i < N; i++) {
        parent[i] = i;
        rank[i] = 0;
    }
}

int find(int x) {  @@0
    int root = x;  @@1
    while (parent[root] != root) root = parent[root];  @@2
    while (parent[x] != root) {  @@3
        int next = parent[x];  @@4
        parent[x] = root;  @@4
        x = next;  @@4
    }
    return root;  @@5
}

void unite(int a, int b) {  @@6
    int ra = find(a), rb = find(b);  @@7
    if (ra == rb) return;  @@8
    if (rank[ra] < rank[rb]) {  @@9
        int t = ra; ra = rb; rb = t;  @@9
    }
    parent[rb] = ra;  @@10
    if (rank[ra] == rank[rb]) rank[ra]++;  @@11
}

int connected(int a, int b) {  @@12
    return find(a) == find(b);  @@13
}`,
};
