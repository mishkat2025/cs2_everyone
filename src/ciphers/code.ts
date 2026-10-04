// Every classical cipher as a small program, in four languages.
//
// Each sample has an `encrypt` and a `decrypt` function that follow the same
// rules as the page: only the letters a to z are used, plaintext is written
// in lowercase and ciphertext in capitals.
//
// String.raw keeps backslashes (such as '\0' in C) exactly as written.

import type { Sources } from '../dsa/code';

const s = String.raw;

export const cipherCode: Record<string, Sources> = {
  additive: {
    python: s`
def encrypt(text, k):
    out = ""
    for ch in text.lower():
        if 'a' <= ch <= 'z':                      # skip spaces and punctuation
            p = ord(ch) - ord('a')                # a = 0, b = 1, ... z = 25
            out += chr((p + k) % 26 + ord('A'))   # shift forward, wrap past z
    return out

def decrypt(text, k):
    out = ""
    for ch in text.lower():
        if 'a' <= ch <= 'z':
            c = ord(ch) - ord('a')
            out += chr((c - k) % 26 + ord('a'))   # shift back by the same key
    return out`,
    java: s`
static String encrypt(String text, int k) {
    StringBuilder out = new StringBuilder();
    for (char ch : text.toLowerCase().toCharArray()) {
        if (ch < 'a' || ch > 'z') continue;         // skip spaces and punctuation
        int p = ch - 'a';                           // a = 0, b = 1, ... z = 25
        out.append((char) ('A' + (p + k) % 26));    // shift forward, wrap past z
    }
    return out.toString();
}

static String decrypt(String text, int k) {
    StringBuilder out = new StringBuilder();
    for (char ch : text.toLowerCase().toCharArray()) {
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        out.append((char) ('a' + (c - k + 26) % 26));   // + 26 stops the result going negative
    }
    return out.toString();
}`,
    cpp: s`
string encrypt(string text, int k) {
    string out;
    for (char ch : text) {
        ch = tolower(ch);
        if (ch < 'a' || ch > 'z') continue;    // skip spaces and punctuation
        int p = ch - 'a';                      // a = 0, b = 1, ... z = 25
        out += char('A' + (p + k) % 26);       // shift forward, wrap past z
    }
    return out;
}

string decrypt(string text, int k) {
    string out;
    for (char ch : text) {
        ch = tolower(ch);
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        out += char('a' + (c - k + 26) % 26);  // + 26 stops the result going negative
    }
    return out;
}`,
    c: s`
void encrypt(const char *text, int k, char *out) {
    int n = 0;
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch < 'a' || ch > 'z') continue;    // skip spaces and punctuation
        int p = ch - 'a';                      // a = 0, b = 1, ... z = 25
        out[n++] = 'A' + (p + k) % 26;         // shift forward, wrap past z
    }
    out[n] = '\0';
}

void decrypt(const char *text, int k, char *out) {
    int n = 0;
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        out[n++] = 'a' + (c - k + 26) % 26;    // + 26 stops the result going negative
    }
    out[n] = '\0';
}`,
  },

  multiplicative: {
    python: s`
def inverse(k):
    # the number that undoes multiplying by k: (k * x) mod 26 = 1
    for x in range(1, 26):
        if (k * x) % 26 == 1:
            return x
    raise ValueError("k has no inverse mod 26")

def encrypt(text, k):
    out = ""
    for ch in text.lower():
        if 'a' <= ch <= 'z':
            p = ord(ch) - ord('a')
            out += chr((p * k) % 26 + ord('A'))
    return out

def decrypt(text, k):
    k_inverse = inverse(k)
    out = ""
    for ch in text.lower():
        if 'a' <= ch <= 'z':
            c = ord(ch) - ord('a')
            out += chr((c * k_inverse) % 26 + ord('a'))
    return out`,
    java: s`
// The number that undoes multiplying by k: (k * x) mod 26 = 1. Returns -1 if there is none.
static int inverse(int k) {
    for (int x = 1; x < 26; x++)
        if ((k * x) % 26 == 1) return x;
    return -1;
}

static String encrypt(String text, int k) {
    StringBuilder out = new StringBuilder();
    for (char ch : text.toLowerCase().toCharArray()) {
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        out.append((char) ('A' + (p * k) % 26));
    }
    return out.toString();
}

static String decrypt(String text, int k) {
    int kInverse = inverse(k);
    StringBuilder out = new StringBuilder();
    for (char ch : text.toLowerCase().toCharArray()) {
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        out.append((char) ('a' + (c * kInverse) % 26));
    }
    return out.toString();
}`,
    cpp: s`
// The number that undoes multiplying by k: (k * x) mod 26 = 1. Returns -1 if there is none.
int inverse(int k) {
    for (int x = 1; x < 26; x++)
        if ((k * x) % 26 == 1) return x;
    return -1;
}

string encrypt(string text, int k) {
    string out;
    for (char ch : text) {
        ch = tolower(ch);
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        out += char('A' + (p * k) % 26);
    }
    return out;
}

string decrypt(string text, int k) {
    int kInverse = inverse(k);
    string out;
    for (char ch : text) {
        ch = tolower(ch);
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        out += char('a' + (c * kInverse) % 26);
    }
    return out;
}`,
    c: s`
// The number that undoes multiplying by k: (k * x) mod 26 = 1. Returns -1 if there is none.
int inverse(int k) {
    for (int x = 1; x < 26; x++)
        if ((k * x) % 26 == 1) return x;
    return -1;
}

void encrypt(const char *text, int k, char *out) {
    int n = 0;
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        out[n++] = 'A' + (p * k) % 26;
    }
    out[n] = '\0';
}

void decrypt(const char *text, int k, char *out) {
    int k_inverse = inverse(k), n = 0;
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        out[n++] = 'a' + (c * k_inverse) % 26;
    }
    out[n] = '\0';
}`,
  },

  affine: {
    python: s`
def inverse(k):
    # the number that undoes multiplying by k: (k * x) mod 26 = 1
    for x in range(1, 26):
        if (k * x) % 26 == 1:
            return x
    raise ValueError("k1 has no inverse mod 26")

def encrypt(text, k1, k2):
    out = ""
    for ch in text.lower():
        if 'a' <= ch <= 'z':
            p = ord(ch) - ord('a')
            out += chr((p * k1 + k2) % 26 + ord('A'))    # multiply, then add
    return out

def decrypt(text, k1, k2):
    k1_inverse = inverse(k1)
    out = ""
    for ch in text.lower():
        if 'a' <= ch <= 'z':
            c = ord(ch) - ord('a')
            out += chr(((c - k2) * k1_inverse) % 26 + ord('a'))   # undo the add, then the multiply
    return out`,
    java: s`
// The number that undoes multiplying by k: (k * x) mod 26 = 1. Returns -1 if there is none.
static int inverse(int k) {
    for (int x = 1; x < 26; x++)
        if ((k * x) % 26 == 1) return x;
    return -1;
}

static String encrypt(String text, int k1, int k2) {
    StringBuilder out = new StringBuilder();
    for (char ch : text.toLowerCase().toCharArray()) {
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        out.append((char) ('A' + (p * k1 + k2) % 26));    // multiply, then add
    }
    return out.toString();
}

static String decrypt(String text, int k1, int k2) {
    int k1Inverse = inverse(k1);
    StringBuilder out = new StringBuilder();
    for (char ch : text.toLowerCase().toCharArray()) {
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        out.append((char) ('a' + ((c - k2 + 26) * k1Inverse) % 26));   // undo the add, then the multiply
    }
    return out.toString();
}`,
    cpp: s`
// The number that undoes multiplying by k: (k * x) mod 26 = 1. Returns -1 if there is none.
int inverse(int k) {
    for (int x = 1; x < 26; x++)
        if ((k * x) % 26 == 1) return x;
    return -1;
}

string encrypt(string text, int k1, int k2) {
    string out;
    for (char ch : text) {
        ch = tolower(ch);
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        out += char('A' + (p * k1 + k2) % 26);    // multiply, then add
    }
    return out;
}

string decrypt(string text, int k1, int k2) {
    int k1Inverse = inverse(k1);
    string out;
    for (char ch : text) {
        ch = tolower(ch);
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        out += char('a' + ((c - k2 + 26) * k1Inverse) % 26);   // undo the add, then the multiply
    }
    return out;
}`,
    c: s`
// The number that undoes multiplying by k: (k * x) mod 26 = 1. Returns -1 if there is none.
int inverse(int k) {
    for (int x = 1; x < 26; x++)
        if ((k * x) % 26 == 1) return x;
    return -1;
}

void encrypt(const char *text, int k1, int k2, char *out) {
    int n = 0;
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        out[n++] = 'A' + (p * k1 + k2) % 26;    // multiply, then add
    }
    out[n] = '\0';
}

void decrypt(const char *text, int k1, int k2, char *out) {
    int k1_inverse = inverse(k1), n = 0;
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        out[n++] = 'a' + ((c - k2 + 26) * k1_inverse) % 26;   // undo the add, then the multiply
    }
    out[n] = '\0';
}`,
  },

  substitution: {
    python: s`
# table is the 26 ciphertext letters for a to z, for example "NOATRBECFUXDQGYLKHVIJMPZSW"

def encrypt(text, table):
    out = ""
    for ch in text.lower():
        if 'a' <= ch <= 'z':
            out += table[ord(ch) - ord('a')].upper()    # look the letter up in the table
    return out

def decrypt(text, table):
    out = ""
    for ch in text.upper():
        if 'A' <= ch <= 'Z':
            position = table.upper().index(ch)          # where the letter sits in the table
            out += chr(position + ord('a'))
    return out`,
    java: s`
// table is the 26 ciphertext letters for a to z, in capitals,
// for example "NOATRBECFUXDQGYLKHVIJMPZSW".

static String encrypt(String text, String table) {
    StringBuilder out = new StringBuilder();
    for (char ch : text.toLowerCase().toCharArray()) {
        if (ch < 'a' || ch > 'z') continue;
        out.append(table.charAt(ch - 'a'));        // look the letter up in the table
    }
    return out.toString();
}

static String decrypt(String text, String table) {
    StringBuilder out = new StringBuilder();
    for (char ch : text.toUpperCase().toCharArray()) {
        if (ch < 'A' || ch > 'Z') continue;
        int position = table.indexOf(ch);          // where the letter sits in the table
        out.append((char) ('a' + position));
    }
    return out.toString();
}`,
    cpp: s`
// table is the 26 ciphertext letters for a to z, in capitals,
// for example "NOATRBECFUXDQGYLKHVIJMPZSW".

string encrypt(string text, string table) {
    string out;
    for (char ch : text) {
        ch = tolower(ch);
        if (ch < 'a' || ch > 'z') continue;
        out += table[ch - 'a'];                    // look the letter up in the table
    }
    return out;
}

string decrypt(string text, string table) {
    string out;
    for (char ch : text) {
        ch = toupper(ch);
        if (ch < 'A' || ch > 'Z') continue;
        int position = table.find(ch);             // where the letter sits in the table
        out += char('a' + position);
    }
    return out;
}`,
    c: s`
// table is the 26 ciphertext letters for a to z, in capitals,
// for example "NOATRBECFUXDQGYLKHVIJMPZSW".

void encrypt(const char *text, const char *table, char *out) {
    int n = 0;
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch < 'a' || ch > 'z') continue;
        out[n++] = table[ch - 'a'];                // look the letter up in the table
    }
    out[n] = '\0';
}

void decrypt(const char *text, const char *table, char *out) {
    int n = 0;
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = toupper(text[i]);
        if (ch < 'A' || ch > 'Z') continue;
        int position = strchr(table, ch) - table;  // where the letter sits in the table
        out[n++] = 'a' + position;
    }
    out[n] = '\0';
}`,
  },

  autokey: {
    python: s`
def encrypt(text, k1):
    out = ""
    k = k1                                   # the first key is agreed in advance
    for ch in text.lower():
        if 'a' <= ch <= 'z':
            p = ord(ch) - ord('a')
            out += chr((p + k) % 26 + ord('A'))
            k = p                            # the next key is this plaintext letter
    return out

def decrypt(text, k1):
    out = ""
    k = k1
    for ch in text.lower():
        if 'a' <= ch <= 'z':
            c = ord(ch) - ord('a')
            p = (c - k) % 26
            out += chr(p + ord('a'))
            k = p                            # the letter just recovered is the next key
    return out`,
    java: s`
static String encrypt(String text, int k1) {
    StringBuilder out = new StringBuilder();
    int k = k1;                              // the first key is agreed in advance
    for (char ch : text.toLowerCase().toCharArray()) {
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        out.append((char) ('A' + (p + k) % 26));
        k = p;                               // the next key is this plaintext letter
    }
    return out.toString();
}

static String decrypt(String text, int k1) {
    StringBuilder out = new StringBuilder();
    int k = k1;
    for (char ch : text.toLowerCase().toCharArray()) {
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        int p = (c - k + 26) % 26;
        out.append((char) ('a' + p));
        k = p;                               // the letter just recovered is the next key
    }
    return out.toString();
}`,
    cpp: s`
string encrypt(string text, int k1) {
    string out;
    int k = k1;                              // the first key is agreed in advance
    for (char ch : text) {
        ch = tolower(ch);
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        out += char('A' + (p + k) % 26);
        k = p;                               // the next key is this plaintext letter
    }
    return out;
}

string decrypt(string text, int k1) {
    string out;
    int k = k1;
    for (char ch : text) {
        ch = tolower(ch);
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        int p = (c - k + 26) % 26;
        out += char('a' + p);
        k = p;                               // the letter just recovered is the next key
    }
    return out;
}`,
    c: s`
void encrypt(const char *text, int k1, char *out) {
    int n = 0, k = k1;                       // the first key is agreed in advance
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        out[n++] = 'A' + (p + k) % 26;
        k = p;                               // the next key is this plaintext letter
    }
    out[n] = '\0';
}

void decrypt(const char *text, int k1, char *out) {
    int n = 0, k = k1;
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        int p = (c - k + 26) % 26;
        out[n++] = 'a' + p;
        k = p;                               // the letter just recovered is the next key
    }
    out[n] = '\0';
}`,
  },

  vigenere: {
    python: s`
# keyword must be letters only, for example "PASCAL"

def encrypt(text, keyword):
    out = ""
    i = 0                                    # counts the letters used so far
    for ch in text.lower():
        if 'a' <= ch <= 'z':
            p = ord(ch) - ord('a')
            k = ord(keyword[i % len(keyword)].lower()) - ord('a')   # the keyword repeats
            out += chr((p + k) % 26 + ord('A'))
            i += 1
    return out

def decrypt(text, keyword):
    out = ""
    i = 0
    for ch in text.lower():
        if 'a' <= ch <= 'z':
            c = ord(ch) - ord('a')
            k = ord(keyword[i % len(keyword)].lower()) - ord('a')
            out += chr((c - k) % 26 + ord('a'))
            i += 1
    return out`,
    java: s`
// keyword must be letters only, for example "PASCAL".

static String encrypt(String text, String keyword) {
    StringBuilder out = new StringBuilder();
    String key = keyword.toLowerCase();
    int i = 0;                               // counts the letters used so far
    for (char ch : text.toLowerCase().toCharArray()) {
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        int k = key.charAt(i % key.length()) - 'a';     // the keyword repeats
        out.append((char) ('A' + (p + k) % 26));
        i++;
    }
    return out.toString();
}

static String decrypt(String text, String keyword) {
    StringBuilder out = new StringBuilder();
    String key = keyword.toLowerCase();
    int i = 0;
    for (char ch : text.toLowerCase().toCharArray()) {
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        int k = key.charAt(i % key.length()) - 'a';
        out.append((char) ('a' + (c - k + 26) % 26));
        i++;
    }
    return out.toString();
}`,
    cpp: s`
// keyword must be letters only, for example "PASCAL".

string encrypt(string text, string keyword) {
    string out;
    int i = 0;                               // counts the letters used so far
    for (char ch : text) {
        ch = tolower(ch);
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        int k = tolower(keyword[i % keyword.size()]) - 'a';   // the keyword repeats
        out += char('A' + (p + k) % 26);
        i++;
    }
    return out;
}

string decrypt(string text, string keyword) {
    string out;
    int i = 0;
    for (char ch : text) {
        ch = tolower(ch);
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        int k = tolower(keyword[i % keyword.size()]) - 'a';
        out += char('a' + (c - k + 26) % 26);
        i++;
    }
    return out;
}`,
    c: s`
// keyword must be letters only, for example "PASCAL".

void encrypt(const char *text, const char *keyword, char *out) {
    int n = 0, length = strlen(keyword);
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch < 'a' || ch > 'z') continue;
        int p = ch - 'a';
        int k = tolower(keyword[n % length]) - 'a';     // the keyword repeats
        out[n++] = 'A' + (p + k) % 26;
    }
    out[n] = '\0';
}

void decrypt(const char *text, const char *keyword, char *out) {
    int n = 0, length = strlen(keyword);
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch < 'a' || ch > 'z') continue;
        int c = ch - 'a';
        int k = tolower(keyword[n % length]) - 'a';
        out[n++] = 'a' + (c - k + 26) % 26;
    }
    out[n] = '\0';
}`,
  },

  playfair: {
    python: s`
def build_square(keyword):
    # the keyword's letters first, then the rest of the alphabet. i and j share a cell.
    square = ""
    for ch in keyword.lower().replace("j", "i") + "abcdefghiklmnopqrstuvwxyz":
        if 'a' <= ch <= 'z' and ch not in square:
            square += ch
    return square                              # 25 letters, read row by row

def clean(text):
    return [ch for ch in text.lower().replace("j", "i") if 'a' <= ch <= 'z']

def make_pairs(letters):
    pairs = []
    i = 0
    while i < len(letters):
        a = letters[i]
        if i + 1 == len(letters):              # a letter left alone at the end
            pairs.append(a + ("x" if a == "z" else "z"))
            i += 1
        elif letters[i + 1] == a:              # a double letter: split it with a bogus letter
            pairs.append(a + ("z" if a == "x" else "x"))
            i += 1
        else:
            pairs.append(a + letters[i + 1])
            i += 2
    return pairs

def transform(square, pair, move):
    ra, ca = divmod(square.index(pair[0]), 5)  # row and column of each letter
    rb, cb = divmod(square.index(pair[1]), 5)
    if ra == rb:                               # same row: move along the row
        ca, cb = (ca + move) % 5, (cb + move) % 5
    elif ca == cb:                             # same column: move along the column
        ra, rb = (ra + move) % 5, (rb + move) % 5
    else:                                      # rectangle: swap the columns
        ca, cb = cb, ca
    return square[ra * 5 + ca] + square[rb * 5 + cb]

def encrypt(text, keyword):
    square = build_square(keyword)
    return "".join(transform(square, pair, 1) for pair in make_pairs(clean(text))).upper()

def decrypt(text, keyword):
    square = build_square(keyword)
    letters = clean(text)
    pairs = [letters[i] + letters[i + 1] for i in range(0, len(letters) - 1, 2)]
    # moving 4 places forward in a row of 5 is the same as moving 1 place back
    return "".join(transform(square, pair, 4) for pair in pairs)`,
    java: s`
// The keyword's letters first, then the rest of the alphabet. i and j share a cell.
static String buildSquare(String keyword) {
    StringBuilder square = new StringBuilder();
    for (char ch : (keyword.toLowerCase() + "abcdefghiklmnopqrstuvwxyz").toCharArray()) {
        if (ch == 'j') ch = 'i';
        if (ch >= 'a' && ch <= 'z' && square.indexOf(String.valueOf(ch)) < 0) square.append(ch);
    }
    return square.toString();                  // 25 letters, read row by row
}

static String clean(String text) {
    return text.toLowerCase().replace('j', 'i').replaceAll("[^a-z]", "");
}

static String transform(String square, char a, char b, int move) {
    int ra = square.indexOf(a) / 5, ca = square.indexOf(a) % 5;   // row and column of each letter
    int rb = square.indexOf(b) / 5, cb = square.indexOf(b) % 5;
    if (ra == rb) { ca = (ca + move) % 5; cb = (cb + move) % 5; }         // same row
    else if (ca == cb) { ra = (ra + move) % 5; rb = (rb + move) % 5; }    // same column
    else { int t = ca; ca = cb; cb = t; }                                 // rectangle: swap the columns
    return "" + square.charAt(ra * 5 + ca) + square.charAt(rb * 5 + cb);
}

static String encrypt(String text, String keyword) {
    String square = buildSquare(keyword), letters = clean(text);
    StringBuilder out = new StringBuilder();
    int i = 0;
    while (i < letters.length()) {
        char a = letters.charAt(i), b;
        if (i + 1 == letters.length()) { b = a == 'z' ? 'x' : 'z'; i += 1; }             // a letter left alone at the end
        else if (letters.charAt(i + 1) == a) { b = a == 'x' ? 'z' : 'x'; i += 1; }       // a double letter
        else { b = letters.charAt(i + 1); i += 2; }
        out.append(transform(square, a, b, 1));
    }
    return out.toString().toUpperCase();
}

static String decrypt(String text, String keyword) {
    String square = buildSquare(keyword), letters = clean(text);
    StringBuilder out = new StringBuilder();
    // moving 4 places forward in a row of 5 is the same as moving 1 place back
    for (int i = 0; i + 1 < letters.length(); i += 2)
        out.append(transform(square, letters.charAt(i), letters.charAt(i + 1), 4));
    return out.toString();
}`,
    cpp: s`
// The keyword's letters first, then the rest of the alphabet. i and j share a cell.
string buildSquare(string keyword) {
    string square;
    for (char ch : keyword + "abcdefghiklmnopqrstuvwxyz") {
        ch = tolower(ch);
        if (ch == 'j') ch = 'i';
        if (ch >= 'a' && ch <= 'z' && square.find(ch) == string::npos) square += ch;
    }
    return square;                             // 25 letters, read row by row
}

string clean(string text) {
    string letters;
    for (char ch : text) {
        ch = tolower(ch);
        if (ch == 'j') ch = 'i';
        if (ch >= 'a' && ch <= 'z') letters += ch;
    }
    return letters;
}

string transform(const string& square, char a, char b, int move) {
    int ra = square.find(a) / 5, ca = square.find(a) % 5;   // row and column of each letter
    int rb = square.find(b) / 5, cb = square.find(b) % 5;
    if (ra == rb) { ca = (ca + move) % 5; cb = (cb + move) % 5; }         // same row
    else if (ca == cb) { ra = (ra + move) % 5; rb = (rb + move) % 5; }    // same column
    else swap(ca, cb);                                                    // rectangle: swap the columns
    return string() + square[ra * 5 + ca] + square[rb * 5 + cb];
}

string encrypt(string text, string keyword) {
    string square = buildSquare(keyword), letters = clean(text), out;
    size_t i = 0;
    while (i < letters.size()) {
        char a = letters[i], b;
        if (i + 1 == letters.size()) { b = a == 'z' ? 'x' : 'z'; i += 1; }      // a letter left alone at the end
        else if (letters[i + 1] == a) { b = a == 'x' ? 'z' : 'x'; i += 1; }     // a double letter
        else { b = letters[i + 1]; i += 2; }
        out += transform(square, a, b, 1);
    }
    for (char& ch : out) ch = toupper(ch);
    return out;
}

string decrypt(string text, string keyword) {
    string square = buildSquare(keyword), letters = clean(text), out;
    // moving 4 places forward in a row of 5 is the same as moving 1 place back
    for (size_t i = 0; i + 1 < letters.size(); i += 2)
        out += transform(square, letters[i], letters[i + 1], 4);
    return out;
}`,
    c: s`
// The keyword's letters first, then the rest of the alphabet. i and j share a cell.
void build_square(const char *keyword, char square[26]) {
    const char *alphabet = "abcdefghiklmnopqrstuvwxyz";
    int n = 0;
    for (int pass = 0; pass < 2; pass++) {
        const char *source = pass == 0 ? keyword : alphabet;
        for (int i = 0; source[i] != '\0'; i++) {
            char ch = tolower(source[i]);
            if (ch == 'j') ch = 'i';
            if (ch < 'a' || ch > 'z') continue;
            if (memchr(square, ch, n) == NULL) square[n++] = ch;
        }
    }
    square[25] = '\0';                         // 25 letters, read row by row
}

// Keeps the letters of text, in lowercase, with j written as i. Returns how many there are.
int clean(const char *text, char *letters) {
    int n = 0;
    for (int i = 0; text[i] != '\0'; i++) {
        char ch = tolower(text[i]);
        if (ch == 'j') ch = 'i';
        if (ch >= 'a' && ch <= 'z') letters[n++] = ch;
    }
    return n;
}

void transform(const char *square, char a, char b, int move, char *out) {
    int ia = strchr(square, a) - square, ib = strchr(square, b) - square;
    int ra = ia / 5, ca = ia % 5, rb = ib / 5, cb = ib % 5;   // row and column of each letter
    if (ra == rb) { ca = (ca + move) % 5; cb = (cb + move) % 5; }         // same row
    else if (ca == cb) { ra = (ra + move) % 5; rb = (rb + move) % 5; }    // same column
    else { int t = ca; ca = cb; cb = t; }                                 // rectangle: swap the columns
    out[0] = square[ra * 5 + ca];
    out[1] = square[rb * 5 + cb];
}

// out needs room for twice as many letters as text, plus one.
void encrypt(const char *text, const char *keyword, char *out) {
    char square[26], letters[strlen(text) + 1];
    build_square(keyword, square);
    int count = clean(text, letters), n = 0, i = 0;
    while (i < count) {
        char a = letters[i], b;
        if (i + 1 == count) { b = a == 'z' ? 'x' : 'z'; i += 1; }             // a letter left alone at the end
        else if (letters[i + 1] == a) { b = a == 'x' ? 'z' : 'x'; i += 1; }   // a double letter
        else { b = letters[i + 1]; i += 2; }
        transform(square, a, b, 1, out + n);
        n += 2;
    }
    out[n] = '\0';
    for (i = 0; i < n; i++) out[i] = toupper(out[i]);
}

void decrypt(const char *text, const char *keyword, char *out) {
    char square[26], letters[strlen(text) + 1];
    build_square(keyword, square);
    int count = clean(text, letters), n = 0;
    // moving 4 places forward in a row of 5 is the same as moving 1 place back
    for (int i = 0; i + 1 < count; i += 2, n += 2)
        transform(square, letters[i], letters[i + 1], 4, out + n);
    out[n] = '\0';
}`,
  },

  'rail-fence': {
    python: s`
def rail_of(i, rails):
    # which rail letter number i lands on when writing in a zigzag
    period = 2 * (rails - 1)
    k = i % period
    return k if k < rails else period - k

def encrypt(text, rails):
    letters = [ch for ch in text.lower() if 'a' <= ch <= 'z']
    out = ""
    for r in range(rails):                     # read the rails one after another
        for i, ch in enumerate(letters):
            if rail_of(i, rails) == r:
                out += ch.upper()
    return out

def decrypt(text, rails):
    letters = [ch for ch in text.lower() if 'a' <= ch <= 'z']
    out = [""] * len(letters)
    k = 0
    for r in range(rails):                     # fill the same zigzag, rail by rail
        for i in range(len(letters)):
            if rail_of(i, rails) == r:
                out[i] = letters[k]
                k += 1
    return "".join(out)`,
    java: s`
// Which rail letter number i lands on when writing in a zigzag.
static int railOf(int i, int rails) {
    int period = 2 * (rails - 1);
    int k = i % period;
    return k < rails ? k : period - k;
}

static String encrypt(String text, int rails) {
    String letters = text.toLowerCase().replaceAll("[^a-z]", "");
    StringBuilder out = new StringBuilder();
    for (int r = 0; r < rails; r++)            // read the rails one after another
        for (int i = 0; i < letters.length(); i++)
            if (railOf(i, rails) == r) out.append(letters.charAt(i));
    return out.toString().toUpperCase();
}

static String decrypt(String text, int rails) {
    String letters = text.toLowerCase().replaceAll("[^a-z]", "");
    char[] out = new char[letters.length()];
    int k = 0;
    for (int r = 0; r < rails; r++)            // fill the same zigzag, rail by rail
        for (int i = 0; i < letters.length(); i++)
            if (railOf(i, rails) == r) out[i] = letters.charAt(k++);
    return new String(out);
}`,
    cpp: s`
// Which rail letter number i lands on when writing in a zigzag.
int railOf(int i, int rails) {
    int period = 2 * (rails - 1);
    int k = i % period;
    return k < rails ? k : period - k;
}

string lettersOnly(string text) {
    string letters;
    for (char ch : text)
        if (isalpha((unsigned char)ch)) letters += tolower(ch);
    return letters;
}

string encrypt(string text, int rails) {
    string letters = lettersOnly(text), out;
    int n = letters.size();
    for (int r = 0; r < rails; r++)            // read the rails one after another
        for (int i = 0; i < n; i++)
            if (railOf(i, rails) == r) out += toupper(letters[i]);
    return out;
}

string decrypt(string text, int rails) {
    string letters = lettersOnly(text);
    int n = letters.size(), k = 0;
    string out(n, ' ');
    for (int r = 0; r < rails; r++)            // fill the same zigzag, rail by rail
        for (int i = 0; i < n; i++)
            if (railOf(i, rails) == r) out[i] = letters[k++];
    return out;
}`,
    c: s`
// Which rail letter number i lands on when writing in a zigzag.
int rail_of(int i, int rails) {
    int period = 2 * (rails - 1);
    int k = i % period;
    return k < rails ? k : period - k;
}

// Copies only the letters of text into letters, in lowercase. Returns how many there are.
int letters_only(const char *text, char *letters) {
    int n = 0;
    for (int i = 0; text[i] != '\0'; i++)
        if (isalpha((unsigned char)text[i])) letters[n++] = tolower(text[i]);
    return n;
}

void encrypt(const char *text, int rails, char *out) {
    char letters[strlen(text) + 1];
    int count = letters_only(text, letters), n = 0;
    for (int r = 0; r < rails; r++)            // read the rails one after another
        for (int i = 0; i < count; i++)
            if (rail_of(i, rails) == r) out[n++] = toupper(letters[i]);
    out[n] = '\0';
}

void decrypt(const char *text, int rails, char *out) {
    char letters[strlen(text) + 1];
    int count = letters_only(text, letters), k = 0;
    for (int r = 0; r < rails; r++)            // fill the same zigzag, rail by rail
        for (int i = 0; i < count; i++)
            if (rail_of(i, rails) == r) out[i] = letters[k++];
    out[count] = '\0';
}`,
  },

  columnar: {
    python: s`
def encrypt(text, columns):
    letters = [ch for ch in text.lower() if 'a' <= ch <= 'z']
    out = ""
    for c in range(columns):                           # one column at a time
        for i in range(c, len(letters), columns):      # every letter that sits in column c
            out += letters[i].upper()
    return out

def decrypt(text, columns):
    letters = [ch for ch in text.lower() if 'a' <= ch <= 'z']
    out = [""] * len(letters)
    k = 0
    for c in range(columns):                           # fill the table column by column
        for i in range(c, len(letters), columns):
            out[i] = letters[k]
            k += 1
    return "".join(out)                                # then read it row by row`,
    java: s`
static String encrypt(String text, int columns) {
    String letters = text.toLowerCase().replaceAll("[^a-z]", "");
    StringBuilder out = new StringBuilder();
    for (int c = 0; c < columns; c++)                           // one column at a time
        for (int i = c; i < letters.length(); i += columns)     // every letter that sits in column c
            out.append(letters.charAt(i));
    return out.toString().toUpperCase();
}

static String decrypt(String text, int columns) {
    String letters = text.toLowerCase().replaceAll("[^a-z]", "");
    char[] out = new char[letters.length()];
    int k = 0;
    for (int c = 0; c < columns; c++)                           // fill the table column by column
        for (int i = c; i < letters.length(); i += columns)
            out[i] = letters.charAt(k++);
    return new String(out);                                     // then read it row by row
}`,
    cpp: s`
string lettersOnly(string text) {
    string letters;
    for (char ch : text)
        if (isalpha((unsigned char)ch)) letters += tolower(ch);
    return letters;
}

string encrypt(string text, int columns) {
    string letters = lettersOnly(text), out;
    int n = letters.size();
    for (int c = 0; c < columns; c++)                  // one column at a time
        for (int i = c; i < n; i += columns)           // every letter that sits in column c
            out += toupper(letters[i]);
    return out;
}

string decrypt(string text, int columns) {
    string letters = lettersOnly(text);
    int n = letters.size(), k = 0;
    string out(n, ' ');
    for (int c = 0; c < columns; c++)                  // fill the table column by column
        for (int i = c; i < n; i += columns)
            out[i] = letters[k++];
    return out;                                        // then read it row by row
}`,
    c: s`
// Copies only the letters of text into letters, in lowercase. Returns how many there are.
int letters_only(const char *text, char *letters) {
    int n = 0;
    for (int i = 0; text[i] != '\0'; i++)
        if (isalpha((unsigned char)text[i])) letters[n++] = tolower(text[i]);
    return n;
}

void encrypt(const char *text, int columns, char *out) {
    char letters[strlen(text) + 1];
    int count = letters_only(text, letters), n = 0;
    for (int c = 0; c < columns; c++)                  // one column at a time
        for (int i = c; i < count; i += columns)       // every letter that sits in column c
            out[n++] = toupper(letters[i]);
    out[n] = '\0';
}

void decrypt(const char *text, int columns, char *out) {
    char letters[strlen(text) + 1];
    int count = letters_only(text, letters), k = 0;
    for (int c = 0; c < columns; c++)                  // fill the table column by column
        for (int i = c; i < count; i += columns)
            out[i] = letters[k++];
    out[count] = '\0';                                 // then read it row by row
}`,
  },

  'keyed-transposition': {
    python: s`
# key is a list such as [3, 1, 4, 5, 2]: each number from 1 to n, used once

def permute(letters, key):
    size = len(key)
    out = ""
    for start in range(0, len(letters), size):     # one block at a time
        block = letters[start:start + size]
        for position in key:                       # the key says which letter to take next
            out += block[position - 1]
    return out

def encrypt(text, key):
    letters = "".join(ch for ch in text.lower() if 'a' <= ch <= 'z')
    while len(letters) % len(key) != 0:            # fill the last block with the bogus letter z
        letters += "z"
    return permute(letters, key).upper()

def decrypt(text, key):
    inverse = [0] * len(key)
    for to, source in enumerate(key):
        inverse[source - 1] = to + 1               # undo the move: what came from "source" goes back
    letters = "".join(ch for ch in text.lower() if 'a' <= ch <= 'z')
    return permute(letters, inverse)`,
    java: s`
// key is an array such as {3, 1, 4, 5, 2}: each number from 1 to n, used once.

static String permute(String letters, int[] key) {
    StringBuilder out = new StringBuilder();
    for (int start = 0; start < letters.length(); start += key.length)   // one block at a time
        for (int position : key)                                         // the key says which letter to take next
            out.append(letters.charAt(start + position - 1));
    return out.toString();
}

static String encrypt(String text, int[] key) {
    StringBuilder letters = new StringBuilder(text.toLowerCase().replaceAll("[^a-z]", ""));
    while (letters.length() % key.length != 0) letters.append('z');      // fill the last block with z
    return permute(letters.toString(), key).toUpperCase();
}

static String decrypt(String text, int[] key) {
    int[] inverse = new int[key.length];
    for (int to = 0; to < key.length; to++)
        inverse[key[to] - 1] = to + 1;                                   // undo the move
    return permute(text.toLowerCase().replaceAll("[^a-z]", ""), inverse);
}`,
    cpp: s`
// key is a list such as {3, 1, 4, 5, 2}: each number from 1 to n, used once.

string lettersOnly(string text) {
    string letters;
    for (char ch : text)
        if (isalpha((unsigned char)ch)) letters += tolower(ch);
    return letters;
}

string permute(const string& letters, const vector<int>& key) {
    string out;
    for (size_t start = 0; start < letters.size(); start += key.size())  // one block at a time
        for (int position : key)                                         // the key says which letter to take next
            out += letters[start + position - 1];
    return out;
}

string encrypt(string text, vector<int> key) {
    string letters = lettersOnly(text);
    while (letters.size() % key.size() != 0) letters += 'z';             // fill the last block with z
    string out = permute(letters, key);
    for (char& ch : out) ch = toupper(ch);
    return out;
}

string decrypt(string text, vector<int> key) {
    vector<int> inverse(key.size());
    for (size_t to = 0; to < key.size(); to++)
        inverse[key[to] - 1] = to + 1;                                   // undo the move
    return permute(lettersOnly(text), inverse);
}`,
    c: s`
// key is an array such as {3, 1, 4, 5, 2}: each number from 1 to size, used once.

// Rearranges count letters, one block of "size" at a time.
void permute(const char *letters, int count, const int key[], int size, char *out) {
    int n = 0;
    for (int start = 0; start < count; start += size)      // one block at a time
        for (int j = 0; j < size; j++)                     // the key says which letter to take next
            out[n++] = letters[start + key[j] - 1];
    out[n] = '\0';
}

// out needs room for the letters of text plus up to size - 1 bogus letters, plus one.
void encrypt(const char *text, const int key[], int size, char *out) {
    char letters[strlen(text) + size + 1];
    int count = 0;
    for (int i = 0; text[i] != '\0'; i++)
        if (isalpha((unsigned char)text[i])) letters[count++] = toupper(text[i]);
    while (count % size != 0) letters[count++] = 'Z';      // fill the last block with z
    permute(letters, count, key, size, out);
}

void decrypt(const char *text, const int key[], int size, char *out) {
    int inverse[size];
    for (int to = 0; to < size; to++)
        inverse[key[to] - 1] = to + 1;                     // undo the move
    char letters[strlen(text) + 1];
    int count = 0;
    for (int i = 0; text[i] != '\0'; i++)
        if (isalpha((unsigned char)text[i])) letters[count++] = tolower(text[i]);
    permute(letters, count, inverse, size, out);
}`,
  },
};
