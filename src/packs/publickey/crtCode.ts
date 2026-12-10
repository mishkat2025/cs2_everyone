// The Chinese remainder theorem as a small program in four languages. A line
// ending in "@@N" belongs to line N of the pseudocode (see src/dsa/code.ts).

import type { Sources } from '../../dsa/code';

export const crtPseudocode = [
  'crt(a[1..k], m[1..k]):          (the moduli are coprime)',
  '  M ← m1 × m2 × … × mk',
  '  x ← 0',
  '  for i = 1 to k:',
  '    Mi ← M / mi',
  '    yi ← Mi⁻¹ mod mi             (extended Euclid)',
  '    x ← x + ai × Mi × yi',
  '  return x mod M',
];

export const crtCode: Sources = {
  python: `
def crt(a, m):  @@0
    M = 1  @@1
    for mi in m:  @@1
        M *= mi  @@1
    x = 0  @@2
    for ai, mi in zip(a, m):  @@3
        Mi = M // mi  @@4
        yi = pow(Mi, -1, mi)  @@5
        x += ai * Mi * yi  @@6
    return x % M  @@7`,
  java: `
// Extended Euclidean algorithm: finds t with (b * t) mod n = 1.
static long modInverse(long b, long n) {
    long r1 = n, r2 = b % n, t1 = 0, t2 = 1;
    while (r2 > 0) {
        long q = r1 / r2, r = r1 - q * r2, t = t1 - q * t2;
        r1 = r2; r2 = r; t1 = t2; t2 = t;
    }
    return ((t1 % n) + n) % n;
}

static long crt(long[] a, long[] m) {  @@0
    long M = 1;  @@1
    for (long mi : m) M *= mi;  @@1
    long x = 0;  @@2
    for (int i = 0; i < m.length; i++) {  @@3
        long Mi = M / m[i];  @@4
        long yi = modInverse(Mi, m[i]);  @@5
        x += a[i] * Mi * yi;  @@6
    }
    return x % M;  @@7
}`,
  cpp: `
#include <vector>

// Extended Euclidean algorithm: finds t with (b * t) mod n = 1.
long long modInverse(long long b, long long n) {
    long long r1 = n, r2 = b % n, t1 = 0, t2 = 1;
    while (r2 > 0) {
        long long q = r1 / r2, r = r1 - q * r2, t = t1 - q * t2;
        r1 = r2; r2 = r; t1 = t2; t2 = t;
    }
    return ((t1 % n) + n) % n;
}

long long crt(const std::vector<long long>& a, const std::vector<long long>& m) {  @@0
    long long M = 1;  @@1
    for (long long mi : m) M *= mi;  @@1
    long long x = 0;  @@2
    for (size_t i = 0; i < m.size(); i++) {  @@3
        long long Mi = M / m[i];  @@4
        long long yi = modInverse(Mi, m[i]);  @@5
        x += a[i] * Mi * yi;  @@6
    }
    return x % M;  @@7
}`,
  c: `
// Extended Euclidean algorithm: finds t with (b * t) mod n = 1.
long long mod_inverse(long long b, long long n) {
    long long r1 = n, r2 = b % n, t1 = 0, t2 = 1;
    while (r2 > 0) {
        long long q = r1 / r2, r = r1 - q * r2, t = t1 - q * t2;
        r1 = r2; r2 = r; t1 = t2; t2 = t;
    }
    return ((t1 % n) + n) % n;
}

long long crt(const long long a[], const long long m[], int k) {  @@0
    long long M = 1;  @@1
    for (int i = 0; i < k; i++) M *= m[i];  @@1
    long long x = 0;  @@2
    for (int i = 0; i < k; i++) {  @@3
        long long Mi = M / m[i];  @@4
        long long yi = mod_inverse(Mi, m[i]);  @@5
        x += a[i] * Mi * yi;  @@6
    }
    return x % M;  @@7
}`,
};
