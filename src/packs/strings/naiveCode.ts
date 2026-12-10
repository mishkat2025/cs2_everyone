// Naive string search as a small program in Python, Java, C++ and C.
// A line that ends in "@@N" belongs to line N of naivePseudocode in naive.ts.

import type { Sources } from '../../dsa/code';

export const naiveSources: Sources = {
  python: `
def naive_search(text, pattern):
    n, m = len(text), len(pattern)
    matches = []
    for s in range(n - m + 1):  @@0
        j = 0  @@1
        while j < m and text[s + j] == pattern[j]:  @@2
            j += 1  @@3
        if j == m:  @@4
            matches.append(s)  @@5
    return matches  @@6`,
  java: `
static List<Integer> naiveSearch(String text, String pattern) {
    int n = text.length(), m = pattern.length();
    List<Integer> matches = new ArrayList<>();
    for (int s = 0; s <= n - m; s++) {  @@0
        int j = 0;  @@1
        while (j < m && text.charAt(s + j) == pattern.charAt(j)) {  @@2
            j++;  @@3
        }
        if (j == m) {  @@4
            matches.add(s);  @@5
        }
    }
    return matches;  @@6
}`,
  cpp: `
vector<int> naiveSearch(const string& text, const string& pattern) {
    int n = text.size(), m = pattern.size();
    vector<int> matches;
    for (int s = 0; s <= n - m; s++) {  @@0
        int j = 0;  @@1
        while (j < m && text[s + j] == pattern[j]) {  @@2
            j++;  @@3
        }
        if (j == m) {  @@4
            matches.push_back(s);  @@5
        }
    }
    return matches;  @@6
}`,
  c: `
/* Writes the start of every match into matches[] and returns how many there are. */
int naive_search(const char *text, const char *pattern, int matches[]) {
    int n = strlen(text), m = strlen(pattern);
    int count = 0;
    for (int s = 0; s <= n - m; s++) {  @@0
        int j = 0;  @@1
        while (j < m && text[s + j] == pattern[j]) {  @@2
            j++;  @@3
        }
        if (j == m) {  @@4
            matches[count++] = s;  @@5
        }
    }
    return count;  @@6
}`,
};
