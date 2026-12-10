// Base64 as small programs in Python, Java, C++ and C, one set for each
// direction. A line ending in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const encodePseudocode = [
  'take the next 3 bytes and join their bits into one row of 24',
  'if fewer than 3 bytes are left: fill the row with zero bits',
  'for each group of 6 bits that holds data: write the alphabet character with that number',
  'write = once for each missing byte',
];

export const decodePseudocode = [
  'take the next 4 characters',
  'for each character that is not =: look up its number and write it as 6 bits',
  'if there were = signs: drop the bits that do not fill a whole byte',
  'for each group of 8 bits: write it as one byte',
];

export const encodeSources: Sources = {
  python: `
ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

def b64_encode(data):
    out = ""
    for i in range(0, len(data), 3):
        group = data[i:i + 3]  @@0
        row = 0
        for j in range(3):
            byte = group[j] if j < len(group) else 0  @@1
            row = (row << 8) | byte  @@0
        for k in range(4):
            if k <= len(group):
                out += ALPHABET[(row >> (18 - 6 * k)) & 63]  @@2
            else:
                out += "="  @@3
    return out`,
  java: `
static final String ALPHABET =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

static String b64Encode(byte[] data) {
    StringBuilder out = new StringBuilder();
    for (int i = 0; i < data.length; i += 3) {
        int have = Math.min(3, data.length - i);  @@0
        int row = 0;
        for (int j = 0; j < 3; j++) {
            int value = j < have ? data[i + j] & 255 : 0;  @@1
            row = (row << 8) | value;  @@0
        }
        for (int k = 0; k < 4; k++) {
            if (k <= have) {
                out.append(ALPHABET.charAt((row >> (18 - 6 * k)) & 63));  @@2
            } else {
                out.append('=');  @@3
            }
        }
    }
    return out.toString();
}`,
  cpp: `
const string ALPHABET =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

string b64Encode(const vector<uint8_t>& data) {
    string out;
    int n = (int)data.size();
    for (int i = 0; i < n; i += 3) {
        int have = min(3, n - i);  @@0
        int row = 0;
        for (int j = 0; j < 3; j++) {
            int value = j < have ? data[i + j] : 0;  @@1
            row = (row << 8) | value;  @@0
        }
        for (int k = 0; k < 4; k++) {
            if (k <= have) {
                out += ALPHABET[(row >> (18 - 6 * k)) & 63];  @@2
            } else {
                out += '=';  @@3
            }
        }
    }
    return out;
}`,
  c: `
const char ALPHABET[] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

// out needs room for 4 characters per 3 bytes, plus the closing zero.
void b64_encode(const uint8_t data[], int n, char out[]) {
    int o = 0;
    for (int i = 0; i < n; i += 3) {
        int have = n - i < 3 ? n - i : 3;  @@0
        int row = 0;
        for (int j = 0; j < 3; j++) {
            int value = j < have ? data[i + j] : 0;  @@1
            row = (row << 8) | value;  @@0
        }
        for (int k = 0; k < 4; k++) {
            if (k <= have) {
                out[o++] = ALPHABET[(row >> (18 - 6 * k)) & 63];  @@2
            } else {
                out[o++] = '=';  @@3
            }
        }
    }
    out[o] = 0;
}`,
};

export const decodeSources: Sources = {
  python: `
ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"

def b64_decode(text):
    out = []
    for i in range(0, len(text), 4):
        group = text[i:i + 4]  @@0
        row = 0
        real = 0
        for ch in group:
            if ch != "=":
                row = (row << 6) | ALPHABET.index(ch)  @@1
                real += 1  @@1
        count = real - 1
        row >>= 6 * real - 8 * count  @@2
        for j in range(count):
            out.append((row >> (8 * (count - 1 - j))) & 255)  @@3
    return bytes(out)`,
  java: `
static final String ALPHABET =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

static byte[] b64Decode(String text) {
    byte[] out = new byte[text.length() / 4 * 3];
    int n = 0;
    for (int i = 0; i < text.length(); i += 4) {
        String group = text.substring(i, i + 4);  @@0
        int row = 0;
        int real = 0;
        for (char ch : group.toCharArray()) {
            if (ch != '=') {
                row = (row << 6) | ALPHABET.indexOf(ch);  @@1
                real++;  @@1
            }
        }
        int count = real - 1;
        row >>= 6 * real - 8 * count;  @@2
        for (int j = 0; j < count; j++) {
            out[n++] = (byte) ((row >> (8 * (count - 1 - j))) & 255);  @@3
        }
    }
    return java.util.Arrays.copyOf(out, n);
}`,
  cpp: `
const string ALPHABET =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

vector<uint8_t> b64Decode(const string& text) {
    vector<uint8_t> out;
    for (size_t i = 0; i < text.size(); i += 4) {
        string group = text.substr(i, 4);  @@0
        int row = 0;
        int real = 0;
        for (char ch : group) {
            if (ch != '=') {
                row = (row << 6) | (int)ALPHABET.find(ch);  @@1
                real++;  @@1
            }
        }
        int count = real - 1;
        row >>= 6 * real - 8 * count;  @@2
        for (int j = 0; j < count; j++) {
            out.push_back((row >> (8 * (count - 1 - j))) & 255);  @@3
        }
    }
    return out;
}`,
  c: `
const char ALPHABET[] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

// Returns how many bytes were written to out.
int b64_decode(const char text[], uint8_t out[]) {
    int n = 0;
    for (int i = 0; text[i] != 0; i += 4) {
        const char *group = text + i;  @@0
        int row = 0;
        int real = 0;
        for (int k = 0; k < 4; k++) {
            if (group[k] != '=') {
                row = (row << 6) | (int)(strchr(ALPHABET, group[k]) - ALPHABET);  @@1
                real++;  @@1
            }
        }
        int count = real - 1;
        row >>= 6 * real - 8 * count;  @@2
        for (int j = 0; j < count; j++) {
            out[n++] = (row >> (8 * (count - 1 - j))) & 255;  @@3
        }
    }
    return n;
}`,
};
