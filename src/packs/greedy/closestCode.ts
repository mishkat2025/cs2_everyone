// The closest pair of points as small programs in Python, Java, C++ and C:
// divide and conquer first (markers point at dividePseudocode in closest.ts),
// then the brute force (markers point at brutePseudocode). Each returns the
// squared distance and the pair, so every comparison stays in whole numbers.

import type { Sources } from '../../dsa/code';

export const divideSources: Sources = {
  python: `
import math

def dist2(p, q):
    return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2

def closest_pair(pts):
    order = sorted(range(len(pts)), key=lambda i: pts[i])  @@0
    return solve(pts, order)

def solve(pts, idx):  @@1
    n = len(idx)
    if n <= 3:  @@2
        best = (math.inf, None)  @@2
        for a in range(n):  @@2
            for b in range(a + 1, n):  @@2
                d = dist2(pts[idx[a]], pts[idx[b]])  @@2
                if d < best[0]:  @@2
                    best = (d, (idx[a], idx[b]))  @@2
        return best  @@8
    mid = n // 2
    line = pts[idx[mid]][0]  @@3
    best = min(solve(pts, idx[:mid]), solve(pts, idx[mid:]), key=lambda r: r[0])  @@4
    strip = [i for i in idx if (pts[i][0] - line) ** 2 < best[0]]  @@5
    strip.sort(key=lambda i: (pts[i][1], pts[i][0]))  @@5
    for a in range(len(strip)):  @@6
        for b in range(a + 1, len(strip)):  @@6
            if (pts[strip[b]][1] - pts[strip[a]][1]) ** 2 >= best[0]:  @@6
                break  @@6
            d = dist2(pts[strip[a]], pts[strip[b]])  @@6
            if d < best[0]:  @@7
                best = (d, (strip[a], strip[b]))  @@7
    return best  @@8`,
  java: `
static int[][] P;

static long dist2(int i, int j) {
    long dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1];
    return dx * dx + dy * dy;
}

// Returns {squared distance, i, j}.
static long[] closestPair(int[][] pts) {
    P = pts;
    Integer[] order = new Integer[pts.length];
    for (int i = 0; i < order.length; i++) order[i] = i;
    Arrays.sort(order, (a, b) -> P[a][0] != P[b][0] ? P[a][0] - P[b][0] : P[a][1] - P[b][1]);  @@0
    return solve(Arrays.asList(order));
}

static long[] solve(List<Integer> idx) {  @@1
    int n = idx.size();
    long[] best = {Long.MAX_VALUE, -1, -1};
    if (n <= 3) {  @@2
        for (int a = 0; a < n; a++)  @@2
            for (int b = a + 1; b < n; b++)  @@2
                if (dist2(idx.get(a), idx.get(b)) < best[0])  @@2
                    best = new long[] {dist2(idx.get(a), idx.get(b)), idx.get(a), idx.get(b)};  @@2
        return best;  @@8
    }
    int mid = n / 2, line = P[idx.get(mid)][0];  @@3
    long[] left = solve(idx.subList(0, mid)), right = solve(idx.subList(mid, n));  @@4
    best = left[0] <= right[0] ? left : right;  @@4
    List<Integer> strip = new ArrayList<>();  @@5
    for (int i : idx) if ((long) (P[i][0] - line) * (P[i][0] - line) < best[0]) strip.add(i);  @@5
    strip.sort((a, b) -> P[a][1] != P[b][1] ? P[a][1] - P[b][1] : P[a][0] - P[b][0]);  @@5
    for (int a = 0; a < strip.size(); a++)  @@6
        for (int b = a + 1; b < strip.size(); b++) {  @@6
            long dy = P[strip.get(b)][1] - P[strip.get(a)][1];  @@6
            if (dy * dy >= best[0]) break;  @@6
            if (dist2(strip.get(a), strip.get(b)) < best[0])  @@7
                best = new long[] {dist2(strip.get(a), strip.get(b)), strip.get(a), strip.get(b)};  @@7
        }
    return best;  @@8
}`,
  cpp: `
struct Best { long long d2; int i, j; };
vector<pair<int,int>> P;

long long dist2(int i, int j) {
    long long dx = P[i].first - P[j].first, dy = P[i].second - P[j].second;
    return dx * dx + dy * dy;
}

Best solve(const vector<int>& idx) {  @@1
    int n = idx.size();
    Best best = {LLONG_MAX, -1, -1};
    if (n <= 3) {  @@2
        for (int a = 0; a < n; a++)  @@2
            for (int b = a + 1; b < n; b++)  @@2
                if (dist2(idx[a], idx[b]) < best.d2) best = {dist2(idx[a], idx[b]), idx[a], idx[b]};  @@2
        return best;  @@8
    }
    int mid = n / 2, line = P[idx[mid]].first;  @@3
    Best left = solve(vector<int>(idx.begin(), idx.begin() + mid));  @@4
    Best right = solve(vector<int>(idx.begin() + mid, idx.end()));  @@4
    best = left.d2 <= right.d2 ? left : right;  @@4
    vector<int> strip;  @@5
    for (int i : idx) if ((long long)(P[i].first - line) * (P[i].first - line) < best.d2) strip.push_back(i);  @@5
    sort(strip.begin(), strip.end(), [](int a, int b) {  @@5
        return make_pair(P[a].second, P[a].first) < make_pair(P[b].second, P[b].first);  @@5
    });
    for (size_t a = 0; a < strip.size(); a++)  @@6
        for (size_t b = a + 1; b < strip.size(); b++) {  @@6
            long long dy = P[strip[b]].second - P[strip[a]].second;  @@6
            if (dy * dy >= best.d2) break;  @@6
            if (dist2(strip[a], strip[b]) < best.d2) best = {dist2(strip[a], strip[b]), strip[a], strip[b]};  @@7
        }
    return best;  @@8
}

Best closestPair(const vector<pair<int,int>>& pts) {
    P = pts;
    vector<int> order(pts.size());
    for (size_t i = 0; i < order.size(); i++) order[i] = i;
    sort(order.begin(), order.end(), [](int a, int b) { return P[a] < P[b]; });  @@0
    return solve(order);
}`,
  c: `
typedef struct { long d2; int i, j; } Best;
static const int *X, *Y;

static long dist2(int i, int j) {
    long dx = X[i] - X[j], dy = Y[i] - Y[j];
    return dx * dx + dy * dy;
}
static int by_x(const void *a, const void *b) {
    int i = *(const int *)a, j = *(const int *)b;
    return X[i] != X[j] ? X[i] - X[j] : Y[i] - Y[j];
}
static int by_y(const void *a, const void *b) {
    int i = *(const int *)a, j = *(const int *)b;
    return Y[i] != Y[j] ? Y[i] - Y[j] : X[i] - X[j];
}

static Best solve(const int idx[], int n) {  @@1
    Best best = {LONG_MAX, -1, -1};
    if (n <= 3) {  @@2
        for (int a = 0; a < n; a++)  @@2
            for (int b = a + 1; b < n; b++)  @@2
                if (dist2(idx[a], idx[b]) < best.d2) best = (Best){dist2(idx[a], idx[b]), idx[a], idx[b]};  @@2
        return best;  @@8
    }
    int mid = n / 2, line = X[idx[mid]];  @@3
    Best left = solve(idx, mid), right = solve(idx + mid, n - mid);  @@4
    best = left.d2 <= right.d2 ? left : right;  @@4
    int strip[64], m = 0;  @@5
    for (int k = 0; k < n; k++)  @@5
        if ((long)(X[idx[k]] - line) * (X[idx[k]] - line) < best.d2) strip[m++] = idx[k];  @@5
    qsort(strip, m, sizeof(int), by_y);  @@5
    for (int a = 0; a < m; a++)  @@6
        for (int b = a + 1; b < m; b++) {  @@6
            long dy = Y[strip[b]] - Y[strip[a]];  @@6
            if (dy * dy >= best.d2) break;  @@6
            if (dist2(strip[a], strip[b]) < best.d2) best = (Best){dist2(strip[a], strip[b]), strip[a], strip[b]};  @@7
        }
    return best;  @@8
}

Best closest_pair(int n, const int x[], const int y[]) {
    int idx[64];
    X = x; Y = y;
    for (int i = 0; i < n; i++) idx[i] = i;
    qsort(idx, n, sizeof(int), by_x);  @@0
    return solve(idx, n);
}`,
};

