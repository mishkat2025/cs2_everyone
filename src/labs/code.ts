// RSA, Diffie-Hellman and SHA-256 as small programs, in four languages.
//
// String.raw keeps backslashes (such as '\0' in C) exactly as written.

import type { Sources } from '../dsa/code';

const s = String.raw;

/** The 64 round constants of SHA-256, eight to a line, indented for use inside an array. */
const K = [
  '0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5',
  '0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174',
  '0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da',
  '0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967',
  '0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85',
  '0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070',
  '0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3',
  '0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2',
]
  .map((row) => `    ${row},`)
  .join('\n');

const H0 = '0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19';

export const labCode: Record<string, Sources> = {
  rsa: {
    python: s`
def gcd(a, b):
    while b:
        a, b = b, a % b
    return a

def mod_inverse(e, phi):
    # extended Euclidean algorithm: finds d with (e * d) mod phi = 1
    r1, r2 = phi, e
    t1, t2 = 0, 1
    while r2 > 0:
        q = r1 // r2
        r1, r2 = r2, r1 - q * r2
        t1, t2 = t2, t1 - q * t2
    return t1 % phi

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

def make_keys(p, q, e):
    n = p * q
    phi = (p - 1) * (q - 1)
    if gcd(e, phi) != 1:
        raise ValueError("e must share no factor with phi")
    d = mod_inverse(e, phi)
    return n, d                      # public key is (e, n), private key is (d, n)

def encrypt(m, e, n):
    return mod_pow(m, e, n)          # C = M^e mod n

def decrypt(c, d, n):
    return mod_pow(c, d, n)          # M = C^d mod n`,
    java: s`
static long gcd(long a, long b) {
    while (b != 0) { long t = a % b; a = b; b = t; }
    return a;
}

// Extended Euclidean algorithm: finds d with (e * d) mod phi = 1.
static long modInverse(long e, long phi) {
    long r1 = phi, r2 = e, t1 = 0, t2 = 1;
    while (r2 > 0) {
        long q = r1 / r2;
        long r = r1 - q * r2; r1 = r2; r2 = r;
        long t = t1 - q * t2; t1 = t2; t2 = t;
    }
    return ((t1 % phi) + phi) % phi;
}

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

// The public key is (e, n). This returns d, the private exponent.
static long privateExponent(long p, long q, long e) {
    long phi = (p - 1) * (q - 1);
    if (gcd(e, phi) != 1) throw new IllegalArgumentException("e must share no factor with phi");
    return modInverse(e, phi);
}

static long encrypt(long m, long e, long n) {
    return modPow(m, e, n);          // C = M^e mod n
}

static long decrypt(long c, long d, long n) {
    return modPow(c, d, n);          // M = C^d mod n
}`,
    cpp: s`
long long gcd(long long a, long long b) {
    while (b != 0) { long long t = a % b; a = b; b = t; }
    return a;
}

// Extended Euclidean algorithm: finds d with (e * d) mod phi = 1.
long long modInverse(long long e, long long phi) {
    long long r1 = phi, r2 = e, t1 = 0, t2 = 1;
    while (r2 > 0) {
        long long q = r1 / r2;
        long long r = r1 - q * r2; r1 = r2; r2 = r;
        long long t = t1 - q * t2; t1 = t2; t2 = t;
    }
    return ((t1 % phi) + phi) % phi;
}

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

// The public key is (e, n). This returns d, the private exponent.
long long privateExponent(long long p, long long q, long long e) {
    long long phi = (p - 1) * (q - 1);
    if (gcd(e, phi) != 1) throw invalid_argument("e must share no factor with phi");
    return modInverse(e, phi);
}

long long encrypt(long long m, long long e, long long n) {
    return modPow(m, e, n);          // C = M^e mod n
}

long long decrypt(long long c, long long d, long long n) {
    return modPow(c, d, n);          // M = C^d mod n
}`,
    c: s`
long long gcd(long long a, long long b) {
    while (b != 0) { long long t = a % b; a = b; b = t; }
    return a;
}

// Extended Euclidean algorithm: finds d with (e * d) mod phi = 1.
long long mod_inverse(long long e, long long phi) {
    long long r1 = phi, r2 = e, t1 = 0, t2 = 1;
    while (r2 > 0) {
        long long q = r1 / r2;
        long long r = r1 - q * r2; r1 = r2; r2 = r;
        long long t = t1 - q * t2; t1 = t2; t2 = t;
    }
    return ((t1 % phi) + phi) % phi;
}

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

// The public key is (e, n). This returns d, the private exponent, or -1 if e is not allowed.
long long private_exponent(long long p, long long q, long long e) {
    long long phi = (p - 1) * (q - 1);
    if (gcd(e, phi) != 1) return -1;
    return mod_inverse(e, phi);
}

long long encrypt(long long m, long long e, long long n) {
    return mod_pow(m, e, n);         // C = M^e mod n
}

long long decrypt(long long c, long long d, long long n) {
    return mod_pow(c, d, n);         // M = C^d mod n
}`,
  },

  'diffie-hellman': {
    python: s`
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

def public_value(g, private, p):
    return mod_pow(g, private, p)              # this is sent over the open channel

def shared_key(received, private, p):
    return mod_pow(received, private, p)       # this never leaves either side

# Alice and Bob agree on p and g in public, and each picks a private number:
#   A = public_value(g, a, p)       Alice sends A
#   B = public_value(g, b, p)       Bob sends B
#   shared_key(B, a, p) == shared_key(A, b, p)`,
    java: s`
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

static long publicValue(long g, long privateNumber, long p) {
    return modPow(g, privateNumber, p);            // this is sent over the open channel
}

static long sharedKey(long received, long privateNumber, long p) {
    return modPow(received, privateNumber, p);     // this never leaves either side
}

// Alice and Bob agree on p and g in public, and each picks a private number:
//   A = publicValue(g, a, p)       Alice sends A
//   B = publicValue(g, b, p)       Bob sends B
//   sharedKey(B, a, p) == sharedKey(A, b, p)`,
    cpp: s`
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

long long publicValue(long long g, long long privateNumber, long long p) {
    return modPow(g, privateNumber, p);            // this is sent over the open channel
}

long long sharedKey(long long received, long long privateNumber, long long p) {
    return modPow(received, privateNumber, p);     // this never leaves either side
}

// Alice and Bob agree on p and g in public, and each picks a private number:
//   A = publicValue(g, a, p)       Alice sends A
//   B = publicValue(g, b, p)       Bob sends B
//   sharedKey(B, a, p) == sharedKey(A, b, p)`,
    c: s`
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

long long public_value(long long g, long long private_number, long long p) {
    return mod_pow(g, private_number, p);          // this is sent over the open channel
}

long long shared_key(long long received, long long private_number, long long p) {
    return mod_pow(received, private_number, p);   // this never leaves either side
}

// Alice and Bob agree on p and g in public, and each picks a private number:
//   A = public_value(g, a, p)       Alice sends A
//   B = public_value(g, b, p)       Bob sends B
//   shared_key(B, a, p) == shared_key(A, b, p)`,
  },

  'sha-256': {
    python: s`
# the 64 round constants
K = [
${K}
]

def rotr(x, n):
    # rotate a 32-bit word right by n bits
    return ((x >> n) | (x << (32 - n))) & 0xFFFFFFFF

def sha256(message):
    data = bytearray(message.encode())
    bit_length = len(data) * 8
    data.append(0x80)                          # padding: a single 1 bit ...
    while len(data) % 64 != 56:
        data.append(0)                         # ... then zeros ...
    data += bit_length.to_bytes(8, "big")      # ... then the message length in 64 bits

    h = [${H0}]

    for start in range(0, len(data), 64):      # one 512-bit block at a time
        w = [int.from_bytes(data[start + 4 * i:start + 4 * i + 4], "big") for i in range(16)]
        for i in range(16, 64):                # stretch the 16 words of the block into 64
            s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3)
            s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10)
            w.append((w[i - 16] + s0 + w[i - 7] + s1) & 0xFFFFFFFF)

        a, b, c, d, e, f, g, hh = h
        for i in range(64):                    # the 64 rounds
            s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)
            ch = (e & f) ^ (~e & g)
            t1 = (hh + s1 + ch + K[i] + w[i]) & 0xFFFFFFFF
            s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)
            maj = (a & b) ^ (a & c) ^ (b & c)
            t2 = (s0 + maj) & 0xFFFFFFFF
            hh, g, f, e = g, f, e, (d + t1) & 0xFFFFFFFF
            d, c, b, a = c, b, a, (t1 + t2) & 0xFFFFFFFF

        mixed = [a, b, c, d, e, f, g, hh]      # add this block's result to the running hash
        h = [(x + y) & 0xFFFFFFFF for x, y in zip(h, mixed)]

    return "".join(format(x, "08x") for x in h)`,
    java: s`
// The 64 round constants.
static final int[] K = {
${K}
};

static String sha256(String message) {
    byte[] bytes = message.getBytes(java.nio.charset.StandardCharsets.UTF_8);
    int padded = ((bytes.length + 8) / 64 + 1) * 64;        // room for the 1 bit and the length
    byte[] data = java.util.Arrays.copyOf(bytes, padded);   // the rest is already zeros
    data[bytes.length] = (byte) 0x80;                       // padding: a single 1 bit
    long bitLength = (long) bytes.length * 8;
    for (int i = 0; i < 8; i++)                             // the message length in the last 64 bits
        data[padded - 1 - i] = (byte) (bitLength >>> (8 * i));

    int[] h = {${H0}};

    for (int start = 0; start < padded; start += 64) {      // one 512-bit block at a time
        int[] w = new int[64];
        for (int i = 0; i < 16; i++) {
            int at = start + 4 * i;
            w[i] = (data[at] & 0xff) << 24 | (data[at + 1] & 0xff) << 16 | (data[at + 2] & 0xff) << 8 | (data[at + 3] & 0xff);
        }
        for (int i = 16; i < 64; i++) {                     // stretch the 16 words of the block into 64
            int s0 = Integer.rotateRight(w[i - 15], 7) ^ Integer.rotateRight(w[i - 15], 18) ^ (w[i - 15] >>> 3);
            int s1 = Integer.rotateRight(w[i - 2], 17) ^ Integer.rotateRight(w[i - 2], 19) ^ (w[i - 2] >>> 10);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;          // int arithmetic wraps at 32 bits, as SHA-256 needs
        }

        int a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
        for (int i = 0; i < 64; i++) {                      // the 64 rounds
            int s1 = Integer.rotateRight(e, 6) ^ Integer.rotateRight(e, 11) ^ Integer.rotateRight(e, 25);
            int ch = (e & f) ^ (~e & g);
            int t1 = hh + s1 + ch + K[i] + w[i];
            int s0 = Integer.rotateRight(a, 2) ^ Integer.rotateRight(a, 13) ^ Integer.rotateRight(a, 22);
            int maj = (a & b) ^ (a & c) ^ (b & c);
            int t2 = s0 + maj;
            hh = g; g = f; f = e; e = d + t1;
            d = c; c = b; b = a; a = t1 + t2;
        }

        h[0] += a; h[1] += b; h[2] += c; h[3] += d;         // add this block's result to the running hash
        h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }

    StringBuilder out = new StringBuilder();
    for (int word : h) out.append(String.format("%08x", word));
    return out.toString();
}`,
    cpp: s`
// The 64 round constants.
const uint32_t K[64] = {
${K}
};

// Rotate a 32-bit word right by n bits.
uint32_t rotr(uint32_t x, int n) {
    return (x >> n) | (x << (32 - n));
}

string sha256(const string& message) {
    vector<uint8_t> data(message.begin(), message.end());
    uint64_t bitLength = (uint64_t)data.size() * 8;
    data.push_back(0x80);                                   // padding: a single 1 bit ...
    while (data.size() % 64 != 56) data.push_back(0);       // ... then zeros ...
    for (int i = 7; i >= 0; i--)                            // ... then the message length in 64 bits
        data.push_back((uint8_t)(bitLength >> (8 * i)));

    uint32_t h[8] = {${H0}};

    for (size_t start = 0; start < data.size(); start += 64) {   // one 512-bit block at a time
        uint32_t w[64];
        for (int i = 0; i < 16; i++) {
            size_t at = start + 4 * i;
            w[i] = (uint32_t)data[at] << 24 | (uint32_t)data[at + 1] << 16 | (uint32_t)data[at + 2] << 8 | data[at + 3];
        }
        for (int i = 16; i < 64; i++) {                     // stretch the 16 words of the block into 64
            uint32_t s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3);
            uint32_t s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;          // uint32_t arithmetic wraps at 32 bits
        }

        uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
        for (int i = 0; i < 64; i++) {                      // the 64 rounds
            uint32_t s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            uint32_t ch = (e & f) ^ (~e & g);
            uint32_t t1 = hh + s1 + ch + K[i] + w[i];
            uint32_t s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
            uint32_t t2 = s0 + maj;
            hh = g; g = f; f = e; e = d + t1;
            d = c; c = b; b = a; a = t1 + t2;
        }

        h[0] += a; h[1] += b; h[2] += c; h[3] += d;         // add this block's result to the running hash
        h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }

    char out[65];
    for (int i = 0; i < 8; i++) snprintf(out + 8 * i, 9, "%08x", (unsigned)h[i]);
    return string(out);
}`,
    c: s`
// The 64 round constants.
const uint32_t K[64] = {
${K}
};

// Rotate a 32-bit word right by n bits.
uint32_t rotr(uint32_t x, int n) {
    return (x >> n) | (x << (32 - n));
}

// Writes the digest of message into out as 64 hex digits. out needs room for 65 characters.
void sha256(const char *message, char *out) {
    size_t length = strlen(message);
    size_t padded = ((length + 8) / 64 + 1) * 64;           // room for the 1 bit and the length
    uint8_t *data = calloc(padded, 1);                      // calloc fills the buffer with zeros
    memcpy(data, message, length);
    data[length] = 0x80;                                    // padding: a single 1 bit
    uint64_t bit_length = (uint64_t)length * 8;
    for (int i = 0; i < 8; i++)                             // the message length in the last 64 bits
        data[padded - 1 - i] = (uint8_t)(bit_length >> (8 * i));

    uint32_t h[8] = {${H0}};

    for (size_t start = 0; start < padded; start += 64) {   // one 512-bit block at a time
        uint32_t w[64];
        for (int i = 0; i < 16; i++) {
            size_t at = start + 4 * i;
            w[i] = (uint32_t)data[at] << 24 | (uint32_t)data[at + 1] << 16 | (uint32_t)data[at + 2] << 8 | data[at + 3];
        }
        for (int i = 16; i < 64; i++) {                     // stretch the 16 words of the block into 64
            uint32_t s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3);
            uint32_t s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;          // uint32_t arithmetic wraps at 32 bits
        }

        uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
        for (int i = 0; i < 64; i++) {                      // the 64 rounds
            uint32_t s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            uint32_t ch = (e & f) ^ (~e & g);
            uint32_t t1 = hh + s1 + ch + K[i] + w[i];
            uint32_t s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
            uint32_t t2 = s0 + maj;
            hh = g; g = f; f = e; e = d + t1;
            d = c; c = b; b = a; a = t1 + t2;
        }

        h[0] += a; h[1] += b; h[2] += c; h[3] += d;         // add this block's result to the running hash
        h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }

    free(data);
    for (int i = 0; i < 8; i++) sprintf(out + 8 * i, "%08x", (unsigned)h[i]);
}`,
  },
};
