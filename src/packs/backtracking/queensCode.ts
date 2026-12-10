// N-Queens in Python, Java, C++ and C. A line ending in "@@N" belongs to line
// N of queensPseudocode in queens.ts. cols[r] is the column of the queen in row r.

import type { Sources } from '../../dsa/code';

export const queensSources: Sources = {
  python: `
def attacked(cols, row, col):
    for r in range(row):
        if cols[r] == col or abs(cols[r] - col) == row - r:
            return True
    return False

def solve(row, n, cols, solutions, find_all):  @@0
    if row == n:  @@1
        solutions.append(cols[:])  @@1
        return True  @@1
    for col in range(n):  @@2
        if attacked(cols, row, col):  @@3
            continue  @@3
        cols.append(col)  @@4
        if solve(row + 1, n, cols, solutions, find_all) and not find_all:  @@5
            return True  @@5
        cols.pop()  @@6
    return False  @@7

# found = []; solve(0, 8, [], found, True); len(found) is 92`,
  java: `
static boolean attacked(int[] cols, int row, int col) {
    for (int r = 0; r < row; r++)
        if (cols[r] == col || Math.abs(cols[r] - col) == row - r) return true;
    return false;
}

static int solutions = 0;

static boolean solve(int row, int n, int[] cols, boolean findAll) {  @@0
    if (row == n) {  @@1
        solutions++;  @@1
        return true;  @@1
    }
    for (int col = 0; col < n; col++) {  @@2
        if (attacked(cols, row, col)) continue;  @@3
        cols[row] = col;  @@4
        if (solve(row + 1, n, cols, findAll) && !findAll) return true;  @@5
        cols[row] = -1;  @@6
    }
    return false;  @@7
}

// solve(0, 8, new int[8], true) leaves solutions at 92.`,
  cpp: `
bool attacked(const vector<int>& cols, int row, int col) {
    for (int r = 0; r < row; r++)
        if (cols[r] == col || abs(cols[r] - col) == row - r) return true;
    return false;
}

int solutions = 0;

bool solve(int row, int n, vector<int>& cols, bool findAll) {  @@0
    if (row == n) {  @@1
        solutions++;  @@1
        return true;  @@1
    }
    for (int col = 0; col < n; col++) {  @@2
        if (attacked(cols, row, col)) continue;  @@3
        cols[row] = col;  @@4
        if (solve(row + 1, n, cols, findAll) && !findAll) return true;  @@5
        cols[row] = -1;  @@6
    }
    return false;  @@7
}

// vector<int> cols(8); solve(0, 8, cols, true) leaves solutions at 92.`,
  c: `
bool attacked(const int cols[], int row, int col) {
    for (int r = 0; r < row; r++)
        if (cols[r] == col || abs(cols[r] - col) == row - r) return true;
    return false;
}

int solutions = 0;

bool solve(int row, int n, int cols[], bool find_all) {  @@0
    if (row == n) {  @@1
        solutions++;  @@1
        return true;  @@1
    }
    for (int col = 0; col < n; col++) {  @@2
        if (attacked(cols, row, col)) continue;  @@3
        cols[row] = col;  @@4
        if (solve(row + 1, n, cols, find_all) && !find_all) return true;  @@5
        cols[row] = -1;  @@6
    }
    return false;  @@7
}

// int cols[8]; solve(0, 8, cols, true) leaves solutions at 92.`,
};
