// Dijkstra's algorithm as a small program in four languages. Nodes are
// numbered 0, 1, 2 ... in alphabetical order (A is 0), and each node's
// neighbours are listed in that order too, so the programs take the same
// steps as the page. "@@N" ties a line to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const dijkstraSources: Sources = {
  python: `
import heapq
import math

# graph[u] is a list of (v, w): an edge from u to v with weight w.
def dijkstra(graph, start):  @@0
    dist = [math.inf] * len(graph)  @@1
    prev = [None] * len(graph)
    dist[start] = 0  @@1
    done = [False] * len(graph)
    queue = [(0, start)]  @@2
    while queue:  @@3
        d, u = heapq.heappop(queue)  @@4
        if done[u]:  @@5
            continue  @@5
        done[u] = True  @@6
        for v, w in graph[u]:  @@7
            if d + w < dist[v]:  @@8
                dist[v] = d + w  @@9
                prev[v] = u  @@9
                heapq.heappush(queue, (dist[v], v))  @@10
    return dist, prev`,

  java: `
// graph.get(u) holds {v, w} pairs: an edge from u to v with weight w.
static int[] dijkstra(List<List<int[]>> graph, int start, int[] prev) {  @@0
    int n = graph.size();
    int[] dist = new int[n];
    Arrays.fill(dist, Integer.MAX_VALUE);  @@1
    Arrays.fill(prev, -1);
    dist[start] = 0;  @@1
    boolean[] done = new boolean[n];
    // Entries are {distance, node}. The smallest distance comes out first.
    PriorityQueue<int[]> queue = new PriorityQueue<>(
        (a, b) -> a[0] != b[0] ? Integer.compare(a[0], b[0]) : Integer.compare(a[1], b[1]));
    queue.add(new int[] {0, start});  @@2
    while (!queue.isEmpty()) {  @@3
        int[] entry = queue.poll();  @@4
        int d = entry[0], u = entry[1];  @@4
        if (done[u]) continue;  @@5
        done[u] = true;  @@6
        for (int[] edge : graph.get(u)) {  @@7
            int v = edge[0], w = edge[1];  @@7
            if (d + w < dist[v]) {  @@8
                dist[v] = d + w;  @@9
                prev[v] = u;  @@9
                queue.add(new int[] {dist[v], v});  @@10
            }
        }
    }
    return dist;
}`,

  cpp: `
// graph[u] holds {v, w} pairs: an edge from u to v with weight w.
vector<int> dijkstra(const vector<vector<pair<int, int>>>& graph, int start, vector<int>& prev) {  @@0
    int n = graph.size();
    vector<int> dist(n, INT_MAX);  @@1
    prev.assign(n, -1);
    dist[start] = 0;  @@1
    vector<bool> done(n, false);
    // A min-heap of {distance, node} pairs: the smallest distance is on top.
    priority_queue<pair<int, int>, vector<pair<int, int>>, greater<pair<int, int>>> queue;
    queue.push({0, start});  @@2
    while (!queue.empty()) {  @@3
        auto [d, u] = queue.top();  @@4
        queue.pop();  @@4
        if (done[u]) continue;  @@5
        done[u] = true;  @@6
        for (auto [v, w] : graph[u]) {  @@7
            if (d + w < dist[v]) {  @@8
                dist[v] = d + w;  @@9
                prev[v] = u;  @@9
                queue.push({dist[v], v});  @@10
            }
        }
    }
    return dist;
}`,

  c: `
#define N 10
#define INF 1000000

int weight[N][N];  // weight[u][v] of the edge u -> v, or -1 when there is none

void dijkstra(int n, int start, int dist[], int prev[]) {  @@0
    int done[N] = {0};
    // The priority queue: a plain array, searched for its smallest entry.
    int queue_d[N * N], queue_v[N * N], size = 0;
    for (int v = 0; v < n; v++) { dist[v] = INF; prev[v] = -1; }  @@1
    dist[start] = 0;  @@1
    queue_d[0] = 0; queue_v[0] = start; size = 1;  @@2
    while (size > 0) {  @@3
        int best = 0;  @@4
        for (int i = 1; i < size; i++)  @@4
            if (queue_d[i] < queue_d[best] || (queue_d[i] == queue_d[best] && queue_v[i] < queue_v[best]))  @@4
                best = i;  @@4
        int d = queue_d[best], u = queue_v[best];  @@4
        size--;  @@4
        queue_d[best] = queue_d[size]; queue_v[best] = queue_v[size];  @@4
        if (done[u]) continue;  @@5
        done[u] = 1;  @@6
        for (int v = 0; v < n; v++) {  @@7
            if (weight[u][v] < 0) continue;  @@7
            if (d + weight[u][v] < dist[v]) {  @@8
                dist[v] = d + weight[u][v];  @@9
                prev[v] = u;  @@9
                queue_d[size] = dist[v]; queue_v[size] = v; size++;  @@10
            }
        }
    }
}`,
};