export const bruteSources: Sources = {
  python: `
import math

def dist2(p, q):
    return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2

def closest_pair_brute(pts):
    best = (math.inf, None)  @@0
    for i in range(len(pts)):  @@1
        for j in range(i + 1, len(pts)):  @@2
            d = dist2(pts[i], pts[j])  @@3
            if d < best[0]:  @@3
                best = (d, (i, j))  @@4
    return best  @@5`,
  java: `
// Returns {squared distance, i, j}.
static long[] closestPairBrute(int[][] p) {
    long[] best = {Long.MAX_VALUE, -1, -1};  @@0
    for (int i = 0; i < p.length; i++)  @@1
        for (int j = i + 1; j < p.length; j++) {  @@2
            long dx = p[i][0] - p[j][0], dy = p[i][1] - p[j][1];  @@3
            if (dx * dx + dy * dy < best[0])  @@3
                best = new long[] {dx * dx + dy * dy, i, j};  @@4
        }
    return best;  @@5
}`,
  cpp: `
struct Best { long long d2; int i, j; };

Best closestPairBrute(const vector<pair<int,int>>& p) {
    Best best = {LLONG_MAX, -1, -1};  @@0
    for (int i = 0; i < (int)p.size(); i++)  @@1
        for (int j = i + 1; j < (int)p.size(); j++) {  @@2
            long long dx = p[i].first - p[j].first, dy = p[i].second - p[j].second;  @@3
            if (dx * dx + dy * dy < best.d2)  @@3
                best = {dx * dx + dy * dy, i, j};  @@4
        }
    return best;  @@5
}`,
  c: `
typedef struct { long d2; int i, j; } Best;

Best closest_pair_brute(int n, const int x[], const int y[]) {
    Best best = {LONG_MAX, -1, -1};  @@0
    for (int i = 0; i < n; i++)  @@1
        for (int j = i + 1; j < n; j++) {  @@2
            long dx = x[i] - x[j], dy = y[i] - y[j];  @@3
            if (dx * dx + dy * dy < best.d2)  @@3
                best = (Best){dx * dx + dy * dy, i, j};  @@4
        }
    return best;  @@5
}`,
};
