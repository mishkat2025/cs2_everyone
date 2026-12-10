// RC4 as a small program in Python, Java, C++ and C. The size n is a
// parameter so the same code runs the teaching sizes; real RC4 uses n = 256.
// A line that ends in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const rc4Pseudocode = [
  'for i from 0 to N − 1: S[i] ← i',
  'j ← 0',
  'for i from 0 to N − 1:',
  '  j ← (j + S[i] + key[i mod length(key)]) mod N; swap S[i] and S[j]',
  'i ← 0; j ← 0',
  'for each message value m:',
  '  i ← (i + 1) mod N; j ← (j + S[i]) mod N; swap S[i] and S[j]',
  '  k ← S[(S[i] + S[j]) mod N]; output m XOR k',
];

export const rc4Sources: Sources = {
  python: `
# key and message hold values from 0 to n - 1. Real RC4 has n = 256.
def rc4(key, message, n=256):
    S = list(range(n))  @@0
    j = 0  @@1
    for i in range(n):  @@2
        j = (j + S[i] + key[i % len(key)]) % n  @@3
        S[i], S[j] = S[j], S[i]  @@3
    i = j = 0  @@4
    out = []
    for m in message:  @@5
        i = (i + 1) % n  @@6
        j = (j + S[i]) % n  @@6
        S[i], S[j] = S[j], S[i]  @@6
        k = S[(S[i] + S[j]) % n]  @@7
        out.append(m ^ k)  @@7
    return out

# Decrypting is the same call: rc4(key, cipher) gives the message back.`,
  java: `
// key and message hold values from 0 to n - 1. Real RC4 has n = 256.
static int[] rc4(int[] key, int[] message, int n) {
    int[] S = new int[n];
    for (int i = 0; i < n; i++) S[i] = i;  @@0
    int j = 0;  @@1
    for (int i = 0; i < n; i++) {  @@2
        j = (j + S[i] + key[i % key.length]) % n;  @@3
        int t = S[i]; S[i] = S[j]; S[j] = t;  @@3
    }
    int i = 0;  @@4
    j = 0;  @@4
    int[] out = new int[message.length];
    for (int m = 0; m < message.length; m++) {  @@5
        i = (i + 1) % n;  @@6
        j = (j + S[i]) % n;  @@6
        int t = S[i]; S[i] = S[j]; S[j] = t;  @@6
        int k = S[(S[i] + S[j]) % n];  @@7
        out[m] = message[m] ^ k;  @@7
    }
    return out;
}`,
  cpp: `
// key and message hold values from 0 to n - 1. Real RC4 has n = 256.
vector<int> rc4(const vector<int>& key, const vector<int>& message, int n = 256) {
    vector<int> S(n);
    for (int i = 0; i < n; i++) S[i] = i;  @@0
    int j = 0;  @@1
    int len = (int)key.size();
    for (int i = 0; i < n; i++) {  @@2
        j = (j + S[i] + key[i % len]) % n;  @@3
        swap(S[i], S[j]);  @@3
    }
    int i = 0;  @@4
    j = 0;  @@4
    vector<int> out;
    for (int m : message) {  @@5
        i = (i + 1) % n;  @@6
        j = (j + S[i]) % n;  @@6
        swap(S[i], S[j]);  @@6
        int k = S[(S[i] + S[j]) % n];  @@7
        out.push_back(m ^ k);  @@7
    }
    return out;
}`,
  c: `
// key and message hold values from 0 to n - 1, with n at most 256.
// Real RC4 has n = 256. Writes len values to out.
void rc4(const int key[], int key_len, const int message[], int len,
         int n, int out[]) {
    int S[256];
    for (int i = 0; i < n; i++) S[i] = i;  @@0
    int j = 0;  @@1
    for (int i = 0; i < n; i++) {  @@2
        j = (j + S[i] + key[i % key_len]) % n;  @@3
        int t = S[i]; S[i] = S[j]; S[j] = t;  @@3
    }
    int i = 0;  @@4
    j = 0;  @@4
    for (int m = 0; m < len; m++) {  @@5
        i = (i + 1) % n;  @@6
        j = (j + S[i]) % n;  @@6
        int t = S[i]; S[i] = S[j]; S[j] = t;  @@6
        int k = S[(S[i] + S[j]) % n];  @@7
        out[m] = message[m] ^ k;  @@7
    }
}`,
};
