// Simplified DES as a small program in four languages, and its pseudocode.
// A line ending in "@@N" belongs to line N of the pseudocode (see dsa/code.ts).

import type { Sources } from '../../dsa/code';

export const sdesPseudocode = [
  'shuffle the key with P10 and cut it into two halves',
  'turn each half left by 1, then pick 8 bits with P8: round key K1',
  'turn each half left by 2 more, then pick 8 bits with P8: round key K2',
  'shuffle the block with IP and cut it into L and R',
  'for each round key (K1 then K2 to encrypt, K2 then K1 to decrypt):',
  '  stretch R to 8 bits with E/P and XOR it with the round key',
  '  look up the left 4 bits in S0 and the right 4 bits in S1',
  '  shuffle the 4 answer bits with P4 and XOR them into L',
  '  after the first round only: swap L and R',
  'join L and R and shuffle with the inverse of IP',
];

export const sdesCode: Sources = {
  python: `
P10 = [3, 5, 2, 7, 4, 10, 1, 9, 8, 6]
P8 = [6, 3, 7, 4, 8, 5, 10, 9]
IP = [2, 6, 3, 1, 4, 8, 5, 7]
IP_INV = [4, 1, 3, 5, 7, 2, 8, 6]
EP = [4, 1, 2, 3, 2, 3, 4, 1]
P4 = [2, 4, 3, 1]
S0 = [[1, 0, 3, 2], [3, 2, 1, 0], [0, 2, 1, 3], [3, 1, 3, 2]]
S1 = [[0, 1, 2, 3], [2, 0, 1, 3], [3, 0, 1, 0], [2, 1, 0, 3]]

# Entry n of a table means "take bit n", counting from 1.
def permute(bits, table):
    return [bits[n - 1] for n in table]

# Turns each 5-bit half of a 10-bit key left by n places.
def rotate_halves(k, n):
    left, right = k[:5], k[5:]
    return left[n:] + left[:n] + right[n:] + right[:n]

def round_keys(key):
    k = permute(key, P10)  @@0
    k = rotate_halves(k, 1)  @@1
    k1 = permute(k, P8)  @@1
    k = rotate_halves(k, 2)  @@2
    k2 = permute(k, P8)  @@2
    return [k1, k2]

def f(right, key):
    x = [a ^ b for a, b in zip(permute(right, EP), key)]  @@5
    a = S0[x[0] * 2 + x[3]][x[1] * 2 + x[2]]  @@6
    b = S1[x[4] * 2 + x[7]][x[5] * 2 + x[6]]  @@6
    return permute([a >> 1, a & 1, b >> 1, b & 1], P4)  @@7

def sdes(block, key, decrypt=False):
    keys = round_keys(key)
    if decrypt:
        keys.reverse()
    b = permute(block, IP)  @@3
    left, right = b[:4], b[4:]  @@3
    for i in range(2):  @@4
        left = [a ^ t for a, t in zip(left, f(right, keys[i]))]  @@7
        if i == 0:  @@8
            left, right = right, left  @@8
    return permute(left + right, IP_INV)  @@9`,

  java: `
static final int[] P10 = {3, 5, 2, 7, 4, 10, 1, 9, 8, 6};
static final int[] P8 = {6, 3, 7, 4, 8, 5, 10, 9};
static final int[] IP = {2, 6, 3, 1, 4, 8, 5, 7};
static final int[] IP_INV = {4, 1, 3, 5, 7, 2, 8, 6};
static final int[] EP = {4, 1, 2, 3, 2, 3, 4, 1};
static final int[] P4 = {2, 4, 3, 1};
static final int[][] S0 = {{1, 0, 3, 2}, {3, 2, 1, 0}, {0, 2, 1, 3}, {3, 1, 3, 2}};
static final int[][] S1 = {{0, 1, 2, 3}, {2, 0, 1, 3}, {3, 0, 1, 0}, {2, 1, 0, 3}};

// Entry n of a table means "take bit n", counting from 1.
static int[] permute(int[] bits, int[] table) {
    int[] out = new int[table.length];
    for (int i = 0; i < table.length; i++) out[i] = bits[table[i] - 1];
    return out;
}

// Turns each 5-bit half of a 10-bit key left by n places.
static int[] rotateHalves(int[] k, int n) {
    int[] out = new int[10];
    for (int i = 0; i < 5; i++) {
        out[i] = k[(i + n) % 5];
        out[5 + i] = k[5 + (i + n) % 5];
    }
    return out;
}

static int[][] roundKeys(int[] key) {
    int[] k = permute(key, P10);  @@0
    k = rotateHalves(k, 1);  @@1
    int[] k1 = permute(k, P8);  @@1
    k = rotateHalves(k, 2);  @@2
    int[] k2 = permute(k, P8);  @@2
    return new int[][] {k1, k2};
}

static int[] f(int[] right, int[] key) {
    int[] x = permute(right, EP);  @@5
    for (int i = 0; i < 8; i++) x[i] ^= key[i];  @@5
    int a = S0[x[0] * 2 + x[3]][x[1] * 2 + x[2]];  @@6
    int b = S1[x[4] * 2 + x[7]][x[5] * 2 + x[6]];  @@6
    return permute(new int[] {a >> 1, a & 1, b >> 1, b & 1}, P4);  @@7
}

static int[] sdes(int[] block, int[] key, boolean decrypt) {
    int[][] keys = roundKeys(key);
    int[] b = permute(block, IP);  @@3
    for (int round = 0; round < 2; round++) {  @@4
        int[] right = {b[4], b[5], b[6], b[7]};
        int[] t = f(right, keys[decrypt ? 1 - round : round]);
        for (int i = 0; i < 4; i++) b[i] ^= t[i];  @@7
        if (round == 0) {  @@8
            b = new int[] {b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[3]};  @@8
        }
    }
    return permute(b, IP_INV);  @@9
}`,

  cpp: `
const vector<int> P10 = {3, 5, 2, 7, 4, 10, 1, 9, 8, 6};
const vector<int> P8 = {6, 3, 7, 4, 8, 5, 10, 9};
const vector<int> IP = {2, 6, 3, 1, 4, 8, 5, 7};
const vector<int> IP_INV = {4, 1, 3, 5, 7, 2, 8, 6};
const vector<int> EP = {4, 1, 2, 3, 2, 3, 4, 1};
const vector<int> P4 = {2, 4, 3, 1};
const int S0[4][4] = {{1, 0, 3, 2}, {3, 2, 1, 0}, {0, 2, 1, 3}, {3, 1, 3, 2}};
const int S1[4][4] = {{0, 1, 2, 3}, {2, 0, 1, 3}, {3, 0, 1, 0}, {2, 1, 0, 3}};

// Entry n of a table means "take bit n", counting from 1.
vector<int> permute(const vector<int>& bits, const vector<int>& table) {
    vector<int> out;
    for (int n : table) out.push_back(bits[n - 1]);
    return out;
}

// Turns each 5-bit half of a 10-bit key left by n places.
vector<int> rotateHalves(const vector<int>& k, int n) {
    vector<int> out(10);
    for (int i = 0; i < 5; i++) {
        out[i] = k[(i + n) % 5];
        out[5 + i] = k[5 + (i + n) % 5];
    }
    return out;
}

vector<vector<int>> roundKeys(const vector<int>& key) {
    vector<int> k = permute(key, P10);  @@0
    k = rotateHalves(k, 1);  @@1
    vector<int> k1 = permute(k, P8);  @@1
    k = rotateHalves(k, 2);  @@2
    vector<int> k2 = permute(k, P8);  @@2
    return {k1, k2};
}

vector<int> f(const vector<int>& right, const vector<int>& key) {
    vector<int> x = permute(right, EP);  @@5
    for (int i = 0; i < 8; i++) x[i] ^= key[i];  @@5
    int a = S0[x[0] * 2 + x[3]][x[1] * 2 + x[2]];  @@6
    int b = S1[x[4] * 2 + x[7]][x[5] * 2 + x[6]];  @@6
    return permute({a >> 1, a & 1, b >> 1, b & 1}, P4);  @@7
}

vector<int> sdes(const vector<int>& block, const vector<int>& key, bool decrypt) {
    vector<vector<int>> keys = roundKeys(key);
    vector<int> b = permute(block, IP);  @@3
    for (int round = 0; round < 2; round++) {  @@4
        vector<int> right(b.begin() + 4, b.end());
        vector<int> t = f(right, keys[decrypt ? 1 - round : round]);
        for (int i = 0; i < 4; i++) b[i] ^= t[i];  @@7
        if (round == 0) {  @@8
            b = {b[4], b[5], b[6], b[7], b[0], b[1], b[2], b[3]};  @@8
        }
    }
    return permute(b, IP_INV);  @@9
}`,

  c: `
static const int P10[] = {3, 5, 2, 7, 4, 10, 1, 9, 8, 6};
static const int P8[] = {6, 3, 7, 4, 8, 5, 10, 9};
static const int IP[] = {2, 6, 3, 1, 4, 8, 5, 7};
static const int IP_INV[] = {4, 1, 3, 5, 7, 2, 8, 6};
static const int EP[] = {4, 1, 2, 3, 2, 3, 4, 1};
static const int P4[] = {2, 4, 3, 1};
static const int S0[4][4] = {{1, 0, 3, 2}, {3, 2, 1, 0}, {0, 2, 1, 3}, {3, 1, 3, 2}};
static const int S1[4][4] = {{0, 1, 2, 3}, {2, 0, 1, 3}, {3, 0, 1, 0}, {2, 1, 0, 3}};

// Entry n of a table means "take bit n", counting from 1. The table has n entries.
void permute(const int in[], const int table[], int n, int out[]) {
    for (int i = 0; i < n; i++) out[i] = in[table[i] - 1];
}

// Turns each 5-bit half of a 10-bit key left by n places.
void rotate_halves(int k[10], int n) {
    int old[10];
    for (int i = 0; i < 10; i++) old[i] = k[i];
    for (int i = 0; i < 5; i++) {
        k[i] = old[(i + n) % 5];
        k[5 + i] = old[5 + (i + n) % 5];
    }
}

void round_keys(const int key[10], int k1[8], int k2[8]) {
    int k[10];
    permute(key, P10, 10, k);  @@0
    rotate_halves(k, 1);  @@1
    permute(k, P8, 8, k1);  @@1
    rotate_halves(k, 2);  @@2
    permute(k, P8, 8, k2);  @@2
}

void f(const int right[4], const int key[8], int out[4]) {
    int x[8];
    permute(right, EP, 8, x);  @@5
    for (int i = 0; i < 8; i++) x[i] ^= key[i];  @@5
    int a = S0[x[0] * 2 + x[3]][x[1] * 2 + x[2]];  @@6
    int b = S1[x[4] * 2 + x[7]][x[5] * 2 + x[6]];  @@6
    int s[4] = {a >> 1, a & 1, b >> 1, b & 1};
    permute(s, P4, 4, out);  @@7
}

void sdes(const int block[8], const int key[10], int decrypt, int out[8]) {
    int keys[2][8], b[8], t[4];
    round_keys(key, keys[0], keys[1]);
    permute(block, IP, 8, b);  @@3
    for (int round = 0; round < 2; round++) {  @@4
        f(b + 4, keys[decrypt ? 1 - round : round], t);
        for (int i = 0; i < 4; i++) b[i] ^= t[i];  @@7
        if (round == 0) {  @@8
            for (int i = 0; i < 4; i++) { int tmp = b[i]; b[i] = b[i + 4]; b[i + 4] = tmp; }  @@8
        }
    }
    permute(b, IP_INV, 8, out);  @@9
}`,
};
