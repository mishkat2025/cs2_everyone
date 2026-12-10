// The 0/1 knapsack as small programs in Python, Java, C++ and C. A line
// ending in "@@N" belongs to line N of knapsackPseudocode in knapsack.ts.
// The programs count items from 0, so item i of the pseudocode is item i - 1.

import type { Sources } from '../../dsa/code';

export const knapsackSources: Sources = {
  python: `
def knapsack(weights, values, W):
    n = len(weights)
    best = [[0] * (W + 1) for _ in range(n + 1)]  @@0
    for i in range(1, n + 1):  @@1
        w, v = weights[i - 1], values[i - 1]
        for c in range(W + 1):  @@2
            best[i][c] = best[i - 1][c]  @@3
            if w <= c and v + best[i - 1][c - w] > best[i][c]:  @@4
                best[i][c] = v + best[i - 1][c - w]  @@5
    chosen, c = [], W  @@6
    for i in range(n, 0, -1):  @@7
        if best[i][c] != best[i - 1][c]:  @@7
            chosen.insert(0, i - 1)  @@7
            c -= weights[i - 1]  @@7
    return best[n][W], chosen  @@8`,
  java: `
static int knapsack(int[] weights, int[] values, int W, List<Integer> chosen) {
    int n = weights.length;
    int[][] best = new int[n + 1][W + 1];  @@0
    for (int i = 1; i <= n; i++) {  @@1
        int w = weights[i - 1], v = values[i - 1];
        for (int c = 0; c <= W; c++) {  @@2
            best[i][c] = best[i - 1][c];  @@3
            if (w <= c && v + best[i - 1][c - w] > best[i][c]) {  @@4
                best[i][c] = v + best[i - 1][c - w];  @@5
            }
        }
    }
    int c = W;  @@6
    for (int i = n; i >= 1; i--) {  @@7
        if (best[i][c] != best[i - 1][c]) {  @@7
            chosen.add(0, i - 1);  @@7
            c -= weights[i - 1];  @@7
        }
    }
    return best[n][W];  @@8
}`,
  cpp: `
int knapsack(const vector<int>& weights, const vector<int>& values, int W, vector<int>& chosen) {
    int n = weights.size();
    vector<vector<int>> best(n + 1, vector<int>(W + 1, 0));  @@0
    for (int i = 1; i <= n; i++) {  @@1
        int w = weights[i - 1], v = values[i - 1];
        for (int c = 0; c <= W; c++) {  @@2
            best[i][c] = best[i - 1][c];  @@3
            if (w <= c && v + best[i - 1][c - w] > best[i][c]) {  @@4
                best[i][c] = v + best[i - 1][c - w];  @@5
            }
        }
    }
    int c = W;  @@6
    for (int i = n; i >= 1; i--) {  @@7
        if (best[i][c] != best[i - 1][c]) {  @@7
            chosen.insert(chosen.begin(), i - 1);  @@7
            c -= weights[i - 1];  @@7
        }
    }
    return best[n][W];  @@8
}`,
  c: `
#define MAX_N 20
#define MAX_W 100

/* Sets taken[k] to 1 for each item in the best bag and returns its value. */
int knapsack(int n, const int weights[], const int values[], int W, int taken[]) {
    int best[MAX_N + 1][MAX_W + 1];
    for (int c = 0; c <= W; c++) best[0][c] = 0;  @@0
    for (int i = 1; i <= n; i++) {  @@1
        int w = weights[i - 1], v = values[i - 1];
        for (int c = 0; c <= W; c++) {  @@2
            best[i][c] = best[i - 1][c];  @@3
            if (w <= c && v + best[i - 1][c - w] > best[i][c]) {  @@4
                best[i][c] = v + best[i - 1][c - w];  @@5
            }
        }
    }
    int c = W;  @@6
    for (int i = n; i >= 1; i--) {  @@7
        taken[i - 1] = best[i][c] != best[i - 1][c];  @@7
        if (taken[i - 1]) c -= weights[i - 1];  @@7
    }
    return best[n][W];  @@8
}`,
};
