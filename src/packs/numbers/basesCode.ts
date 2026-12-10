// Converting to and from a base, in pseudocode and four languages. A line
// ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const basesPseudocode = [
  'toBase(n, base):',
  '  digits ← empty',
  '  while n > 0:',
  '    put (n mod base) in front of digits     (the remainder)',
  '    n ← n div base',
  '  return digits, or 0 if there are none',
  'fromBase(digits, base):',
  '  value ← 0 ; weight ← 1',
  '  for each digit d, from the right:',
  '    value ← value + d × weight',
  '    weight ← weight × base',
  '  return value',
];

export const basesSources: Sources = {
  python: `
DIGITS = "0123456789ABCDEF"

def to_base(n, base):  @@0
    digits = ""  @@1
    while n > 0:  @@2
        digits = DIGITS[n % base] + digits  @@3
        n = n // base  @@4
    return digits or "0"  @@5

def from_base(digits, base):  @@6
    value, weight = 0, 1  @@7
    for d in reversed(digits):  @@8
        value += DIGITS.index(d) * weight  @@9
        weight *= base  @@10
    return value  @@11`,
  java: `
static final String DIGITS = "0123456789ABCDEF";

static String toBase(int n, int base) {  @@0
    StringBuilder digits = new StringBuilder();  @@1
    while (n > 0) {  @@2
        digits.insert(0, DIGITS.charAt(n % base));  @@3
        n = n / base;  @@4
    }
    return digits.length() > 0 ? digits.toString() : "0";  @@5
}

static int fromBase(String digits, int base) {  @@6
    int value = 0, weight = 1;  @@7
    for (int i = digits.length() - 1; i >= 0; i--) {  @@8
        value += DIGITS.indexOf(digits.charAt(i)) * weight;  @@9
        weight *= base;  @@10
    }
    return value;  @@11
}`,
  cpp: `
const string DIGITS = "0123456789ABCDEF";

string toBase(int n, int base) {  @@0
    string digits;  @@1
    while (n > 0) {  @@2
        digits.insert(digits.begin(), DIGITS[n % base]);  @@3
        n = n / base;  @@4
    }
    return digits.empty() ? "0" : digits;  @@5
}

int fromBase(const string& digits, int base) {  @@6
    int value = 0, weight = 1;  @@7
    for (int i = (int)digits.size() - 1; i >= 0; i--) {  @@8
        value += (int)DIGITS.find(digits[i]) * weight;  @@9
        weight *= base;  @@10
    }
    return value;  @@11
}`,
  c: `
static const char DIGITS[] = "0123456789ABCDEF";

// Fills buf from the end and returns where the digits start.
char *to_base(unsigned n, unsigned base, char buf[33]) {  @@0
    int start = 32;  @@1
    buf[start] = '\\0';  @@1
    while (n > 0) {  @@2
        buf[--start] = DIGITS[n % base];  @@3
        n = n / base;  @@4
    }
    if (start == 32) buf[--start] = '0';  @@5
    return buf + start;  @@5
}

unsigned from_base(const char *digits, unsigned base) {  @@6
    unsigned value = 0, weight = 1;  @@7
    for (int i = (int)strlen(digits) - 1; i >= 0; i--) {  @@8
        value += (unsigned)(strchr(DIGITS, digits[i]) - DIGITS) * weight;  @@9
        weight *= base;  @@10
    }
    return value;  @@11
}`,
};
