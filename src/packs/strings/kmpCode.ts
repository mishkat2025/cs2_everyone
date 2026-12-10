// Knuth-Morris-Pratt as a small program in Python, Java, C++ and C.
// A line that ends in "@@N" belongs to line N of kmpPseudocode in kmp.ts.

import type { Sources } from '../../dsa/code';

export const kmpSources: Sources = {
  python: `
def failure_table(pattern):
    m = len(pattern)
    fail = [0] * m  @@0
    k = 0  @@0
    for i in range(1, m):  @@1
        while k > 0 and pattern[i] != pattern[k]:  @@2
            k = fail[k - 1]  @@3
        if pattern[i] == pattern[k]:  @@4
            k += 1  @@4
        fail[i] = k  @@5
    return fail

def kmp_search(text, pattern):
    n, m = len(text), len(pattern)
    fail = failure_table(pattern)
    matches = []
    j = 0  @@6
    for i in range(n):  @@7
        while j > 0 and text[i] != pattern[j]:  @@8
            j = fail[j - 1]  @@9
        if text[i] == pattern[j]:  @@10
            j += 1  @@10
        if j == m:  @@11
            matches.append(i - m + 1)  @@12
            j = fail[j - 1]  @@13
    return matches  @@14`,
  java: `
static int[] failureTable(String p) {
    int m = p.length();
    int[] fail = new int[m];  @@0
    int k = 0;  @@0
    for (int i = 1; i < m; i++) {  @@1
        while (k > 0 && p.charAt(i) != p.charAt(k)) {  @@2
            k = fail[k - 1];  @@3
        }
        if (p.charAt(i) == p.charAt(k)) k++;  @@4
        fail[i] = k;  @@5
    }
    return fail;
}

static List<Integer> kmpSearch(String text, String pattern) {
    int n = text.length(), m = pattern.length();
    int[] fail = failureTable(pattern);
    List<Integer> matches = new ArrayList<>();
    int j = 0;  @@6
    for (int i = 0; i < n; i++) {  @@7
        while (j > 0 && text.charAt(i) != pattern.charAt(j)) {  @@8
            j = fail[j - 1];  @@9
        }
        if (text.charAt(i) == pattern.charAt(j)) j++;  @@10
        if (j == m) {  @@11
            matches.add(i - m + 1);  @@12
            j = fail[j - 1];  @@13
        }
    }
    return matches;  @@14
}`,
  cpp: `
vector<int> failureTable(const string& p) {
    int m = p.size();
    vector<int> fail(m, 0);  @@0
    int k = 0;  @@0
    for (int i = 1; i < m; i++) {  @@1
        while (k > 0 && p[i] != p[k]) {  @@2
            k = fail[k - 1];  @@3
        }
        if (p[i] == p[k]) k++;  @@4
        fail[i] = k;  @@5
    }
    return fail;
}

vector<int> kmpSearch(const string& text, const string& pattern) {
    int n = text.size(), m = pattern.size();
    vector<int> fail = failureTable(pattern);
    vector<int> matches;
    int j = 0;  @@6
    for (int i = 0; i < n; i++) {  @@7
        while (j > 0 && text[i] != pattern[j]) {  @@8
            j = fail[j - 1];  @@9
        }
        if (text[i] == pattern[j]) j++;  @@10
        if (j == m) {  @@11
            matches.push_back(i - m + 1);  @@12
            j = fail[j - 1];  @@13
        }
    }
    return matches;  @@14
}`,
  c: `
void failure_table(const char *p, int m, int fail[]) {
    fail[0] = 0;  @@0
    int k = 0;  @@0
    for (int i = 1; i < m; i++) {  @@1
        while (k > 0 && p[i] != p[k]) {  @@2
            k = fail[k - 1];  @@3
        }
        if (p[i] == p[k]) k++;  @@4
        fail[i] = k;  @@5
    }
}

/* Writes the start of every match into matches[] and returns how many there are. */
int kmp_search(const char *text, const char *pattern, int matches[]) {
    int n = strlen(text), m = strlen(pattern);
    int *fail = malloc(m * sizeof(int));
    failure_table(pattern, m, fail);
    int count = 0;
    int j = 0;  @@6
    for (int i = 0; i < n; i++) {  @@7
        while (j > 0 && text[i] != pattern[j]) {  @@8
            j = fail[j - 1];  @@9
        }
        if (text[i] == pattern[j]) j++;  @@10
        if (j == m) {  @@11
            matches[count++] = i - m + 1;  @@12
            j = fail[j - 1];  @@13
        }
    }
    free(fail);
    return count;  @@14
}`,
};
