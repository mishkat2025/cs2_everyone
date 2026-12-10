// The Bloom filter as pseudocode and as a small program in Python, Java, C++
// and C. A line ending in "@@N" belongs to pseudocode line N. The hash is
// 32-bit FNV-1a followed by MurmurHash3's finaliser, the same as bloom.ts.

import type { Sources } from '../../dsa/code';

export const bloomPseudocode = [
  'add(x):',
  '  for i from 1 to k:',
  '    bit[h(x, i) mod m] ← 1',
  'mightContain(x):',
  '  for i from 1 to k:',
  '    if bit[h(x, i) mod m] = 0: return false  (definitely not added)',
  '  return true  (added, or a false positive)',
  'h(x, i):  the i-th hash function',
  '  return mix(FNV-1a(x) xor i)',
];

export const bloomSources: Sources = {
  python: `
M, K = 24, 3
bits = [0] * M

def fnv1a(text):
    h = 2166136261
    for byte in text.encode():
        h = ((h ^ byte) * 16777619) & 0xFFFFFFFF
    return h

def mix(h):
    h = ((h ^ (h >> 16)) * 0x85EBCA6B) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 0xC2B2AE35) & 0xFFFFFFFF
    return h ^ (h >> 16)

def h(x, i):  @@7
    return mix(fnv1a(x) ^ i)  @@8

def add(x):  @@0
    for i in range(1, K + 1):  @@1
        bits[h(x, i) % M] = 1  @@2

def might_contain(x):  @@3
    for i in range(1, K + 1):  @@4
        if bits[h(x, i) % M] == 0:  @@5
            return False  @@5
    return True  @@6`,

  java: `
class BloomFilter {
    static final int M = 24, K = 3;
    boolean[] bits = new boolean[M];

    static int fnv1a(String text) {
        int h = 0x811C9DC5;
        for (byte b : text.getBytes(java.nio.charset.StandardCharsets.UTF_8)) {
            h = (h ^ (b & 0xFF)) * 16777619;
        }
        return h;
    }

    static int mix(int h) {
        h = (h ^ (h >>> 16)) * 0x85EBCA6B;
        h = (h ^ (h >>> 13)) * 0xC2B2AE35;
        return h ^ (h >>> 16);
    }

    static int h(String x, int i) {  @@7
        return mix(fnv1a(x) ^ i);  @@8
    }

    void add(String x) {  @@0
        for (int i = 1; i <= K; i++) {  @@1
            bits[Integer.remainderUnsigned(h(x, i), M)] = true;  @@2
        }
    }

    boolean mightContain(String x) {  @@3
        for (int i = 1; i <= K; i++) {  @@4
            if (!bits[Integer.remainderUnsigned(h(x, i), M)]) return false;  @@5
        }
        return true;  @@6
    }
}`,

  cpp: `
const int M = 24, K = 3;
bool bits[M];

uint32_t fnv1a(const string& text) {
    uint32_t h = 2166136261u;
    for (unsigned char c : text) {
        h = (h ^ c) * 16777619u;
    }
    return h;
}

uint32_t mix(uint32_t h) {
    h = (h ^ (h >> 16)) * 0x85EBCA6Bu;
    h = (h ^ (h >> 13)) * 0xC2B2AE35u;
    return h ^ (h >> 16);
}

uint32_t h(const string& x, uint32_t i) {  @@7
    return mix(fnv1a(x) ^ i);  @@8
}

void add(const string& x) {  @@0
    for (uint32_t i = 1; i <= K; i++) {  @@1
        bits[h(x, i) % M] = true;  @@2
    }
}

bool mightContain(const string& x) {  @@3
    for (uint32_t i = 1; i <= K; i++) {  @@4
        if (!bits[h(x, i) % M]) return false;  @@5
    }
    return true;  @@6
}`,

  c: `
#define M 24
#define K 3

int bits[M];

uint32_t fnv1a(const char *text) {
    uint32_t h = 2166136261u;
    for (; *text; text++) {
        h = (h ^ (unsigned char)*text) * 16777619u;
    }
    return h;
}

uint32_t mix(uint32_t h) {
    h = (h ^ (h >> 16)) * 0x85EBCA6Bu;
    h = (h ^ (h >> 13)) * 0xC2B2AE35u;
    return h ^ (h >> 16);
}

uint32_t h(const char *x, uint32_t i) {  @@7
    return mix(fnv1a(x) ^ i);  @@8
}

void add(const char *x) {  @@0
    for (uint32_t i = 1; i <= K; i++) {  @@1
        bits[h(x, i) % M] = 1;  @@2
    }
}

int might_contain(const char *x) {  @@3
    for (uint32_t i = 1; i <= K; i++) {  @@4
        if (!bits[h(x, i) % M]) return 0;  @@5
    }
    return 1;  @@6
}`,
};
