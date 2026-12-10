// Kosaraju's algorithm as a small program in four languages. Nodes are
// numbered 0, 1, 2 ... in alphabetical order (A is 0), and each node's
// arrows are listed in that order too, so the programs take the same steps
// as the page. "@@N" ties a line to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const sccSources: Sources = {
  python: `
# graph[u] lists the nodes v with an arrow u -> v.
# Returns the group number of every node.
def kosaraju(graph):  @@0
    n = len(graph)
    visited, stack = [False] * n, []

    def visit(u):  @@8
        visited[u] = True  @@9
        for v in graph[u]:  @@10
            if not visited[v]:  @@11
                visit(v)  @@11
        stack.append(u)  @@12

    for u in range(n):  @@1
        if not visited[u]:  @@2
            visit(u)  @@2

    reverse = [[] for _ in range(n)]  @@3
    for u in range(n):  @@3
        for v in graph[u]:  @@3
            reverse[v].append(u)  @@3

    group, count = [-1] * n, 0

    def assign(u):  @@14
        group[u] = count  @@15
        for v in reverse[u]:  @@16
            if group[v] == -1:  @@17
                assign(v)  @@17

    while stack:  @@4
        u = stack.pop()  @@5
        if group[u] == -1:  @@6
            assign(u)  @@6
            count += 1  @@6
    return group`,

  java: `
static List<List<Integer>> graph, reverse;
static boolean[] visited;
static int[] group;
static Deque<Integer> stack = new ArrayDeque<>();

static void visit(int u) {  @@8
    visited[u] = true;  @@9
    for (int v : graph.get(u)) {  @@10
        if (!visited[v]) visit(v);  @@11
    }
    stack.push(u);  @@12
}

static void assign(int u, int count) {  @@14
    group[u] = count;  @@15
    for (int v : reverse.get(u)) {  @@16
        if (group[v] == -1) assign(v, count);  @@17
    }
}

// g.get(u) lists the nodes v with an arrow u -> v.
// Returns the group number of every node.
static int[] kosaraju(List<List<Integer>> g) {  @@0
    int n = g.size();
    graph = g;
    visited = new boolean[n];
    for (int u = 0; u < n; u++) {  @@1
        if (!visited[u]) visit(u);  @@2
    }
    reverse = new ArrayList<>();  @@3
    for (int u = 0; u < n; u++) reverse.add(new ArrayList<>());  @@3
    for (int u = 0; u < n; u++) {  @@3
        for (int v : g.get(u)) reverse.get(v).add(u);  @@3
    }
    group = new int[n];
    Arrays.fill(group, -1);
    int count = 0;
    while (!stack.isEmpty()) {  @@4
        int u = stack.pop();  @@5
        if (group[u] == -1) assign(u, count++);  @@6
    }
    return group;
}`,

  cpp: `
vector<vector<int>> graph, reversed;
vector<bool> visited;
vector<int> group, finished;  // finished is the stack

void visit(int u) {  @@8
    visited[u] = true;  @@9
    for (int v : graph[u]) {  @@10
        if (!visited[v]) visit(v);  @@11
    }
    finished.push_back(u);  @@12
}

void assign(int u, int count) {  @@14
    group[u] = count;  @@15
    for (int v : reversed[u]) {  @@16
        if (group[v] == -1) assign(v, count);  @@17
    }
}

// g[u] lists the nodes v with an arrow u -> v.
// Returns the group number of every node.
vector<int> kosaraju(const vector<vector<int>>& g) {  @@0
    int n = g.size();
    graph = g;
    visited.assign(n, false);
    for (int u = 0; u < n; u++) {  @@1
        if (!visited[u]) visit(u);  @@2
    }
    reversed.assign(n, {});  @@3
    for (int u = 0; u < n; u++) {  @@3
        for (int v : g[u]) reversed[v].push_back(u);  @@3
    }
    group.assign(n, -1);
    int count = 0;
    while (!finished.empty()) {  @@4
        int u = finished.back();  @@5
        finished.pop_back();  @@5
        if (group[u] == -1) assign(u, count++);  @@6
    }
    return group;
}`,

  c: `
#define N 10

int arrow[N][N];  // arrow[u][v] is 1 when there is an arrow u -> v
int n, visited[N], group[N], stack[N], top;

void visit(int u) {  @@8
    visited[u] = 1;  @@9
    for (int v = 0; v < n; v++)  @@10
        if (arrow[u][v] && !visited[v]) visit(v);  @@11
    stack[top++] = u;  @@12
}

// The reversed arrow u -> v is the original arrow v -> u, so no copy is needed.
void assign(int u, int count) {  @@14
    group[u] = count;  @@15
    for (int v = 0; v < n; v++)  @@16
        if (arrow[v][u] && group[v] == -1) assign(v, count);  @@17
}

// Fills group[] and returns how many groups there are.
int kosaraju(void) {  @@0
    top = 0;
    for (int u = 0; u < n; u++) { visited[u] = 0; group[u] = -1; }
    for (int u = 0; u < n; u++)  @@1
        if (!visited[u]) visit(u);  @@2
    // Reversing the arrows needs no copy: assign() reads arrow[v][u].  @@3
    int count = 0;
    while (top > 0) {  @@4
        int u = stack[--top];  @@5
        if (group[u] == -1) assign(u, count++);  @@6
    }
    return count;
}`,
};
