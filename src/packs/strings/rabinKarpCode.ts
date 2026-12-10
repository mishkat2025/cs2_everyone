// Rabin-Karp as a small program in Python, Java, C++ and C.
// A line that ends in "@@N" belongs to line N of rkPseudocode in rabinKarp.ts.
// Digits count as themselves and letters a to z as 1 to 26, as on the page.

import type { Sources } from '../../dsa/code';

export const rabinKarpSources: Sources = {
  python: `
def value(ch):
    return int(ch) if ch.isdigit() else ord(ch) - ord("a") + 1

def rabin_karp(text, pattern, b, q):
    n, m = len(text), len(pattern)
    h = 1  @@0
    for k in range(m - 1):  @@0
        h = h * b % q  @@0
    p = t = 0  @@1
    for k in range(m):  @@1
        p = (p * b + value(pattern[k])) % q  @@1
        t = (t * b + value(text[k])) % q  @@1
    matches = []
    for s in range(n - m + 1):  @@2
        if p == t:  @@3
            if text[s:s + m] == pattern:  @@4
                matches.append(s)  @@5
        if s < n - m:  @@7
            # Python's % never gives a negative answer.
            t = (b * (t - value(text[s]) * h) + value(text[s + m])) % q  @@8
    return matches  @@9`,
  java: `
static int value(char ch) {
    return Character.isDigit(ch) ? ch - '0' : ch - 'a' + 1;
}

static List<Integer> rabinKarp(String text, String pattern, int b, int q) {
    int n = text.length(), m = pattern.length();
    int h = 1;  @@0
    for (int k = 0; k < m - 1; k++) h = h * b % q;  @@0
    int p = 0, t = 0;  @@1
    for (int k = 0; k < m; k++) {  @@1
        p = (p * b + value(pattern.charAt(k))) % q;  @@1
        t = (t * b + value(text.charAt(k))) % q;  @@1
    }
    List<Integer> matches = new ArrayList<>();
    for (int s = 0; s <= n - m; s++) {  @@2
        if (p == t) {  @@3
            if (text.startsWith(pattern, s)) {  @@4
                matches.add(s);  @@5
            }
        }
        if (s < n - m) {  @@7
            t = (b * (t - value(text.charAt(s)) * h) + value(text.charAt(s + m))) % q;  @@8
            if (t < 0) t += q;   // % can give a negative answer in Java  @@8
        }
    }
    return matches;  @@9
}`,
  cpp: `
int value(char ch) {
    return isdigit((unsigned char)ch) ? ch - '0' : ch - 'a' + 1;
}

vector<int> rabinKarp(const string& text, const string& pattern, int b, int q) {
    int n = text.size(), m = pattern.size();
    int h = 1;  @@0
    for (int k = 0; k < m - 1; k++) h = h * b % q;  @@0
    int p = 0, t = 0;  @@1
    for (int k = 0; k < m; k++) {  @@1
        p = (p * b + value(pattern[k])) % q;  @@1
        t = (t * b + value(text[k])) % q;  @@1
    }
    vector<int> matches;
    for (int s = 0; s <= n - m; s++) {  @@2
        if (p == t) {  @@3
            if (text.compare(s, m, pattern) == 0) {  @@4
                matches.push_back(s);  @@5
            }
        }
        if (s < n - m) {  @@7
            t = (b * (t - value(text[s]) * h) + value(text[s + m])) % q;  @@8
            if (t < 0) t += q;   // % can give a negative answer in C++  @@8
        }
    }
    return matches;  @@9
}`,
  c: `
int value(char ch) {
    return isdigit((unsigned char)ch) ? ch - '0' : ch - 'a' + 1;
}

/* Writes the start of every match into matches[] and returns how many there are. */
int rabin_karp(const char *text, const char *pattern, int b, int q, int matches[]) {
    int n = strlen(text), m = strlen(pattern);
    int h = 1;  @@0
    for (int k = 0; k < m - 1; k++) h = h * b % q;  @@0
    int p = 0, t = 0;  @@1
    for (int k = 0; k < m; k++) {  @@1
        p = (p * b + value(pattern[k])) % q;  @@1
        t = (t * b + value(text[k])) % q;  @@1
    }
    int count = 0;
    for (int s = 0; s <= n - m; s++) {  @@2
        if (p == t) {  @@3
            if (strncmp(text + s, pattern, m) == 0) {  @@4
                matches[count++] = s;  @@5
            }
        }
        if (s < n - m) {  @@7
            t = (b * (t - value(text[s]) * h) + value(text[s + m])) % q;  @@8
            if (t < 0) t += q;   /* % can give a negative answer in C */  @@8
        }
    }
    return count;  @@9
}`,
};
