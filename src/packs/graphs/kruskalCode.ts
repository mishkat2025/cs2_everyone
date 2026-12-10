// Kruskal's algorithm as a small program in four languages. Nodes are
// numbered 0, 1, 2 ... in alphabetical order (A is 0), and each edge is
// written (w, u, v) with u < v, so sorting gives the page's order.
// "@@N" ties a line to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const kruskalSources: Sources = {
  python: `
def find(parent, x):  @@8
    while parent[x] != x:  @@8
        x = parent[x]  @@8
    return x  @@8

# edges is a list of (w, u, v): an edge between u and v with weight w.
def kruskal(n, edges):  @@0
    edges = sorted(edges)  @@1
    parent = list(range(n))  @@2
    size = [1] * n  @@2
    total, tree = 0, []
    for w, u, v in edges:  @@3
        ru, rv = find(parent, u), find(parent, v)  @@4
        if ru == rv:  @@4
            continue  @@4
        if size[ru] < size[rv]:  @@5
            ru, rv = rv, ru  @@5
        parent[rv] = ru  @@5
        size[ru] += size[rv]  @@5
        total += w  @@5
        tree.append((u, v))  @@5
        if len(tree) == n - 1:  @@6
            break  @@6
    return total, tree`,

  java: `
static int find(int[] parent, int x) {  @@8
    while (parent[x] != x) x = parent[x];  @@8
    return x;  @@8
}

// Each edge is {w, u, v}: an edge between u and v with weight w.
// Returns the tree's edges as {u, v} pairs; the total weight goes in total[0].
static List<int[]> kruskal(int n, int[][] edges, int[] total) {  @@0
    Arrays.sort(edges, (a, b) -> Arrays.compare(a, b));  @@1
    int[] parent = new int[n], size = new int[n];
    for (int i = 0; i < n; i++) { parent[i] = i; size[i] = 1; }  @@2
    List<int[]> tree = new ArrayList<>();
    for (int[] e : edges) {  @@3
        int ru = find(parent, e[1]), rv = find(parent, e[2]);  @@4
        if (ru == rv) continue;  @@4
        if (size[ru] < size[rv]) { int t = ru; ru = rv; rv = t; }  @@5
        parent[rv] = ru;  @@5
        size[ru] += size[rv];  @@5
        total[0] += e[0];  @@5
        tree.add(new int[] {e[1], e[2]});  @@5
        if (tree.size() == n - 1) break;  @@6
    }
    return tree;
}`,

  cpp: `
int find(const vector<int>& parent, int x) {  @@8
    while (parent[x] != x) x = parent[x];  @@8
    return x;  @@8
}

// Each edge is {w, u, v}: an edge between u and v with weight w.
// Returns the tree's edges as {u, v} pairs and adds their weights to total.
vector<pair<int, int>> kruskal(int n, vector<array<int, 3>> edges, int& total) {  @@0
    sort(edges.begin(), edges.end());  @@1
    vector<int> parent(n), size(n, 1);  @@2
    for (int i = 0; i < n; i++) parent[i] = i;  @@2
    vector<pair<int, int>> tree;
    for (auto [w, u, v] : edges) {  @@3
        int ru = find(parent, u), rv = find(parent, v);  @@4
        if (ru == rv) continue;  @@4
        if (size[ru] < size[rv]) swap(ru, rv);  @@5
        parent[rv] = ru;  @@5
        size[ru] += size[rv];  @@5
        total += w;  @@5
        tree.push_back({u, v});  @@5
        if ((int)tree.size() == n - 1) break;  @@6
    }
    return tree;
}`,

  c: `
#include <stdlib.h>

#define N 10

int parent[N], size[N];

int find(int x) {  @@8
    while (parent[x] != x) x = parent[x];  @@8
    return x;  @@8
}

// Orders edges {w, u, v} by w, then u, then v.
int by_weight(const void *a, const void *b) {
    const int *x = a, *y = b;
    for (int f = 0; f < 3; f++)
        if (x[f] != y[f]) return x[f] < y[f] ? -1 : 1;
    return 0;
}

// edges[i] is {w, u, v}. Fills tree_u and tree_v; returns how many edges the tree has.
int kruskal(int n, int m, int edges[][3], int *total, int tree_u[], int tree_v[]) {  @@0
    qsort(edges, m, sizeof edges[0], by_weight);  @@1
    for (int i = 0; i < n; i++) { parent[i] = i; size[i] = 1; }  @@2
    int count = 0;
    *total = 0;
    for (int i = 0; i < m; i++) {  @@3
        int ru = find(edges[i][1]), rv = find(edges[i][2]);  @@4
        if (ru == rv) continue;  @@4
        if (size[ru] < size[rv]) { int t = ru; ru = rv; rv = t; }  @@5
        parent[rv] = ru;  @@5
        size[ru] += size[rv];  @@5
        *total += edges[i][0];  @@5
        tree_u[count] = edges[i][1]; tree_v[count] = edges[i][2]; count++;  @@5
        if (count == n - 1) break;  @@6
    }
    return count;
}`,
};
