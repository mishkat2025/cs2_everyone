// A* as a small program in four languages. The grid is rows of text with '#'
// for walls; squares are numbered row * cols + col. The open list is a plain
// list, searched for the lowest f each time, just as the page draws it, and
// ties go to the lower h and then to the square added first.
// "@@N" ties a line to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const astarSources: Sources = {
  python: `
MOVES = [(-1, 0), (0, 1), (1, 0), (0, -1)]  # up, right, down, left

def h(cell, goal, cols, use_guess):
    if not use_guess:
        return 0  # the zero guess: A* becomes Dijkstra
    return abs(cell // cols - goal // cols) + abs(cell % cols - goal % cols)

def a_star(grid, start, goal, use_guess=True):  @@0
    rows, cols = len(grid), len(grid[0])
    g, parent = {start: 0}, {start: None}  @@1
    open_list, closed = [start], set()  @@1
    while open_list:  @@2
        # f = g + h; min() keeps the first of equal keys, the one added first
        u = min(open_list, key=lambda v: (g[v] + h(v, goal, cols, use_guess),  @@3
                                          h(v, goal, cols, use_guess)))  @@3
        open_list.remove(u)  @@4
        closed.add(u)  @@4
        if u == goal:  @@5
            path = []
            while u is not None:
                path.append(u)
                u = parent[u]
            return path[::-1]  @@5
        for dr, dc in MOVES:  @@6
            r, c = u // cols + dr, u % cols + dc
            if not (0 <= r < rows and 0 <= c < cols) or grid[r][c] == "#":
                continue
            v = r * cols + c
            if v in closed:  @@6
                continue  @@6
            if v not in open_list or g[u] + 1 < g[v]:  @@7
                g[v], parent[v] = g[u] + 1, u  @@8
                if v not in open_list:  @@9
                    open_list.append(v)  @@9
    return None  @@10`,

  java: `
static final int[][] MOVES = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

static int h(int cell, int goal, int cols, boolean useGuess) {
    if (!useGuess) return 0;  // the zero guess: A* becomes Dijkstra
    return Math.abs(cell / cols - goal / cols) + Math.abs(cell % cols - goal % cols);
}

static List<Integer> aStar(String[] grid, int start, int goal, boolean useGuess) {  @@0
    int rows = grid.length, cols = grid[0].length();
    int[] g = new int[rows * cols], parent = new int[rows * cols];
    boolean[] closed = new boolean[rows * cols];
    g[start] = 0;  parent[start] = -1;  @@1
    List<Integer> open = new ArrayList<>(List.of(start));  @@1
    while (!open.isEmpty()) {  @@2
        int best = 0;  @@3
        for (int i = 1; i < open.size(); i++) {  @@3
            int a = open.get(i), b = open.get(best);
            int ha = h(a, goal, cols, useGuess), hb = h(b, goal, cols, useGuess);
            int fa = g[a] + ha, fb = g[b] + hb;
            if (fa < fb || (fa == fb && ha < hb)) best = i;  @@3
        }
        int u = open.remove(best);  @@4
        closed[u] = true;  @@4
        if (u == goal) {  @@5
            LinkedList<Integer> path = new LinkedList<>();
            for (int at = goal; at != -1; at = parent[at]) path.addFirst(at);
            return path;  @@5
        }
        for (int[] m : MOVES) {  @@6
            int r = u / cols + m[0], c = u % cols + m[1];
            if (r < 0 || r >= rows || c < 0 || c >= cols || grid[r].charAt(c) == '#') continue;
            int v = r * cols + c;
            if (closed[v]) continue;  @@6
            boolean inOpen = open.contains(v);
            if (!inOpen || g[u] + 1 < g[v]) {  @@7
                g[v] = g[u] + 1;  parent[v] = u;  @@8
                if (!inOpen) open.add(v);  @@9
            }
        }
    }
    return null;  @@10
}`,

  cpp: `
const int MOVES[4][2] = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

int h(int cell, int goal, int cols, bool useGuess) {
    if (!useGuess) return 0;  // the zero guess: A* becomes Dijkstra
    return abs(cell / cols - goal / cols) + abs(cell % cols - goal % cols);
}

// Returns the path as square numbers, or an empty vector if there is none.
vector<int> aStar(const vector<string>& grid, int start, int goal, bool useGuess) {  @@0
    int rows = grid.size(), cols = grid[0].size();
    vector<int> g(rows * cols, 0), parent(rows * cols, -1);
    vector<bool> closed(rows * cols, false);
    vector<int> open = {start};  @@1
    while (!open.empty()) {  @@2
        int best = 0;  @@3
        for (int i = 1; i < (int)open.size(); i++) {  @@3
            int a = open[i], b = open[best];
            int ha = h(a, goal, cols, useGuess), hb = h(b, goal, cols, useGuess);
            int fa = g[a] + ha, fb = g[b] + hb;
            if (fa < fb || (fa == fb && ha < hb)) best = i;  @@3
        }
        int u = open[best];  @@4
        open.erase(open.begin() + best);  @@4
        closed[u] = true;  @@4
        if (u == goal) {  @@5
            vector<int> path;
            for (int at = goal; at != -1; at = parent[at]) path.insert(path.begin(), at);
            return path;  @@5
        }
        for (auto& m : MOVES) {  @@6
            int r = u / cols + m[0], c = u % cols + m[1];
            if (r < 0 || r >= rows || c < 0 || c >= cols || grid[r][c] == '#') continue;
            int v = r * cols + c;
            if (closed[v]) continue;  @@6
            bool inOpen = find(open.begin(), open.end(), v) != open.end();
            if (!inOpen || g[u] + 1 < g[v]) {  @@7
                g[v] = g[u] + 1;  parent[v] = u;  @@8
                if (!inOpen) open.push_back(v);  @@9
            }
        }
    }
    return {};  @@10
}`,

  c: `
#define MAXN 256
static const int MOVES[4][2] = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

int h(int cell, int goal, int cols, bool use_guess) {
    if (!use_guess) return 0;  // the zero guess: A* becomes Dijkstra
    return abs(cell / cols - goal / cols) + abs(cell % cols - goal % cols);
}

// Fills path[] from start to goal and returns its length, or 0 if there is no path.
int a_star(const char *grid[], int rows, int cols, int start, int goal, bool use_guess, int path[]) {  @@0
    int g[MAXN] = {0}, parent[MAXN], open[MAXN], n = 0;
    bool closed[MAXN] = {false}, in_open[MAXN] = {false};
    parent[start] = -1;  open[n++] = start;  in_open[start] = true;  @@1
    while (n > 0) {  @@2
        int best = 0;  @@3
        for (int i = 1; i < n; i++) {  @@3
            int ha = h(open[i], goal, cols, use_guess), hb = h(open[best], goal, cols, use_guess);
            int fa = g[open[i]] + ha, fb = g[open[best]] + hb;
            if (fa < fb || (fa == fb && ha < hb)) best = i;  @@3
        }
        int u = open[best];  @@4
        for (int j = best; j < n - 1; j++) open[j] = open[j + 1];  @@4
        n--;  in_open[u] = false;  closed[u] = true;  @@4
        if (u == goal) {  @@5
            int len = 0;
            for (int at = goal; at != -1; at = parent[at]) len++;
            int k = len;
            for (int at = goal; at != -1; at = parent[at]) path[--k] = at;
            return len;  @@5
        }
        for (int m = 0; m < 4; m++) {  @@6
            int r = u / cols + MOVES[m][0], c = u % cols + MOVES[m][1];
            if (r < 0 || r >= rows || c < 0 || c >= cols || grid[r][c] == '#') continue;
            int v = r * cols + c;
            if (closed[v]) continue;  @@6
            if (!in_open[v] || g[u] + 1 < g[v]) {  @@7
                g[v] = g[u] + 1;  parent[v] = u;  @@8
                if (!in_open[v]) { open[n++] = v;  in_open[v] = true; }  @@9
            }
        }
    }
    return 0;  @@10
}`,
};
