// Hamming(7,4) as small programs in Python, Java, C++ and C: encoding four
// bits, and decoding with the syndrome. Positions are numbered 1 to 7, so
// index 0 of each array is left unused. A line ending in "@@N" belongs to
// line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const hammingPseudocode = [
  'put d1 d2 d3 d4 at positions 3, 5, 6, 7',
  'for p in 1, 2, 4: set position p so that the positions it covers hold an even number of 1s',
  '(8,4) only: set p0 so that all eight bits hold an even number of 1s',
  'receiver: for p in 1, 2, 4: if the positions p covers hold an odd number of 1s, add p to the syndrome',
  '(8,4) only: check whether all eight bits still hold an even number of 1s',
  'the syndrome is the position of the flipped bit; 0 means none',
  'if it names a position: flip that bit back',
  'read the data from positions 3, 5, 6, 7',
];

export const hammingSources: Sources = {
  python: `
# Position i is covered by parity bit p when i & p is not 0.
def encode(d):
    c = [0] * 8
    c[3], c[5], c[6], c[7] = d  @@0
    for p in (1, 2, 4):
        ones = sum(c[i] for i in range(1, 8) if i & p and i != p)  @@1
        c[p] = ones % 2  @@1
    return c

def decode(c):
    c = list(c)
    syndrome = 0
    for p in (1, 2, 4):
        ones = sum(c[i] for i in range(1, 8) if i & p)  @@3
        if ones % 2 == 1:
            syndrome += p  @@3
    if syndrome != 0:  @@5
        c[syndrome] ^= 1  @@6
    return [c[3], c[5], c[6], c[7]], syndrome  @@7`,
  java: `
// Position i is covered by parity bit p when (i & p) is not 0.
static int[] encode(int[] d) {
    int[] c = new int[8];
    c[3] = d[0]; c[5] = d[1]; c[6] = d[2]; c[7] = d[3];  @@0
    for (int p = 1; p <= 4; p *= 2) {
        int ones = 0;
        for (int i = 1; i <= 7; i++) {
            if ((i & p) != 0 && i != p) ones += c[i];  @@1
        }
        c[p] = ones % 2;  @@1
    }
    return c;
}

// Corrects c in place, fills data, and returns the syndrome.
static int decode(int[] c, int[] data) {
    int syndrome = 0;
    for (int p = 1; p <= 4; p *= 2) {
        int ones = 0;
        for (int i = 1; i <= 7; i++) {
            if ((i & p) != 0) ones += c[i];  @@3
        }
        if (ones % 2 == 1) syndrome += p;  @@3
    }
    if (syndrome != 0) {  @@5
        c[syndrome] ^= 1;  @@6
    }
    data[0] = c[3]; data[1] = c[5]; data[2] = c[6]; data[3] = c[7];  @@7
    return syndrome;
}`,
  cpp: `
// Position i is covered by parity bit p when (i & p) is not 0.
vector<int> encode(const vector<int>& d) {
    vector<int> c(8, 0);
    c[3] = d[0]; c[5] = d[1]; c[6] = d[2]; c[7] = d[3];  @@0
    for (int p = 1; p <= 4; p *= 2) {
        int ones = 0;
        for (int i = 1; i <= 7; i++) {
            if ((i & p) != 0 && i != p) ones += c[i];  @@1
        }
        c[p] = ones % 2;  @@1
    }
    return c;
}

// Corrects c in place, fills data, and returns the syndrome.
int decode(vector<int>& c, vector<int>& data) {
    int syndrome = 0;
    for (int p = 1; p <= 4; p *= 2) {
        int ones = 0;
        for (int i = 1; i <= 7; i++) {
            if ((i & p) != 0) ones += c[i];  @@3
        }
        if (ones % 2 == 1) syndrome += p;  @@3
    }
    if (syndrome != 0) {  @@5
        c[syndrome] ^= 1;  @@6
    }
    data = {c[3], c[5], c[6], c[7]};  @@7
    return syndrome;
}`,
  c: `
// Position i is covered by parity bit p when (i & p) is not 0.
void encode(const int d[4], int c[8]) {
    c[0] = 0;
    c[3] = d[0]; c[5] = d[1]; c[6] = d[2]; c[7] = d[3];  @@0
    for (int p = 1; p <= 4; p *= 2) {
        int ones = 0;
        for (int i = 1; i <= 7; i++) {
            if ((i & p) != 0 && i != p) ones += c[i];  @@1
        }
        c[p] = ones % 2;  @@1
    }
}

// Corrects c in place, fills data, and returns the syndrome.
int decode(int c[8], int data[4]) {
    int syndrome = 0;
    for (int p = 1; p <= 4; p *= 2) {
        int ones = 0;
        for (int i = 1; i <= 7; i++) {
            if ((i & p) != 0) ones += c[i];  @@3
        }
        if (ones % 2 == 1) syndrome += p;  @@3
    }
    if (syndrome != 0) {  @@5
        c[syndrome] ^= 1;  @@6
    }
    data[0] = c[3]; data[1] = c[5]; data[2] = c[6]; data[3] = c[7];  @@7
    return syndrome;
}`,
};
