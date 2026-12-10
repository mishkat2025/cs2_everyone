// HMAC-SHA-256 as a small program in four languages. The "@@N" markers tie
// each line to a line of hmacPseudocode in hmac.ts.
//
// Python and Java use the SHA-256 that comes with the language. C and C++
// have none in their standard library, so those two samples expect the
// sha256 function from the SHA-256 page, taking bytes.

import type { Sources } from '../../dsa/code';

export const hmacSources: Sources = {
  python: `
import hashlib, hmac

def sha256(data):
    return hashlib.sha256(data).digest()

def hmac_sha256(key, message):
    if len(key) > 64:  @@0
        key = sha256(key)  @@0
    block = key + bytes(64 - len(key))  @@1
    inner_pad = bytes(b ^ 0x36 for b in block)  @@2
    inner_hash = sha256(inner_pad + message)  @@3
    outer_pad = bytes(b ^ 0x5c for b in block)  @@4
    return sha256(outer_pad + inner_hash)  @@5

def verify(key, message, tag):
    expected = hmac_sha256(key, message)  @@6
    # compare_digest takes the same time wherever the first difference is
    return hmac.compare_digest(expected, tag)  @@6`,
  java: `
static byte[] sha256(byte[] data) throws Exception {
    return java.security.MessageDigest.getInstance("SHA-256").digest(data);
}

// The bytes of a followed by the bytes of b.
static byte[] join(byte[] a, byte[] b) {
    byte[] out = java.util.Arrays.copyOf(a, a.length + b.length);
    System.arraycopy(b, 0, out, a.length, b.length);
    return out;
}

static byte[] hmacSha256(byte[] key, byte[] message) throws Exception {
    if (key.length > 64) key = sha256(key);  @@0
    byte[] block = java.util.Arrays.copyOf(key, 64);  @@1
    byte[] innerPad = new byte[64];
    byte[] outerPad = new byte[64];
    for (int i = 0; i < 64; i++) {
        innerPad[i] = (byte) (block[i] ^ 0x36);  @@2
        outerPad[i] = (byte) (block[i] ^ 0x5c);  @@4
    }
    byte[] innerHash = sha256(join(innerPad, message));  @@3
    return sha256(join(outerPad, innerHash));  @@5
}

static boolean verify(byte[] key, byte[] message, byte[] tag) throws Exception {
    byte[] expected = hmacSha256(key, message);  @@6
    // isEqual takes the same time wherever the first difference is
    return java.security.MessageDigest.isEqual(expected, tag);  @@6
}`,
  cpp: `
// SHA-256 over bytes, 32 bytes out. The SHA-256 page shows how it works.
vector<uint8_t> sha256(const vector<uint8_t>& data);

vector<uint8_t> hmacSha256(vector<uint8_t> key, const vector<uint8_t>& message) {
    if (key.size() > 64) key = sha256(key);  @@0
    key.resize(64, 0);  @@1
    vector<uint8_t> inner(64), outer(64);
    for (int i = 0; i < 64; i++) {
        inner[i] = key[i] ^ 0x36;  @@2
        outer[i] = key[i] ^ 0x5c;  @@4
    }
    inner.insert(inner.end(), message.begin(), message.end());
    vector<uint8_t> innerHash = sha256(inner);  @@3
    outer.insert(outer.end(), innerHash.begin(), innerHash.end());
    return sha256(outer);  @@5
}

bool verify(const vector<uint8_t>& key, const vector<uint8_t>& message, const vector<uint8_t>& tag) {
    vector<uint8_t> expected = hmacSha256(key, message);  @@6
    if (expected.size() != tag.size()) return false;
    uint8_t difference = 0;  // look at every byte, so the time taken gives nothing away
    for (size_t i = 0; i < tag.size(); i++) difference |= expected[i] ^ tag[i];  @@6
    return difference == 0;  @@6
}`,
  c: `
// SHA-256 of n bytes, written to out. The SHA-256 page shows how it works.
void sha256(const uint8_t *data, size_t n, uint8_t out[32]);

void hmac_sha256(const uint8_t *key, size_t key_len, const uint8_t *message, size_t n, uint8_t tag[32]) {
    uint8_t block[64] = {0};  @@1
    if (key_len > 64) sha256(key, key_len, block);  @@0
    else memcpy(block, key, key_len);  @@1

    uint8_t *inner = malloc(64 + n);
    uint8_t outer[64 + 32];
    for (int i = 0; i < 64; i++) {
        inner[i] = block[i] ^ 0x36;  @@2
        outer[i] = block[i] ^ 0x5c;  @@4
    }
    memcpy(inner + 64, message, n);
    sha256(inner, 64 + n, outer + 64);  @@3
    sha256(outer, sizeof outer, tag);  @@5
    free(inner);
}

int verify(const uint8_t *key, size_t key_len, const uint8_t *message, size_t n, const uint8_t tag[32]) {
    uint8_t expected[32];
    hmac_sha256(key, key_len, message, n, expected);  @@6
    uint8_t difference = 0;  // look at every byte, so the time taken gives nothing away
    for (int i = 0; i < 32; i++) difference |= expected[i] ^ tag[i];  @@6
    return difference == 0;  @@6
}`,
};
