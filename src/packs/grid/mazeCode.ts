// The two ways of carving a maze as small programs in four languages. A maze
// of w by h cells is a grid of 2w + 1 by 2h + 1 characters: '#' for wall and
// '.' for open, with cell (r, c) at (2r + 1, 2c + 1), so the wall between two
// cells sits halfway between them. Neighbours are listed up, right, down,
// left, and every random choice is "a whole number from 0 to n - 1", so with
// the page's random numbers the programs carve the page's mazes.
// "@@N" ties a line to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const backtrackerSources: Sources = {
  python: `
import random

MOVES = [(-1, 0), (0, 1), (1, 0), (0, -1)]  # up, right, down, left

def carve(w, h):  @@0
    grid = [["#"] * (2 * w + 1) for _ in range(2 * h + 1)]
    visited = [[False] * w for _ in range(h)]
    visited[0][0] = True  @@1
    grid[1][1] = "."  @@1
    stack = [(0, 0)]  @@1
    while stack:  @@2
        r, c = stack[-1]  @@3
        choices = [(r + dr, c + dc) for dr, dc in MOVES  @@4
                   if 0 <= r + dr < h and 0 <= c + dc < w and not visited[r + dr][c + dc]]  @@4
        if choices:  @@4
            nr, nc = choices[random.randrange(len(choices))]  @@5
            grid[r + nr + 1][c + nc + 1] = "."  # the wall between them  @@6
            grid[2 * nr + 1][2 * nc + 1] = "."  @@7
            visited[nr][nc] = True  @@7
            stack.append((nr, nc))  @@7
        else:  @@8
            stack.pop()  @@9
    return ["".join(row) for row in grid]`,

  java: `
static final Random RNG = new Random();
static final int[][] MOVES = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

static char[][] carve(int w, int h) {  @@0
    char[][] grid = new char[2 * h + 1][2 * w + 1];
    for (char[] row : grid) Arrays.fill(row, '#');
    boolean[][] visited = new boolean[h][w];
    visited[0][0] = true;  @@1
    grid[1][1] = '.';  @@1
    Deque<int[]> stack = new ArrayDeque<>();  @@1
    stack.push(new int[] {0, 0});  @@1
    while (!stack.isEmpty()) {  @@2
        int r = stack.peek()[0], c = stack.peek()[1];  @@3
        List<int[]> choices = new ArrayList<>();  @@4
        for (int[] m : MOVES) {  @@4
            int nr = r + m[0], nc = c + m[1];
            if (nr >= 0 && nr < h && nc >= 0 && nc < w && !visited[nr][nc]) choices.add(new int[] {nr, nc});  @@4
        }
        if (!choices.isEmpty()) {  @@4
            int[] next = choices.get(RNG.nextInt(choices.size()));  @@5
            grid[r + next[0] + 1][c + next[1] + 1] = '.';  // the wall between them  @@6
            grid[2 * next[0] + 1][2 * next[1] + 1] = '.';  @@7
            visited[next[0]][next[1]] = true;  @@7
            stack.push(next);  @@7
        } else {  @@8
            stack.pop();  @@9
        }
    }
    return grid;
}`,

  cpp: `
static mt19937 rng(random_device{}());
int pick(int n) { return uniform_int_distribution<int>(0, n - 1)(rng); }
const int MOVES[4][2] = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

vector<string> carve(int w, int h) {  @@0
    vector<string> grid(2 * h + 1, string(2 * w + 1, '#'));
    vector<vector<bool>> visited(h, vector<bool>(w, false));
    visited[0][0] = true;  @@1
    grid[1][1] = '.';  @@1
    vector<pair<int, int>> stack = {{0, 0}};  @@1
    while (!stack.empty()) {  @@2
        auto [r, c] = stack.back();  @@3
        vector<pair<int, int>> choices;  @@4
        for (auto& m : MOVES) {  @@4
            int nr = r + m[0], nc = c + m[1];
            if (nr >= 0 && nr < h && nc >= 0 && nc < w && !visited[nr][nc]) choices.push_back({nr, nc});  @@4
        }
        if (!choices.empty()) {  @@4
            auto [nr, nc] = choices[pick(choices.size())];  @@5
            grid[r + nr + 1][c + nc + 1] = '.';  // the wall between them  @@6
            grid[2 * nr + 1][2 * nc + 1] = '.';  @@7
            visited[nr][nc] = true;  @@7
            stack.push_back({nr, nc});  @@7
        } else {  @@8
            stack.pop_back();  @@9
        }
    }
    return grid;
}`,

  c: `
#define MAXW 20
#define MAXH 12
int pick(int n) { return rand() % n; }  // call srand(time(NULL)) once first
static const int MOVES[4][2] = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

// grid must have room for 2h + 1 rows of 2w + 2 characters (one for the '\\0').
void carve(int w, int h, char grid[][2 * MAXW + 2]) {  @@0
    bool visited[MAXH][MAXW] = {{false}};
    int stack[MAXW * MAXH][2], top = 0;
    for (int r = 0; r < 2 * h + 1; r++) {
        for (int c = 0; c < 2 * w + 1; c++) grid[r][c] = '#';
        grid[r][2 * w + 1] = '\\0';
    }
    visited[0][0] = true;  @@1
    grid[1][1] = '.';  @@1
    stack[top][0] = 0;  stack[top][1] = 0;  top++;  @@1
    while (top > 0) {  @@2
        int r = stack[top - 1][0], c = stack[top - 1][1];  @@3
        int choices[4][2], n = 0;  @@4
        for (int m = 0; m < 4; m++) {  @@4
            int nr = r + MOVES[m][0], nc = c + MOVES[m][1];
            if (nr >= 0 && nr < h && nc >= 0 && nc < w && !visited[nr][nc]) {  @@4
                choices[n][0] = nr;  choices[n][1] = nc;  n++;
            }
        }
        if (n > 0) {  @@4
            int k = pick(n), nr = choices[k][0], nc = choices[k][1];  @@5
            grid[r + nr + 1][c + nc + 1] = '.';  // the wall between them  @@6
            grid[2 * nr + 1][2 * nc + 1] = '.';  @@7
            visited[nr][nc] = true;  @@7
            stack[top][0] = nr;  stack[top][1] = nc;  top++;  @@7
        } else {  @@8
            top--;  @@9
        }
    }
}`,
};

