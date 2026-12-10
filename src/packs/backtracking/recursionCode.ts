// Factorial and the sum of a list, by recursion, in Python, Java, C++ and C.
// A line ending in "@@N" belongs to line N of recursionPseudocode in recursion.ts.

import type { Sources } from '../../dsa/code';
import type { RecursionMode } from './recursion';

export const recursionSources: Record<RecursionMode, Sources> = {
  factorial: {
    python: `
def factorial(n):  @@0
    if n <= 1:  @@1
        return 1  @@1
    return n * factorial(n - 1)  @@2

# factorial(5) is 120`,
    java: `
static long factorial(int n) {  @@0
    if (n <= 1) return 1;  @@1
    return n * factorial(n - 1);  @@2
}

// factorial(5) is 120`,
    cpp: `
long long factorial(int n) {  @@0
    if (n <= 1) return 1;  @@1
    return n * factorial(n - 1);  @@2
}

// factorial(5) is 120`,
    c: `
long long factorial(int n) {  @@0
    if (n <= 1) return 1;  @@1
    return n * factorial(n - 1);  @@2
}

// factorial(5) is 120`,
  },

  sum: {
    python: `
def sum_from(a, i):  @@0
    if i == len(a):  @@1
        return 0  @@1
    return a[i] + sum_from(a, i + 1)  @@2

# sum_from([3, 1, 4, 1, 5], 0) is 14`,
    java: `
static int sumFrom(int[] a, int i) {  @@0
    if (i == a.length) return 0;  @@1
    return a[i] + sumFrom(a, i + 1);  @@2
}

// sumFrom(new int[] {3, 1, 4, 1, 5}, 0) is 14`,
    cpp: `
int sumFrom(const vector<int>& a, size_t i) {  @@0
    if (i == a.size()) return 0;  @@1
    return a[i] + sumFrom(a, i + 1);  @@2
}

// sumFrom({3, 1, 4, 1, 5}, 0) is 14`,
    c: `
// C arrays do not know their length, so n is passed along.
int sum_from(const int a[], int n, int i) {  @@0
    if (i == n) return 0;  @@1
    return a[i] + sum_from(a, n, i + 1);  @@2
}

// int a[] = {3, 1, 4, 1, 5}; sum_from(a, 5, 0) is 14`,
  },
};
