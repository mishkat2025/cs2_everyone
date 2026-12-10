// Atbash and ROT13 as a small program in Python, Java, C++ and C.
// A line that ends in "@@N" belongs to line N of MIRROR_PSEUDOCODE.

import type { Sources } from '../../dsa/code';

export const mirrorSources: Sources = {
  python: `
def mirror(text, rot13=False):
    out = ""
    for ch in text.lower():  @@0
        if not "a" <= ch <= "z":
            continue                    # spaces and punctuation are dropped
        p = ord(ch) - ord("a")  @@1
        if rot13:  @@3
            c = (p + 13) % 26  @@3
        else:  @@2
            c = 25 - p  @@2
        out += chr(c + ord("a"))  @@4
    return out

def round_trip(text, rot13=False):
    # The same function, run on its own output, gives the message back.
    return mirror(mirror(text, rot13), rot13)  @@5`,
  java: `
static String mirror(String text, boolean rot13) {
    StringBuilder out = new StringBuilder();
    for (char ch : text.toLowerCase().toCharArray()) {  @@0
        if (ch < 'a' || ch > 'z') continue;     // spaces and punctuation are dropped
        int p = ch - 'a';  @@1
        int c;
        if (rot13) c = (p + 13) % 26;  @@3
        else c = 25 - p;  @@2
        out.append((char) ('a' + c));  @@4
    }
    return out.toString();
}

static String roundTrip(String text, boolean rot13) {
    // The same function, run on its own output, gives the message back.
    return mirror(mirror(text, rot13), rot13);  @@5
}`,
  cpp: `
string mirror(const string& text, bool rot13) {
    string out;
    for (char ch : text) {  @@0
        ch = tolower((unsigned char)ch);
        if (ch < 'a' || ch > 'z') continue;     // spaces and punctuation are dropped
        int p = ch - 'a';  @@1
        int c;
        if (rot13) c = (p + 13) % 26;  @@3
        else c = 25 - p;  @@2
        out += (char)('a' + c);  @@4
    }
    return out;
}

string roundTrip(const string& text, bool rot13) {
    // The same function, run on its own output, gives the message back.
    return mirror(mirror(text, rot13), rot13);  @@5
}`,
  c: `
// Writes the result into out, which needs room for the letters of text and a 0.
void mirror(const char *text, int rot13, char *out) {
    int len = 0;
    for (const char *s = text; *s; s++) {  @@0
        char ch = tolower((unsigned char)*s);
        if (ch < 'a' || ch > 'z') continue;     // spaces and punctuation are dropped
        int p = ch - 'a';  @@1
        int c;
        if (rot13) c = (p + 13) % 26;  @@3
        else c = 25 - p;  @@2
        out[len++] = (char)('a' + c);  @@4
    }
    out[len] = 0;
}

void round_trip(const char *text, int rot13, char *out) {
    char once[256];
    mirror(text, rot13, once);
    // The same function, run on its own output, gives the message back.
    mirror(once, rot13, out);  @@5
}`,
};
