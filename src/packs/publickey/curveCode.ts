// Elliptic curve point addition and double-and-add in four languages. A line
// ending in "@@N" belongs to line N of the pseudocode (see src/dsa/code.ts).

import type { Sources } from '../../dsa/code';

export const curvePseudocode = [
  'add(P, Q):                        (all arithmetic is modulo p)',
  '  if P = O: return Q.   if Q = O: return P',
  '  if x1 = x2 and y1 + y2 = 0: return O',
  '  if P = Q: λ ← (3·x1² + a) / (2·y1)',
  '  else:     λ ← (y2 − y1) / (x2 − x1)',
  '  x3 ← λ² − x1 − x2',
  '  y3 ← λ·(x1 − x3) − y1',
  '  return (x3, y3)',
  'multiply(k, P):',
  '  R ← O',
  '  for each bit of k, from the highest:',
  '    R ← add(R, R)',
  '    if the bit is 1: R ← add(R, P)',
  '  return R',
];

export const curveCode: Sources = {
  python: `
O = None  # the point at infinity

def inverse(n, p):
    # Fermat's little theorem: n^(p-2) is 1/n when p is prime
    return pow(n, p - 2, p)

def add(P, Q, a, p):  @@0
    if P is O: return Q  @@1
    if Q is O: return P  @@1
    (x1, y1), (x2, y2) = P, Q
    if x1 == x2 and (y1 + y2) % p == 0:  @@2
        return O  @@2
    if P == Q:
        slope = (3 * x1 * x1 + a) * inverse(2 * y1, p) % p  @@3
    else:
        slope = (y2 - y1) * inverse(x2 - x1, p) % p  @@4
    x3 = (slope * slope - x1 - x2) % p  @@5
    y3 = (slope * (x1 - x3) - y1) % p  @@6
    return (x3, y3)  @@7

def multiply(k, P, a, p):  @@8
    R = O  @@9
    for bit in bin(k)[2:]:  @@10
        R = add(R, R, a, p)  @@11
        if bit == "1":  @@12
            R = add(R, P, a, p)  @@12
    return R  @@13`,
  java: `
static long mod(long n, long p) { return ((n % p) + p) % p; }

// Fermat's little theorem: n^(p-2) is 1/n when p is prime.
static long inverse(long n, long p) {
    long result = 1, base = mod(n, p);
    for (long e = p - 2; e > 0; e >>= 1) {
        if ((e & 1) == 1) result = result * base % p;
        base = base * base % p;
    }
    return result;
}

// A point is {x, y}. null is the point at infinity.
static long[] add(long[] P, long[] Q, long a, long p) {  @@0
    if (P == null) return Q;  @@1
    if (Q == null) return P;  @@1
    long x1 = P[0], y1 = P[1], x2 = Q[0], y2 = Q[1];
    if (x1 == x2 && (y1 + y2) % p == 0) return null;  @@2
    long slope;
    if (x1 == x2) slope = mod((3 * x1 * x1 + a) * inverse(2 * y1, p), p);  @@3
    else slope = mod((y2 - y1) * inverse(x2 - x1, p), p);  @@4
    long x3 = mod(slope * slope - x1 - x2, p);  @@5
    long y3 = mod(slope * (x1 - x3) - y1, p);  @@6
    return new long[] { x3, y3 };  @@7
}

static long[] multiply(long k, long[] P, long a, long p) {  @@8
    long[] R = null;  @@9
    int top = 0;
    while ((k >> top) > 1) top++;
    for (int i = top; i >= 0; i--) {  @@10
        R = add(R, R, a, p);  @@11
        if (((k >> i) & 1) == 1) R = add(R, P, a, p);  @@12
    }
    return R;  @@13
}`,
  cpp: `
struct Point { long long x, y; bool infinity; };

long long mod(long long n, long long p) { return ((n % p) + p) % p; }

// Fermat's little theorem: n^(p-2) is 1/n when p is prime.
long long inverse(long long n, long long p) {
    long long result = 1, base = mod(n, p);
    for (long long e = p - 2; e > 0; e >>= 1) {
        if (e & 1) result = result * base % p;
        base = base * base % p;
    }
    return result;
}

Point add(Point P, Point Q, long long a, long long p) {  @@0
    if (P.infinity) return Q;  @@1
    if (Q.infinity) return P;  @@1
    if (P.x == Q.x && (P.y + Q.y) % p == 0) return { 0, 0, true };  @@2
    long long slope;
    if (P.x == Q.x) slope = mod((3 * P.x * P.x + a) * inverse(2 * P.y, p), p);  @@3
    else slope = mod((Q.y - P.y) * inverse(Q.x - P.x, p), p);  @@4
    long long x3 = mod(slope * slope - P.x - Q.x, p);  @@5
    long long y3 = mod(slope * (P.x - x3) - P.y, p);  @@6
    return { x3, y3, false };  @@7
}

Point multiply(long long k, Point P, long long a, long long p) {  @@8
    Point R = { 0, 0, true };  @@9
    int top = 0;
    while ((k >> top) > 1) top++;
    for (int i = top; i >= 0; i--) {  @@10
        R = add(R, R, a, p);  @@11
        if ((k >> i) & 1) R = add(R, P, a, p);  @@12
    }
    return R;  @@13
}`,
  c: `
#include <stdbool.h>

typedef struct { long long x, y; bool infinity; } Point;

long long mod(long long n, long long p) { return ((n % p) + p) % p; }

// Fermat's little theorem: n^(p-2) is 1/n when p is prime.
long long inverse(long long n, long long p) {
    long long result = 1, base = mod(n, p);
    for (long long e = p - 2; e > 0; e >>= 1) {
        if (e & 1) result = result * base % p;
        base = base * base % p;
    }
    return result;
}

Point add(Point P, Point Q, long long a, long long p) {  @@0
    if (P.infinity) return Q;  @@1
    if (Q.infinity) return P;  @@1
    if (P.x == Q.x && (P.y + Q.y) % p == 0) return (Point){ 0, 0, true };  @@2
    long long slope;
    if (P.x == Q.x) slope = mod((3 * P.x * P.x + a) * inverse(2 * P.y, p), p);  @@3
    else slope = mod((Q.y - P.y) * inverse(Q.x - P.x, p), p);  @@4
    long long x3 = mod(slope * slope - P.x - Q.x, p);  @@5
    long long y3 = mod(slope * (P.x - x3) - P.y, p);  @@6
    return (Point){ x3, y3, false };  @@7
}

Point multiply(long long k, Point P, long long a, long long p) {  @@8
    Point R = { 0, 0, true };  @@9
    int top = 0;
    while ((k >> top) > 1) top++;
    for (int i = top; i >= 0; i--) {  @@10
        R = add(R, R, a, p);  @@11
        if ((k >> i) & 1) R = add(R, P, a, p);  @@12
    }
    return R;  @@13
}`,
};
