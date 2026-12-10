// The length extension attack in four languages, and the server's check it
// fools. The "@@N" markers tie each line to a line of extensionPseudocode in
// lengthExtension.ts.
//
// No standard library lets a hash carry on from a given state, so every sample
// expects compress(state, block) from the SHA-256 page: it mixes one 64-byte
// block into the eight state words. C and C++ also expect its sha256.

import type { Sources } from '../../dsa/code';

export const extensionSources: Sources = {
  python: `
import hashlib, struct

def make_tag(secret, message):  # the weak tag this attack breaks
    # SHA-256 pads, mixes in each 64-byte block, and hands back its final state  @@2
    return hashlib.sha256(secret + message).digest()  @@0

def padding(length):  # what SHA-256 adds after length bytes  @@1
    zeros = (55 - length) % 64  @@1
    return b'\\x80' + bytes(zeros) + struct.pack('>Q', length * 8)  @@1

def extend(tag, secret_len, message, extra):
    state = list(struct.unpack('>8I', tag))  @@3
    pad = padding(secret_len + len(message))  @@4
    forged = message + pad + extra  @@5
    tail = extra + padding(secret_len + len(forged))  @@6
    for i in range(0, len(tail), 64):  @@6
        state = compress(state, tail[i:i + 64])  @@6
    return forged, struct.pack('>8I', *state)  @@7

def server_accepts(secret, message, tag):
    return make_tag(secret, message) == tag  @@8`,
  java: `
static byte[] makeTag(byte[] secret, byte[] message) throws Exception {
    MessageDigest sha = MessageDigest.getInstance("SHA-256");
    sha.update(secret);
    // SHA-256 pads, mixes in each 64-byte block, and hands back its final state  @@2
    return sha.digest(message);  @@0
}

// What SHA-256 adds after length bytes.
static byte[] padding(long length) {
    int zeros = (int) Math.floorMod(55 - length, 64L);  @@1
    ByteBuffer pad = ByteBuffer.allocate(1 + zeros + 8);  @@1
    pad.put((byte) 0x80).put(new byte[zeros]).putLong(length * 8);  @@1
    return pad.array();
}

// Returns the forged message and its forged tag.
static byte[][] extend(byte[] tag, int secretLen, byte[] message, byte[] extra) {
    int[] state = new int[8];
    ByteBuffer.wrap(tag).asIntBuffer().get(state);  @@3
    byte[] pad = padding(secretLen + message.length);  @@4
    byte[] forged = ByteBuffer.allocate(message.length + pad.length + extra.length)
        .put(message).put(pad).put(extra).array();  @@5
    byte[] end = padding(secretLen + forged.length);
    byte[] tail = ByteBuffer.allocate(extra.length + end.length).put(extra).put(end).array();  @@6
    for (int i = 0; i < tail.length; i += 64)  @@6
        state = compress(state, Arrays.copyOfRange(tail, i, i + 64));  @@6
    ByteBuffer out = ByteBuffer.allocate(32);
    out.asIntBuffer().put(state);  @@7
    return new byte[][] { forged, out.array() };  @@7
}

static boolean serverAccepts(byte[] secret, byte[] message, byte[] tag) throws Exception {
    return MessageDigest.isEqual(makeTag(secret, message), tag);  @@8
}`,
  cpp: `
using Bytes = vector<uint8_t>;
// From the SHA-256 page: plain SHA-256, and the step that mixes in one block.
Bytes sha256(const Bytes& data);
void compress(uint32_t state[8], const uint8_t block[64]);

Bytes makeTag(const Bytes& secret, const Bytes& message) {
    Bytes data = secret;
    data.insert(data.end(), message.begin(), message.end());
    // SHA-256 pads, mixes in each 64-byte block, and hands back its final state  @@2
    return sha256(data);  @@0
}

// What SHA-256 adds after length bytes.
Bytes padding(uint64_t length) {
    Bytes pad{0x80};  @@1
    pad.resize(1 + (55 - length % 64 + 64) % 64, 0);  @@1
    for (int i = 7; i >= 0; i--) pad.push_back((uint8_t)((length * 8) >> (8 * i)));  @@1
    return pad;
}

// Returns the forged message and its forged tag.
pair<Bytes, Bytes> extend(const Bytes& tag, size_t secretLen, const Bytes& message, const Bytes& extra) {
    uint32_t state[8];
    for (int i = 0; i < 8; i++)  @@3
        state[i] = (uint32_t)tag[4 * i] << 24 | tag[4 * i + 1] << 16 | tag[4 * i + 2] << 8 | tag[4 * i + 3];  @@3
    Bytes pad = padding(secretLen + message.size());  @@4
    Bytes forged = message;  @@5
    forged.insert(forged.end(), pad.begin(), pad.end());  @@5
    forged.insert(forged.end(), extra.begin(), extra.end());  @@5
    Bytes tail = extra, end = padding(secretLen + forged.size());  @@6
    tail.insert(tail.end(), end.begin(), end.end());  @@6
    for (size_t i = 0; i < tail.size(); i += 64) compress(state, &tail[i]);  @@6
    Bytes forgedTag;
    for (uint32_t word : state)  @@7
        for (int s = 24; s >= 0; s -= 8) forgedTag.push_back((uint8_t)(word >> s));  @@7
    return {forged, forgedTag};  @@7
}

bool serverAccepts(const Bytes& secret, const Bytes& message, const Bytes& tag) {
    return makeTag(secret, message) == tag;  @@8
}`,
  c: `
// From the SHA-256 page: plain SHA-256, and the step that mixes in one block.
void sha256(const uint8_t *data, size_t n, uint8_t out[32]);
void compress(uint32_t state[8], const uint8_t block[64]);

// What SHA-256 adds after length bytes. Writes it to pad and returns its size.
size_t padding(uint64_t length, uint8_t pad[72]) {
    size_t zeros = (55 - length % 64 + 64) % 64;  @@1
    pad[0] = 0x80;  @@1
    memset(pad + 1, 0, zeros);  @@1
    for (int i = 0; i < 8; i++) pad[1 + zeros + i] = (uint8_t)((length * 8) >> (56 - 8 * i));  @@1
    return 1 + zeros + 8;
}

// Writes the forged message (returning its size) and the forged tag.
size_t extend(const uint8_t tag[32], size_t secret_len, const uint8_t *message, size_t n,
              const uint8_t *extra, size_t e, uint8_t *forged, uint8_t forged_tag[32]) {
    uint32_t state[8];
    for (int i = 0; i < 8; i++)  @@3
        state[i] = (uint32_t)tag[4*i] << 24 | (uint32_t)tag[4*i+1] << 16 | (uint32_t)tag[4*i+2] << 8 | tag[4*i+3];  @@3
    uint8_t pad[72], tail[136];
    size_t p = padding(secret_len + n, pad);  @@4
    memcpy(forged, message, n);  @@5
    memcpy(forged + n, pad, p);  @@5
    memcpy(forged + n + p, extra, e);  @@5
    memcpy(tail, extra, e);  @@6
    size_t t = e + padding(secret_len + n + p + e, tail + e);  @@6
    for (size_t i = 0; i < t; i += 64) compress(state, tail + i);  @@6
    for (int i = 0; i < 32; i++) forged_tag[i] = (uint8_t)(state[i / 4] >> (24 - 8 * (i % 4)));  @@7
    return n + p + e;  @@7
}

int server_accepts(const uint8_t *secret, size_t s, const uint8_t *message, size_t n, const uint8_t tag[32]) {
    uint8_t data[256], expected[32];
    memcpy(data, secret, s);
    memcpy(data + s, message, n);
    // SHA-256 pads, mixes in each 64-byte block, and hands back its final state  @@2
    sha256(data, s + n, expected);  @@0
    return memcmp(expected, tag, 32) == 0;  @@8
}`,
};

