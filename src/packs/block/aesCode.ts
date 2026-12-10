// AES-128 encryption as a small program in four languages, and its pseudocode.
// A line ending in "@@N" belongs to line N of the pseudocode (see dsa/code.ts).
// The S-box is built from GF(2^8) arithmetic rather than typed in as a table:
// it keeps the programs short and shows where the numbers come from.

import type { Sources } from '../../dsa/code';

export const aesPseudocode = [
  'expand the 16-byte key into 44 words: round keys 0 to 10',
  '  a word that starts a round key: RotWord, SubWord, XOR Rcon',
  'copy the 16 input bytes into the 4 by 4 state, column by column',
  'AddRoundKey: XOR the state with round key 0',
  'for round = 1 to 10:',
  '  SubBytes: replace every byte b with S-box[b]',
  '  ShiftRows: turn row r left by r places',
  '  if round < 10: MixColumns: multiply each column by the fixed matrix',
  '  AddRoundKey: XOR the state with round key [round]',
  'read the state out column by column: the ciphertext',
];

export const aesCode: Sources = {
  python: `
def xtime(a):
    return ((a << 1) ^ 0x1B) & 0xFF if a & 0x80 else a << 1

def mul(a, b):  # multiply in GF(2^8)
    p = 0
    while b:
        if b & 1:
            p ^= a
        a, b = xtime(a), b >> 1
    return p

def make_sbox():  # inverse in GF(2^8), then the affine step
    box = []
    for x in range(256):
        inv = next((y for y in range(1, 256) if mul(x, y) == 1), 0)
        s = inv
        for i in range(1, 5):
            s ^= ((inv << i) | (inv >> (8 - i))) & 0xFF
        box.append(s ^ 0x63)
    return box

SBOX = make_sbox()
MIX = [[2, 3, 1, 1], [1, 2, 3, 1], [1, 1, 2, 3], [3, 1, 1, 2]]

def expand_key(key):
    w = [key[i:i + 4] for i in range(0, 16, 4)]  @@0
    rcon = 1
    for i in range(4, 44):  @@0
        t = list(w[i - 1])
        if i % 4 == 0:  @@1
            t = [SBOX[b] for b in t[1:] + t[:1]]  @@1
            t[0] ^= rcon  @@1
            rcon = xtime(rcon)
        w.append([a ^ b for a, b in zip(w[i - 4], t)])  @@0
    return w

def add_round_key(s, w, r):
    return [b ^ w[4 * r + i // 4][i % 4] for i, b in enumerate(s)]

# s[r + 4 * c] holds row r, column c of the state.
def encrypt(block, key):
    w = expand_key(key)  @@0
    s = list(block)  @@2
    s = add_round_key(s, w, 0)  @@3
    for rnd in range(1, 11):  @@4
        s = [SBOX[b] for b in s]  @@5
        s = [s[i % 4 + 4 * ((i // 4 + i % 4) % 4)] for i in range(16)]  @@6
        if rnd < 10:  @@7
            for c in range(0, 16, 4):  @@7
                a = s[c:c + 4]  @@7
                s[c:c + 4] = [mul(m[0], a[0]) ^ mul(m[1], a[1]) ^ mul(m[2], a[2]) ^ mul(m[3], a[3]) for m in MIX]  @@7
        s = add_round_key(s, w, rnd)  @@8
    return s  @@9`,

  java: `
static int xtime(int a) {
    return ((a << 1) ^ ((a & 0x80) != 0 ? 0x1B : 0)) & 0xFF;
}

// Multiplies two bytes in GF(2^8).
static int mul(int a, int b) {
    int p = 0;
    for (; b != 0; b >>= 1, a = xtime(a)) if ((b & 1) != 0) p ^= a;
    return p;
}

static final int[] SBOX = new int[256];
static {  // inverse in GF(2^8), then the affine step
    for (int x = 0; x < 256; x++) {
        int inv = 0;
        for (int y = 1; y < 256; y++) if (mul(x, y) == 1) inv = y;
        int s = inv;
        for (int i = 1; i <= 4; i++) s ^= ((inv << i) | (inv >> (8 - i))) & 0xFF;
        SBOX[x] = s ^ 0x63;
    }
}
static final int[][] MIX = {{2, 3, 1, 1}, {1, 2, 3, 1}, {1, 1, 2, 3}, {3, 1, 1, 2}};

static int[][] expandKey(int[] key) {
    int[][] w = new int[44][4];
    for (int i = 0; i < 16; i++) w[i / 4][i % 4] = key[i];  @@0
    int rcon = 1;
    for (int i = 4; i < 44; i++) {  @@0
        int[] t = w[i - 1].clone();
        if (i % 4 == 0) {  @@1
            t = new int[] {SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]};  @@1
            rcon = xtime(rcon);
        }
        for (int j = 0; j < 4; j++) w[i][j] = w[i - 4][j] ^ t[j];  @@0
    }
    return w;
}

static void addRoundKey(int[] s, int[][] w, int r) {
    for (int i = 0; i < 16; i++) s[i] ^= w[4 * r + i / 4][i % 4];
}

// s[r + 4 * c] holds row r, column c of the state.
static int[] encrypt(int[] block, int[] key) {
    int[][] w = expandKey(key);  @@0
    int[] s = block.clone();  @@2
    addRoundKey(s, w, 0);  @@3
    for (int round = 1; round <= 10; round++) {  @@4
        for (int i = 0; i < 16; i++) s[i] = SBOX[s[i]];  @@5
        int[] t = new int[16];  @@6
        for (int i = 0; i < 16; i++) t[i] = s[i % 4 + 4 * ((i / 4 + i % 4) % 4)];  @@6
        s = t;  @@6
        if (round < 10) {  @@7
            for (int c = 0; c < 16; c += 4) {  @@7
                int[] a = {s[c], s[c + 1], s[c + 2], s[c + 3]};  @@7
                for (int r = 0; r < 4; r++)  @@7
                    s[c + r] = mul(MIX[r][0], a[0]) ^ mul(MIX[r][1], a[1]) ^ mul(MIX[r][2], a[2]) ^ mul(MIX[r][3], a[3]);  @@7
            }
        }
        addRoundKey(s, w, round);  @@8
    }
    return s;  @@9
}`,

  cpp: `
int xtime(int a) {
    return ((a << 1) ^ ((a & 0x80) ? 0x1B : 0)) & 0xFF;
}

// Multiplies two bytes in GF(2^8).
int mul(int a, int b) {
    int p = 0;
    for (; b != 0; b >>= 1, a = xtime(a)) if (b & 1) p ^= a;
    return p;
}

// The S-box: the inverse in GF(2^8), then the affine step.
vector<int> makeSbox() {
    vector<int> box(256);
    for (int x = 0; x < 256; x++) {
        int inv = 0;
        for (int y = 1; y < 256; y++) if (mul(x, y) == 1) inv = y;
        int s = inv;
        for (int i = 1; i <= 4; i++) s ^= ((inv << i) | (inv >> (8 - i))) & 0xFF;
        box[x] = s ^ 0x63;
    }
    return box;
}
const vector<int> SBOX = makeSbox();
const int MIX[4][4] = {{2, 3, 1, 1}, {1, 2, 3, 1}, {1, 1, 2, 3}, {3, 1, 1, 2}};

vector<array<int, 4>> expandKey(const vector<int>& key) {
    vector<array<int, 4>> w(44);
    for (int i = 0; i < 16; i++) w[i / 4][i % 4] = key[i];  @@0
    int rcon = 1;
    for (int i = 4; i < 44; i++) {  @@0
        array<int, 4> t = w[i - 1];
        if (i % 4 == 0) {  @@1
            t = {SBOX[t[1]] ^ rcon, SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]};  @@1
            rcon = xtime(rcon);
        }
        for (int j = 0; j < 4; j++) w[i][j] = w[i - 4][j] ^ t[j];  @@0
    }
    return w;
}

void addRoundKey(vector<int>& s, const vector<array<int, 4>>& w, int r) {
    for (int i = 0; i < 16; i++) s[i] ^= w[4 * r + i / 4][i % 4];
}

// s[r + 4 * c] holds row r, column c of the state.
vector<int> encrypt(const vector<int>& block, const vector<int>& key) {
    vector<array<int, 4>> w = expandKey(key);  @@0
    vector<int> s = block;  @@2
    addRoundKey(s, w, 0);  @@3
    for (int round = 1; round <= 10; round++) {  @@4
        for (int& b : s) b = SBOX[b];  @@5
        vector<int> t(16);  @@6
        for (int i = 0; i < 16; i++) t[i] = s[i % 4 + 4 * ((i / 4 + i % 4) % 4)];  @@6
        s = t;  @@6
        if (round < 10) {  @@7
            for (int c = 0; c < 16; c += 4) {  @@7
                int a[4] = {s[c], s[c + 1], s[c + 2], s[c + 3]};  @@7
                for (int r = 0; r < 4; r++)  @@7
                    s[c + r] = mul(MIX[r][0], a[0]) ^ mul(MIX[r][1], a[1]) ^ mul(MIX[r][2], a[2]) ^ mul(MIX[r][3], a[3]);  @@7
            }
        }
        addRoundKey(s, w, round);  @@8
    }
    return s;  @@9
}`,

  c: `
int xtime(int a) {
    return ((a << 1) ^ ((a & 0x80) ? 0x1B : 0)) & 0xFF;
}

// Multiplies two bytes in GF(2^8).
int mul(int a, int b) {
    int p = 0;
    for (; b != 0; b >>= 1, a = xtime(a)) if (b & 1) p ^= a;
    return p;
}

int SBOX[256];
const int MIX[4][4] = {{2, 3, 1, 1}, {1, 2, 3, 1}, {1, 1, 2, 3}, {3, 1, 1, 2}};

// The S-box: the inverse in GF(2^8), then the affine step.
void make_sbox(void) {
    for (int x = 0; x < 256; x++) {
        int inv = 0;
        for (int y = 1; y < 256; y++) if (mul(x, y) == 1) inv = y;
        int s = inv;
        for (int i = 1; i <= 4; i++) s ^= ((inv << i) | (inv >> (8 - i))) & 0xFF;
        SBOX[x] = s ^ 0x63;
    }
}

void expand_key(const int key[16], int w[44][4]) {
    for (int i = 0; i < 16; i++) w[i / 4][i % 4] = key[i];  @@0
    int rcon = 1;
    for (int i = 4; i < 44; i++) {  @@0
        int t[4] = {w[i - 1][0], w[i - 1][1], w[i - 1][2], w[i - 1][3]};
        if (i % 4 == 0) {  @@1
            int first = t[0];  @@1
            t[0] = SBOX[t[1]] ^ rcon; t[1] = SBOX[t[2]]; t[2] = SBOX[t[3]]; t[3] = SBOX[first];  @@1
            rcon = xtime(rcon);
        }
        for (int j = 0; j < 4; j++) w[i][j] = w[i - 4][j] ^ t[j];  @@0
    }
}

void add_round_key(int s[16], int w[44][4], int r) {
    for (int i = 0; i < 16; i++) s[i] ^= w[4 * r + i / 4][i % 4];
}

// s[r + 4 * c] holds row r, column c of the state. Call make_sbox() first.
void encrypt(const int block[16], const int key[16], int s[16]) {
    int w[44][4], t[16];
    expand_key(key, w);  @@0
    for (int i = 0; i < 16; i++) s[i] = block[i];  @@2
    add_round_key(s, w, 0);  @@3
    for (int round = 1; round <= 10; round++) {  @@4
        for (int i = 0; i < 16; i++) s[i] = SBOX[s[i]];  @@5
        for (int i = 0; i < 16; i++) t[i] = s[i % 4 + 4 * ((i / 4 + i % 4) % 4)];  @@6
        for (int i = 0; i < 16; i++) s[i] = t[i];  @@6
        if (round < 10) {  @@7
            for (int c = 0; c < 16; c += 4) {  @@7
                int a[4] = {s[c], s[c + 1], s[c + 2], s[c + 3]};  @@7
                for (int r = 0; r < 4; r++)  @@7
                    s[c + r] = mul(MIX[r][0], a[0]) ^ mul(MIX[r][1], a[1]) ^ mul(MIX[r][2], a[2]) ^ mul(MIX[r][3], a[3]);  @@7
            }
        }
        add_round_key(s, w, round);  @@8
    }
    // s now holds the ciphertext, column by column.  @@9
}`,
};
