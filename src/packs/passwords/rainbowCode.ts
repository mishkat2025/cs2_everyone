// Building a rainbow table and looking a hash up in it, in Python, Java, C++
// and C. A line ending in "@@N" belongs to line N of PSEUDOCODE in rainbow.ts.
//
// The samples use a toy hash (FNV-1a cut to three bytes) so that they run
// without a library. The page uses three bytes of SHA-256. The chains and the
// lookup are the same for any hash.

import type { Sources } from '../../dsa/code';

export const rainbowCode: Sources = {
  python: `
SPACE = 10000  # four-digit PINs

def H(pin):
    # A toy hash: FNV-1a of the four digits, cut to three bytes.
    h = 2166136261
    for byte in ("%04d" % pin).encode():
        h = ((h ^ byte) * 16777619) % 2**32
    return h >> 8

def R(i, h):
    # The reduction for column i: turns a hash back into some PIN.
    return (h + i) % SPACE

def build(starts, t):
    ends = []
    for s in starts:  @@1
        p = s  @@2
        for i in range(1, t + 1):  @@3
            p = R(i, H(p))  @@3
        ends.append(p)  @@4
    return ends

# Returns the PIN whose hash is y, or None.
def lookup(y, starts, ends, t):
    for k in range(t - 1, -1, -1):  @@6
        p = R(k + 1, y)  @@7
        for i in range(k + 2, t + 1):  @@7
            p = R(i, H(p))  @@7
        for c in range(len(ends)):  @@8
            if ends[c] == p:  @@8
                q = starts[c]  @@9
                for i in range(1, k + 1):  @@9
                    q = R(i, H(q))  @@9
                if H(q) == y:  @@10
                    return q  @@10
                # otherwise a false alarm: keep going  @@11
    return None  @@12`,
  java: `
static final int SPACE = 10000; // four-digit PINs

// A toy hash: FNV-1a of the four digits, cut to three bytes.
static long H(int pin) {
    long h = 2166136261L;
    for (byte b : String.format("%04d", pin).getBytes())
        h = ((h ^ (b & 0xff)) * 16777619L) & 0xffffffffL;
    return h >> 8;
}

// The reduction for column i: turns a hash back into some PIN.
static int R(int i, long h) { return (int) ((h + i) % SPACE); }

static int[] build(int[] starts, int t) {
    int[] ends = new int[starts.length];
    for (int c = 0; c < starts.length; c++) {  @@1
        int p = starts[c];  @@2
        for (int i = 1; i <= t; i++) p = R(i, H(p));  @@3
        ends[c] = p;  @@4
    }
    return ends;
}

// Returns the PIN whose hash is y, or -1.
static int lookup(long y, int[] starts, int[] ends, int t) {
    for (int k = t - 1; k >= 0; k--) {  @@6
        int p = R(k + 1, y);  @@7
        for (int i = k + 2; i <= t; i++) p = R(i, H(p));  @@7
        for (int c = 0; c < ends.length; c++) {  @@8
            if (ends[c] != p) continue;  @@8
            int q = starts[c];  @@9
            for (int i = 1; i <= k; i++) q = R(i, H(q));  @@9
            if (H(q) == y) return q;  @@10
            // otherwise a false alarm: keep going  @@11
        }
    }
    return -1;  @@12
}`,
  cpp: `
const int SPACE = 10000; // four-digit PINs

// A toy hash: FNV-1a of the four digits, cut to three bytes.
uint32_t H(int pin) {
    char text[12];
    snprintf(text, sizeof text, "%04d", pin);
    uint32_t h = 2166136261u;
    for (unsigned char byte : string(text)) h = (h ^ byte) * 16777619u;
    return h >> 8;
}

// The reduction for column i: turns a hash back into some PIN.
int R(int i, uint32_t h) { return (int)((h + i) % SPACE); }

vector<int> build(const vector<int>& starts, int t) {
    vector<int> ends;
    for (int s : starts) {  @@1
        int p = s;  @@2
        for (int i = 1; i <= t; i++) p = R(i, H(p));  @@3
        ends.push_back(p);  @@4
    }
    return ends;
}

// Returns the PIN whose hash is y, or -1.
int lookup(uint32_t y, const vector<int>& starts, const vector<int>& ends, int t) {
    for (int k = t - 1; k >= 0; k--) {  @@6
        int p = R(k + 1, y);  @@7
        for (int i = k + 2; i <= t; i++) p = R(i, H(p));  @@7
        for (size_t c = 0; c < ends.size(); c++) {  @@8
            if (ends[c] != p) continue;  @@8
            int q = starts[c];  @@9
            for (int i = 1; i <= k; i++) q = R(i, H(q));  @@9
            if (H(q) == y) return q;  @@10
            // otherwise a false alarm: keep going  @@11
        }
    }
    return -1;  @@12
}`,
  c: `
#define SPACE 10000 /* four-digit PINs */

// A toy hash: FNV-1a of the four digits, cut to three bytes.
uint32_t H(int pin) {
    char text[12];
    snprintf(text, sizeof text, "%04d", pin);
    uint32_t h = 2166136261u;
    for (char *c = text; *c; c++) h = (h ^ (uint8_t)*c) * 16777619u;
    return h >> 8;
}

// The reduction for column i: turns a hash back into some PIN.
int R(int i, uint32_t h) { return (int)((h + i) % SPACE); }

void build(const int starts[], int ends[], int m, int t) {
    for (int c = 0; c < m; c++) {  @@1
        int p = starts[c];  @@2
        for (int i = 1; i <= t; i++) p = R(i, H(p));  @@3
        ends[c] = p;  @@4
    }
}

// Returns the PIN whose hash is y, or -1.
int lookup(uint32_t y, const int starts[], const int ends[], int m, int t) {
    for (int k = t - 1; k >= 0; k--) {  @@6
        int p = R(k + 1, y);  @@7
        for (int i = k + 2; i <= t; i++) p = R(i, H(p));  @@7
        for (int c = 0; c < m; c++) {  @@8
            if (ends[c] != p) continue;  @@8
            int q = starts[c];  @@9
            for (int i = 1; i <= k; i++) q = R(i, H(q));  @@9
            if (H(q) == y) return q;  @@10
            // otherwise a false alarm: keep going  @@11
        }
    }
    return -1;  @@12
}`,
};
