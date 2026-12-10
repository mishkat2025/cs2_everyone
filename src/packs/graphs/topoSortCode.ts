// Kahn's topological sort as a small program in four languages. Nodes are
// numbered 0, 1, 2 ... in alphabetical order (A is 0), and each node's
// arrows are listed in that order too, so the programs take the same steps
// as the page. "@@N" ties a line to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const topoSources: Sources = {
  python: `
from collections import deque

# graph[u] lists the nodes v with an arrow u -> v.
# Returns the order, or None when the graph has a cycle.
def topological_sort(graph):  @@0
    n = len(graph)
    indegree = [0] * n  @@1
    for u in range(n):  @@1
        for v in graph[u]:  @@1
            indegree[v] += 1  @@1
    queue = deque(u for u in range(n) if indegree[u] == 0)  @@2
    order = []
    while queue:  @@3
        u = queue.popleft()  @@4
        order.append(u)  @@5
        for v in graph[u]:  @@6
            indegree[v] -= 1  @@7
            if indegree[v] == 0:  @@8
                queue.append(v)  @@8
    if len(order) < n:  @@9
        return None  @@9
    return order`,

  java: `
// graph.get(u) lists the nodes v with an arrow u -> v.
// Returns the order, or null when the graph has a cycle.
static List<Integer> topologicalSort(List<List<Integer>> graph) {  @@0
    int n = graph.size();
    int[] indegree = new int[n];  @@1
    for (List<Integer> arrows : graph) {  @@1
        for (int v : arrows) indegree[v]++;  @@1
    }
    Queue<Integer> queue = new ArrayDeque<>();
    for (int u = 0; u < n; u++) {  @@2
        if (indegree[u] == 0) queue.add(u);  @@2
    }
    List<Integer> order = new ArrayList<>();
    while (!queue.isEmpty()) {  @@3
        int u = queue.remove();  @@4
        order.add(u);  @@5
        for (int v : graph.get(u)) {  @@6
            indegree[v]--;  @@7
            if (indegree[v] == 0) queue.add(v);  @@8
        }
    }
    if (order.size() < n) return null;  @@9
    return order;
}`,

  cpp: `
// graph[u] lists the nodes v with an arrow u -> v.
// Returns the order, or an empty list when the graph has a cycle.
vector<int> topologicalSort(const vector<vector<int>>& graph) {  @@0
    int n = graph.size();
    vector<int> indegree(n, 0);  @@1
    for (const auto& arrows : graph) {  @@1
        for (int v : arrows) indegree[v]++;  @@1
    }
    queue<int> q;
    for (int u = 0; u < n; u++) {  @@2
        if (indegree[u] == 0) q.push(u);  @@2
    }
    vector<int> order;
    while (!q.empty()) {  @@3
        int u = q.front();  @@4
        q.pop();  @@4
        order.push_back(u);  @@5
        for (int v : graph[u]) {  @@6
            indegree[v]--;  @@7
            if (indegree[v] == 0) q.push(v);  @@8
        }
    }
    if ((int)order.size() < n) return {};  @@9
    return order;
}`,

  c: `
#define N 10

int arrow[N][N];  // arrow[u][v] is 1 when there is an arrow u -> v

// Fills order and returns how many nodes it holds: fewer than n means a cycle.
int topological_sort(int n, int order[]) {  @@0
    int indegree[N] = {0};  @@1
    for (int u = 0; u < n; u++)  @@1
        for (int v = 0; v < n; v++) indegree[v] += arrow[u][v];  @@1
    int queue[N], front = 0, back = 0, count = 0;
    for (int u = 0; u < n; u++)  @@2
        if (indegree[u] == 0) queue[back++] = u;  @@2
    while (front < back) {  @@3
        int u = queue[front++];  @@4
        order[count++] = u;  @@5
        for (int v = 0; v < n; v++) {  @@6
            if (!arrow[u][v]) continue;  @@6
            indegree[v]--;  @@7
            if (indegree[v] == 0) queue[back++] = v;  @@8
        }
    }
    return count;  @@9
}`,
};
