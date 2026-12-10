// The Miller-Rabin test as a small program in four languages. A line ending
// in "@@N" belongs to line N of the pseudocode (see src/dsa/code.ts).

import type { Sources } from '../../dsa/code';

export const millerRabinPseudocode = [
  'millerRabin(n, witnesses):',
  '  write n − 1 = 2^s × d with d odd',
  '  for each witness a:',
  '    x ← a^d mod n',
  '    if x = 1 or x = n − 1: try the next witness',
  '    repeat s − 1 times:',
  '      x ← x² mod n',
  '      if x = n − 1: try the next witness',
  '      if x = 1: return composite',
  '    return composite            (a is a witness)',
  '  return probably prime',
];

export const millerRabinCode: Sources = {
  python: `
def miller_rabin(n, witnesses):  @@0
    d, s = n - 1, 0  @@1
    while d % 2 == 0:  @@1
        d, s = d // 2, s + 1  @@1
    for a in witnesses:  @@2
        x = pow(a, d, n)  @@3
        if x == 1 or x == n - 1:  @@4
            continue  @@4
        for _ in range(s - 1):  @@5
            x = x * x % n  @@6
            if x == n - 1:  @@7
                break  @@7
            if x == 1:  @@8
                return False  @@8
        else:
            return False  @@9
    return True  @@10`,
  java: `
static long modPow(long base, long exponent, long n) {
    long result = 1;
    for (base %= n; exponent > 0; exponent >>= 1) {
        if ((exponent & 1) == 1) result = result * base % n;
        base = base * base % n;
    }
    return result;
}

// True means "probably prime". Needs n * n to fit in a long.
static boolean millerRabin(long n, long[] witnesses) {  @@0
    long d = n - 1; int s = 0;  @@1
    while (d % 2 == 0) { d /= 2; s++; }  @@1
    next:
    for (long a : witnesses) {  @@2
        long x = modPow(a, d, n);  @@3
        if (x == 1 || x == n - 1) continue;  @@4
        for (int r = 1; r < s; r++) {  @@5
            x = x * x % n;  @@6
            if (x == n - 1) continue next;  @@7
            if (x == 1) return false;  @@8
        }
        return false;  @@9
    }
    return true;  @@10
}`,
  cpp: `
#include <vector>

long long modPow(long long base, long long exponent, long long n) {
    long long result = 1;
    for (base %= n; exponent > 0; exponent >>= 1) {
        if (exponent & 1) result = result * base % n;
        base = base * base % n;
    }
    return result;
}

// One witness: true when n passes for this a.
bool passes(long long n, long long a, long long d, int s) {
    long long x = modPow(a, d, n);  @@3
    if (x == 1 || x == n - 1) return true;  @@4
    for (int r = 1; r < s; r++) {  @@5
        x = x * x % n;  @@6
        if (x == n - 1) return true;  @@7
        if (x == 1) return false;  @@8
    }
    return false;  @@9
}

bool millerRabin(long long n, const std::vector<long long>& witnesses) {  @@0
    long long d = n - 1; int s = 0;  @@1
    while (d % 2 == 0) { d /= 2; s++; }  @@1
    for (long long a : witnesses)  @@2
        if (!passes(n, a, d, s)) return false;  @@9
    return true;  @@10
}`,
  c: `
#include <stdbool.h>

long long mod_pow(long long base, long long exponent, long long n) {
    long long result = 1;
    for (base %= n; exponent > 0; exponent >>= 1) {
        if (exponent & 1) result = result * base % n;
        base = base * base % n;
    }
    return result;
}

// One witness: true when n passes for this a.
bool passes(long long n, long long a, long long d, int s) {
    long long x = mod_pow(a, d, n);  @@3
    if (x == 1 || x == n - 1) return true;  @@4
    for (int r = 1; r < s; r++) {  @@5
        x = x * x % n;  @@6
        if (x == n - 1) return true;  @@7
        if (x == 1) return false;  @@8
    }
    return false;  @@9
}

bool miller_rabin(long long n, const long long witnesses[], int count) {  @@0
    long long d = n - 1; int s = 0;  @@1
    while (d % 2 == 0) { d /= 2; s++; }  @@1
    for (int i = 0; i < count; i++)  @@2
        if (!passes(n, witnesses[i], d, s)) return false;  @@9
    return true;  @@10
}`,
};
