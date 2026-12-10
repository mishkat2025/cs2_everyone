// Fibonacci three ways as small programs in Python, Java, C++ and C. A line
// ending in "@@N" belongs to line N of that way's pseudocode in fibonacci.ts.

import type { Sources } from '../../dsa/code';
import type { FibMethod } from './fibonacci';

export const fibSources: Record<FibMethod, Sources> = {
  recursion: {
    python: `
def fib(n):  @@0
    if n < 2:  @@1
        return n  @@1
    return fib(n - 1) + fib(n - 2)  @@2`,
    java: `
static long fib(int n) {  @@0
    if (n < 2) return n;  @@1
    return fib(n - 1) + fib(n - 2);  @@2
}`,
    cpp: `
long long fib(int n) {  @@0
    if (n < 2) return n;  @@1
    return fib(n - 1) + fib(n - 2);  @@2
}`,
    c: `
long long fib(int n) {  @@0
    if (n < 2) return n;  @@1
    return fib(n - 1) + fib(n - 2);  @@2
}`,
  },

  memo: {
    python: `
def fib(n, memo):  @@0
    if n in memo:  @@1
        return memo[n]  @@1
    if n < 2:  @@2
        result = n  @@2
    else:  @@3
        result = fib(n - 1, memo) + fib(n - 2, memo)  @@3
    memo[n] = result  @@4
    return result  @@5

# Call it with an empty memo: fib(30, {})`,
    java: `
// memo starts filled with -1, which means "not worked out yet".
static long fib(int n, long[] memo) {  @@0
    if (memo[n] != -1) return memo[n];  @@1
    long result;
    if (n < 2) result = n;  @@2
    else result = fib(n - 1, memo) + fib(n - 2, memo);  @@3
    memo[n] = result;  @@4
    return result;  @@5
}`,
    cpp: `
// memo starts filled with -1, which means "not worked out yet".
long long fib(int n, vector<long long>& memo) {  @@0
    if (memo[n] != -1) return memo[n];  @@1
    long long result;
    if (n < 2) result = n;  @@2
    else result = fib(n - 1, memo) + fib(n - 2, memo);  @@3
    memo[n] = result;  @@4
    return result;  @@5
}`,
    c: `
/* memo starts filled with -1, which means "not worked out yet". */
long long fib(int n, long long memo[]) {  @@0
    if (memo[n] != -1) return memo[n];  @@1
    long long result;
    if (n < 2) result = n;  @@2
    else result = fib(n - 1, memo) + fib(n - 2, memo);  @@3
    memo[n] = result;  @@4
    return result;  @@5
}`,
  },

  table: {
    python: `
def fib(n):
    table = [0] * (n + 1)  @@0
    if n >= 1:  @@0
        table[1] = 1  @@0
    for i in range(2, n + 1):  @@1
        table[i] = table[i - 1] + table[i - 2]  @@2
    return table[n]  @@3`,
    java: `
static long fib(int n) {
    long[] table = new long[n + 1];  @@0
    if (n >= 1) table[1] = 1;  @@0
    for (int i = 2; i <= n; i++) {  @@1
        table[i] = table[i - 1] + table[i - 2];  @@2
    }
    return table[n];  @@3
}`,
    cpp: `
long long fib(int n) {
    vector<long long> table(n + 1, 0);  @@0
    if (n >= 1) table[1] = 1;  @@0
    for (int i = 2; i <= n; i++) {  @@1
        table[i] = table[i - 1] + table[i - 2];  @@2
    }
    return table[n];  @@3
}`,
    c: `
/* fib(92) is the largest that fits in 64 bits, so n is at most 92. */
long long fib(int n) {
    long long table[93] = {0};  @@0
    if (n >= 1) table[1] = 1;  @@0
    for (int i = 2; i <= n; i++) {  @@1
        table[i] = table[i - 1] + table[i - 2];  @@2
    }
    return table[n];  @@3
}`,
  },
};
