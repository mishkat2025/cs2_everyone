// Shamir secret sharing as a small program in four languages. A line ending
// in "@@N" belongs to line N of the pseudocode (see src/dsa/code.ts). The
// random coefficients come in as an argument, so a run can be repeated.

import type { Sources } from '../../dsa/code';

export const shamirPseudocode = [
  'split(secret, k, n, p):',
  '  a0 ← secret;  a1 … a(k−1) ← random numbers mod p',
  '  for x = 1 to n:',
  '    give out the share (x, f(x) mod p)',
  'combine(shares, p):',
  '  secret ← 0',
  '  for each share (xj, yj):',
  '    num ← product of (0 − xm) over the other shares',
  '    den ← product of (xj − xm) over the other shares',
  '    L ← num × den⁻¹ mod p',
  '    secret ← (secret + yj × L) mod p',
  '  return secret',
];

export const shamirCode: Sources = {
  python: `
def split(coefficients, n, p):  @@0
    # coefficients[0] is the secret, the rest are random.  @@1
    shares = []
    for x in range(1, n + 1):  @@2
        y = 0
        for c in reversed(coefficients):  # Horner's rule  @@3
            y = (y * x + c) % p  @@3
        shares.append((x, y))  @@3
    return shares

def combine(shares, p):  @@4
    secret = 0  @@5
    for xj, yj in shares:  @@6
        num, den = 1, 1
        for xm, _ in shares:
            if xm != xj:
                num = num * -xm % p  @@7
                den = den * (xj - xm) % p  @@8
        L = num * pow(den, -1, p) % p  @@9
        secret = (secret + yj * L) % p  @@10
    return secret  @@11`,
  java: `
static long modPow(long b, long e, long p) {
    long r = 1;
    for (b %= p; e > 0; e >>= 1, b = b * b % p) if ((e & 1) == 1) r = r * b % p;
    return r;
}

// coefficients[0] is the secret, the rest are random. Share x is (x, ys[x - 1]).
static long[] split(long[] coefficients, int n, long p) {  @@0
    long[] ys = new long[n];  @@1
    for (int x = 1; x <= n; x++) {  @@2
        long y = 0;
        for (int i = coefficients.length - 1; i >= 0; i--) y = (y * x + coefficients[i]) % p;  @@3
        ys[x - 1] = y;  @@3
    }
    return ys;
}

static long combine(long[] xs, long[] ys, long p) {  @@4
    long secret = 0;  @@5
    for (int j = 0; j < xs.length; j++) {  @@6
        long num = 1, den = 1;
        for (int m = 0; m < xs.length; m++) {
            if (m == j) continue;
            num = num * ((p - xs[m] % p) % p) % p;  @@7
            den = den * (((xs[j] - xs[m]) % p + p) % p) % p;  @@8
        }
        long L = num * modPow(den, p - 2, p) % p;  // p is prime  @@9
        secret = (secret + ys[j] * L) % p;  @@10
    }
    return secret;  @@11
}`,
  cpp: `
#include <vector>
using Vec = std::vector<long long>;

long long modPow(long long b, long long e, long long p) {
    long long r = 1;
    for (b %= p; e > 0; e >>= 1, b = b * b % p) if (e & 1) r = r * b % p;
    return r;
}

// coefficients[0] is the secret, the rest are random. Share x is (x, ys[x - 1]).
Vec split(const Vec& coefficients, int n, long long p) {  @@0
    Vec ys;  @@1
    for (int x = 1; x <= n; x++) {  @@2
        long long y = 0;
        for (int i = (int)coefficients.size() - 1; i >= 0; i--) y = (y * x + coefficients[i]) % p;  @@3
        ys.push_back(y);  @@3
    }
    return ys;
}

long long combine(const Vec& xs, const Vec& ys, long long p) {  @@4
    long long secret = 0;  @@5
    for (size_t j = 0; j < xs.size(); j++) {  @@6
        long long num = 1, den = 1;
        for (size_t m = 0; m < xs.size(); m++) {
            if (m == j) continue;
            num = num * ((p - xs[m] % p) % p) % p;  @@7
            den = den * (((xs[j] - xs[m]) % p + p) % p) % p;  @@8
        }
        long long L = num * modPow(den, p - 2, p) % p;  // p is prime  @@9
        secret = (secret + ys[j] * L) % p;  @@10
    }
    return secret;  @@11
}`,
  c: `
long long mod_pow(long long b, long long e, long long p) {
    long long r = 1;
    for (b %= p; e > 0; e >>= 1, b = b * b % p) if (e & 1) r = r * b % p;
    return r;
}

// coefficients[0] is the secret, the rest are random. Share x is (x, ys[x - 1]).
void split(const long long coefficients[], int k, int n, long long p, long long ys[]) {  @@0
    // ys must have room for n values.  @@1
    for (int x = 1; x <= n; x++) {  @@2
        long long y = 0;
        for (int i = k - 1; i >= 0; i--) y = (y * x + coefficients[i]) % p;  @@3
        ys[x - 1] = y;  @@3
    }
}

long long combine(const long long xs[], const long long ys[], int count, long long p) {  @@4
    long long secret = 0;  @@5
    for (int j = 0; j < count; j++) {  @@6
        long long num = 1, den = 1;
        for (int m = 0; m < count; m++) {
            if (m == j) continue;
            num = num * ((p - xs[m] % p) % p) % p;  @@7
            den = den * (((xs[j] - xs[m]) % p + p) % p) % p;  @@8
        }
        long long L = num * mod_pow(den, p - 2, p) % p;  // p is prime  @@9
        secret = (secret + ys[j] * L) % p;  @@10
    }
    return secret;  @@11
}`,
};
