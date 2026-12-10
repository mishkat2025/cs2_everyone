// The sparse table for range minimums as a small program in four languages.
// "@@N" ties a line to line N of the pseudocode in sparseTable.ts.

import type { Sources } from '../../dsa/code';

export const sparseSources: Sources = {
  python: `
class SparseTable:
    def __init__(self, a):  @@0
        n = len(a)
        self.st = [list(a)]  @@1
        k = 1
        while (1 << k) <= n:  @@2
            prev, half = self.st[k - 1], 1 << (k - 1)
            row = []
            for i in range(n - (1 << k) + 1):  @@3
                row.append(min(prev[i], prev[i + half]))  @@4
            self.st.append(row)
            k += 1

    def query(self, l, r):  @@5
        k = 0  @@6
        while (1 << (k + 1)) <= r - l + 1:  @@6
            k += 1  @@6
        return min(self.st[k][l], self.st[k][r - (1 << k) + 1])  @@7`,
  java: `
class SparseTable {
    int[][] st;

    SparseTable(int[] a) {  @@0
        int n = a.length, levels = 1;
        while ((1 << levels) <= n) levels++;
        st = new int[levels][];
        st[0] = a.clone();  @@1
        for (int k = 1; k < levels; k++) {  @@2
            int half = 1 << (k - 1);
            st[k] = new int[n - (1 << k) + 1];
            for (int i = 0; i + (1 << k) <= n; i++)  @@3
                st[k][i] = Math.min(st[k - 1][i], st[k - 1][i + half]);  @@4
        }
    }

    int query(int l, int r) {  @@5
        int k = 0;  @@6
        while ((1 << (k + 1)) <= r - l + 1) k++;  @@6
        return Math.min(st[k][l], st[k][r - (1 << k) + 1]);  @@7
    }
}`,
  cpp: `
struct SparseTable {
    vector<vector<int>> st;

    SparseTable(const vector<int>& a) {  @@0
        int n = a.size();
        st.push_back(a);  @@1
        for (int k = 1; (1 << k) <= n; k++) {  @@2
            int half = 1 << (k - 1);
            vector<int> row;
            for (int i = 0; i + (1 << k) <= n; i++)  @@3
                row.push_back(min(st[k - 1][i], st[k - 1][i + half]));  @@4
            st.push_back(row);
        }
    }

    int query(int l, int r) const {  @@5
        int k = 0;  @@6
        while ((1 << (k + 1)) <= r - l + 1) k++;  @@6
        return min(st[k][l], st[k][r - (1 << k) + 1]);  @@7
    }
};`,
  c: `
#define MAXN 64
#define LOG 7
int st[LOG][MAXN];

static int min2(int x, int y) { return x < y ? x : y; }

void build(const int a[], int n) {  @@0
    for (int i = 0; i < n; i++) st[0][i] = a[i];  @@1
    for (int k = 1; (1 << k) <= n; k++) {  @@2
        int half = 1 << (k - 1);
        for (int i = 0; i + (1 << k) <= n; i++)  @@3
            st[k][i] = min2(st[k - 1][i], st[k - 1][i + half]);  @@4
    }
}

int query(int l, int r) {  @@5
    int k = 0;  @@6
    while ((1 << (k + 1)) <= r - l + 1) k++;  @@6
    return min2(st[k][l], st[k][r - (1 << k) + 1]);  @@7
}`,
};
