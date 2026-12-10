// The linear feedback shift register as a small program in Python, Java,
// C++ and C. A line that ends in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const lfsrPseudocode = [
  'clock(register):',
  '  out ← last box, new ← XOR of the tapped boxes, shift right, box 1 ← new',
  'period(seed): count the clocks until the register equals the seed again',
  'encrypt(message, seed):',
  '  each cipher byte ← message byte XOR the next 8 bits from clock',
  '  return the cipher bytes',
];

export const lfsrSources: Sources = {
  python: `
# reg is a list of bits, box 1 first. taps are box numbers and include the last box.
def clock(reg, taps):  @@0
    out = reg[-1]  @@1
    new = 0  @@1
    for t in taps:  @@1
        new ^= reg[t - 1]  @@1
    reg[1:] = reg[:-1]  @@1
    reg[0] = new  @@1
    return out

def period(seed, taps):
    reg, count = list(seed), 0
    while True:  @@2
        clock(reg, taps)  @@2
        count += 1  @@2
        if reg == list(seed):  @@2
            return count  @@2

def encrypt(message, seed, taps):  @@3
    reg = list(seed)
    cipher = bytearray()
    for byte in message:  @@4
        k = 0
        for _ in range(8):  @@4
            k = (k << 1) | clock(reg, taps)  @@4
        cipher.append(byte ^ k)  @@4
    return bytes(cipher)  @@5`,
  java: `
// reg holds one bit in each place, box 1 first. taps are box numbers and include the last box.
static int clock(int[] reg, int[] taps) {  @@0
    int out = reg[reg.length - 1];  @@1
    int fresh = 0;  @@1
    for (int t : taps) fresh ^= reg[t - 1];  @@1
    for (int i = reg.length - 1; i > 0; i--) reg[i] = reg[i - 1];  @@1
    reg[0] = fresh;  @@1
    return out;
}

static int period(int[] seed, int[] taps) {
    int[] reg = seed.clone();
    int count = 0;
    while (true) {  @@2
        clock(reg, taps);  @@2
        count++;  @@2
        if (java.util.Arrays.equals(reg, seed)) return count;  @@2
    }
}

static byte[] encrypt(byte[] message, int[] seed, int[] taps) {  @@3
    int[] reg = seed.clone();
    byte[] cipher = new byte[message.length];
    for (int i = 0; i < message.length; i++) {  @@4
        int k = 0;
        for (int b = 0; b < 8; b++) k = (k << 1) | clock(reg, taps);  @@4
        cipher[i] = (byte) (message[i] ^ k);  @@4
    }
    return cipher;  @@5
}`,
  cpp: `
// reg holds one bit in each place, box 1 first. taps are box numbers and include the last box.
int clock(vector<int>& reg, const vector<int>& taps) {  @@0
    int out = reg.back();  @@1
    int fresh = 0;  @@1
    for (int t : taps) fresh ^= reg[t - 1];  @@1
    for (size_t i = reg.size() - 1; i > 0; i--) reg[i] = reg[i - 1];  @@1
    reg[0] = fresh;  @@1
    return out;
}

int period(const vector<int>& seed, const vector<int>& taps) {
    vector<int> reg = seed;
    int count = 0;
    while (true) {  @@2
        clock(reg, taps);  @@2
        count++;  @@2
        if (reg == seed) return count;  @@2
    }
}

vector<uint8_t> encrypt(const vector<uint8_t>& message, const vector<int>& seed, const vector<int>& taps) {  @@3
    vector<int> reg = seed;
    vector<uint8_t> cipher(message.size());
    for (size_t i = 0; i < message.size(); i++) {  @@4
        int k = 0;
        for (int b = 0; b < 8; b++) k = (k << 1) | clock(reg, taps);  @@4
        cipher[i] = message[i] ^ (uint8_t)k;  @@4
    }
    return cipher;  @@5
}`,
  c: `
// reg holds one bit in each place, box 1 first. taps are box numbers and include the last box.
int clock_once(int reg[], int n, const int taps[], int tap_count) {  @@0
    int out = reg[n - 1];  @@1
    int fresh = 0;  @@1
    for (int t = 0; t < tap_count; t++) fresh ^= reg[taps[t] - 1];  @@1
    for (int i = n - 1; i > 0; i--) reg[i] = reg[i - 1];  @@1
    reg[0] = fresh;  @@1
    return out;
}

int period(const int seed[], int n, const int taps[], int tap_count) {
    int reg[32];
    memcpy(reg, seed, n * sizeof(int));
    int count = 0;
    while (1) {  @@2
        clock_once(reg, n, taps, tap_count);  @@2
        count++;  @@2
        if (memcmp(reg, seed, n * sizeof(int)) == 0) return count;  @@2
    }
}

// Writes len bytes to cipher and returns how many it wrote.
size_t encrypt(const uint8_t *message, size_t len, const int seed[], int n,  @@3
               const int taps[], int tap_count, uint8_t *cipher) {  @@3
    int reg[32];
    memcpy(reg, seed, n * sizeof(int));
    for (size_t i = 0; i < len; i++) {  @@4
        int k = 0;
        for (int b = 0; b < 8; b++) k = (k << 1) | clock_once(reg, n, taps, tap_count);  @@4
        cipher[i] = message[i] ^ (uint8_t)k;  @@4
    }
    return len;  @@5
}`,
};