export const primSources: Sources = {
  python: `
import random

MOVES = [(-1, 0), (0, 1), (1, 0), (0, -1)]  # up, right, down, left

def prim(w, h):  @@0
    grid = [["#"] * (2 * w + 1) for _ in range(2 * h + 1)]
    in_maze = [[False] * w for _ in range(h)]
    seen = [[False] * w for _ in range(h)]
    def neighbours(r, c):
        return [(r + dr, c + dc) for dr, dc in MOVES if 0 <= r + dr < h and 0 <= c + dc < w]
    in_maze[0][0] = seen[0][0] = True  @@1
    grid[1][1] = "."  @@1
    frontier = neighbours(0, 0)  @@1
    for r, c in frontier:  @@1
        seen[r][c] = True  @@1
    while frontier:  @@2
        r, c = frontier.pop(random.randrange(len(frontier)))  @@3
        joined = [(nr, nc) for nr, nc in neighbours(r, c) if in_maze[nr][nc]]  @@4
        nr, nc = joined[random.randrange(len(joined))]  @@4
        grid[r + nr + 1][c + nc + 1] = "."  # the wall between them  @@5
        grid[2 * r + 1][2 * c + 1] = "."  @@6
        in_maze[r][c] = True  @@6
        for nr, nc in neighbours(r, c):  @@7
            if not seen[nr][nc]:  @@7
                seen[nr][nc] = True  @@7
                frontier.append((nr, nc))  @@7
    return ["".join(row) for row in grid]`,

  java: `
static final Random RNG = new Random();
static final int[][] MOVES = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

static char[][] prim(int w, int h) {  @@0
    char[][] grid = new char[2 * h + 1][2 * w + 1];
    for (char[] row : grid) Arrays.fill(row, '#');
    boolean[][] inMaze = new boolean[h][w], seen = new boolean[h][w];
    List<int[]> frontier = new ArrayList<>();
    inMaze[0][0] = seen[0][0] = true;  @@1
    grid[1][1] = '.';  @@1
    addNeighbours(0, 0, w, h, seen, frontier);  @@1
    while (!frontier.isEmpty()) {  @@2
        int[] cell = frontier.remove(RNG.nextInt(frontier.size()));  @@3
        int r = cell[0], c = cell[1];
        List<int[]> joined = new ArrayList<>();  @@4
        for (int[] m : MOVES) {  @@4
            int nr = r + m[0], nc = c + m[1];
            if (nr >= 0 && nr < h && nc >= 0 && nc < w && inMaze[nr][nc]) joined.add(new int[] {nr, nc});  @@4
        }
        int[] next = joined.get(RNG.nextInt(joined.size()));  @@4
        grid[r + next[0] + 1][c + next[1] + 1] = '.';  // the wall between them  @@5
        grid[2 * r + 1][2 * c + 1] = '.';  @@6
        inMaze[r][c] = true;  @@6
        addNeighbours(r, c, w, h, seen, frontier);  @@7
    }
    return grid;
}

static void addNeighbours(int r, int c, int w, int h, boolean[][] seen, List<int[]> frontier) {
    for (int[] m : MOVES) {
        int nr = r + m[0], nc = c + m[1];
        if (nr >= 0 && nr < h && nc >= 0 && nc < w && !seen[nr][nc]) {
            seen[nr][nc] = true;
            frontier.add(new int[] {nr, nc});
        }
    }
}`,

  cpp: `
static mt19937 rng(random_device{}());
int pick(int n) { return uniform_int_distribution<int>(0, n - 1)(rng); }
const int MOVES[4][2] = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

vector<string> prim(int w, int h) {  @@0
    vector<string> grid(2 * h + 1, string(2 * w + 1, '#'));
    vector<vector<bool>> inMaze(h, vector<bool>(w, false)), seen = inMaze;
    vector<pair<int, int>> frontier;
    auto addNeighbours = [&](int r, int c) {
        for (auto& m : MOVES) {
            int nr = r + m[0], nc = c + m[1];
            if (nr >= 0 && nr < h && nc >= 0 && nc < w && !seen[nr][nc]) {
                seen[nr][nc] = true;
                frontier.push_back({nr, nc});
            }
        }
    };
    inMaze[0][0] = seen[0][0] = true;  @@1
    grid[1][1] = '.';  @@1
    addNeighbours(0, 0);  @@1
    while (!frontier.empty()) {  @@2
        int i = pick(frontier.size());  @@3
        auto [r, c] = frontier[i];  @@3
        frontier.erase(frontier.begin() + i);  @@3
        vector<pair<int, int>> joined;  @@4
        for (auto& m : MOVES) {  @@4
            int nr = r + m[0], nc = c + m[1];
            if (nr >= 0 && nr < h && nc >= 0 && nc < w && inMaze[nr][nc]) joined.push_back({nr, nc});  @@4
        }
        auto [nr, nc] = joined[pick(joined.size())];  @@4
        grid[r + nr + 1][c + nc + 1] = '.';  // the wall between them  @@5
        grid[2 * r + 1][2 * c + 1] = '.';  @@6
        inMaze[r][c] = true;  @@6
        addNeighbours(r, c);  @@7
    }
    return grid;
}`,

  c: `
#define MAXW 20
#define MAXH 12
int pick(int n) { return rand() % n; }  // call srand(time(NULL)) once first
static const int MOVES[4][2] = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left
static bool in_maze[MAXH][MAXW], seen[MAXH][MAXW];
static int frontier[MAXW * MAXH][2], count;

static void add_neighbours(int r, int c, int w, int h) {
    for (int m = 0; m < 4; m++) {
        int nr = r + MOVES[m][0], nc = c + MOVES[m][1];
        if (nr >= 0 && nr < h && nc >= 0 && nc < w && !seen[nr][nc]) {
            seen[nr][nc] = true;
            frontier[count][0] = nr;  frontier[count][1] = nc;  count++;
        }
    }
}

// grid must have room for 2h + 1 rows of 2w + 2 characters (one for the '\\0').
void prim(int w, int h, char grid[][2 * MAXW + 2]) {  @@0
    for (int r = 0; r < 2 * h + 1; r++) {
        for (int c = 0; c < 2 * w + 1; c++) grid[r][c] = '#';
        grid[r][2 * w + 1] = '\\0';
    }
    memset(in_maze, 0, sizeof in_maze);  memset(seen, 0, sizeof seen);  count = 0;
    in_maze[0][0] = seen[0][0] = true;  @@1
    grid[1][1] = '.';  @@1
    add_neighbours(0, 0, w, h);  @@1
    while (count > 0) {  @@2
        int i = pick(count), r = frontier[i][0], c = frontier[i][1];  @@3
        for (int j = i; j < count - 1; j++) { frontier[j][0] = frontier[j + 1][0];  frontier[j][1] = frontier[j + 1][1]; }  @@3
        count--;  @@3
        int joined[4][2], n = 0;  @@4
        for (int m = 0; m < 4; m++) {  @@4
            int nr = r + MOVES[m][0], nc = c + MOVES[m][1];
            if (nr >= 0 && nr < h && nc >= 0 && nc < w && in_maze[nr][nc]) { joined[n][0] = nr;  joined[n][1] = nc;  n++; }  @@4
        }
        int k = pick(n), nr = joined[k][0], nc = joined[k][1];  @@4
        grid[r + nr + 1][c + nc + 1] = '.';  // the wall between them  @@5
        grid[2 * r + 1][2 * c + 1] = '.';  @@6
        in_maze[r][c] = true;  @@6
        add_neighbours(r, c, w, h);  @@7
    }
}`,
};
