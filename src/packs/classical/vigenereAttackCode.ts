// The attack on the Vigenère cipher as a small program in Python, Java, C++
// and C. A line that ends in "@@N" belongs to line N of ATTACK_PSEUDOCODE.
// The text is assumed to hold capital letters only.

import type { Sources } from '../../dsa/code';

export const attackSources: Sources = {
  python: `
ENGLISH = [8.167, 1.492, 2.782, 4.253, 12.702, 2.228, 2.015, 6.094, 6.966, 0.153, 0.772, 4.025, 2.406,
           6.749, 7.507, 1.929, 0.095, 5.987, 6.327, 9.056, 2.758, 0.978, 2.36, 0.15, 1.974, 0.074]

def ic(column):
    # The chance that two letters picked from the column are the same.
    n = len(column)
    same = sum(column.count(ch) * (column.count(ch) - 1) for ch in set(column))
    return same / (n * (n - 1)) if n > 1 else 0

def kasiski(text, max_len):
    distances = []
    for i in range(len(text) - 2):  @@0
        for j in range(i + 1, len(text) - 2):  @@0
            # Three letters match, and the match does not carry on from the left.
            if text[i:i + 3] == text[j:j + 3] and (i == 0 or text[i - 1] != text[j - 1]):  @@0
                distances.append(j - i)  @@0
    return [0] + [sum(d % L == 0 for d in distances) for L in range(1, max_len + 1)]  @@1

def find_key(text, max_len):
    score = [0] + [sum(ic(text[k::L]) for k in range(L)) / L for L in range(1, max_len + 1)]  @@2
    length = next(L for L in range(1, max_len + 1) if score[L] >= 0.9 * max(score))  @@3
    key = ""
    for k in range(length):  @@4
        column = text[k::length]  @@4
        n = len(column)
        def distance(shift):  @@4
            # How far the column, shifted back, is from English (chi-squared).
            return sum((column.count(chr(65 + (p + shift) % 26)) - e / 100 * n) ** 2 / (e / 100 * n)  @@4
                       for p, e in enumerate(ENGLISH))  @@4
        key += chr(65 + min(range(26), key=distance))  @@5
    return key  @@5

def decrypt(text, key):
    return "".join(chr((ord(c) - ord(key[i % len(key)])) % 26 + 97) for i, c in enumerate(text))  @@5`,
  java: `
static final double[] ENGLISH = {8.167, 1.492, 2.782, 4.253, 12.702, 2.228, 2.015, 6.094, 6.966, 0.153, 0.772,
    4.025, 2.406, 6.749, 7.507, 1.929, 0.095, 5.987, 6.327, 9.056, 2.758, 0.978, 2.36, 0.15, 1.974, 0.074};

// Counts the letters at start, start + step, start + 2 step ...
static int[] count(String text, int start, int step) {
    int[] counts = new int[26];
    for (int i = start; i < text.length(); i += step) counts[text.charAt(i) - 'A']++;
    return counts;
}

// The chance that two letters picked from the column are the same.
static double ic(String text, int start, int step) {
    int n = 0;
    double same = 0;
    for (int c : count(text, start, step)) { n += c; same += c * (c - 1.0); }
    return n > 1 ? same / ((double) n * (n - 1)) : 0;
}

static int[] kasiski(String text, int maxLen) {
    int[] votes = new int[maxLen + 1];
    for (int i = 0; i + 3 <= text.length(); i++)  @@0
        for (int j = i + 1; j + 3 <= text.length(); j++)  @@0
            // Three letters match, and the match does not carry on from the left.
            if (text.regionMatches(i, text, j, 3) && (i == 0 || text.charAt(i - 1) != text.charAt(j - 1)))  @@0
                for (int L = 1; L <= maxLen; L++) if ((j - i) % L == 0) votes[L]++;  @@1
    return votes;
}

static String findKey(String text, int maxLen) {
    double[] score = new double[maxLen + 1];
    double best = 0;
    for (int L = 1; L <= maxLen; L++) {  @@2
        double sum = 0;  @@2
        for (int k = 0; k < L; k++) sum += ic(text, k, L);  @@2
        score[L] = sum / L;  @@2
        best = Math.max(best, score[L]);
    }
    int length = 1;
    while (score[length] < 0.9 * best) length++;  @@3
    StringBuilder key = new StringBuilder();
    for (int k = 0; k < length; k++) {  @@4
        int[] counts = count(text, k, length);  @@4
        int n = 0, shift = 0;
        for (int c : counts) n += c;
        double low = Double.MAX_VALUE;
        for (int s = 0; s < 26; s++) {  @@4
            double chi = 0;                     // how far from English, shifted back by s  @@4
            for (int p = 0; p < 26; p++) {  @@4
                double e = ENGLISH[p] / 100 * n;  @@4
                chi += Math.pow(counts[(p + s) % 26] - e, 2) / e;  @@4
            }
            if (chi < low) { low = chi; shift = s; }  @@4
        }
        key.append((char) ('A' + shift));  @@5
    }
    return key.toString();  @@5
}

static String decrypt(String text, String key) {
    StringBuilder out = new StringBuilder();
    for (int i = 0; i < text.length(); i++)  @@5
        out.append((char) ('a' + (text.charAt(i) - key.charAt(i % key.length()) + 26) % 26));  @@5
    return out.toString();
}`,
  cpp: `
const double ENGLISH[26] = {8.167, 1.492, 2.782, 4.253, 12.702, 2.228, 2.015, 6.094, 6.966, 0.153, 0.772,
    4.025, 2.406, 6.749, 7.507, 1.929, 0.095, 5.987, 6.327, 9.056, 2.758, 0.978, 2.36, 0.15, 1.974, 0.074};

// Counts the letters at start, start + step, start + 2 step ...
vector<int> count(const string& text, int start, int step) {
    vector<int> counts(26);
    for (int i = start; i < (int)text.size(); i += step) counts[text[i] - 'A']++;
    return counts;
}

// The chance that two letters picked from the column are the same.
double ic(const string& text, int start, int step) {
    int n = 0;
    double same = 0;
    for (int c : count(text, start, step)) { n += c; same += c * (c - 1.0); }
    return n > 1 ? same / ((double)n * (n - 1)) : 0;
}

vector<int> kasiski(const string& text, int maxLen) {
    vector<int> votes(maxLen + 1);
    int n = text.size();
    for (int i = 0; i + 3 <= n; i++)  @@0
        for (int j = i + 1; j + 3 <= n; j++)  @@0
            // Three letters match, and the match does not carry on from the left.
            if (text.compare(i, 3, text, j, 3) == 0 && (i == 0 || text[i - 1] != text[j - 1]))  @@0
                for (int L = 1; L <= maxLen; L++) if ((j - i) % L == 0) votes[L]++;  @@1
    return votes;
}

string findKey(const string& text, int maxLen) {
    vector<double> score(maxLen + 1);
    double best = 0;
    for (int L = 1; L <= maxLen; L++) {  @@2
        double sum = 0;  @@2
        for (int k = 0; k < L; k++) sum += ic(text, k, L);  @@2
        score[L] = sum / L;  @@2
        best = max(best, score[L]);
    }
    int length = 1;
    while (score[length] < 0.9 * best) length++;  @@3
    string key;
    for (int k = 0; k < length; k++) {  @@4
        vector<int> counts = count(text, k, length);  @@4
        int n = 0, shift = 0;
        for (int c : counts) n += c;
        double low = 1e300;
        for (int s = 0; s < 26; s++) {  @@4
            double chi = 0;                     // how far from English, shifted back by s  @@4
            for (int p = 0; p < 26; p++) {  @@4
                double e = ENGLISH[p] / 100 * n;  @@4
                chi += (counts[(p + s) % 26] - e) * (counts[(p + s) % 26] - e) / e;  @@4
            }
            if (chi < low) { low = chi; shift = s; }  @@4
        }
        key += (char)('A' + shift);  @@5
    }
    return key;  @@5
}

string decrypt(const string& text, const string& key) {
    string out;
    for (size_t i = 0; i < text.size(); i++)  @@5
        out += (char)('a' + (text[i] - key[i % key.size()] + 26) % 26);  @@5
    return out;
}`,
  c: `
const double ENGLISH[26] = {8.167, 1.492, 2.782, 4.253, 12.702, 2.228, 2.015, 6.094, 6.966, 0.153, 0.772,
    4.025, 2.406, 6.749, 7.507, 1.929, 0.095, 5.987, 6.327, 9.056, 2.758, 0.978, 2.36, 0.15, 1.974, 0.074};

// Counts the letters at start, start + step, start + 2 step ... and returns how many there were.
int count(const char *text, int start, int step, int counts[26]) {
    int n = strlen(text), total = 0;
    for (int i = 0; i < 26; i++) counts[i] = 0;
    for (int i = start; i < n; i += step) { counts[text[i] - 'A']++; total++; }
    return total;
}

// The chance that two letters picked from the column are the same.
double ic(const char *text, int start, int step) {
    int counts[26], n = count(text, start, step, counts);
    double same = 0;
    for (int i = 0; i < 26; i++) same += counts[i] * (counts[i] - 1.0);
    return n > 1 ? same / ((double)n * (n - 1)) : 0;
}

// votes needs room for max_len + 1 numbers.
void kasiski(const char *text, int max_len, int votes[]) {
    int n = strlen(text);
    for (int L = 0; L <= max_len; L++) votes[L] = 0;
    for (int i = 0; i + 3 <= n; i++)  @@0
        for (int j = i + 1; j + 3 <= n; j++)  @@0
            // Three letters match, and the match does not carry on from the left.
            if (strncmp(text + i, text + j, 3) == 0 && (i == 0 || text[i - 1] != text[j - 1]))  @@0
                for (int L = 1; L <= max_len; L++) if ((j - i) % L == 0) votes[L]++;  @@1
}

// Writes the key into key. max_len is at most 12.
void find_key(const char *text, int max_len, char *key) {
    double score[13] = {0}, best = 0;
    for (int L = 1; L <= max_len; L++) {  @@2
        double sum = 0;  @@2
        for (int k = 0; k < L; k++) sum += ic(text, k, L);  @@2
        score[L] = sum / L;  @@2
        if (score[L] > best) best = score[L];
    }
    int length = 1;
    while (score[length] < 0.9 * best) length++;  @@3
    for (int k = 0; k < length; k++) {  @@4
        int counts[26], n = count(text, k, length, counts), shift = 0;  @@4
        double low = 1e300;
        for (int s = 0; s < 26; s++) {  @@4
            double chi = 0;                     // how far from English, shifted back by s  @@4
            for (int p = 0; p < 26; p++) {  @@4
                double e = ENGLISH[p] / 100 * n;  @@4
                chi += (counts[(p + s) % 26] - e) * (counts[(p + s) % 26] - e) / e;  @@4
            }
            if (chi < low) { low = chi; shift = s; }  @@4
        }
        key[k] = (char)('A' + shift);  @@5
    }
    key[length] = 0;  @@5
}

void decrypt(const char *text, const char *key, char *out) {
    int n = strlen(text), len = strlen(key);
    for (int i = 0; i < n; i++) out[i] = (char)('a' + (text[i] - key[i % len] + 26) % 26);  @@5
    out[n] = 0;
}`,
};
