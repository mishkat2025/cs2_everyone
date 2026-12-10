// Prim's algorithm as a small program in four languages. Nodes are numbered
// 0, 1, 2 ... in alphabetical order (A is 0), and each node's neighbours are
// listed in that order too, so the programs take the same steps as the page.
// "@@N" ties a line to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const primSources: Sources = {
  python: `
import heapq

# graph[u] is a list of (v, w): an edge between u and v with weight w.
def prim(graph, start):  @@0
    n = len(graph)
    in_tree = [False] * n
    in_tree[start] = True  @@1
    count, total, tree = 1, 0, []
    queue = [(w, start, v) for v, w in graph[start]]  @@2
    heapq.heapify(queue)  @@2
    while count < n and queue:  @@3
        w, u, v = heapq.heappop(queue)  @@4
        if in_tree[v]:  @@5
            continue  @@5
        in_tree[v] = True  @@6
        count += 1  @@6
        total += w  @@6
        tree.append((u, v))  @@6
        for x, wx in graph[v]:  @@7
            if not in_tree[x]:  @@7
                heapq.heappush(queue, (wx, v, x))  @@7
    return total, tree`,

  java: `
// graph.get(u) holds {v, w} pairs: an edge between u and v with weight w.
// Returns the tree's edges as {u, v} pairs; the total weight goes in total[0].
static List<int[]> prim(List<List<int[]>> graph, int start, int[] total) {  @@0
    int n = graph.size();
    boolean[] inTree = new boolean[n];
    inTree[start] = true;  @@1
    int count = 1;
    List<int[]> tree = new ArrayList<>();
    // Entries are {w, u, v}: the cheapest edge comes out first.
    PriorityQueue<int[]> queue = new PriorityQueue<>((a, b) -> Arrays.compare(a, b));
    for (int[] e : graph.get(start)) queue.add(new int[] {e[1], start, e[0]});  @@2
    while (count < n && !queue.isEmpty()) {  @@3
        int[] entry = queue.poll();  @@4
        int w = entry[0], u = entry[1], v = entry[2];  @@4
        if (inTree[v]) continue;  @@5
        inTree[v] = true;  @@6
        count++;  @@6
        total[0] += w;  @@6
        tree.add(new int[] {u, v});  @@6
        for (int[] e : graph.get(v)) {  @@7
            if (!inTree[e[0]]) queue.add(new int[] {e[1], v, e[0]});  @@7
        }
    }
    return tree;
}`,

  cpp: `
// graph[u] holds {v, w} pairs: an edge between u and v with weight w.
// Returns the tree's edges as {u, v} pairs and adds their weights to total.
vector<pair<int, int>> prim(const vector<vector<pair<int, int>>>& graph, int start, int& total) {  @@0
    int n = graph.size();
    vector<bool> inTree(n, false);
    inTree[start] = true;  @@1
    int count = 1;
    vector<pair<int, int>> tree;
    // A min-heap of {w, u, v}: the cheapest edge is on top.
    priority_queue<array<int, 3>, vector<array<int, 3>>, greater<array<int, 3>>> queue;
    for (auto [v, w] : graph[start]) queue.push({w, start, v});  @@2
    while (count < n && !queue.empty()) {  @@3
        auto [w, u, v] = queue.top();  @@4
        queue.pop();  @@4
        if (inTree[v]) continue;  @@5
        inTree[v] = true;  @@6
        count++;  @@6
        total += w;  @@6
        tree.push_back({u, v});  @@6
        for (auto [x, wx] : graph[v]) {  @@7
            if (!inTree[x]) queue.push({wx, v, x});  @@7
        }
    }
    return tree;
}`,

  c: `
#define N 10
#define NONE 1000

int weight[N][N];  // weight[u][v] of the edge between u and v, or NONE

// Is queue entry a cheaper than b? Compare w, then u, then v.
int less(const int a[3], const int b[3]) {
    if (a[0] != b[0]) return a[0] < b[0];
    if (a[1] != b[1]) return a[1] < b[1];
    return a[2] < b[2];
}

// Fills tree_u and tree_v with the tree's edges; returns how many there are.
int prim(int n, int start, int *total, int tree_u[], int tree_v[]) {  @@0
    int in_tree[N] = {0};
    in_tree[start] = 1;  @@1
    int count = 1, edges = 0;
    // The priority queue: a plain array of {w, u, v}, searched for the cheapest.
    int q[N * N][3], size = 0;
    for (int v = 0; v < n; v++)  @@2
        if (weight[start][v] != NONE) { q[size][0] = weight[start][v]; q[size][1] = start; q[size][2] = v; size++; }  @@2
    *total = 0;
    while (count < n && size > 0) {  @@3
        int best = 0;  @@4
        for (int i = 1; i < size; i++)  @@4
            if (less(q[i], q[best])) best = i;  @@4
        int w = q[best][0], u = q[best][1], v = q[best][2];  @@4
        size--;  @@4
        for (int f = 0; f < 3; f++) q[best][f] = q[size][f];  @@4
        if (in_tree[v]) continue;  @@5
        in_tree[v] = 1;  @@6
        count++;  @@6
        *total += w;  @@6
        tree_u[edges] = u; tree_v[edges] = v; edges++;  @@6
        for (int x = 0; x < n; x++)  @@7
            if (weight[v][x] != NONE && !in_tree[x]) { q[size][0] = weight[v][x]; q[size][1] = v; q[size][2] = x; size++; }  @@7
    }
    return edges;
}`,
};
