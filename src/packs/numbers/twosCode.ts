// Two's complement in pseudocode and four languages: writing a number in
// bits, adding two rows with a carry and spotting overflow, and subtracting
// by adding the flipped bits. A line ending in "@@N" belongs to line N of the
// pseudocode. Bit patterns are kept in ordinary unsigned whole numbers.

import type { Sources } from '../../dsa/code';

export const twosPseudocode = [
  'encode(n, width):',
  '  if n ≥ 0: return n in binary, width bits',
  '  bits ← encode(−n, width)        (the size of n)',
  '  flip every bit of bits',
  '  return bits + 1',
  'add(a, b, carry):                 (carry starts at 0)',
  '  for k ← 0 to width − 1, from the right:',
  '    s ← a[k] + b[k] + carry',
  '    sum[k] ← s mod 2 ; carry ← s div 2',
  '  overflow ← a and b have the same top bit and sum does not',
  '  return sum, overflow            (the last carry is thrown away)',
  'subtract(a, b):',
  '  return add(a, flip(b), 1)       (flip and add one: −b)',
];

export const twosSources: Sources = {
  python: `
def encode(n, width):  @@0
    if n >= 0:  @@1
        return n  @@1
    bits = encode(-n, width)  @@2
    bits = bits ^ ((1 << width) - 1)  @@3
    return bits + 1  @@4

def add(a, b, carry, width):  @@5
    total = 0
    for k in range(width):  @@6
        s = ((a >> k) & 1) + ((b >> k) & 1) + carry  @@7
        total |= (s % 2) << k  @@8
        carry = s // 2  @@8
    top = width - 1
    sign_a, sign_b, sign_sum = (a >> top) & 1, (b >> top) & 1, (total >> top) & 1  @@9
    overflow = sign_a == sign_b and sign_sum != sign_a  @@9
    return total, overflow  @@10

def subtract(a, b, width):  @@11
    return add(a, b ^ ((1 << width) - 1), 1, width)  @@12`,
  java: `
static int encode(int n, int width) {  @@0
    if (n >= 0) return n;  @@1
    int bits = encode(-n, width);  @@2
    bits = bits ^ ((1 << width) - 1);  @@3
    return bits + 1;  @@4
}

// Returns {sum, 1 if it overflowed else 0}.
static int[] add(int a, int b, int carry, int width) {  @@5
    int total = 0;
    for (int k = 0; k < width; k++) {  @@6
        int s = ((a >> k) & 1) + ((b >> k) & 1) + carry;  @@7
        total |= (s % 2) << k;  @@8
        carry = s / 2;  @@8
    }
    int top = width - 1;
    int signA = (a >> top) & 1, signB = (b >> top) & 1, signSum = (total >> top) & 1;  @@9
    boolean overflow = signA == signB && signSum != signA;  @@9
    return new int[] { total, overflow ? 1 : 0 };  @@10
}

static int[] subtract(int a, int b, int width) {  @@11
    return add(a, b ^ ((1 << width) - 1), 1, width);  @@12
}`,
  cpp: `
unsigned encode(int n, int width) {  @@0
    if (n >= 0) return n;  @@1
    unsigned bits = encode(-n, width);  @@2
    bits = bits ^ ((1u << width) - 1);  @@3
    return bits + 1;  @@4
}

pair<unsigned, bool> add(unsigned a, unsigned b, unsigned carry, int width) {  @@5
    unsigned total = 0;
    for (int k = 0; k < width; k++) {  @@6
        unsigned s = ((a >> k) & 1) + ((b >> k) & 1) + carry;  @@7
        total |= (s % 2) << k;  @@8
        carry = s / 2;  @@8
    }
    int top = width - 1;
    unsigned signA = (a >> top) & 1, signB = (b >> top) & 1, signSum = (total >> top) & 1;  @@9
    bool overflow = signA == signB && signSum != signA;  @@9
    return {total, overflow};  @@10
}

pair<unsigned, bool> subtract(unsigned a, unsigned b, int width) {  @@11
    return add(a, b ^ ((1u << width) - 1), 1, width);  @@12
}`,
  c: `
unsigned encode(int n, int width) {  @@0
    if (n >= 0) return (unsigned)n;  @@1
    unsigned bits = encode(-n, width);  @@2
    bits = bits ^ ((1u << width) - 1);  @@3
    return bits + 1;  @@4
}

// Returns the sum and sets *overflow.
unsigned add(unsigned a, unsigned b, unsigned carry, int width, bool *overflow) {  @@5
    unsigned total = 0;
    for (int k = 0; k < width; k++) {  @@6
        unsigned s = ((a >> k) & 1) + ((b >> k) & 1) + carry;  @@7
        total |= (s % 2) << k;  @@8
        carry = s / 2;  @@8
    }
    int top = width - 1;
    unsigned signA = (a >> top) & 1, signB = (b >> top) & 1, signSum = (total >> top) & 1;  @@9
    *overflow = signA == signB && signSum != signA;  @@9
    return total;  @@10
}

unsigned subtract(unsigned a, unsigned b, int width, bool *overflow) {  @@11
    return add(a, b ^ ((1u << width) - 1), 1, width, overflow);  @@12
}`,
};
