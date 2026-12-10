// A parity bit and the Luhn check as small programs in Python, Java, C++ and
// C. A line ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const parityPseudocode = [
  'ones = 0',
  'for each of the 8 data bits: if it is 1, add 1 to ones',
  'parity bit = ones mod 2 for even parity, or 1 - (ones mod 2) for odd',
  'receiver: count the 1s in all 9 bits that arrive',
  'if that count is not even (or not odd, for odd parity): report an error',
];

export const paritySources: Sources = {
  python: `
def parity_bit(data, odd):
    ones = 0  @@0
    for bit in data:
        ones += bit  @@1
    return 1 - ones % 2 if odd else ones % 2  @@2

def looks_right(received, odd):
    ones = sum(received)  @@3
    return ones % 2 == (1 if odd else 0)  @@4`,
  java: `
static int parityBit(int[] data, boolean odd) {
    int ones = 0;  @@0
    for (int bit : data) {
        ones += bit;  @@1
    }
    return odd ? 1 - ones % 2 : ones % 2;  @@2
}

static boolean looksRight(int[] received, boolean odd) {
    int ones = 0;
    for (int bit : received) {
        ones += bit;  @@3
    }
    return ones % 2 == (odd ? 1 : 0);  @@4
}`,
  cpp: `
int parityBit(const vector<int>& data, bool odd) {
    int ones = 0;  @@0
    for (int bit : data) {
        ones += bit;  @@1
    }
    return odd ? 1 - ones % 2 : ones % 2;  @@2
}

bool looksRight(const vector<int>& received, bool odd) {
    int ones = 0;
    for (int bit : received) {
        ones += bit;  @@3
    }
    return ones % 2 == (odd ? 1 : 0);  @@4
}`,
  c: `
int parity_bit(const int data[], int n, int odd) {
    int ones = 0;  @@0
    for (int i = 0; i < n; i++) {
        ones += data[i];  @@1
    }
    return odd ? 1 - ones % 2 : ones % 2;  @@2
}

int looks_right(const int received[], int n, int odd) {
    int ones = 0;
    for (int i = 0; i < n; i++) {
        ones += received[i];  @@3
    }
    return ones % 2 == (odd ? 1 : 0);  @@4
}`,
};

export const luhnPseudocode = [
  'sum = 0',
  'for each digit d, from the right, counting places 1, 2, 3 ...',
  '    if the place is even: d = d × 2',
  '        if d is over 9: d = d - 9',
  '    sum = sum + d',
  'the number passes if sum mod 10 = 0',
];

export const luhnSources: Sources = {
  python: `
def luhn_ok(number):
    total = 0  @@0
    place = 1
    for ch in reversed(number):
        d = int(ch)  @@1
        if place % 2 == 0:
            d *= 2  @@2
            if d > 9:
                d -= 9  @@3
        total += d  @@4
        place += 1
    return total % 10 == 0  @@5`,
  java: `
static boolean luhnOk(String number) {
    int total = 0;  @@0
    int place = 1;
    for (int i = number.length() - 1; i >= 0; i--) {
        int d = number.charAt(i) - '0';  @@1
        if (place % 2 == 0) {
            d *= 2;  @@2
            if (d > 9) d -= 9;  @@3
        }
        total += d;  @@4
        place++;
    }
    return total % 10 == 0;  @@5
}`,
  cpp: `
bool luhnOk(const string& number) {
    int total = 0;  @@0
    int place = 1;
    for (int i = (int)number.size() - 1; i >= 0; i--) {
        int d = number[i] - '0';  @@1
        if (place % 2 == 0) {
            d *= 2;  @@2
            if (d > 9) d -= 9;  @@3
        }
        total += d;  @@4
        place++;
    }
    return total % 10 == 0;  @@5
}`,
  c: `
int luhn_ok(const char number[]) {
    int total = 0;  @@0
    int place = 1;
    for (int i = (int)strlen(number) - 1; i >= 0; i--) {
        int d = number[i] - '0';  @@1
        if (place % 2 == 0) {
            d *= 2;  @@2
            if (d > 9) d -= 9;  @@3
        }
        total += d;  @@4
        place++;
    }
    return total % 10 == 0;  @@5
}`,
};
