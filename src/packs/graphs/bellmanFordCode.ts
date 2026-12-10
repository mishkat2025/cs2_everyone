// Bellman-Ford as a small program in four languages. Nodes are numbered
// 0, 1, 2 ... in alphabetical order (A is 0), and the edges are listed in the
// order the page goes through them, so the programs take the same steps.
// "@@N" ties a line to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const bellmanFordSources: Sources = {
  python: `
import math

# edges is a list of (u, v, w): an edge from u to v with weight w.
# Returns the distances, or None when a negative cycle can be reached.
def bellman_ford(n, edges, start):  @@0
    dist = [math.inf] * n  @@1
    prev = [None] * n
    dist[start] = 0  @@1
    for _ in range(n - 1):  @@2
        changed = False
        for u, v, w in edges:  @@3
            if dist[u] + w < dist[v]:  @@4
                dist[v] = dist[u] + w  @@5
                prev[v] = u  @@5
                changed = True  @@5
        if not changed:  @@6
            return dist, prev  @@6
    for u, v, w in edges:  @@7
        if dist[u] + w < dist[v]:  @@8
            return None, None  @@8
    return dist, prev  @@9`,

  java: `
static final int INF = Integer.MAX_VALUE;

// Each edge is {u, v, w}: from u to v with weight w.
// Returns the distances, or null when a negative cycle can be reached.
static int[] bellmanFord(int n, int[][] edges, int start, int[] prev) {  @@0
    int[] dist = new int[n];
    Arrays.fill(dist, INF);  @@1
    Arrays.fill(prev, -1);
    dist[start] = 0;  @@1
    for (int pass = 1; pass < n; pass++) {  @@2
        boolean changed = false;
        for (int[] e : edges) {  @@3
            int u = e[0], v = e[1], w = e[2];  @@3
            if (dist[u] != INF && dist[u] + w < dist[v]) {  @@4
                dist[v] = dist[u] + w;  @@5
                prev[v] = u;  @@5
                changed = true;  @@5
            }
        }
        if (!changed) return dist;  @@6
    }
    for (int[] e : edges) {  @@7
        int u = e[0], v = e[1], w = e[2];  @@7
        if (dist[u] != INF && dist[u] + w < dist[v]) return null;  @@8
    }
    return dist;  @@9
}`,

  cpp: `
const int INF = INT_MAX;

// Each edge is {u, v, w}: from u to v with weight w.
// Returns false when a negative cycle can be reached.
bool bellmanFord(int n, const vector<array<int, 3>>& edges, int start, vector<int>& dist, vector<int>& prev) {  @@0
    dist.assign(n, INF);  @@1
    prev.assign(n, -1);
    dist[start] = 0;  @@1
    for (int pass = 1; pass < n; pass++) {  @@2
        bool changed = false;
        for (auto [u, v, w] : edges) {  @@3
            if (dist[u] != INF && dist[u] + w < dist[v]) {  @@4
                dist[v] = dist[u] + w;  @@5
                prev[v] = u;  @@5
                changed = true;  @@5
            }
        }
        if (!changed) return true;  @@6
    }
    for (auto [u, v, w] : edges) {  @@7
        if (dist[u] != INF && dist[u] + w < dist[v]) return false;  @@8
    }
    return true;  @@9
}`,

  c: `
#define INF 1000000

// edges[i] is {u, v, w}: from u to v with weight w. There are m of them.
// Returns 0 when a negative cycle can be reached, 1 otherwise.
int bellman_ford(int n, int m, const int edges[][3], int start, int dist[], int prev[]) {  @@0
    for (int v = 0; v < n; v++) { dist[v] = INF; prev[v] = -1; }  @@1
    dist[start] = 0;  @@1
    for (int pass = 1; pass < n; pass++) {  @@2
        int changed = 0;
        for (int i = 0; i < m; i++) {  @@3
            int u = edges[i][0], v = edges[i][1], w = edges[i][2];  @@3
            if (dist[u] != INF && dist[u] + w < dist[v]) {  @@4
                dist[v] = dist[u] + w;  @@5
                prev[v] = u;  @@5
                changed = 1;  @@5
            }
        }
        if (!changed) return 1;  @@6
    }
    for (int i = 0; i < m; i++) {  @@7
        int u = edges[i][0], v = edges[i][1], w = edges[i][2];  @@7
        if (dist[u] != INF && dist[u] + w < dist[v]) return 0;  @@8
    }
    return 1;  @@9
}`,
};
