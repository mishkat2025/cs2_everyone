// Floyd-Warshall as a small program in four languages. Nodes are numbered
// 0, 1, 2 ... in alphabetical order (A is 0). The table starts as the
// direct edges and is improved in place. "@@N" ties a line to line N of the
// pseudocode.

import type { Sources } from '../../dsa/code';

export const floydSources: Sources = {
  python: `
import math

# Returns True when there is a negative cycle.
def floyd_warshall(dist):  @@0
    # dist starts as the direct edges: dist[i][j] is the weight of the  @@1
    # edge i -> j, 0 when i == j, and math.inf when there is no edge.  @@1
    n = len(dist)
    for k in range(n):  @@2
        for i in range(n):  @@3
            for j in range(n):  @@4
                if dist[i][k] + dist[k][j] < dist[i][j]:  @@5
                    dist[i][j] = dist[i][k] + dist[k][j]  @@6
    return any(dist[i][i] < 0 for i in range(n))  @@7`,

  java: `
static final int INF = Integer.MAX_VALUE;

// Returns true when there is a negative cycle.
static boolean floydWarshall(int[][] dist) {  @@0
    // dist starts as the direct edges: dist[i][j] is the weight of the  @@1
    // edge i -> j, 0 when i == j, and INF when there is no edge.  @@1
    int n = dist.length;
    for (int k = 0; k < n; k++) {  @@2
        for (int i = 0; i < n; i++) {  @@3
            for (int j = 0; j < n; j++) {  @@4
                if (dist[i][k] != INF && dist[k][j] != INF  @@5
                        && dist[i][k] + dist[k][j] < dist[i][j]) {  @@5
                    dist[i][j] = dist[i][k] + dist[k][j];  @@6
                }
            }
        }
    }
    for (int i = 0; i < n; i++) {  @@7
        if (dist[i][i] < 0) return true;  @@7
    }
    return false;
}`,

  cpp: `
const int INF = INT_MAX;

// Returns true when there is a negative cycle.
bool floydWarshall(vector<vector<int>>& dist) {  @@0
    // dist starts as the direct edges: dist[i][j] is the weight of the  @@1
    // edge i -> j, 0 when i == j, and INF when there is no edge.  @@1
    int n = dist.size();
    for (int k = 0; k < n; k++) {  @@2
        for (int i = 0; i < n; i++) {  @@3
            for (int j = 0; j < n; j++) {  @@4
                if (dist[i][k] != INF && dist[k][j] != INF  @@5
                        && dist[i][k] + dist[k][j] < dist[i][j]) {  @@5
                    dist[i][j] = dist[i][k] + dist[k][j];  @@6
                }
            }
        }
    }
    for (int i = 0; i < n; i++) {  @@7
        if (dist[i][i] < 0) return true;  @@7
    }
    return false;
}`,

  c: `
#define N 7
#define INF 1000000

// Returns 1 when there is a negative cycle.
int floyd_warshall(int n, int dist[][N]) {  @@0
    // dist starts as the direct edges: dist[i][j] is the weight of the  @@1
    // edge i -> j, 0 when i == j, and INF when there is no edge.  @@1
    for (int k = 0; k < n; k++) {  @@2
        for (int i = 0; i < n; i++) {  @@3
            for (int j = 0; j < n; j++) {  @@4
                if (dist[i][k] != INF && dist[k][j] != INF  @@5
                        && dist[i][k] + dist[k][j] < dist[i][j]) {  @@5
                    dist[i][j] = dist[i][k] + dist[k][j];  @@6
                }
            }
        }
    }
    for (int i = 0; i < n; i++) {  @@7
        if (dist[i][i] < 0) return 1;  @@7
    }
    return 0;
}`,
};
