// Euclid's algorithm and the extended version, in pseudocode and four
// languages. A line ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../dsa/code';
import type { EuclidMode } from './euclid';

export const euclidPseudocode: Record<EuclidMode, string[]> = {
  gcd: [
    'gcd(a, b):',
    '  while b ≠ 0:',
    '    q ← a div b ; r ← a mod b     (q squares of side b fit)',
    '    (a, b) ← (b, r)',
    '  return a',
  ],
  extended: [
    'extendedGcd(a, b):',
    '  (r0, r1) ← (a, b) ; (s0, s1) ← (1, 0) ; (t0, t1) ← (0, 1)',
    '  while r1 ≠ 0:',
    '    q ← r0 div r1',
    '    (r0, r1) ← (r1, r0 − q × r1)',
    '    (s0, s1) ← (s1, s0 − q × s1)',
    '    (t0, t1) ← (t1, t0 − q × t1)',
    '  return (r0, s0, t0)        gcd = a × s0 + b × t0',
  ],
};

export const euclidSources: Record<EuclidMode, Sources> = {
  gcd: {
    python: `
def gcd(a, b):  @@0
    while b != 0:  @@1
        r = a % b  @@2
        a, b = b, r  @@3
    return a  @@4`,
    java: `
static long gcd(long a, long b) {  @@0
    while (b != 0) {  @@1
        long r = a % b;  @@2
        a = b;  @@3
        b = r;  @@3
    }
    return a;  @@4
}`,
    cpp: `
long long gcd(long long a, long long b) {  @@0
    while (b != 0) {  @@1
        long long r = a % b;  @@2
        a = b;  @@3
        b = r;  @@3
    }
    return a;  @@4
}`,
    c: `
long long gcd(long long a, long long b) {  @@0
    while (b != 0) {  @@1
        long long r = a % b;  @@2
        a = b;  @@3
        b = r;  @@3
    }
    return a;  @@4
}`,
  },
  extended: {
    python: `
def extended_gcd(a, b):  @@0
    r0, r1 = a, b  @@1
    s0, s1 = 1, 0  @@1
    t0, t1 = 0, 1  @@1
    while r1 != 0:  @@2
        q = r0 // r1  @@3
        r0, r1 = r1, r0 - q * r1  @@4
        s0, s1 = s1, s0 - q * s1  @@5
        t0, t1 = t1, t0 - q * t1  @@6
    return r0, s0, t0  @@7`,
    java: `
// Returns {gcd, x, y} with a * x + b * y = gcd.
static long[] extendedGcd(long a, long b) {  @@0
    long r0 = a, r1 = b, s0 = 1, s1 = 0, t0 = 0, t1 = 1;  @@1
    while (r1 != 0) {  @@2
        long q = r0 / r1;  @@3
        long r = r0 - q * r1; r0 = r1; r1 = r;  @@4
        long s = s0 - q * s1; s0 = s1; s1 = s;  @@5
        long t = t0 - q * t1; t0 = t1; t1 = t;  @@6
    }
    return new long[] {r0, s0, t0};  @@7
}`,
    cpp: `
// Returns gcd and sets x, y so that a * x + b * y = gcd.
long long extendedGcd(long long a, long long b, long long& x, long long& y) {  @@0
    long long r0 = a, r1 = b, s0 = 1, s1 = 0, t0 = 0, t1 = 1;  @@1
    while (r1 != 0) {  @@2
        long long q = r0 / r1;  @@3
        long long r = r0 - q * r1; r0 = r1; r1 = r;  @@4
        long long s = s0 - q * s1; s0 = s1; s1 = s;  @@5
        long long t = t0 - q * t1; t0 = t1; t1 = t;  @@6
    }
    x = s0;  @@7
    y = t0;  @@7
    return r0;  @@7
}`,
    c: `
// Returns gcd and sets *x, *y so that a * x + b * y = gcd.
long long extended_gcd(long long a, long long b, long long *x, long long *y) {  @@0
    long long r0 = a, r1 = b, s0 = 1, s1 = 0, t0 = 0, t1 = 1;  @@1
    while (r1 != 0) {  @@2
        long long q = r0 / r1;  @@3
        long long r = r0 - q * r1; r0 = r1; r1 = r;  @@4
        long long s = s0 - q * s1; s0 = s1; s1 = s;  @@5
        long long t = t0 - q * t1; t0 = t1; t1 = t;  @@6
    }
    *x = s0;  @@7
    *y = t0;  @@7
    return r0;  @@7
}`,
  },
};
