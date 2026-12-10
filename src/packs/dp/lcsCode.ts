// The longest common subsequence as small programs in Python, Java, C++ and
// C. A line ending in "@@N" belongs to line N of lcsPseudocode in lcs.ts.
// The programs count letters from 0, so letter i of the pseudocode is a[i - 1].

import type { Sources } from '../../dsa/code';

export const lcsSources: Sources = {
  python: `
def lcs(a, b):
    m, n = len(a), len(b)
    L = [[0] * (n + 1) for _ in range(m + 1)]  @@0
    for i in range(1, m + 1):  @@1
        for j in range(1, n + 1):  @@2
            if a[i - 1] == b[j - 1]:  @@3
                L[i][j] = L[i - 1][j - 1] + 1  @@4
            else:  @@5
                L[i][j] = max(L[i - 1][j], L[i][j - 1])  @@6
    i, j, answer = m, n, ""  @@7
    while i > 0 and j > 0:  @@8
        if a[i - 1] == b[j - 1]:  @@9
            answer = a[i - 1] + answer  @@9
            i, j = i - 1, j - 1  @@9
        elif L[i - 1][j] >= L[i][j - 1]:  @@10
            i -= 1  @@10
        else:  @@11
            j -= 1  @@11
    return answer  @@12`,
  java: `
static String lcs(String a, String b) {
    int m = a.length(), n = b.length();
    int[][] L = new int[m + 1][n + 1];  @@0
    for (int i = 1; i <= m; i++) {  @@1
        for (int j = 1; j <= n; j++) {  @@2
            if (a.charAt(i - 1) == b.charAt(j - 1)) {  @@3
                L[i][j] = L[i - 1][j - 1] + 1;  @@4
            } else {  @@5
                L[i][j] = Math.max(L[i - 1][j], L[i][j - 1]);  @@6
            }
        }
    }
    int i = m, j = n;  @@7
    StringBuilder answer = new StringBuilder();  @@7
    while (i > 0 && j > 0) {  @@8
        if (a.charAt(i - 1) == b.charAt(j - 1)) {  @@9
            answer.append(a.charAt(i - 1));  @@9
            i--; j--;  @@9
        } else if (L[i - 1][j] >= L[i][j - 1]) {  @@10
            i--;  @@10
        } else {  @@11
            j--;  @@11
        }
    }
    return answer.reverse().toString();  @@12
}`,
  cpp: `
string lcs(const string& a, const string& b) {
    int m = a.size(), n = b.size();
    vector<vector<int>> L(m + 1, vector<int>(n + 1, 0));  @@0
    for (int i = 1; i <= m; i++) {  @@1
        for (int j = 1; j <= n; j++) {  @@2
            if (a[i - 1] == b[j - 1]) {  @@3
                L[i][j] = L[i - 1][j - 1] + 1;  @@4
            } else {  @@5
                L[i][j] = max(L[i - 1][j], L[i][j - 1]);  @@6
            }
        }
    }
    int i = m, j = n;  @@7
    string answer;  @@7
    while (i > 0 && j > 0) {  @@8
        if (a[i - 1] == b[j - 1]) {  @@9
            answer = a[i - 1] + answer;  @@9
            i--; j--;  @@9
        } else if (L[i - 1][j] >= L[i][j - 1]) {  @@10
            i--;  @@10
        } else {  @@11
            j--;  @@11
        }
    }
    return answer;  @@12
}`,
  c: `
#define MAX_LEN 64

/* Writes the answer into out (room for the letters and a '\\0') and returns its length. */
int lcs(const char *a, const char *b, char *out) {
    int m = (int)strlen(a), n = (int)strlen(b);
    int L[MAX_LEN + 1][MAX_LEN + 1];
    for (int i = 0; i <= m; i++) L[i][0] = 0;  @@0
    for (int j = 0; j <= n; j++) L[0][j] = 0;  @@0
    for (int i = 1; i <= m; i++) {  @@1
        for (int j = 1; j <= n; j++) {  @@2
            if (a[i - 1] == b[j - 1]) {  @@3
                L[i][j] = L[i - 1][j - 1] + 1;  @@4
            } else {  @@5
                L[i][j] = L[i - 1][j] > L[i][j - 1] ? L[i - 1][j] : L[i][j - 1];  @@6
            }
        }
    }
    int i = m, j = n, k = L[m][n];  @@7
    out[k] = '\\0';  @@7
    while (i > 0 && j > 0) {  @@8
        if (a[i - 1] == b[j - 1]) {  @@9
            out[--k] = a[i - 1];  @@9
            i--; j--;  @@9
        } else if (L[i - 1][j] >= L[i][j - 1]) {  @@10
            i--;  @@10
        } else {  @@11
            j--;  @@11
        }
    }
    return L[m][n];  @@12
}`,
};
