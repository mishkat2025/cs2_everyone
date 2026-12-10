// RSA signing and checking as a small program in four languages. A line
// ending in "@@N" belongs to line N of the pseudocode (see src/dsa/code.ts).
// C and C++ have no SHA-256 of their own, so there the digest comes in as
// 32 bytes from a library.

import type { Sources } from '../../dsa/code';

export const signaturePseudocode = [
  'keys(p, q, e):',
  '  n ← p × q,   φ ← (p − 1)(q − 1)',
  '  d ← e⁻¹ mod φ                  (the private key)',
  'sign(message, d, n):',
  '  h ← SHA-256(message) mod n',
  '  s ← h^d mod n',
  '  send the message together with s',
  'verify(message, s, e, n):',
  '  h ← SHA-256(message) mod n',
  '  v ← s^e mod n',
  '  valid exactly when v = h',
];

export const signatureCode: Sources = {
  python: `
import hashlib

def digest_mod(message, n):
    # SHA-256 gives 32 bytes. Fold them in one at a time, keeping r below n.
    r = 0
    for byte in hashlib.sha256(message.encode()).digest():
        r = (r * 256 + byte) % n
    return r

def keys(p, q, e):  @@0
    n, phi = p * q, (p - 1) * (q - 1)  @@1
    d = pow(e, -1, phi)  @@2
    return n, d

def sign(message, d, n):  @@3
    h = digest_mod(message, n)  @@4
    s = pow(h, d, n)  @@5
    return s  @@6

def verify(message, s, e, n):  @@7
    h = digest_mod(message, n)  @@8
    v = pow(s, e, n)  @@9
    return v == h  @@10`,
  java: `
static java.math.BigInteger big(long x) { return java.math.BigInteger.valueOf(x); }

// SHA-256 gives 32 bytes. Read them as one big number and keep the remainder mod n.
static long digestMod(String message, long n) throws Exception {
    byte[] digest = java.security.MessageDigest.getInstance("SHA-256")
        .digest(message.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    return new java.math.BigInteger(1, digest).mod(big(n)).longValue();
}

static long[] keys(long p, long q, long e) {  @@0
    long n = p * q, phi = (p - 1) * (q - 1);  @@1
    long d = big(e).modInverse(big(phi)).longValue();  @@2
    return new long[] { n, d };
}

static long sign(String message, long d, long n) throws Exception {  @@3
    long h = digestMod(message, n);  @@4
    long s = big(h).modPow(big(d), big(n)).longValue();  @@5
    return s;  @@6
}

static boolean verify(String message, long s, long e, long n) throws Exception {  @@7
    long h = digestMod(message, n);  @@8
    long v = big(s).modPow(big(e), big(n)).longValue();  @@9
    return v == h;  @@10
}`,
  cpp: `
#include <array>
#include <cstdint>
#include <utility>

// The 32 bytes of SHA-256(message), from a library such as OpenSSL.
using Digest = std::array<uint8_t, 32>;

long long modPow(long long base, long long exponent, long long modulus) {
    long long result = 1;
    for (base %= modulus; exponent > 0; exponent >>= 1) {
        if (exponent & 1) result = result * base % modulus;
        base = base * base % modulus;
    }
    return result;
}

// Extended Euclidean algorithm: finds t with (b * t) mod n = 1.
long long modInverse(long long b, long long n) {
    long long r1 = n, r2 = b, t1 = 0, t2 = 1;
    while (r2 > 0) {
        long long q = r1 / r2, r = r1 - q * r2, t = t1 - q * t2;
        r1 = r2; r2 = r; t1 = t2; t2 = t;
    }
    return ((t1 % n) + n) % n;
}

// Read the digest as one big number and keep the remainder mod n.
long long digestMod(const Digest& digest, long long n) {
    long long r = 0;
    for (uint8_t byte : digest) r = (r * 256 + byte) % n;
    return r;
}

std::pair<long long, long long> keys(long long p, long long q, long long e) {  @@0
    long long n = p * q, phi = (p - 1) * (q - 1);  @@1
    long long d = modInverse(e, phi);  @@2
    return { n, d };
}

long long sign(const Digest& digest, long long d, long long n) {  @@3
    long long h = digestMod(digest, n);  @@4
    long long s = modPow(h, d, n);  @@5
    return s;  @@6
}

bool verify(const Digest& digest, long long s, long long e, long long n) {  @@7
    long long h = digestMod(digest, n);  @@8
    long long v = modPow(s, e, n);  @@9
    return v == h;  @@10
}`,
  c: `
#include <stdbool.h>

// digest: the 32 bytes of SHA-256(message), from a library such as OpenSSL.

long long mod_pow(long long base, long long exponent, long long modulus) {
    long long result = 1;
    for (base %= modulus; exponent > 0; exponent >>= 1) {
        if (exponent & 1) result = result * base % modulus;
        base = base * base % modulus;
    }
    return result;
}

// Extended Euclidean algorithm: finds t with (b * t) mod n = 1.
long long mod_inverse(long long b, long long n) {
    long long r1 = n, r2 = b, t1 = 0, t2 = 1;
    while (r2 > 0) {
        long long q = r1 / r2, r = r1 - q * r2, t = t1 - q * t2;
        r1 = r2; r2 = r; t1 = t2; t2 = t;
    }
    return ((t1 % n) + n) % n;
}

// Read the digest as one big number and keep the remainder mod n.
long long digest_mod(const unsigned char digest[32], long long n) {
    long long r = 0;
    for (int i = 0; i < 32; i++) r = (r * 256 + digest[i]) % n;
    return r;
}

void keys(long long p, long long q, long long e, long long *n, long long *d) {  @@0
    long long phi = (p - 1) * (q - 1);  @@1
    *n = p * q;  @@1
    *d = mod_inverse(e, phi);  @@2
}

long long sign(const unsigned char digest[32], long long d, long long n) {  @@3
    long long h = digest_mod(digest, n);  @@4
    long long s = mod_pow(h, d, n);  @@5
    return s;  @@6
}

bool verify(const unsigned char digest[32], long long s, long long e, long long n) {  @@7
    long long h = digest_mod(digest, n);  @@8
    long long v = mod_pow(s, e, n);  @@9
    return v == h;  @@10
}`,
};
