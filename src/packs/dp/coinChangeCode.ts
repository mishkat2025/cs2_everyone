// Coin change as small programs in Python, Java, C++ and C. A line ending
// in "@@N" belongs to line N of coinPseudocode in coinChange.ts.

import type { Sources } from '../../dsa/code';

export const coinSources: Sources = {
  python: `
def coin_change(coins, A):
    """Returns the coins used, or None if A cannot be made."""
    best = [float("inf")] * (A + 1)  @@1
    best[0] = 0  @@0
    last = [0] * (A + 1)
    for a in range(1, A + 1):  @@2
        for c in coins:  @@3
            if c <= a and best[a - c] + 1 < best[a]:  @@4
                best[a] = best[a - c] + 1  @@5
                last[a] = c  @@5
    if best[A] == float("inf"):  @@6
        return None  @@6
    used = []
    while A > 0:  @@7
        used.append(last[A])  @@7
        A -= last[A]  @@7
    return used`,
  java: `
// Returns the coins used, or null if A cannot be made.
static List<Integer> coinChange(int[] coins, int A) {
    int INF = A + 1;  // more coins than could ever be needed: stands for infinity
    int[] best = new int[A + 1], last = new int[A + 1];
    best[0] = 0;  @@0
    for (int a = 1; a <= A; a++) best[a] = INF;  @@1
    for (int a = 1; a <= A; a++) {  @@2
        for (int c : coins) {  @@3
            if (c <= a && best[a - c] + 1 < best[a]) {  @@4
                best[a] = best[a - c] + 1;  @@5
                last[a] = c;  @@5
            }
        }
    }
    if (best[A] == INF) return null;  @@6
    List<Integer> used = new ArrayList<>();
    while (A > 0) {  @@7
        used.add(last[A]);  @@7
        A -= last[A];  @@7
    }
    return used;
}`,
  cpp: `
// Returns the coins used, or an empty list if A cannot be made.
vector<int> coinChange(const vector<int>& coins, int A) {
    int INF = A + 1;  // more coins than could ever be needed: stands for infinity
    vector<int> best(A + 1, INF), last(A + 1, 0);  @@1
    best[0] = 0;  @@0
    for (int a = 1; a <= A; a++) {  @@2
        for (int c : coins) {  @@3
            if (c <= a && best[a - c] + 1 < best[a]) {  @@4
                best[a] = best[a - c] + 1;  @@5
                last[a] = c;  @@5
            }
        }
    }
    vector<int> used;
    if (best[A] == INF) return used;  @@6
    while (A > 0) {  @@7
        used.push_back(last[A]);  @@7
        A -= last[A];  @@7
    }
    return used;
}`,
  c: `
#define MAX_AMOUNT 1000

/* Writes the coins used into used[] and returns how many, or -1 if A cannot be made. */
int coin_change(const int coins[], int k, int A, int used[]) {
    int best[MAX_AMOUNT + 1], last[MAX_AMOUNT + 1];
    int INF = A + 1;  /* more coins than could ever be needed: stands for infinity */
    best[0] = 0;  @@0
    for (int a = 1; a <= A; a++) best[a] = INF;  @@1
    for (int a = 1; a <= A; a++) {  @@2
        for (int i = 0; i < k; i++) {  @@3
            int c = coins[i];  @@3
            if (c <= a && best[a - c] + 1 < best[a]) {  @@4
                best[a] = best[a - c] + 1;  @@5
                last[a] = c;  @@5
            }
        }
    }
    if (best[A] == INF) return -1;  @@6
    int count = 0;
    while (A > 0) {  @@7
        used[count++] = last[A];  @@7
        A -= last[A];  @@7
    }
    return count;
}`,
};
