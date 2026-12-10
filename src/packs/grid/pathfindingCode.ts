// The five grid searches as one small program in four languages. The grid is
// rows of text: '#' wall, '~' mud (costs 5), anything else open. Squares are
// numbered row * cols + col, and neighbours are looked at up, right, down,
// left, so the programs take the same steps as the page. The `kind` argument
// picks the rule for which square leaves the frontier next.
// "@@N" ties a line to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const searchSources: Sources = {
  python: `
MUD_COST = 5
MOVES = [(-1, 0), (0, 1), (1, 0), (0, -1)]  # up, right, down, left

def take(frontier, kind, g, goal, cols):
    if kind == "bfs": return 0                    # oldest: a queue
    if kind == "dfs": return len(frontier) - 1    # newest: a stack
    def key(i):
        v = frontier[i]
        h = abs(v // cols - goal // cols) + abs(v % cols - goal % cols)
        if kind == "dijkstra": return (g[v], 0)
        if kind == "greedy": return (h, 0)
        return (g[v] + h, h)                      # A*: lowest f, then lowest h
    return min(range(len(frontier)), key=key)

def search(grid, start, goal, kind):  @@0
    rows, cols = len(grid), len(grid[0])
    weighted = kind in ("dijkstra", "greedy", "astar")
    frontier, g, came_from = [start], {start: 0}, {start: None}  @@1
    visited = set()
    while frontier:  @@2
        u = frontier.pop(take(frontier, kind, g, goal, cols))  @@3
        visited.add(u)  @@4
        if u == goal:  @@5
            path = []
            while u is not None:
                path.append(u)
                u = came_from[u]
            return path[::-1]  @@5
        for dr, dc in MOVES:  @@6
            r, c = u // cols + dr, u % cols + dc
            if not (0 <= r < rows and 0 <= c < cols): continue
            v = r * cols + c
            if grid[r][c] == "#" or v in visited: continue  @@6
            new_g = g[u] + (MUD_COST if grid[r][c] == "~" else 1)
            seen = v in g
            if not seen or (weighted and new_g < g[v]):  @@7
                g[v], came_from[v] = new_g, u  @@8
                if not seen:  @@9
                    frontier.append(v)  @@9
    return None  @@10`,

  java: `
static final int MUD_COST = 5;
static final int[][] MOVES = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

static int take(List<Integer> frontier, String kind, int[] g, int goal, int cols) {
    if (kind.equals("bfs")) return 0;                    // oldest: a queue
    if (kind.equals("dfs")) return frontier.size() - 1;  // newest: a stack
    int best = 0;
    long bestKey = Long.MAX_VALUE;
    for (int i = 0; i < frontier.size(); i++) {
        int v = frontier.get(i);
        int h = Math.abs(v / cols - goal / cols) + Math.abs(v % cols - goal % cols);
        // A* compares f first, then h: f * 1000 + h does both at once.
        long key = kind.equals("dijkstra") ? g[v] : kind.equals("greedy") ? h : (g[v] + h) * 1000L + h;
        if (key < bestKey) { bestKey = key; best = i; }
    }
    return best;
}

static List<Integer> search(String[] grid, int start, int goal, String kind) {  @@0
    int rows = grid.length, cols = grid[0].length();
    boolean weighted = !kind.equals("bfs") && !kind.equals("dfs");
    int[] g = new int[rows * cols], cameFrom = new int[rows * cols];
    Arrays.fill(g, -1);  // -1: not seen yet
    boolean[] visited = new boolean[rows * cols];
    List<Integer> frontier = new ArrayList<>(List.of(start));  @@1
    g[start] = 0;  cameFrom[start] = -1;  @@1
    while (!frontier.isEmpty()) {  @@2
        int u = frontier.remove(take(frontier, kind, g, goal, cols));  @@3
        visited[u] = true;  @@4
        if (u == goal) {  @@5
            LinkedList<Integer> path = new LinkedList<>();
            for (int at = goal; at != -1; at = cameFrom[at]) path.addFirst(at);
            return path;  @@5
        }
        for (int[] m : MOVES) {  @@6
            int r = u / cols + m[0], c = u % cols + m[1];
            if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
            int v = r * cols + c;
            char t = grid[r].charAt(c);
            if (t == '#' || visited[v]) continue;  @@6
            int newG = g[u] + (t == '~' ? MUD_COST : 1);
            boolean seen = g[v] != -1;
            if (!seen || (weighted && newG < g[v])) {  @@7
                g[v] = newG;  cameFrom[v] = u;  @@8
                if (!seen) frontier.add(v);  @@9
            }
        }
    }
    return null;  @@10
}`,

  cpp: `
const int MUD_COST = 5;
const int MOVES[4][2] = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

int take(const vector<int>& frontier, const string& kind, const vector<int>& g, int goal, int cols) {
    if (kind == "bfs") return 0;                             // oldest: a queue
    if (kind == "dfs") return (int)frontier.size() - 1;      // newest: a stack
    int best = 0;
    long long bestKey = LLONG_MAX;
    for (int i = 0; i < (int)frontier.size(); i++) {
        int v = frontier[i];
        int h = abs(v / cols - goal / cols) + abs(v % cols - goal % cols);
        // A* compares f first, then h: f * 1000 + h does both at once.
        long long key = kind == "dijkstra" ? g[v] : kind == "greedy" ? h : (g[v] + h) * 1000LL + h;
        if (key < bestKey) { bestKey = key; best = i; }
    }
    return best;
}

// Returns the path as square numbers, or an empty vector if there is none.
vector<int> search(const vector<string>& grid, int start, int goal, const string& kind) {  @@0
    int rows = grid.size(), cols = grid[0].size();
    bool weighted = kind != "bfs" && kind != "dfs";
    vector<int> g(rows * cols, -1), cameFrom(rows * cols, -1);  // -1: not seen yet
    vector<bool> visited(rows * cols, false);
    vector<int> frontier = {start};  @@1
    g[start] = 0;  @@1
    while (!frontier.empty()) {  @@2
        int i = take(frontier, kind, g, goal, cols);  @@3
        int u = frontier[i];  @@3
        frontier.erase(frontier.begin() + i);  @@3
        visited[u] = true;  @@4
        if (u == goal) {  @@5
            vector<int> path;
            for (int at = goal; at != -1; at = cameFrom[at]) path.insert(path.begin(), at);
            return path;  @@5
        }
        for (auto& m : MOVES) {  @@6
            int r = u / cols + m[0], c = u % cols + m[1];
            if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
            int v = r * cols + c;
            if (grid[r][c] == '#' || visited[v]) continue;  @@6
            int newG = g[u] + (grid[r][c] == '~' ? MUD_COST : 1);
            bool seen = g[v] != -1;
            if (!seen || (weighted && newG < g[v])) {  @@7
                g[v] = newG;  cameFrom[v] = u;  @@8
                if (!seen) frontier.push_back(v);  @@9
            }
        }
    }
    return {};  @@10
}`,

  c: `
#define MAXN 1024
#define MUD_COST 5
static const int MOVES[4][2] = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

int take(const int frontier[], int n, const char *kind, const int g[], int goal, int cols) {
    if (strcmp(kind, "bfs") == 0) return 0;      // oldest: a queue
    if (strcmp(kind, "dfs") == 0) return n - 1;  // newest: a stack
    int best = 0;
    long bestKey = LONG_MAX;
    for (int i = 0; i < n; i++) {
        int v = frontier[i];
        int h = abs(v / cols - goal / cols) + abs(v % cols - goal % cols);
        // A* compares f first, then h: f * 1000 + h does both at once.
        long key = strcmp(kind, "dijkstra") == 0 ? g[v] : strcmp(kind, "greedy") == 0 ? h : (g[v] + h) * 1000L + h;
        if (key < bestKey) { bestKey = key; best = i; }
    }
    return best;
}

// Fills path[] from start to goal and returns its length, or 0 if there is no path.
int search(const char *grid[], int rows, int cols, int start, int goal, const char *kind, int path[]) {  @@0
    int g[MAXN], cameFrom[MAXN], frontier[MAXN], n = 0;
    bool visited[MAXN] = {false};
    bool weighted = strcmp(kind, "bfs") != 0 && strcmp(kind, "dfs") != 0;
    for (int i = 0; i < rows * cols; i++) g[i] = -1;  // -1: not seen yet
    frontier[n++] = start;  g[start] = 0;  cameFrom[start] = -1;  @@1
    while (n > 0) {  @@2
        int i = take(frontier, n, kind, g, goal, cols);  @@3
        int u = frontier[i];  @@3
        for (int j = i; j < n - 1; j++) frontier[j] = frontier[j + 1];  @@3
        n--;
        visited[u] = true;  @@4
        if (u == goal) {  @@5
            int len = 0;
            for (int at = goal; at != -1; at = cameFrom[at]) len++;
            int k = len;
            for (int at = goal; at != -1; at = cameFrom[at]) path[--k] = at;
            return len;  @@5
        }
        for (int m = 0; m < 4; m++) {  @@6
            int r = u / cols + MOVES[m][0], c = u % cols + MOVES[m][1];
            if (r < 0 || r >= rows || c < 0 || c >= cols) continue;
            int v = r * cols + c;
            if (grid[r][c] == '#' || visited[v]) continue;  @@6
            int newG = g[u] + (grid[r][c] == '~' ? MUD_COST : 1);
            bool seen = g[v] != -1;
            if (!seen || (weighted && newG < g[v])) {  @@7
                g[v] = newG;  cameFrom[v] = u;  @@8
                if (!seen) frontier[n++] = v;  @@9
            }
        }
    }
    return 0;  @@10
}`,
};
