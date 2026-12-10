// The Sudoku solver in Python, Java, C++ and C. A line ending in "@@N"
// belongs to line N of sudokuPseudocode in sudoku.ts. The board is 9 rows of
// 9 numbers, with 0 for an empty cell.

import type { Sources } from '../../dsa/code';

export const sudokuSources: Sources = {
  python: `
def fits(board, r, c, d):
    for i in range(9):
        if board[r][i] == d or board[i][c] == d:
            return False
    br, bc = r - r % 3, c - c % 3
    for i in range(br, br + 3):
        for j in range(bc, bc + 3):
            if board[i][j] == d:
                return False
    return True

def solve(board):  @@0
    empty = [(r, c) for r in range(9) for c in range(9) if board[r][c] == 0]  @@1
    if not empty:  @@1
        return True  @@1
    r, c = empty[0]  @@1
    for d in range(1, 10):  @@2
        if not fits(board, r, c, d):  @@3
            continue  @@3
        board[r][c] = d  @@4
        if solve(board):  @@5
            return True  @@5
        board[r][c] = 0  @@6
    return False  @@7`,
  java: `
static boolean fits(int[][] board, int r, int c, int d) {
    for (int i = 0; i < 9; i++)
        if (board[r][i] == d || board[i][c] == d) return false;
    int br = r - r % 3, bc = c - c % 3;
    for (int i = br; i < br + 3; i++)
        for (int j = bc; j < bc + 3; j++)
            if (board[i][j] == d) return false;
    return true;
}

static boolean solve(int[][] board) {  @@0
    int r = -1, c = -1;  @@1
    for (int i = 0; i < 81 && r < 0; i++)  @@1
        if (board[i / 9][i % 9] == 0) { r = i / 9; c = i % 9; }  @@1
    if (r < 0) return true;  @@1
    for (int d = 1; d <= 9; d++) {  @@2
        if (!fits(board, r, c, d)) continue;  @@3
        board[r][c] = d;  @@4
        if (solve(board)) return true;  @@5
        board[r][c] = 0;  @@6
    }
    return false;  @@7
}`,
  cpp: `
bool fits(int board[9][9], int r, int c, int d) {
    for (int i = 0; i < 9; i++)
        if (board[r][i] == d || board[i][c] == d) return false;
    int br = r - r % 3, bc = c - c % 3;
    for (int i = br; i < br + 3; i++)
        for (int j = bc; j < bc + 3; j++)
            if (board[i][j] == d) return false;
    return true;
}

bool solve(int board[9][9]) {  @@0
    int r = -1, c = -1;  @@1
    for (int i = 0; i < 81 && r < 0; i++)  @@1
        if (board[i / 9][i % 9] == 0) { r = i / 9; c = i % 9; }  @@1
    if (r < 0) return true;  @@1
    for (int d = 1; d <= 9; d++) {  @@2
        if (!fits(board, r, c, d)) continue;  @@3
        board[r][c] = d;  @@4
        if (solve(board)) return true;  @@5
        board[r][c] = 0;  @@6
    }
    return false;  @@7
}`,
  c: `
bool fits(int board[9][9], int r, int c, int d) {
    for (int i = 0; i < 9; i++)
        if (board[r][i] == d || board[i][c] == d) return false;
    int br = r - r % 3, bc = c - c % 3;
    for (int i = br; i < br + 3; i++)
        for (int j = bc; j < bc + 3; j++)
            if (board[i][j] == d) return false;
    return true;
}

bool solve(int board[9][9]) {  @@0
    int r = -1, c = -1;  @@1
    for (int i = 0; i < 81 && r < 0; i++)  @@1
        if (board[i / 9][i % 9] == 0) { r = i / 9; c = i % 9; }  @@1
    if (r < 0) return true;  @@1
    for (int d = 1; d <= 9; d++) {  @@2
        if (!fits(board, r, c, d)) continue;  @@3
        board[r][c] = d;  @@4
        if (solve(board)) return true;  @@5
        board[r][c] = 0;  @@6
    }
    return false;  @@7
}`,
};
