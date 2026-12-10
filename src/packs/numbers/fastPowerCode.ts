// Fast exponentiation by square and multiply, in pseudocode and four
// languages. A line ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const powerPseudocode = [
  'power(base, exponent, m):',
  '  result ← 1 ; base ← base mod m',
  '  for each bit of exponent, from the left:',
  '    result ← result × result mod m      (square)',
  '    if bit = 1:',
  '      result ← result × base mod m      (multiply)',
  '  return result',
];

export const powerSources: Sources = {
  python: `
def power(base, exponent, m):  @@0
    result, base = 1, base % m  @@1
    for bit in bin(exponent)[2:]:  @@2
        result = result * result % m  @@3
        if bit == '1':  @@4
            result = result * base % m  @@5
    return result  @@6`,
  java: `
// Needs m < 2^31, so that every product fits in a long.
static long power(long base, long exponent, long m) {  @@0
    long result = 1;  @@1
    base %= m;  @@1
    for (int i = 63 - Long.numberOfLeadingZeros(exponent); i >= 0; i--) {  @@2
        result = result * result % m;  @@3
        if (((exponent >> i) & 1) == 1) {  @@4
            result = result * base % m;  @@5
        }
    }
    return result;  @@6
}`,
  cpp: `
// Needs m < 2^32, so that every product fits in 64 bits.
uint64_t power(uint64_t base, uint64_t exponent, uint64_t m) {  @@0
    uint64_t result = 1;  @@1
    base %= m;  @@1
    int top = 63;
    while (top > 0 && ((exponent >> top) & 1) == 0) top--;
    for (int i = top; i >= 0; i--) {  @@2
        result = result * result % m;  @@3
        if ((exponent >> i) & 1) {  @@4
            result = result * base % m;  @@5
        }
    }
    return result;  @@6
}`,
  c: `
// Needs m < 2^32, so that every product fits in 64 bits.
uint64_t power(uint64_t base, uint64_t exponent, uint64_t m) {  @@0
    uint64_t result = 1;  @@1
    base %= m;  @@1
    int top = 63;
    while (top > 0 && ((exponent >> top) & 1) == 0) top--;
    for (int i = top; i >= 0; i--) {  @@2
        result = result * result % m;  @@3
        if ((exponent >> i) & 1) {  @@4
            result = result * base % m;  @@5
        }
    }
    return result;  @@6
}`,
};
