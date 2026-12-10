// The strength estimate of the "Password strength" page as a small program in
// Python, Java, C++ and C. A line ending in "@@N" belongs to line N of
// PSEUDOCODE in strength.ts.
//
// Finding the patterns is a pile of list lookups, so the samples take the
// patterns already found, as (start, end, guesses), and show the counting.

import type { Sources } from '../../dsa/code';

export const strengthCode: Sources = {
  python: `
import math

SIZES = [26, 26, 10, 33, 100]  # lowercase, capitals, digits, symbols, other

def char_set(ch):
    if "a" <= ch <= "z": return 0
    if "A" <= ch <= "Z": return 1
    if "0" <= ch <= "9": return 2
    if " " <= ch <= "~": return 3
    return 4

# patterns: (start, end, guesses) for each pattern found in password
def estimate(password, patterns, per_second):
    n = len(password)  @@1
    used = {char_set(ch) for ch in password}  @@2
    A = sum(SIZES[s] for s in used)  @@2
    naive = n * math.log2(A)  @@3
    best = [0.0] * (n + 1)  @@5
    for i in range(1, n + 1):  @@6
        best[i] = best[i - 1] + math.log2(A)  @@7
        for s, end, guesses in patterns:  @@8
            if end == i:  @@8
                best[i] = min(best[i], best[s] + math.log2(guesses))  @@8
    bits = best[n]  @@9
    seconds = 2 ** bits / per_second  @@10
    return naive, bits, seconds`,
  java: `
static final int[] SIZES = {26, 26, 10, 33, 100}; // lowercase, capitals, digits, symbols, other

static int charSet(char ch) {
    if (ch >= 'a' && ch <= 'z') return 0;
    if (ch >= 'A' && ch <= 'Z') return 1;
    if (ch >= '0' && ch <= '9') return 2;
    if (ch >= ' ' && ch <= '~') return 3;
    return 4;
}

static double log2(double x) { return Math.log(x) / Math.log(2); }

// patterns[k] = {start, end, guesses}. Returns {naive bits, bits, seconds}.
static double[] estimate(String password, long[][] patterns, double perSecond) {
    int n = password.length();  @@1
    boolean[] used = new boolean[5];  @@2
    for (char ch : password.toCharArray()) used[charSet(ch)] = true;  @@2
    int A = 0;  @@2
    for (int s = 0; s < 5; s++) if (used[s]) A += SIZES[s];  @@2
    double naive = n * log2(A);  @@3
    double[] best = new double[n + 1];  @@5
    for (int i = 1; i <= n; i++) {  @@6
        best[i] = best[i - 1] + log2(A);  @@7
        for (long[] p : patterns)  @@8
            if (p[1] == i) best[i] = Math.min(best[i], best[(int) p[0]] + log2(p[2]));  @@8
    }
    double bits = best[n];  @@9
    double seconds = Math.pow(2, bits) / perSecond;  @@10
    return new double[] {naive, bits, seconds};
}`,
  cpp: `
const int SIZES[] = {26, 26, 10, 33, 100}; // lowercase, capitals, digits, symbols, other

int charSet(char ch) {
    if (ch >= 'a' && ch <= 'z') return 0;
    if (ch >= 'A' && ch <= 'Z') return 1;
    if (ch >= '0' && ch <= '9') return 2;
    if (ch >= ' ' && ch <= '~') return 3;
    return 4;
}

struct Pattern { int start, end; double guesses; };
struct Estimate { double naive, bits, seconds; };

Estimate estimate(const string& password, const vector<Pattern>& patterns, double perSecond) {
    int n = password.size();  @@1
    set<int> used;  @@2
    for (char ch : password) used.insert(charSet(ch));  @@2
    int A = 0;  @@2
    for (int s : used) A += SIZES[s];  @@2
    double naive = n * log2(A);  @@3
    vector<double> best(n + 1, 0.0);  @@5
    for (int i = 1; i <= n; i++) {  @@6
        best[i] = best[i - 1] + log2(A);  @@7
        for (const Pattern& p : patterns)  @@8
            if (p.end == i) best[i] = min(best[i], best[p.start] + log2(p.guesses));  @@8
    }
    double bits = best[n];  @@9
    double seconds = pow(2, bits) / perSecond;  @@10
    return {naive, bits, seconds};
}`,
  c: `
static const int SIZES[] = {26, 26, 10, 33, 100}; /* lowercase, capitals, digits, symbols, other */

int char_set(char ch) {
    if (ch >= 'a' && ch <= 'z') return 0;
    if (ch >= 'A' && ch <= 'Z') return 1;
    if (ch >= '0' && ch <= '9') return 2;
    if (ch >= ' ' && ch <= '~') return 3;
    return 4;
}

typedef struct { int start, end; double guesses; } Pattern;

/* Writes the naive bits, the estimate in bits and the seconds to try them all. */
void estimate(const char *password, const Pattern *patterns, int count, double per_second,
              double *naive, double *bits, double *seconds) {
    int n = (int)strlen(password);  @@1
    int used[5] = {0}, A = 0;  @@2
    for (int i = 0; i < n; i++) used[char_set(password[i])] = 1;  @@2
    for (int s = 0; s < 5; s++) if (used[s]) A += SIZES[s];  @@2
    *naive = n * log2(A);  @@3
    double best[64] = {0.0};  /* passwords up to 63 characters */  @@5
    for (int i = 1; i <= n; i++) {  @@6
        best[i] = best[i - 1] + log2(A);  @@7
        for (int k = 0; k < count; k++)  @@8
            if (patterns[k].end == i && best[patterns[k].start] + log2(patterns[k].guesses) < best[i])  @@8
                best[i] = best[patterns[k].start] + log2(patterns[k].guesses);  @@8
    }
    *bits = best[n];  @@9
    *seconds = pow(2, *bits) / per_second;  @@10
}`,
};
