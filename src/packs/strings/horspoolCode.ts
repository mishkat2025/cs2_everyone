// Boyer-Moore-Horspool as a small program in Python, Java, C++ and C.
// A line that ends in "@@N" belongs to line N of horspoolPseudocode in horspool.ts.

import type { Sources } from '../../dsa/code';

export const horspoolSources: Sources = {
  python: `
def horspool(text, pattern):
    n, m = len(text), len(pattern)
    shift = {}  # a letter that is not listed shifts by m  @@0
    for k in range(m - 1):  @@1
        shift[pattern[k]] = m - 1 - k  @@2
    matches = []
    s = 0  @@3
    while s <= n - m:  @@4
        j = m - 1  @@5
        while j >= 0 and text[s + j] == pattern[j]:  @@6
            j -= 1  @@7
        if j < 0:  @@8
            matches.append(s)  @@8
        s += shift.get(text[s + m - 1], m)  @@9
    return matches  @@10`,
  java: `
static List<Integer> horspool(String text, String pattern) {
    int n = text.length(), m = pattern.length();
    int[] shift = new int[128];  @@0
    Arrays.fill(shift, m);  @@0
    for (int k = 0; k < m - 1; k++) {  @@1
        shift[pattern.charAt(k)] = m - 1 - k;  @@2
    }
    List<Integer> matches = new ArrayList<>();
    int s = 0;  @@3
    while (s <= n - m) {  @@4
        int j = m - 1;  @@5
        while (j >= 0 && text.charAt(s + j) == pattern.charAt(j)) {  @@6
            j--;  @@7
        }
        if (j < 0) matches.add(s);  @@8
        s += shift[text.charAt(s + m - 1)];  @@9
    }
    return matches;  @@10
}`,
  cpp: `
vector<int> horspool(const string& text, const string& pattern) {
    int n = text.size(), m = pattern.size();
    vector<int> shift(128, m);  @@0
    for (int k = 0; k < m - 1; k++) {  @@1
        shift[(unsigned char)pattern[k]] = m - 1 - k;  @@2
    }
    vector<int> matches;
    int s = 0;  @@3
    while (s <= n - m) {  @@4
        int j = m - 1;  @@5
        while (j >= 0 && text[s + j] == pattern[j]) {  @@6
            j--;  @@7
        }
        if (j < 0) matches.push_back(s);  @@8
        s += shift[(unsigned char)text[s + m - 1]];  @@9
    }
    return matches;  @@10
}`,
  c: `
/* Writes the start of every match into matches[] and returns how many there are. */
int horspool(const char *text, const char *pattern, int matches[]) {
    int n = strlen(text), m = strlen(pattern);
    int shift[128];  @@0
    for (int c = 0; c < 128; c++) shift[c] = m;  @@0
    for (int k = 0; k < m - 1; k++) {  @@1
        shift[(unsigned char)pattern[k]] = m - 1 - k;  @@2
    }
    int count = 0;
    int s = 0;  @@3
    while (s <= n - m) {  @@4
        int j = m - 1;  @@5
        while (j >= 0 && text[s + j] == pattern[j]) {  @@6
            j--;  @@7
        }
        if (j < 0) matches[count++] = s;  @@8
        s += shift[(unsigned char)text[s + m - 1]];  @@9
    }
    return count;  @@10
}`,
};
