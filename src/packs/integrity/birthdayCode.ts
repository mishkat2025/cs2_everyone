// The birthday hunt in four languages: hash new messages and keep every
// result until two share their first n bits. The "@@N" markers tie each line
// to a line of birthdayPseudocode in birthday.ts.
//
// The messages come from xorshift32 seeded by the visitor, the same as on the
// page, so every language finds the same pair for the same seed. C and C++
// have no SHA-256 in their standard library, so those two samples expect the
// sha256 function from the SHA-256 page.

import type { Sources } from '../../dsa/code';

export const birthdaySources: Sources = {
  python: `
import hashlib

def next_state(x):  # xorshift32: the same seed gives the same sequence
    x ^= (x << 13) & 0xFFFFFFFF
    x ^= x >> 17
    x ^= (x << 5) & 0xFFFFFFFF
    return x

def short_hash(message, n):
    digest = hashlib.sha256(message.encode()).digest()
    return int.from_bytes(digest[:4], 'big') >> (32 - n)  # the first n bits  @@3

def birthday(n, seed):
    seen = {}  @@0
    x = seed
    while True:  @@1
        x = next_state(x)
        m = 'm-%08x' % x  @@2
        h = short_hash(m, n)  @@3
        if h in seen:  @@4
            return seen[h], m  @@4
        seen[h] = m  @@5`,
  java: `
static int nextState(int x) {  // xorshift32: the same seed gives the same sequence
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x;
}

static int shortHash(String message, int n) throws Exception {
    byte[] d = MessageDigest.getInstance("SHA-256").digest(message.getBytes(StandardCharsets.UTF_8));
    int first = (d[0] & 0xff) << 24 | (d[1] & 0xff) << 16 | (d[2] & 0xff) << 8 | (d[3] & 0xff);
    return first >>> (32 - n);  // the first n bits  @@3
}

// The two messages whose hashes share their first n bits.
static String[] birthday(int n, int seed) throws Exception {
    Map<Integer, String> seen = new HashMap<>();  @@0
    int x = seed;
    while (true) {  @@1
        x = nextState(x);
        String m = String.format("m-%08x", x);  @@2
        int h = shortHash(m, n);  @@3
        if (seen.containsKey(h)) return new String[] { seen.get(h), m };  @@4
        seen.put(h, m);  @@5
    }
}`,
  cpp: `
// SHA-256 over bytes, 32 bytes out. The SHA-256 page shows how it works.
vector<uint8_t> sha256(const string& data);

uint32_t nextState(uint32_t x) {  // xorshift32: the same seed gives the same sequence
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    return x;
}

uint32_t shortHash(const string& message, int n) {
    vector<uint8_t> d = sha256(message);
    uint32_t first = (uint32_t)d[0] << 24 | d[1] << 16 | d[2] << 8 | d[3];
    return first >> (32 - n);  // the first n bits  @@3
}

// The two messages whose hashes share their first n bits.
pair<string, string> birthday(int n, uint32_t seed) {
    unordered_map<uint32_t, string> seen;  @@0
    uint32_t x = seed;
    while (true) {  @@1
        x = nextState(x);
        char m[16];
        snprintf(m, sizeof m, "m-%08x", (unsigned)x);  @@2
        uint32_t h = shortHash(m, n);  @@3
        auto found = seen.find(h);
        if (found != seen.end()) return {found->second, m};  @@4
        seen[h] = m;  @@5
    }
}`,
  c: `
// SHA-256 of n bytes, written to out. The SHA-256 page shows how it works.
void sha256(const uint8_t *data, size_t n, uint8_t out[32]);

uint32_t next_state(uint32_t x) {  // xorshift32: the same seed gives the same sequence
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    return x;
}

uint32_t short_hash(const char *message, int n) {
    uint8_t d[32];
    sha256((const uint8_t *)message, strlen(message), d);
    uint32_t first = (uint32_t)d[0] << 24 | (uint32_t)d[1] << 16 | (uint32_t)d[2] << 8 | d[3];
    return first >> (32 - n);  // the first n bits  @@3
}

// Writes the two messages whose hashes share their first n bits into a and b.
void birthday(int n, uint32_t seed, char a[16], char b[16]) {
    // seen[h] is the number that made the message with hash h, or 0 for none yet.
    uint32_t *seen = calloc((size_t)1 << n, sizeof *seen);  @@0
    uint32_t x = seed;
    for (;;) {  @@1
        x = next_state(x);
        snprintf(b, 16, "m-%08x", (unsigned)x);  @@2
        uint32_t h = short_hash(b, n);  @@3
        if (seen[h] != 0) {  @@4
            snprintf(a, 16, "m-%08x", (unsigned)seen[h]);  @@4
            break;
        }
        seen[h] = x;  @@5
    }
    free(seen);
}`,
};
