// Flood fill as a small program in four languages. The image is a grid of
// colour numbers. The to-do list is a double-ended queue: taking from the
// front makes it a queue, from the back a stack. Each program returns the
// squares (row * cols + col) in the order it painted them, which is what
// differs between the two. Neighbours are looked at up, right, down, left.
// "@@N" ties a line to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const floodSources: Sources = {
  python: `
from collections import deque

MOVES = [(-1, 0), (0, 1), (1, 0), (0, -1)]  # up, right, down, left

def flood_fill(image, r, c, new, use_stack=False):  @@0
    rows, cols = len(image), len(image[0])
    old = image[r][c]  @@1
    if old == new:  @@1
        return []  @@1
    image[r][c] = new  @@2
    todo, painted = deque([(r, c)]), [r * cols + c]  @@2
    while todo:  @@3
        r, c = todo.pop() if use_stack else todo.popleft()  @@4
        for dr, dc in MOVES:  @@5
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and image[nr][nc] == old:  @@6
                image[nr][nc] = new  @@7
                todo.append((nr, nc))  @@7
                painted.append(nr * cols + nc)
    return painted`,

  java: `
static final int[][] MOVES = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

static List<Integer> floodFill(int[][] image, int r, int c, int newColour, boolean useStack) {  @@0
    int rows = image.length, cols = image[0].length;
    List<Integer> painted = new ArrayList<>();
    int old = image[r][c];  @@1
    if (old == newColour) return painted;  @@1
    image[r][c] = newColour;  @@2
    Deque<int[]> todo = new ArrayDeque<>();  @@2
    todo.add(new int[] {r, c});  @@2
    painted.add(r * cols + c);
    while (!todo.isEmpty()) {  @@3
        int[] u = useStack ? todo.pollLast() : todo.pollFirst();  @@4
        for (int[] m : MOVES) {  @@5
            int nr = u[0] + m[0], nc = u[1] + m[1];
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && image[nr][nc] == old) {  @@6
                image[nr][nc] = newColour;  @@7
                todo.add(new int[] {nr, nc});  @@7
                painted.add(nr * cols + nc);
            }
        }
    }
    return painted;
}`,

  cpp: `
const int MOVES[4][2] = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

vector<int> floodFill(vector<vector<int>>& image, int r, int c, int newColour, bool useStack) {  @@0
    int rows = image.size(), cols = image[0].size();
    vector<int> painted;
    int old = image[r][c];  @@1
    if (old == newColour) return painted;  @@1
    image[r][c] = newColour;  @@2
    deque<pair<int, int>> todo = {{r, c}};  @@2
    painted.push_back(r * cols + c);
    while (!todo.empty()) {  @@3
        pair<int, int> u;  @@4
        if (useStack) { u = todo.back(); todo.pop_back(); }  @@4
        else { u = todo.front(); todo.pop_front(); }  @@4
        for (auto& m : MOVES) {  @@5
            int nr = u.first + m[0], nc = u.second + m[1];
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && image[nr][nc] == old) {  @@6
                image[nr][nc] = newColour;  @@7
                todo.push_back({nr, nc});  @@7
                painted.push_back(nr * cols + nc);
            }
        }
    }
    return painted;
}`,

  c: `
#define MAXN 1024
static const int MOVES[4][2] = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};  // up, right, down, left

// image holds rows * cols colours, row by row. Fills painted[] and returns how many.
int flood_fill(int image[], int rows, int cols, int r, int c, int new_colour, bool use_stack, int painted[]) {  @@0
    int todo[MAXN], head = 0, tail = 0, count = 0;  // the to-do list is todo[head .. tail - 1]
    int old = image[r * cols + c];  @@1
    if (old == new_colour) return 0;  @@1
    image[r * cols + c] = new_colour;  @@2
    todo[tail++] = r * cols + c;  @@2
    painted[count++] = r * cols + c;
    while (head < tail) {  @@3
        int u = use_stack ? todo[--tail] : todo[head++];  @@4
        for (int m = 0; m < 4; m++) {  @@5
            int nr = u / cols + MOVES[m][0], nc = u % cols + MOVES[m][1];
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && image[nr * cols + nc] == old) {  @@6
                image[nr * cols + nc] = new_colour;  @@7
                todo[tail++] = nr * cols + nc;  @@7
                painted[count++] = nr * cols + nc;
            }
        }
    }
    return count;
}`,
};
