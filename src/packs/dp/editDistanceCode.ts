// Edit distance as small programs in Python, Java, C++ and C. A line ending
// in "@@N" belongs to line N of editPseudocode in editDistance.ts. The
// programs count letters from 0, so letter i of the pseudocode is a[i - 1].

import type { Sources } from '../../dsa/code';

export const editSources: Sources = {
  python: `
def edit_distance(a, b):
    m, n = len(a), len(b)
    D = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m + 1):  @@0
        D[i][0] = i  @@0
    for j in range(n + 1):  @@1
        D[0][j] = j  @@1
    for i in range(1, m + 1):  @@2
        for j in range(1, n + 1):  @@3
            cost = 0 if a[i - 1] == b[j - 1] else 1  @@4
            D[i][j] = min(D[i - 1][j] + 1, D[i][j - 1] + 1,  @@5
                          D[i - 1][j - 1] + cost)  @@5
    edits = []
    i, j = m, n  @@6
    while i > 0 or j > 0:  @@7
        cost = 0 if i > 0 and j > 0 and a[i - 1] == b[j - 1] else 1
        if i > 0 and j > 0 and D[i][j] == D[i - 1][j - 1] + cost:  @@8
            edits.append(f"keep {a[i - 1]}" if cost == 0  @@8
                         else f"replace {a[i - 1]} with {b[j - 1]}")  @@8
            i, j = i - 1, j - 1  @@8
        elif i > 0 and D[i][j] == D[i - 1][j] + 1:  @@9
            edits.append(f"delete {a[i - 1]}")  @@9
            i -= 1  @@9
        else:  @@10
            edits.append(f"insert {b[j - 1]}")  @@10
            j -= 1  @@10
    edits.reverse()  # found from last to first
    return D[m][n], edits  @@11`,
  java: `
static int editDistance(String a, String b, List<String> edits) {
    int m = a.length(), n = b.length();
    int[][] D = new int[m + 1][n + 1];
    for (int i = 0; i <= m; i++) D[i][0] = i;  @@0
    for (int j = 0; j <= n; j++) D[0][j] = j;  @@1
    for (int i = 1; i <= m; i++) {  @@2
        for (int j = 1; j <= n; j++) {  @@3
            int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;  @@4
            D[i][j] = Math.min(Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1),  @@5
                               D[i - 1][j - 1] + cost);  @@5
        }
    }
    int i = m, j = n;  @@6
    while (i > 0 || j > 0) {  @@7
        int cost = i > 0 && j > 0 && a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
        // Each edit goes in front: they are found from last to first.
        if (i > 0 && j > 0 && D[i][j] == D[i - 1][j - 1] + cost) {  @@8
            edits.add(0, cost == 0 ? "keep " + a.charAt(i - 1)  @@8
                    : "replace " + a.charAt(i - 1) + " with " + b.charAt(j - 1));  @@8
            i--; j--;  @@8
        } else if (i > 0 && D[i][j] == D[i - 1][j] + 1) {  @@9
            edits.add(0, "delete " + a.charAt(i - 1));  @@9
            i--;  @@9
        } else {  @@10
            edits.add(0, "insert " + b.charAt(j - 1));  @@10
            j--;  @@10
        }
    }
    return D[m][n];  @@11
}`,
  cpp: `
int editDistance(const string& a, const string& b, vector<string>& edits) {
    int m = a.size(), n = b.size();
    vector<vector<int>> D(m + 1, vector<int>(n + 1));
    for (int i = 0; i <= m; i++) D[i][0] = i;  @@0
    for (int j = 0; j <= n; j++) D[0][j] = j;  @@1
    for (int i = 1; i <= m; i++) {  @@2
        for (int j = 1; j <= n; j++) {  @@3
            int cost = a[i - 1] == b[j - 1] ? 0 : 1;  @@4
            D[i][j] = min({D[i - 1][j] + 1, D[i][j - 1] + 1,  @@5
                           D[i - 1][j - 1] + cost});  @@5
        }
    }
    int i = m, j = n;  @@6
    while (i > 0 || j > 0) {  @@7
        int cost = i > 0 && j > 0 && a[i - 1] == b[j - 1] ? 0 : 1;
        if (i > 0 && j > 0 && D[i][j] == D[i - 1][j - 1] + cost) {  @@8
            edits.push_back(cost == 0 ? string("keep ") + a[i - 1]  @@8
                    : string("replace ") + a[i - 1] + " with " + b[j - 1]);  @@8
            i--; j--;  @@8
        } else if (i > 0 && D[i][j] == D[i - 1][j] + 1) {  @@9
            edits.push_back(string("delete ") + a[i - 1]);  @@9
            i--;  @@9
        } else {  @@10
            edits.push_back(string("insert ") + b[j - 1]);  @@10
            j--;  @@10
        }
    }
    reverse(edits.begin(), edits.end());  // found from last to first
    return D[m][n];  @@11
}`,
  c: `
#define MAX_LEN 64

/* Prints the edits from first to last and returns how many are needed. */
int edit_distance(const char *a, const char *b) {
    int m = (int)strlen(a), n = (int)strlen(b);
    int D[MAX_LEN + 1][MAX_LEN + 1];
    for (int i = 0; i <= m; i++) D[i][0] = i;  @@0
    for (int j = 0; j <= n; j++) D[0][j] = j;  @@1
    for (int i = 1; i <= m; i++) {  @@2
        for (int j = 1; j <= n; j++) {  @@3
            int cost = a[i - 1] == b[j - 1] ? 0 : 1;  @@4
            int best = D[i - 1][j] + 1;  @@5
            if (D[i][j - 1] + 1 < best) best = D[i][j - 1] + 1;  @@5
            if (D[i - 1][j - 1] + cost < best) best = D[i - 1][j - 1] + cost;  @@5
            D[i][j] = best;  @@5
        }
    }
    char edits[2 * MAX_LEN][24];  /* found from last to first */
    int count = 0, i = m, j = n;  @@6
    while (i > 0 || j > 0) {  @@7
        int cost = i > 0 && j > 0 && a[i - 1] == b[j - 1] ? 0 : 1;
        if (i > 0 && j > 0 && D[i][j] == D[i - 1][j - 1] + cost) {  @@8
            if (cost == 0) snprintf(edits[count++], 24, "keep %c", a[i - 1]);  @@8
            else snprintf(edits[count++], 24, "replace %c with %c", a[i - 1], b[j - 1]);  @@8
            i--; j--;  @@8
        } else if (i > 0 && D[i][j] == D[i - 1][j] + 1) {  @@9
            snprintf(edits[count++], 24, "delete %c", a[i - 1]);  @@9
            i--;  @@9
        } else {  @@10
            snprintf(edits[count++], 24, "insert %c", b[j - 1]);  @@10
            j--;  @@10
        }
    }
    while (count > 0) printf("%s\\n", edits[--count]);
    return D[m][n];  @@11
}`,
};
