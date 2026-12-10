// Run-length encoding and decoding as a small program in Python, Java, C++ and C.
// A line that ends in "@@N" belongs to line N of rlePseudocode in rle.ts.

import type { Sources } from '../../dsa/code';

export const rleSources: Sources = {
  python: `
def encode(s):  @@0
    out = ""  @@1
    i = 0  @@1
    while i < len(s):  @@2
        count = 1  @@3
        while i + count < len(s) and s[i + count] == s[i]:  @@4
            count += 1  @@5
        out += str(count) + s[i]  @@6
        i += count  @@7
    return out  @@8

def decode(code):  @@9
    out = ""  @@10
    i = 0  @@10
    while i < len(code):  @@11
        count = 0  @@12
        while code[i].isdigit():  @@13
            count = count * 10 + int(code[i])  @@14
            i += 1  @@14
        out += code[i] * count  @@15
        i += 1  @@16
    return out  @@17`,
  java: `
static String encode(String s) {  @@0
    StringBuilder out = new StringBuilder();  @@1
    int i = 0;  @@1
    while (i < s.length()) {  @@2
        int count = 1;  @@3
        while (i + count < s.length() && s.charAt(i + count) == s.charAt(i)) {  @@4
            count++;  @@5
        }
        out.append(count).append(s.charAt(i));  @@6
        i += count;  @@7
    }
    return out.toString();  @@8
}

static String decode(String code) {  @@9
    StringBuilder out = new StringBuilder();  @@10
    int i = 0;  @@10
    while (i < code.length()) {  @@11
        int count = 0;  @@12
        while (Character.isDigit(code.charAt(i))) {  @@13
            count = count * 10 + (code.charAt(i) - '0');  @@14
            i++;  @@14
        }
        for (int k = 0; k < count; k++) out.append(code.charAt(i));  @@15
        i++;  @@16
    }
    return out.toString();  @@17
}`,
  cpp: `
string encode(const string& s) {  @@0
    string out;  @@1
    size_t i = 0;  @@1
    while (i < s.size()) {  @@2
        size_t count = 1;  @@3
        while (i + count < s.size() && s[i + count] == s[i]) {  @@4
            count++;  @@5
        }
        out += to_string(count) + s[i];  @@6
        i += count;  @@7
    }
    return out;  @@8
}

string decode(const string& code) {  @@9
    string out;  @@10
    size_t i = 0;  @@10
    while (i < code.size()) {  @@11
        int count = 0;  @@12
        while (isdigit((unsigned char)code[i])) {  @@13
            count = count * 10 + (code[i] - '0');  @@14
            i++;  @@14
        }
        out += string(count, code[i]);  @@15
        i++;  @@16
    }
    return out;  @@17
}`,
  c: `
/* out needs room for 2 * strlen(s) + 1 chars: the worst case is no runs at all. */
void encode(const char *s, char *out) {  @@0
    int len = 0;  @@1
    int i = 0;  @@1
    int n = strlen(s);
    while (i < n) {  @@2
        int count = 1;  @@3
        while (i + count < n && s[i + count] == s[i]) {  @@4
            count++;  @@5
        }
        len += sprintf(out + len, "%d%c", count, s[i]);  @@6
        i += count;  @@7
    }
    out[len] = '\\0';  @@8
}

void decode(const char *code, char *out) {  @@9
    int len = 0;  @@10
    int i = 0;  @@10
    while (code[i] != '\\0') {  @@11
        int count = 0;  @@12
        while (isdigit((unsigned char)code[i])) {  @@13
            count = count * 10 + (code[i] - '0');  @@14
            i++;  @@14
        }
        for (int k = 0; k < count; k++) out[len++] = code[i];  @@15
        i++;  @@16
    }
    out[len] = '\\0';  @@17
}`,
};
