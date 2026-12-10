// The Hill cipher as a small program in Python, Java, C++ and C.
// A line that ends in "@@N" belongs to line N of HILL_PSEUDOCODE.

import type { Sources } from '../../dsa/code';

export const hillSources: Sources = {
  python: `
def cofactor(K, i, j):
    if len(K) == 2:
        return (-1) ** (i + j) * K[1 - i][1 - j]
    a, b = (i + 1) % 3, (i + 2) % 3     # the other rows, in cyclic order:
    c, d = (j + 1) % 3, (j + 2) % 3     # that order also gives the sign
    return K[a][c] * K[b][d] - K[a][d] * K[b][c]

def inverse_key(K):
    n = len(K)
    det = sum(K[0][j] * cofactor(K, 0, j) for j in range(n)) % 26  @@0
    d_inv = next((x for x in range(26) if det * x % 26 == 1), None)  @@1
    if d_inv is None:  @@1
        raise ValueError("this key cannot be undone")  @@1
    return [[d_inv * cofactor(K, j, i) % 26 for j in range(n)] for i in range(n)]  @@2

def hill(text, K, decrypt=False):
    n = len(K)
    M = inverse_key(K)                  # this also checks the key
    if not decrypt:
        M = K
    nums = [ord(ch) - 97 for ch in text.lower() if "a" <= ch <= "z"]
    while len(nums) % n != 0:  @@3
        nums.append(23)                 # pad with x  @@3
    out = ""
    for s in range(0, len(nums), n):  @@4
        for r in range(n):  @@5
            total = sum(M[r][c] * nums[s + c] for c in range(n))  @@5
            out += chr(total % 26 + 97)  @@5
    return out  @@6`,
  java: `
static int mod26(int x) { return ((x % 26) + 26) % 26; }

static int cofactor(int[][] K, int i, int j) {
    if (K.length == 2) return ((i + j) % 2 == 0 ? 1 : -1) * K[1 - i][1 - j];
    int a = (i + 1) % 3, b = (i + 2) % 3;   // the other rows, in cyclic order:
    int c = (j + 1) % 3, d = (j + 2) % 3;   // that order also gives the sign
    return K[a][c] * K[b][d] - K[a][d] * K[b][c];
}

static int[][] inverseKey(int[][] K) {
    int n = K.length, det = 0, dInv = 0;
    for (int j = 0; j < n; j++) det += K[0][j] * cofactor(K, 0, j);  @@0
    det = mod26(det);  @@0
    for (int x = 1; x < 26; x++) if (det * x % 26 == 1) dInv = x;  @@1
    if (dInv == 0) throw new IllegalArgumentException("this key cannot be undone");  @@1
    int[][] inv = new int[n][n];
    for (int i = 0; i < n; i++)  @@2
        for (int j = 0; j < n; j++) inv[i][j] = mod26(dInv * cofactor(K, j, i));  @@2
    return inv;
}

static String hill(String text, int[][] K, boolean decrypt) {
    int n = K.length;
    int[][] M = inverseKey(K);              // this also checks the key
    if (!decrypt) M = K;
    StringBuilder letters = new StringBuilder(text.toLowerCase().replaceAll("[^a-z]", ""));
    while (letters.length() % n != 0) letters.append('x');  @@3
    StringBuilder out = new StringBuilder();
    for (int s = 0; s < letters.length(); s += n) {  @@4
        for (int r = 0; r < n; r++) {  @@5
            int total = 0;  @@5
            for (int c = 0; c < n; c++) total += M[r][c] * (letters.charAt(s + c) - 'a');  @@5
            out.append((char) ('a' + total % 26));  @@5
        }
    }
    return out.toString();  @@6
}`,
  cpp: `
using Matrix = vector<vector<int>>;

int mod26(int x) { return ((x % 26) + 26) % 26; }

int cofactor(const Matrix& K, int i, int j) {
    if (K.size() == 2) return ((i + j) % 2 == 0 ? 1 : -1) * K[1 - i][1 - j];
    int a = (i + 1) % 3, b = (i + 2) % 3;   // the other rows, in cyclic order:
    int c = (j + 1) % 3, d = (j + 2) % 3;   // that order also gives the sign
    return K[a][c] * K[b][d] - K[a][d] * K[b][c];
}

Matrix inverseKey(const Matrix& K) {
    int n = K.size(), det = 0, dInv = 0;
    for (int j = 0; j < n; j++) det += K[0][j] * cofactor(K, 0, j);  @@0
    det = mod26(det);  @@0
    for (int x = 1; x < 26; x++) if (det * x % 26 == 1) dInv = x;  @@1
    if (dInv == 0) throw invalid_argument("this key cannot be undone");  @@1
    Matrix inv(n, vector<int>(n));
    for (int i = 0; i < n; i++)  @@2
        for (int j = 0; j < n; j++) inv[i][j] = mod26(dInv * cofactor(K, j, i));  @@2
    return inv;
}

string hill(const string& text, const Matrix& K, bool decrypt) {
    int n = K.size();
    Matrix M = inverseKey(K);               // this also checks the key
    if (!decrypt) M = K;
    vector<int> nums;
    for (char ch : text)
        if (isalpha((unsigned char)ch)) nums.push_back(tolower((unsigned char)ch) - 'a');
    while (nums.size() % n != 0) nums.push_back(23);    // pad with x  @@3
    string out;
    for (int s = 0; s < (int)nums.size(); s += n) {  @@4
        for (int r = 0; r < n; r++) {  @@5
            int total = 0;  @@5
            for (int c = 0; c < n; c++) total += M[r][c] * nums[s + c];  @@5
            out += (char)('a' + total % 26);  @@5
        }
    }
    return out;  @@6
}`,
  c: `
int mod26(int x) { return ((x % 26) + 26) % 26; }

int cofactor(int n, int K[3][3], int i, int j) {
    if (n == 2) return ((i + j) % 2 == 0 ? 1 : -1) * K[1 - i][1 - j];
    int a = (i + 1) % 3, b = (i + 2) % 3;   // the other rows, in cyclic order:
    int c = (j + 1) % 3, d = (j + 2) % 3;   // that order also gives the sign
    return K[a][c] * K[b][d] - K[a][d] * K[b][c];
}

// Fills inv and returns 1, or returns 0 when the key cannot be undone.
int inverse_key(int n, int K[3][3], int inv[3][3]) {
    int det = 0, d_inv = 0;
    for (int j = 0; j < n; j++) det += K[0][j] * cofactor(n, K, 0, j);  @@0
    det = mod26(det);  @@0
    for (int x = 1; x < 26; x++) if (det * x % 26 == 1) d_inv = x;  @@1
    if (d_inv == 0) return 0;  @@1
    for (int i = 0; i < n; i++)  @@2
        for (int j = 0; j < n; j++) inv[i][j] = mod26(d_inv * cofactor(n, K, j, i));  @@2
    return 1;
}

// Writes the result into out, which needs room for the letters of text, n more and a 0.
int hill(const char *text, int n, int K[3][3], int decrypt, char *out) {
    int inv[3][3], nums[256], len = 0;
    if (!inverse_key(n, K, inv)) return 0;
    int (*M)[3] = decrypt ? inv : K;
    for (const char *p = text; *p && len < 250; p++)
        if (isalpha((unsigned char)*p)) nums[len++] = tolower((unsigned char)*p) - 'a';
    while (len % n != 0) nums[len++] = 23;      // pad with x  @@3
    for (int s = 0; s < len; s += n) {  @@4
        for (int r = 0; r < n; r++) {  @@5
            int total = 0;  @@5
            for (int c = 0; c < n; c++) total += M[r][c] * nums[s + c];  @@5
            out[s + r] = (char)('a' + total % 26);  @@5
        }
    }
    out[len] = 0;  @@6
    return 1;
}`,
};
