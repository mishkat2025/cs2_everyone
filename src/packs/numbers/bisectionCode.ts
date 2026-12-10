// Square roots by bisection in pseudocode and four languages: the integer
// square root on whole numbers, then decimals by halving between it and the
// next whole number. A line ending in "@@N" belongs to line N of the
// pseudocode. The decimal part uses doubles, which keep about 16 significant
// digits: plenty for six decimal places of numbers up to a billion.

import type { Sources } from '../../dsa/code';

export const bisectionPseudocode = [
  'isqrt(n):',
  '  low ← 0 ; high ← n + 1          (low² ≤ n < high²)',
  '  while high − low > 1:',
  '    mid ← (low + high) div 2',
  '    if mid × mid ≤ n: low ← mid',
  '    else: high ← mid',
  '  return low',
  'sqrt(n, places):',
  '  low ← isqrt(n) ; high ← low + 1',
  '  if low × low = n: return low     (a perfect square)',
  '  while low and high differ in their first places decimals:',
  '    mid ← (low + high) / 2',
  '    if mid × mid ≤ n: low ← mid',
  '    else: high ← mid',
  '  return low                       (its first places decimals are right)',
];

export const bisectionSources: Sources = {
  python: `
import math

def isqrt(n):  @@0
    low, high = 0, n + 1  @@1
    while high - low > 1:  @@2
        mid = (low + high) // 2  @@3
        if mid * mid <= n:  @@4
            low = mid  @@4
        else:
            high = mid  @@5
    return low  @@6

def sqrt(n, places):  @@7
    low = isqrt(n)  @@8
    high = low + 1  @@8
    if low * low == n:  @@9
        return low  @@9
    scale = 10 ** places
    while math.floor(low * scale) != math.floor(high * scale):  @@10
        mid = (low + high) / 2  @@11
        if mid * mid <= n:  @@12
            low = mid  @@12
        else:
            high = mid  @@13
    return low  @@14`,
  java: `
static long isqrt(long n) {  @@0
    long low = 0, high = n + 1;  @@1
    while (high - low > 1) {  @@2
        long mid = (low + high) / 2;  @@3
        if (mid * mid <= n) low = mid;  @@4
        else high = mid;  @@5
    }
    return low;  @@6
}

static double sqrt(long n, int places) {  @@7
    double low = isqrt(n), high = low + 1;  @@8
    if (low * low == n) return low;  @@9
    double scale = Math.pow(10, places);
    while (Math.floor(low * scale) != Math.floor(high * scale)) {  @@10
        double mid = (low + high) / 2;  @@11
        if (mid * mid <= n) low = mid;  @@12
        else high = mid;  @@13
    }
    return low;  @@14
}`,
  cpp: `
long long isqrt(long long n) {  @@0
    long long low = 0, high = n + 1;  @@1
    while (high - low > 1) {  @@2
        long long mid = (low + high) / 2;  @@3
        if (mid * mid <= n) low = mid;  @@4
        else high = mid;  @@5
    }
    return low;  @@6
}

double squareRoot(long long n, int places) {  @@7
    double low = (double)isqrt(n), high = low + 1;  @@8
    if (low * low == (double)n) return low;  @@9
    double scale = pow(10, places);
    while (floor(low * scale) != floor(high * scale)) {  @@10
        double mid = (low + high) / 2;  @@11
        if (mid * mid <= (double)n) low = mid;  @@12
        else high = mid;  @@13
    }
    return low;  @@14
}`,
  c: `
long long isqrt(long long n) {  @@0
    long long low = 0, high = n + 1;  @@1
    while (high - low > 1) {  @@2
        long long mid = (low + high) / 2;  @@3
        if (mid * mid <= n) low = mid;  @@4
        else high = mid;  @@5
    }
    return low;  @@6
}

double square_root(long long n, int places) {  @@7
    double low = (double)isqrt(n), high = low + 1;  @@8
    if (low * low == (double)n) return low;  @@9
    double scale = pow(10, places);
    while (floor(low * scale) != floor(high * scale)) {  @@10
        double mid = (low + high) / 2;  @@11
        if (mid * mid <= (double)n) low = mid;  @@12
        else high = mid;  @@13
    }
    return low;  @@14
}`,
};
