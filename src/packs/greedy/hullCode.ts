// The Graham scan as small programs in Python, Java, C++ and C. A line
// ending in "@@N" belongs to line N of hullPseudocode in hull.ts. Each
// returns the positions of the hull's corners, counter-clockwise from the
// lowest point, leaving out points that lie on an edge.

import type { Sources } from '../../dsa/code';

export const hullSources: Sources = {
  python: `
from functools import cmp_to_key

def cross(o, a, b):
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

def graham_scan(pts):
    n = len(pts)
    pivot = min(range(n), key=lambda i: (pts[i][1], pts[i][0]))  @@0
    o = pts[pivot]
    def dist2(i):
        return (pts[i][0] - o[0]) ** 2 + (pts[i][1] - o[1]) ** 2
    def by_angle(i, j):
        # i comes first if j lies to its left; on one ray, nearer first.
        return -cross(o, pts[i], pts[j]) or dist2(i) - dist2(j)
    order = sorted([i for i in range(n) if i != pivot], key=cmp_to_key(by_angle))  @@1
    stack = [pivot, order[0]]  @@2
    for p in order[1:]:  @@3
        while len(stack) >= 2 and cross(pts[stack[-2]], pts[stack[-1]], pts[p]) <= 0:  @@4
            stack.pop()  @@5
        stack.append(p)  @@6
    return stack  @@7`,
  java: `
static long cross(int[] o, int[] a, int[] b) {
    return (long) (a[0] - o[0]) * (b[1] - o[1]) - (long) (a[1] - o[1]) * (b[0] - o[0]);
}

static List<Integer> grahamScan(int[][] pts) {
    int n = pts.length, pivot = 0;
    for (int i = 1; i < n; i++)  @@0
        if (pts[i][1] < pts[pivot][1] || (pts[i][1] == pts[pivot][1] && pts[i][0] < pts[pivot][0])) pivot = i;  @@0
    int[] o = pts[pivot];
    List<Integer> order = new ArrayList<>();
    for (int i = 0; i < n; i++) if (i != pivot) order.add(i);
    // i comes first if j lies to its left; on one ray, nearer first.
    order.sort((i, j) -> {  @@1
        long c = cross(o, pts[i], pts[j]);  @@1
        if (c != 0) return c > 0 ? -1 : 1;  @@1
        return Long.compare(dist2(o, pts[i]), dist2(o, pts[j]));  @@1
    });
    List<Integer> stack = new ArrayList<>(List.of(pivot, order.get(0)));  @@2
    for (int p : order.subList(1, order.size())) {  @@3
        while (stack.size() >= 2 && cross(pts[stack.get(stack.size() - 2)], pts[stack.get(stack.size() - 1)], pts[p]) <= 0)  @@4
            stack.remove(stack.size() - 1);  @@5
        stack.add(p);  @@6
    }
    return stack;  @@7
}

static long dist2(int[] o, int[] a) {
    return (long) (a[0] - o[0]) * (a[0] - o[0]) + (long) (a[1] - o[1]) * (a[1] - o[1]);
}`,
  cpp: `
long long cross(pair<int,int> o, pair<int,int> a, pair<int,int> b) {
    return (long long)(a.first - o.first) * (b.second - o.second)
         - (long long)(a.second - o.second) * (b.first - o.first);
}

vector<int> grahamScan(const vector<pair<int,int>>& pts) {
    int n = pts.size(), pivot = 0;
    for (int i = 1; i < n; i++)  @@0
        if (make_pair(pts[i].second, pts[i].first) < make_pair(pts[pivot].second, pts[pivot].first)) pivot = i;  @@0
    auto o = pts[pivot];
    auto dist2 = [&](int i) {
        long long dx = pts[i].first - o.first, dy = pts[i].second - o.second;
        return dx * dx + dy * dy;
    };
    vector<int> order;
    for (int i = 0; i < n; i++) if (i != pivot) order.push_back(i);
    // i comes first if j lies to its left; on one ray, nearer first.
    sort(order.begin(), order.end(), [&](int i, int j) {  @@1
        long long c = cross(o, pts[i], pts[j]);  @@1
        return c != 0 ? c > 0 : dist2(i) < dist2(j);  @@1
    });
    vector<int> stack = {pivot, order[0]};  @@2
    for (size_t k = 1; k < order.size(); k++) {  @@3
        int p = order[k];  @@3
        while (stack.size() >= 2 && cross(pts[stack[stack.size() - 2]], pts[stack.back()], pts[p]) <= 0)  @@4
            stack.pop_back();  @@5
        stack.push_back(p);  @@6
    }
    return stack;  @@7
}`,
  c: `
static const int *X, *Y;
static int O;  /* the pivot */

static long cross(int o, int a, int b) {
    return (long)(X[a] - X[o]) * (Y[b] - Y[o]) - (long)(Y[a] - Y[o]) * (X[b] - X[o]);
}

static long dist2(int a) {
    return (long)(X[a] - X[O]) * (X[a] - X[O]) + (long)(Y[a] - Y[O]) * (Y[a] - Y[O]);
}

/* i comes first if j lies to its left; on one ray, nearer first. */
static int by_angle(const void *pa, const void *pb) {
    int i = *(const int *)pa, j = *(const int *)pb;
    long c = cross(O, i, j);
    if (c != 0) return c > 0 ? -1 : 1;
    return (dist2(i) > dist2(j)) - (dist2(i) < dist2(j));
}

/* Writes the corners into hull[] and returns how many there are. */
int graham_scan(int n, const int x[], const int y[], int hull[]) {
    X = x; Y = y; O = 0;
    for (int i = 1; i < n; i++)  @@0
        if (y[i] < y[O] || (y[i] == y[O] && x[i] < x[O])) O = i;  @@0
    int order[64], m = 0;
    for (int i = 0; i < n; i++) if (i != O) order[m++] = i;
    qsort(order, m, sizeof(int), by_angle);  @@1
    int top = 0;
    hull[top++] = O;  @@2
    hull[top++] = order[0];  @@2
    for (int k = 1; k < m; k++) {  @@3
        int p = order[k];  @@3
        while (top >= 2 && cross(hull[top - 2], hull[top - 1], p) <= 0)  @@4
            top--;  @@5
        hull[top++] = p;  @@6
    }
    return top;  @@7
}`,
};
