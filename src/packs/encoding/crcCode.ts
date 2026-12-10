// The cyclic redundancy check as small programs in Python, Java, C++ and C:
// XOR long division, the sender adding the remainder, the receiver checking.
// A line ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const crcPseudocode = [
  'append r zero bits to the message (r = generator length - 1)',
  'for each position i, until only r bits are left:',
  '    if the bit at i is 1:',
  '        XOR the generator into the bits starting at i',
  'the last r bits are the remainder: send the message followed by them',
  'receiver: divide what arrives the same way; all zeros left means no error seen',
];

export const crcSources: Sources = {
  python: `
def divide(bits, gen):
    work = list(bits)
    r = len(gen) - 1
    for i in range(len(work) - r):  @@1
        if work[i] == 1:  @@2
            for j in range(len(gen)):
                work[i + j] ^= gen[j]  @@3
    return work[-r:]  @@4

def crc_send(message, gen):
    r = len(gen) - 1
    check = divide(message + [0] * r, gen)  @@0
    return message + check  @@4

def crc_ok(received, gen):
    return not any(divide(received, gen))  @@5`,
  java: `
static int[] divide(int[] bits, int[] gen) {
    int[] work = bits.clone();
    int r = gen.length - 1;
    for (int i = 0; i + r < work.length; i++) {  @@1
        if (work[i] == 1) {  @@2
            for (int j = 0; j <= r; j++) {
                work[i + j] ^= gen[j];  @@3
            }
        }
    }
    return java.util.Arrays.copyOfRange(work, work.length - r, work.length);  @@4
}

static int[] crcSend(int[] message, int[] gen) {
    int r = gen.length - 1;
    int[] sent = java.util.Arrays.copyOf(message, message.length + r);  @@0
    int[] check = divide(sent, gen);
    System.arraycopy(check, 0, sent, message.length, r);  @@4
    return sent;
}

static boolean crcOk(int[] received, int[] gen) {
    for (int bit : divide(received, gen)) {
        if (bit != 0) return false;  @@5
    }
    return true;  @@5
}`,
  cpp: `
vector<int> divide(vector<int> work, const vector<int>& gen) {
    int r = (int)gen.size() - 1;
    for (int i = 0; i + r < (int)work.size(); i++) {  @@1
        if (work[i] == 1) {  @@2
            for (int j = 0; j <= r; j++) {
                work[i + j] ^= gen[j];  @@3
            }
        }
    }
    return vector<int>(work.end() - r, work.end());  @@4
}

vector<int> crcSend(const vector<int>& message, const vector<int>& gen) {
    vector<int> sent = message;
    sent.resize(message.size() + gen.size() - 1, 0);  @@0
    vector<int> check = divide(sent, gen);
    copy(check.begin(), check.end(), sent.begin() + message.size());  @@4
    return sent;
}

bool crcOk(const vector<int>& received, const vector<int>& gen) {
    for (int bit : divide(received, gen)) {
        if (bit != 0) return false;  @@5
    }
    return true;  @@5
}`,
  c: `
// Leaves the remainder in the last glen - 1 places of work.
void divide(int work[], int n, const int gen[], int glen) {
    int r = glen - 1;
    for (int i = 0; i + r < n; i++) {  @@1
        if (work[i] == 1) {  @@2
            for (int j = 0; j <= r; j++) {
                work[i + j] ^= gen[j];  @@3
            }
        }
    }
}

// sent needs room for n + glen - 1 bits.
void crc_send(const int message[], int n, const int gen[], int glen, int sent[]) {
    int r = glen - 1;
    for (int i = 0; i < n + r; i++) sent[i] = i < n ? message[i] : 0;  @@0
    int work[128]; // room for up to 128 bits
    memcpy(work, sent, sizeof(int) * (n + r));
    divide(work, n + r, gen, glen);
    for (int i = n; i < n + r; i++) sent[i] = work[i];  @@4
}

int crc_ok(const int received[], int len, const int gen[], int glen) {
    int work[128]; // room for up to 128 bits
    memcpy(work, received, sizeof(int) * len);
    divide(work, len, gen, glen);
    for (int i = len - glen + 1; i < len; i++) {
        if (work[i] != 0) return 0;  @@5
    }
    return 1;  @@5
}`,
};
