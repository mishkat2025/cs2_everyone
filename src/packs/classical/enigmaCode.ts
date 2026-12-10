// The Enigma machine as a small program in Python, Java, C++ and C.
// A line that ends in "@@N" belongs to line N of ENIGMA_PSEUDOCODE.

import type { Sources } from '../../dsa/code';

export const enigmaSources: Sources = {
  python: `
WIRING = ["EKMFLGDQVZNTOWYHXUSPAIBRCJ", "AJDKSIRUXBLHWTMCQGZNPYFVOE", "BDFHJLCPRTXVZNYEIWGAKMUSQO",
          "ESOVPZJAYQUIRHXLNFTGKDCMWB", "VZBRGITYUPSDNHLXAWMJQOFECK"]
NOTCH = "QEVJZ"                         # rotor I is 0, ..., rotor V is 4
REFLECTOR_B = "YRUHQSLDPXNGOKMIEBFZCWVJAT"

def through(wiring, shift, c, back=False):
    # Enter the turned rotor shift contacts further round, follow the wire, come out shift back.
    c = (c + shift) % 26
    c = wiring.index(chr(c + 65)) if back else ord(wiring[c]) - 65
    return (c - shift) % 26

def enigma(text, rotors, rings, start, plugs=""):
    # rotors, rings and start are given left, middle, right.
    ring = [ord(ch) - 65 for ch in rings]
    pos = [ord(ch) - 65 for ch in start]
    notch = [ord(NOTCH[r]) - 65 for r in rotors]
    plug = list(range(26))
    for pair in plugs.split():
        a, b = ord(pair[0]) - 65, ord(pair[1]) - 65
        plug[a], plug[b] = b, a
    out = ""
    for key in text.upper():  @@0
        if not "A" <= key <= "Z":
            continue
        if pos[1] == notch[1]:              # the double step  @@1
            pos[0] = (pos[0] + 1) % 26  @@1
            pos[1] = (pos[1] + 1) % 26  @@1
        elif pos[2] == notch[2]:  @@2
            pos[1] = (pos[1] + 1) % 26  @@2
        pos[2] = (pos[2] + 1) % 26  @@3
        c = plug[ord(key) - 65]  @@4
        for i in (2, 1, 0):  @@4
            c = through(WIRING[rotors[i]], pos[i] - ring[i], c)  @@4
        c = ord(REFLECTOR_B[c]) - 65  @@5
        for i in (0, 1, 2):  @@6
            c = through(WIRING[rotors[i]], pos[i] - ring[i], c, True)  @@6
        out += chr(plug[c] + 65)  @@6
    return out`,
  java: `
static final String[] WIRING = {"EKMFLGDQVZNTOWYHXUSPAIBRCJ", "AJDKSIRUXBLHWTMCQGZNPYFVOE",
    "BDFHJLCPRTXVZNYEIWGAKMUSQO", "ESOVPZJAYQUIRHXLNFTGKDCMWB", "VZBRGITYUPSDNHLXAWMJQOFECK"};
static final String NOTCH = "QEVJZ";            // rotor I is 0, ..., rotor V is 4
static final String REFLECTOR_B = "YRUHQSLDPXNGOKMIEBFZCWVJAT";

// Enter the turned rotor shift contacts further round, follow the wire, come out shift back.
static int through(String wiring, int shift, int c, boolean back) {
    c = Math.floorMod(c + shift, 26);
    c = back ? wiring.indexOf('A' + c) : wiring.charAt(c) - 'A';
    return Math.floorMod(c - shift, 26);
}

// rotors, rings and start are given left, middle, right.
static String enigma(String text, int[] rotors, String rings, String start, String plugs) {
    int[] pos = new int[3], ring = new int[3], notch = new int[3], plug = new int[26];
    for (int i = 0; i < 3; i++) {
        pos[i] = start.charAt(i) - 'A';
        ring[i] = rings.charAt(i) - 'A';
        notch[i] = NOTCH.charAt(rotors[i]) - 'A';
    }
    for (int i = 0; i < 26; i++) plug[i] = i;
    for (String pair : plugs.trim().split("\\\\s+")) {
        if (pair.length() < 2) continue;
        int a = pair.charAt(0) - 'A', b = pair.charAt(1) - 'A';
        plug[a] = b;
        plug[b] = a;
    }
    StringBuilder out = new StringBuilder();
    for (char key : text.toUpperCase().toCharArray()) {  @@0
        if (key < 'A' || key > 'Z') continue;
        if (pos[1] == notch[1]) {               // the double step  @@1
            pos[0] = (pos[0] + 1) % 26;  @@1
            pos[1] = (pos[1] + 1) % 26;  @@1
        } else if (pos[2] == notch[2]) {  @@2
            pos[1] = (pos[1] + 1) % 26;  @@2
        }
        pos[2] = (pos[2] + 1) % 26;  @@3
        int c = plug[key - 'A'];  @@4
        for (int i = 2; i >= 0; i--) c = through(WIRING[rotors[i]], pos[i] - ring[i], c, false);  @@4
        c = REFLECTOR_B.charAt(c) - 'A';  @@5
        for (int i = 0; i < 3; i++) c = through(WIRING[rotors[i]], pos[i] - ring[i], c, true);  @@6
        out.append((char) ('A' + plug[c]));  @@6
    }
    return out.toString();
}`,
  cpp: `
const string WIRING[5] = {"EKMFLGDQVZNTOWYHXUSPAIBRCJ", "AJDKSIRUXBLHWTMCQGZNPYFVOE",
    "BDFHJLCPRTXVZNYEIWGAKMUSQO", "ESOVPZJAYQUIRHXLNFTGKDCMWB", "VZBRGITYUPSDNHLXAWMJQOFECK"};
const string NOTCH = "QEVJZ";                   // rotor I is 0, ..., rotor V is 4
const string REFLECTOR_B = "YRUHQSLDPXNGOKMIEBFZCWVJAT";

int mod26(int x) { return ((x % 26) + 26) % 26; }

// Enter the turned rotor shift contacts further round, follow the wire, come out shift back.
int through(const string& wiring, int shift, int c, bool back) {
    c = mod26(c + shift);
    c = back ? (int)wiring.find((char)('A' + c)) : wiring[c] - 'A';
    return mod26(c - shift);
}

// rotors, rings and start are given left, middle, right. plugs holds pairs one space apart, such as "AV BS".
string enigma(const string& text, const int rotors[3], const string& rings, const string& start, const string& plugs) {
    int pos[3], ring[3], notch[3], plug[26];
    for (int i = 0; i < 3; i++) {
        pos[i] = start[i] - 'A';
        ring[i] = rings[i] - 'A';
        notch[i] = NOTCH[rotors[i]] - 'A';
    }
    for (int i = 0; i < 26; i++) plug[i] = i;
    for (size_t i = 0; i + 1 < plugs.size(); i += 3) {
        plug[plugs[i] - 'A'] = plugs[i + 1] - 'A';
        plug[plugs[i + 1] - 'A'] = plugs[i] - 'A';
    }
    string out;
    for (char ch : text) {  @@0
        char key = toupper((unsigned char)ch);
        if (key < 'A' || key > 'Z') continue;
        if (pos[1] == notch[1]) {               // the double step  @@1
            pos[0] = (pos[0] + 1) % 26;  @@1
            pos[1] = (pos[1] + 1) % 26;  @@1
        } else if (pos[2] == notch[2]) {  @@2
            pos[1] = (pos[1] + 1) % 26;  @@2
        }
        pos[2] = (pos[2] + 1) % 26;  @@3
        int c = plug[key - 'A'];  @@4
        for (int i = 2; i >= 0; i--) c = through(WIRING[rotors[i]], pos[i] - ring[i], c, false);  @@4
        c = REFLECTOR_B[c] - 'A';  @@5
        for (int i = 0; i < 3; i++) c = through(WIRING[rotors[i]], pos[i] - ring[i], c, true);  @@6
        out += (char)('A' + plug[c]);  @@6
    }
    return out;
}`,
  c: `
const char *WIRING[5] = {"EKMFLGDQVZNTOWYHXUSPAIBRCJ", "AJDKSIRUXBLHWTMCQGZNPYFVOE",
    "BDFHJLCPRTXVZNYEIWGAKMUSQO", "ESOVPZJAYQUIRHXLNFTGKDCMWB", "VZBRGITYUPSDNHLXAWMJQOFECK"};
const char *NOTCH = "QEVJZ";                    // rotor I is 0, ..., rotor V is 4
const char *REFLECTOR_B = "YRUHQSLDPXNGOKMIEBFZCWVJAT";

int mod26(int x) { return ((x % 26) + 26) % 26; }

// Enter the turned rotor shift contacts further round, follow the wire, come out shift back.
int through(const char *wiring, int shift, int c, int back) {
    c = mod26(c + shift);
    c = back ? (int)(strchr(wiring, 'A' + c) - wiring) : wiring[c] - 'A';
    return mod26(c - shift);
}

// rotors, rings and start are given left, middle, right. plugs holds pairs one space apart, such as "AV BS".
// Writes the result into out, which needs room for the letters of text and a 0.
void enigma(const char *text, const int rotors[3], const char *rings, const char *start, const char *plugs, char *out) {
    int pos[3], ring[3], notch[3], plug[26], len = 0;
    for (int i = 0; i < 3; i++) {
        pos[i] = start[i] - 'A';
        ring[i] = rings[i] - 'A';
        notch[i] = NOTCH[rotors[i]] - 'A';
    }
    for (int i = 0; i < 26; i++) plug[i] = i;
    for (size_t i = 0; i + 1 < strlen(plugs); i += 3) {
        plug[plugs[i] - 'A'] = plugs[i + 1] - 'A';
        plug[plugs[i + 1] - 'A'] = plugs[i] - 'A';
    }
    for (const char *p = text; *p; p++) {  @@0
        char key = toupper((unsigned char)*p);
        if (key < 'A' || key > 'Z') continue;
        if (pos[1] == notch[1]) {               // the double step  @@1
            pos[0] = (pos[0] + 1) % 26;  @@1
            pos[1] = (pos[1] + 1) % 26;  @@1
        } else if (pos[2] == notch[2]) {  @@2
            pos[1] = (pos[1] + 1) % 26;  @@2
        }
        pos[2] = (pos[2] + 1) % 26;  @@3
        int c = plug[key - 'A'];  @@4
        for (int i = 2; i >= 0; i--) c = through(WIRING[rotors[i]], pos[i] - ring[i], c, 0);  @@4
        c = REFLECTOR_B[c] - 'A';  @@5
        for (int i = 0; i < 3; i++) c = through(WIRING[rotors[i]], pos[i] - ring[i], c, 1);  @@6
        out[len++] = (char)('A' + plug[c]);  @@6
    }
    out[len] = 0;
}`,
};
