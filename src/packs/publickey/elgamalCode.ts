// ElGamal as a small program in four languages. A line ending in "@@N"
// belongs to line N of the pseudocode (see src/dsa/code.ts).

import type { Sources } from '../../dsa/code';

export const elgamalPseudocode = [
  'keygen(p, g, x):',
  '  h ← g^x mod p                  (the public key)',
  'encrypt(m, p, g, h):',
  '  k ← a fresh random number from 1 to p − 2',
  '  c1 ← g^k mod p',
  '  s ← h^k mod p                  (the shared secret)',
  '  c2 ← m × s mod p',
  'decrypt(c1, c2, x, p):',
  '  s ← c1^x mod p                 (the same shared secret)',
  '  m ← c2 × s⁻¹ mod p',
];

export const elgamalCode: Sources = {
  python: `
import secrets

def mod_pow(base, exponent, modulus):
    # square and multiply: one squaring for each bit of the exponent
    result = 1
    base %= modulus
    while exponent > 0:
        if exponent & 1:
            result = result * base % modulus
        base = base * base % modulus
        exponent >>= 1
    return result

def mod_inverse(b, n):
    # extended Euclidean algorithm: finds t with (b * t) mod n = 1
    r1, r2, t1, t2 = n, b, 0, 1
    while r2 > 0:
        q = r1 // r2
        r1, r2 = r2, r1 - q * r2
        t1, t2 = t2, t1 - q * t2
    return t1 % n

def keygen(p, g, x):  @@0
    return mod_pow(g, x, p)  @@1

def encrypt(m, p, g, h):  @@2
    k = 1 + secrets.randbelow(p - 2)  @@3
    c1 = mod_pow(g, k, p)  @@4
    s = mod_pow(h, k, p)  @@5
    c2 = m * s % p  @@6
    return c1, c2  @@6

def decrypt(c1, c2, x, p):  @@7
    s = mod_pow(c1, x, p)  @@8
    return c2 * mod_inverse(s, p) % p  @@9`,
  java: `
// Square and multiply: one squaring for each bit of the exponent.
static long modPow(long base, long exponent, long modulus) {
    long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if ((exponent & 1) == 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

// Extended Euclidean algorithm: finds t with (b * t) mod n = 1.
static long modInverse(long b, long n) {
    long r1 = n, r2 = b, t1 = 0, t2 = 1;
    while (r2 > 0) {
        long q = r1 / r2;
        long r = r1 - q * r2; r1 = r2; r2 = r;
        long t = t1 - q * t2; t1 = t2; t2 = t;
    }
    return ((t1 % n) + n) % n;
}

static long keygen(long p, long g, long x) {  @@0
    return modPow(g, x, p);  @@1
}

static long[] encrypt(long m, long p, long g, long h) {  @@2
    long k = 1 + new java.security.SecureRandom().nextInt((int) (p - 2));  @@3
    long c1 = modPow(g, k, p);  @@4
    long s = modPow(h, k, p);  @@5
    long c2 = m * s % p;  @@6
    return new long[] { c1, c2 };  @@6
}

static long decrypt(long c1, long c2, long x, long p) {  @@7
    long s = modPow(c1, x, p);  @@8
    return c2 * modInverse(s, p) % p;  @@9
}`,
  cpp: `
#include <random>
#include <utility>

// Square and multiply: one squaring for each bit of the exponent.
long long modPow(long long base, long long exponent, long long modulus) {
    long long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if (exponent & 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

// Extended Euclidean algorithm: finds t with (b * t) mod n = 1.
long long modInverse(long long b, long long n) {
    long long r1 = n, r2 = b, t1 = 0, t2 = 1;
    while (r2 > 0) {
        long long q = r1 / r2;
        long long r = r1 - q * r2; r1 = r2; r2 = r;
        long long t = t1 - q * t2; t1 = t2; t2 = t;
    }
    return ((t1 % n) + n) % n;
}

long long keygen(long long p, long long g, long long x) {  @@0
    return modPow(g, x, p);  @@1
}

std::pair<long long, long long> encrypt(long long m, long long p, long long g, long long h) {  @@2
    std::random_device random;
    long long k = 1 + random() % (p - 2);  @@3
    long long c1 = modPow(g, k, p);  @@4
    long long s = modPow(h, k, p);  @@5
    long long c2 = m * s % p;  @@6
    return { c1, c2 };  @@6
}

long long decrypt(long long c1, long long c2, long long x, long long p) {  @@7
    long long s = modPow(c1, x, p);  @@8
    return c2 * modInverse(s, p) % p;  @@9
}`,
  c: `
#include <stdlib.h>

// Square and multiply: one squaring for each bit of the exponent.
long long mod_pow(long long base, long long exponent, long long modulus) {
    long long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if (exponent & 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

// Extended Euclidean algorithm: finds t with (b * t) mod n = 1.
long long mod_inverse(long long b, long long n) {
    long long r1 = n, r2 = b, t1 = 0, t2 = 1;
    while (r2 > 0) {
        long long q = r1 / r2;
        long long r = r1 - q * r2; r1 = r2; r2 = r;
        long long t = t1 - q * t2; t1 = t2; t2 = t;
    }
    return ((t1 % n) + n) % n;
}

long long keygen(long long p, long long g, long long x) {  @@0
    return mod_pow(g, x, p);  @@1
}

// rand() is fine for a demonstration. Real code must use a cryptographic generator.
void encrypt(long long m, long long p, long long g, long long h, long long *c1, long long *c2) {  @@2
    long long k = 1 + rand() % (p - 2);  @@3
    *c1 = mod_pow(g, k, p);  @@4
    long long s = mod_pow(h, k, p);  @@5
    *c2 = m * s % p;  @@6
}

long long decrypt(long long c1, long long c2, long long x, long long p) {  @@7
    long long s = mod_pow(c1, x, p);  @@8
    return c2 * mod_inverse(s, p) % p;  @@9
}`,
};
