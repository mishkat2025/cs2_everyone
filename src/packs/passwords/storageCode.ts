// The dictionary attack of the "Storing passwords" page as a small program in
// Python, Java, C++ and C. A line ending in "@@N" belongs to line N of
// PSEUDOCODE in storage.ts.
//
// The samples use a toy 32-bit hash so that they run anywhere without a
// library. The two loops are the lesson, and they are the same for any hash.

import type { Sources } from '../../dsa/code';

export const storageCode: Sources = {
  python: `
def mix(h, text):
    # One pass of a toy hash (FNV-1a). Real sites use PBKDF2, bcrypt or Argon2.
    for byte in text.encode():
        h = ((h ^ byte) * 16777619) % 2**32
    return h

def stored_hash(salt, word, rounds):
    h = 2166136261
    for _ in range(rounds):
        h = mix(mix(h, salt), word)
    return h

# stored[i] is the value in row i. Returns the password found for each row, or None.
def crack_unsalted(stored, words):
    found = [None] * len(stored)
    for word in words:  @@1
        h = stored_hash("", word, 1)  @@2
        for i in range(len(stored)):  @@3
            if stored[i] == h:  @@3
                found[i] = word  @@3
    return found

def crack_salted(salts, stored, words, rounds):
    found = [None] * len(stored)
    for i in range(len(stored)):  @@5
        for word in words:  @@6
            h = stored_hash(salts[i], word, rounds)  @@7
            if stored[i] == h:  @@8
                found[i] = word  @@8
                break  @@8
    return found`,
  java: `
static int mix(int h, String text) {
    // One pass of a toy hash (FNV-1a). Real sites use PBKDF2, bcrypt or Argon2.
    for (byte b : text.getBytes()) h = (h ^ (b & 0xff)) * 16777619;
    return h;
}

static int storedHash(String salt, String word, int rounds) {
    int h = 0x811c9dc5;
    for (int r = 0; r < rounds; r++) h = mix(mix(h, salt), word);
    return h;
}

// stored[i] is the value in row i. Returns the password found for each row, or null.
static String[] crackUnsalted(int[] stored, String[] words) {
    String[] found = new String[stored.length];
    for (String word : words) {  @@1
        int h = storedHash("", word, 1);  @@2
        for (int i = 0; i < stored.length; i++) {  @@3
            if (stored[i] == h) found[i] = word;  @@3
        }
    }
    return found;
}

static String[] crackSalted(String[] salts, int[] stored, String[] words, int rounds) {
    String[] found = new String[stored.length];
    for (int i = 0; i < stored.length; i++) {  @@5
        for (String word : words) {  @@6
            int h = storedHash(salts[i], word, rounds);  @@7
            if (stored[i] == h) {  @@8
                found[i] = word;  @@8
                break;  @@8
            }
        }
    }
    return found;
}`,
  cpp: `
uint32_t mix(uint32_t h, const string& text) {
    // One pass of a toy hash (FNV-1a). Real sites use PBKDF2, bcrypt or Argon2.
    for (unsigned char byte : text) h = (h ^ byte) * 16777619u;
    return h;
}

uint32_t storedHash(const string& salt, const string& word, int rounds) {
    uint32_t h = 2166136261u;
    for (int r = 0; r < rounds; r++) h = mix(mix(h, salt), word);
    return h;
}

// stored[i] is the value in row i. Returns the password found for each row, or "".
vector<string> crackUnsalted(const vector<uint32_t>& stored, const vector<string>& words) {
    vector<string> found(stored.size());
    for (const string& word : words) {  @@1
        uint32_t h = storedHash("", word, 1);  @@2
        for (size_t i = 0; i < stored.size(); i++) {  @@3
            if (stored[i] == h) found[i] = word;  @@3
        }
    }
    return found;
}

vector<string> crackSalted(const vector<string>& salts, const vector<uint32_t>& stored,
                           const vector<string>& words, int rounds) {
    vector<string> found(stored.size());
    for (size_t i = 0; i < stored.size(); i++) {  @@5
        for (const string& word : words) {  @@6
            uint32_t h = storedHash(salts[i], word, rounds);  @@7
            if (stored[i] == h) {  @@8
                found[i] = word;  @@8
                break;  @@8
            }
        }
    }
    return found;
}`,
  c: `
uint32_t mix(uint32_t h, const char *text) {
    // One pass of a toy hash (FNV-1a). Real sites use PBKDF2, bcrypt or Argon2.
    for (; *text; text++) h = (h ^ (uint8_t)*text) * 16777619u;
    return h;
}

uint32_t stored_hash(const char *salt, const char *word, int rounds) {
    uint32_t h = 2166136261u;
    for (int r = 0; r < rounds; r++) h = mix(mix(h, salt), word);
    return h;
}

// stored[i] is the value in row i. found[i] is set to its password, or left NULL.
void crack_unsalted(const uint32_t stored[], int rows, const char *words[], int count,
                    const char *found[]) {
    for (int w = 0; w < count; w++) {  @@1
        uint32_t h = stored_hash("", words[w], 1);  @@2
        for (int i = 0; i < rows; i++) {  @@3
            if (stored[i] == h) found[i] = words[w];  @@3
        }
    }
}

void crack_salted(const char *salts[], const uint32_t stored[], int rows, const char *words[],
                  int count, int rounds, const char *found[]) {
    for (int i = 0; i < rows; i++) {  @@5
        for (int w = 0; w < count; w++) {  @@6
            uint32_t h = stored_hash(salts[i], words[w], rounds);  @@7
            if (stored[i] == h) {  @@8
                found[i] = words[w];  @@8
                break;  @@8
            }
        }
    }
}`,
};