/** The vulnerable tag and the HMAC fix, in four languages. */
export const fixSources: Sources = {
  python: `
import hashlib, hmac

# Weak: the tag is SHA-256's final state, so it can be extended.
def weak_tag(secret, message):
    return hashlib.sha256(secret + message).digest()

# Fixed: HMAC. Compare tags in constant time as well.
def tag(secret, message):
    return hmac.new(secret, message, hashlib.sha256).digest()

def accepts(secret, message, received):
    return hmac.compare_digest(tag(secret, message), received)`,
  java: `
// Weak: the tag is SHA-256's final state, so it can be extended.
static byte[] weakTag(byte[] secret, byte[] message) throws Exception {
    MessageDigest sha = MessageDigest.getInstance("SHA-256");
    sha.update(secret);
    return sha.digest(message);
}

// Fixed: HMAC. Compare tags in constant time as well.
static byte[] tag(byte[] secret, byte[] message) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(secret, "HmacSHA256"));
    return mac.doFinal(message);
}

static boolean accepts(byte[] secret, byte[] message, byte[] received) throws Exception {
    return MessageDigest.isEqual(tag(secret, message), received);
}`,
  cpp: `
using Bytes = vector<uint8_t>;
Bytes sha256(const Bytes& data);  // from the SHA-256 page
Bytes hmacSha256(Bytes key, const Bytes& message);  // from the HMAC page

// Weak: the tag is SHA-256's final state, so it can be extended.
Bytes weakTag(Bytes secret, const Bytes& message) {
    secret.insert(secret.end(), message.begin(), message.end());
    return sha256(secret);
}

// Fixed: HMAC. Compare every byte, so the time taken gives nothing away.
bool accepts(const Bytes& secret, const Bytes& message, const Bytes& received) {
    Bytes expected = hmacSha256(secret, message);
    if (received.size() != expected.size()) return false;
    uint8_t difference = 0;
    for (size_t i = 0; i < expected.size(); i++) difference |= expected[i] ^ received[i];
    return difference == 0;
}`,
  c: `
void sha256(const uint8_t *data, size_t n, uint8_t out[32]);  // from the SHA-256 page
void hmac_sha256(const uint8_t *key, size_t k, const uint8_t *msg, size_t n, uint8_t tag[32]);  // HMAC page

// Weak: the tag is SHA-256's final state, so it can be extended.
void weak_tag(const uint8_t *secret, size_t s, const uint8_t *msg, size_t n, uint8_t tag[32]) {
    uint8_t data[256];
    memcpy(data, secret, s);
    memcpy(data + s, msg, n);
    sha256(data, s + n, tag);
}

// Fixed: HMAC. Compare every byte, so the time taken gives nothing away.
int accepts(const uint8_t *secret, size_t s, const uint8_t *msg, size_t n, const uint8_t received[32]) {
    uint8_t expected[32], difference = 0;
    hmac_sha256(secret, s, msg, n, expected);
    for (int i = 0; i < 32; i++) difference |= expected[i] ^ received[i];
    return difference == 0;
}`,
};
