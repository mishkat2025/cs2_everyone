// ChaCha20 as a small program in Python, Java, C++ and C, following RFC 8439.
// A line that ends in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const chachaPseudocode = [
  'state ← 4 constants, 8 key words, counter, 3 nonce words',
  'QR(a, b, c, d):',
  '  a ← a + b;  d ← d XOR a;  d ← d <<< 16',
  '  c ← c + d;  b ← b XOR c;  b ← b <<< 12',
  '  a ← a + b;  d ← d XOR a;  d ← d <<< 8',
  '  c ← c + d;  b ← b XOR c;  b ← b <<< 7',
  'w ← state; repeat 10 times:',
  '  column round: QR(0,4,8,12) QR(1,5,9,13) QR(2,6,10,14) QR(3,7,11,15)',
  '  diagonal round: QR(0,5,10,15) QR(1,6,11,12) QR(2,7,8,13) QR(3,4,9,14)',
  'w[k] ← w[k] + state[k] for each of the 16 words',
  'keystream ← the 16 words as 64 bytes, lowest byte first',
  'ciphertext ← message XOR keystream; the next 64 bytes use counter + 1',
];

export const chachaSources: Sources = {
  python: `
M = 0xFFFFFFFF  # keeps every sum to 32 bits

def rotl(x, r):
    return ((x << r) | (x >> (32 - r))) & M

def quarter_round(s, a, b, c, d):  @@1
    s[a] = (s[a] + s[b]) & M; s[d] = rotl(s[d] ^ s[a], 16)  @@2
    s[c] = (s[c] + s[d]) & M; s[b] = rotl(s[b] ^ s[c], 12)  @@3
    s[a] = (s[a] + s[b]) & M; s[d] = rotl(s[d] ^ s[a], 8)  @@4
    s[c] = (s[c] + s[d]) & M; s[b] = rotl(s[b] ^ s[c], 7)  @@5

def words(b):  # 4 bytes, lowest first, make one word
    return [int.from_bytes(b[i:i + 4], "little") for i in range(0, len(b), 4)]

def block(key, counter, nonce):  # key: 32 bytes, nonce: 12 bytes
    state = [0x61707865, 0x3320646E, 0x79622D32, 0x6B206574]  @@0
    state += words(key) + [counter] + words(nonce)  @@0
    w = list(state)  @@6
    for _ in range(10):  @@6
        quarter_round(w, 0, 4, 8, 12); quarter_round(w, 1, 5, 9, 13)  @@7
        quarter_round(w, 2, 6, 10, 14); quarter_round(w, 3, 7, 11, 15)  @@7
        quarter_round(w, 0, 5, 10, 15); quarter_round(w, 1, 6, 11, 12)  @@8
        quarter_round(w, 2, 7, 8, 13); quarter_round(w, 3, 4, 9, 14)  @@8
    out = [(w[k] + state[k]) & M for k in range(16)]  @@9
    return b"".join(x.to_bytes(4, "little") for x in out)  @@10

def encrypt(key, counter, nonce, message):
    out = bytearray()
    for i in range(0, len(message), 64):  @@11
        stream = block(key, counter + i // 64, nonce)  @@11
        out += bytes(m ^ k for m, k in zip(message[i:i + 64], stream))  @@11
    return bytes(out)`,
  java: `
static void quarterRound(int[] s, int a, int b, int c, int d) {  @@1
    s[a] += s[b]; s[d] = Integer.rotateLeft(s[d] ^ s[a], 16);  @@2
    s[c] += s[d]; s[b] = Integer.rotateLeft(s[b] ^ s[c], 12);  @@3
    s[a] += s[b]; s[d] = Integer.rotateLeft(s[d] ^ s[a], 8);  @@4
    s[c] += s[d]; s[b] = Integer.rotateLeft(s[b] ^ s[c], 7);  @@5
}

// Four bytes, lowest first, make one word.
static int word(byte[] b, int i) {
    return (b[i] & 0xFF) | (b[i + 1] & 0xFF) << 8
         | (b[i + 2] & 0xFF) << 16 | (b[i + 3] & 0xFF) << 24;
}

static byte[] block(byte[] key, int counter, byte[] nonce) {
    int[] state = {0x61707865, 0x3320646E, 0x79622D32, 0x6B206574,  @@0
        0, 0, 0, 0, 0, 0, 0, 0, counter, 0, 0, 0};  @@0
    for (int k = 0; k < 8; k++) state[4 + k] = word(key, 4 * k);  @@0
    for (int k = 0; k < 3; k++) state[13 + k] = word(nonce, 4 * k);  @@0
    int[] w = state.clone();  @@6
    for (int r = 0; r < 10; r++) {  @@6
        quarterRound(w, 0, 4, 8, 12); quarterRound(w, 1, 5, 9, 13);  @@7
        quarterRound(w, 2, 6, 10, 14); quarterRound(w, 3, 7, 11, 15);  @@7
        quarterRound(w, 0, 5, 10, 15); quarterRound(w, 1, 6, 11, 12);  @@8
        quarterRound(w, 2, 7, 8, 13); quarterRound(w, 3, 4, 9, 14);  @@8
    }
    byte[] out = new byte[64];
    for (int k = 0; k < 16; k++) {
        int x = w[k] + state[k];  @@9
        for (int b = 0; b < 4; b++) out[4 * k + b] = (byte) (x >>> (8 * b));  @@10
    }
    return out;
}

static byte[] encrypt(byte[] key, int counter, byte[] nonce, byte[] message) {
    byte[] out = new byte[message.length];
    byte[] stream = null;
    for (int i = 0; i < message.length; i++) {  @@11
        if (i % 64 == 0) stream = block(key, counter + i / 64, nonce);  @@11
        out[i] = (byte) (message[i] ^ stream[i % 64]);  @@11
    }
    return out;
}`,
  cpp: `
uint32_t rotl(uint32_t x, int r) { return (x << r) | (x >> (32 - r)); }

void quarterRound(uint32_t s[16], int a, int b, int c, int d) {  @@1
    s[a] += s[b]; s[d] = rotl(s[d] ^ s[a], 16);  @@2
    s[c] += s[d]; s[b] = rotl(s[b] ^ s[c], 12);  @@3
    s[a] += s[b]; s[d] = rotl(s[d] ^ s[a], 8);  @@4
    s[c] += s[d]; s[b] = rotl(s[b] ^ s[c], 7);  @@5
}

// Four bytes, lowest first, make one word.
uint32_t word(const uint8_t* b) {
    return b[0] | b[1] << 8 | b[2] << 16 | (uint32_t)b[3] << 24;
}

vector<uint8_t> block(const uint8_t key[32], uint32_t counter,
                      const uint8_t nonce[12]) {
    uint32_t state[16] = {0x61707865, 0x3320646E, 0x79622D32, 0x6B206574};  @@0
    for (int k = 0; k < 8; k++) state[4 + k] = word(key + 4 * k);  @@0
    state[12] = counter;  @@0
    for (int k = 0; k < 3; k++) state[13 + k] = word(nonce + 4 * k);  @@0
    uint32_t w[16];
    copy(state, state + 16, w);  @@6
    for (int r = 0; r < 10; r++) {  @@6
        quarterRound(w, 0, 4, 8, 12); quarterRound(w, 1, 5, 9, 13);  @@7
        quarterRound(w, 2, 6, 10, 14); quarterRound(w, 3, 7, 11, 15);  @@7
        quarterRound(w, 0, 5, 10, 15); quarterRound(w, 1, 6, 11, 12);  @@8
        quarterRound(w, 2, 7, 8, 13); quarterRound(w, 3, 4, 9, 14);  @@8
    }
    vector<uint8_t> out(64);
    for (int k = 0; k < 16; k++) {
        uint32_t x = w[k] + state[k];  @@9
        for (int b = 0; b < 4; b++) out[4 * k + b] = (uint8_t)(x >> (8 * b));  @@10
    }
    return out;
}

vector<uint8_t> encrypt(const uint8_t key[32], uint32_t counter, const uint8_t nonce[12],
                        const vector<uint8_t>& message) {
    vector<uint8_t> out(message.size()), stream;
    for (size_t i = 0; i < message.size(); i++) {  @@11
        if (i % 64 == 0) stream = block(key, counter + (uint32_t)(i / 64), nonce);  @@11
        out[i] = message[i] ^ stream[i % 64];  @@11
    }
    return out;
}`,
  c: `
uint32_t rotl(uint32_t x, int r) { return (x << r) | (x >> (32 - r)); }

void quarter_round(uint32_t s[16], int a, int b, int c, int d) {  @@1
    s[a] += s[b]; s[d] = rotl(s[d] ^ s[a], 16);  @@2
    s[c] += s[d]; s[b] = rotl(s[b] ^ s[c], 12);  @@3
    s[a] += s[b]; s[d] = rotl(s[d] ^ s[a], 8);  @@4
    s[c] += s[d]; s[b] = rotl(s[b] ^ s[c], 7);  @@5
}

// Four bytes, lowest first, make one word.
uint32_t word(const uint8_t *b) {
    return b[0] | b[1] << 8 | b[2] << 16 | (uint32_t)b[3] << 24;
}

// Writes the 64 keystream bytes of one block to out.
void block(const uint8_t key[32], uint32_t counter, const uint8_t nonce[12],
           uint8_t out[64]) {
    uint32_t state[16] = {0x61707865, 0x3320646E, 0x79622D32, 0x6B206574};  @@0
    for (int k = 0; k < 8; k++) state[4 + k] = word(key + 4 * k);  @@0
    state[12] = counter;  @@0
    for (int k = 0; k < 3; k++) state[13 + k] = word(nonce + 4 * k);  @@0
    uint32_t w[16];
    memcpy(w, state, sizeof w);  @@6
    for (int r = 0; r < 10; r++) {  @@6
        quarter_round(w, 0, 4, 8, 12); quarter_round(w, 1, 5, 9, 13);  @@7
        quarter_round(w, 2, 6, 10, 14); quarter_round(w, 3, 7, 11, 15);  @@7
        quarter_round(w, 0, 5, 10, 15); quarter_round(w, 1, 6, 11, 12);  @@8
        quarter_round(w, 2, 7, 8, 13); quarter_round(w, 3, 4, 9, 14);  @@8
    }
    for (int k = 0; k < 16; k++) {
        uint32_t x = w[k] + state[k];  @@9
        for (int b = 0; b < 4; b++) out[4 * k + b] = (uint8_t)(x >> (8 * b));  @@10
    }
}

void encrypt(const uint8_t key[32], uint32_t counter, const uint8_t nonce[12],
             const uint8_t *message, size_t len, uint8_t *out) {
    uint8_t stream[64];
    for (size_t i = 0; i < len; i++) {  @@11
        if (i % 64 == 0) block(key, counter + (uint32_t)(i / 64), nonce, stream);  @@11
        out[i] = message[i] ^ stream[i % 64];  @@11
    }
}`,
};
