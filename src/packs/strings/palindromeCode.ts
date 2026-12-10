// Longest palindrome by expanding around every centre, in Python, Java, C++ and C.
// A line that ends in "@@N" belongs to line N of palindromePseudocode in palindrome.ts.

import type { Sources } from '../../dsa/code';

export const palindromeSources: Sources = {
  python: `
def longest_palindrome(s):
    n = len(s)
    best_start, best_len = 0, 1  @@0
    for c in range(2 * n - 1):  @@1
        lo = c // 2  @@2
        hi = lo + c % 2  @@2
        while lo >= 0 and hi < n and s[lo] == s[hi]:  @@3
            lo -= 1  @@4
            hi += 1  @@4
        if hi - lo - 1 > best_len:  @@5
            best_start, best_len = lo + 1, hi - lo - 1  @@6
    return s[best_start:best_start + best_len]  @@7`,
  java: `
static String longestPalindrome(String s) {
    int n = s.length();
    int bestStart = 0, bestLen = 1;  @@0
    for (int c = 0; c <= 2 * n - 2; c++) {  @@1
        int lo = c / 2;  @@2
        int hi = lo + c % 2;  @@2
        while (lo >= 0 && hi < n && s.charAt(lo) == s.charAt(hi)) {  @@3
            lo--;  @@4
            hi++;  @@4
        }
        if (hi - lo - 1 > bestLen) {  @@5
            bestStart = lo + 1;  @@6
            bestLen = hi - lo - 1;  @@6
        }
    }
    return s.substring(bestStart, bestStart + bestLen);  @@7
}`,
  cpp: `
string longestPalindrome(const string& s) {
    int n = s.size();
    int bestStart = 0, bestLen = 1;  @@0
    for (int c = 0; c <= 2 * n - 2; c++) {  @@1
        int lo = c / 2;  @@2
        int hi = lo + c % 2;  @@2
        while (lo >= 0 && hi < n && s[lo] == s[hi]) {  @@3
            lo--;  @@4
            hi++;  @@4
        }
        if (hi - lo - 1 > bestLen) {  @@5
            bestStart = lo + 1;  @@6
            bestLen = hi - lo - 1;  @@6
        }
    }
    return s.substr(bestStart, bestLen);  @@7
}`,
  c: `
/* Copies the longest palindrome in s into out, which needs room for strlen(s) + 1 chars. */
void longest_palindrome(const char *s, char *out) {
    int n = strlen(s);
    int best_start = 0, best_len = 1;  @@0
    for (int c = 0; c <= 2 * n - 2; c++) {  @@1
        int lo = c / 2;  @@2
        int hi = lo + c % 2;  @@2
        while (lo >= 0 && hi < n && s[lo] == s[hi]) {  @@3
            lo--;  @@4
            hi++;  @@4
        }
        if (hi - lo - 1 > best_len) {  @@5
            best_start = lo + 1;  @@6
            best_len = hi - lo - 1;  @@6
        }
    }
    memcpy(out, s + best_start, best_len);  @@7
    out[best_len] = '\\0';  @@7
}`,
};
