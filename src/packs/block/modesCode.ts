// The three block cipher modes as small programs in four languages, each
// with its own pseudocode. A line ending in "@@N" belongs to line N of that
// mode's pseudocode (see dsa/code.ts). Each program calls encrypt(block, key),
// the AES function shown on the AES page.

import type { Sources } from '../../dsa/code';
import type { ModeId } from './modes';

export const modePseudocode: Record<ModeId, string[]> = {
  ecb: [
    'pad the message with PKCS#7 to a whole number of blocks',
    'for each block P[i]:',
    '  C[i] = AES(K, P[i])',
  ],
  cbc: [
    'pad the message with PKCS#7 to a whole number of blocks',
    'previous = IV',
    'for each block P[i]:',
    '  X = P[i] XOR previous',
    '  C[i] = AES(K, X), and previous = C[i]',
  ],
  ctr: [
    'cut the message into blocks of 16 (the last may be shorter)',
    'for each block P[i], counting i from 1:',
    '  keystream = AES(K, nonce followed by the counter i)',
    '  C[i] = P[i] XOR keystream, cut to the length of P[i]',
  ],
};

export const modeCode: Record<ModeId, Sources> = {
  ecb: {
    python: `
# encrypt(block, key) is AES on one 16-byte block.
def pad(data):  # PKCS#7: n bytes of value n
    n = 16 - len(data) % 16
    return data + [n] * n

def ecb_encrypt(message, key):
    data = pad(message)  @@0
    out = []
    for i in range(0, len(data), 16):  @@1
        out += encrypt(data[i:i + 16], key)  @@2
    return out`,
    java: `
// encrypt(block, key) is AES on one 16-byte block.
static int[] pad(int[] data) {  // PKCS#7: n bytes of value n
    int n = 16 - data.length % 16;
    int[] out = Arrays.copyOf(data, data.length + n);
    Arrays.fill(out, data.length, out.length, n);
    return out;
}

static int[] ecbEncrypt(int[] message, int[] key) {
    int[] data = pad(message);  @@0
    int[] out = new int[data.length];
    for (int i = 0; i < data.length; i += 16) {  @@1
        int[] c = encrypt(Arrays.copyOfRange(data, i, i + 16), key);  @@2
        System.arraycopy(c, 0, out, i, 16);  @@2
    }
    return out;
}`,
    cpp: `
// encrypt(block, key) is AES on one 16-byte block.
vector<int> pad(vector<int> data) {  // PKCS#7: n bytes of value n
    int n = 16 - data.size() % 16;
    data.insert(data.end(), n, n);
    return data;
}

vector<int> ecbEncrypt(const vector<int>& message, const vector<int>& key) {
    vector<int> data = pad(message);  @@0
    vector<int> out;
    for (size_t i = 0; i < data.size(); i += 16) {  @@1
        vector<int> c = encrypt(vector<int>(data.begin() + i, data.begin() + i + 16), key);  @@2
        out.insert(out.end(), c.begin(), c.end());  @@2
    }
    return out;
}`,
    c: `
// encrypt(block, key, out) is AES on one 16-byte block.
// PKCS#7: adds n bytes of value n. out needs room for len + 16 values.
int pad(const int *msg, int len, int *out) {
    int n = 16 - len % 16;
    for (int i = 0; i < len; i++) out[i] = msg[i];
    for (int i = 0; i < n; i++) out[len + i] = n;
    return len + n;
}

int ecb_encrypt(const int *msg, int len, const int key[16], int *out) {
    int n = pad(msg, len, out);  @@0
    for (int i = 0; i < n; i += 16)  @@1
        encrypt(out + i, key, out + i);  @@2
    return n;
}`,
  },

  cbc: {
    python: `
# encrypt(block, key) is AES on one 16-byte block.
def pad(data):  # PKCS#7: n bytes of value n
    n = 16 - len(data) % 16
    return data + [n] * n

def cbc_encrypt(message, key, iv):
    data = pad(message)  @@0
    previous = iv  @@1
    out = []
    for i in range(0, len(data), 16):  @@2
        x = [p ^ c for p, c in zip(data[i:i + 16], previous)]  @@3
        previous = encrypt(x, key)  @@4
        out += previous  @@4
    return out`,
    java: `
// encrypt(block, key) is AES on one 16-byte block.
static int[] pad(int[] data) {  // PKCS#7: n bytes of value n
    int n = 16 - data.length % 16;
    int[] out = Arrays.copyOf(data, data.length + n);
    Arrays.fill(out, data.length, out.length, n);
    return out;
}

static int[] cbcEncrypt(int[] message, int[] key, int[] iv) {
    int[] data = pad(message);  @@0
    int[] previous = iv;  @@1
    int[] out = new int[data.length];
    for (int i = 0; i < data.length; i += 16) {  @@2
        int[] x = new int[16];  @@3
        for (int j = 0; j < 16; j++) x[j] = data[i + j] ^ previous[j];  @@3
        previous = encrypt(x, key);  @@4
        System.arraycopy(previous, 0, out, i, 16);  @@4
    }
    return out;
}`,
    cpp: `
// encrypt(block, key) is AES on one 16-byte block.
vector<int> pad(vector<int> data) {  // PKCS#7: n bytes of value n
    int n = 16 - data.size() % 16;
    data.insert(data.end(), n, n);
    return data;
}

vector<int> cbcEncrypt(const vector<int>& message, const vector<int>& key, const vector<int>& iv) {
    vector<int> data = pad(message);  @@0
    vector<int> previous = iv;  @@1
    vector<int> out;
    for (size_t i = 0; i < data.size(); i += 16) {  @@2
        vector<int> x(16);  @@3
        for (int j = 0; j < 16; j++) x[j] = data[i + j] ^ previous[j];  @@3
        previous = encrypt(x, key);  @@4
        out.insert(out.end(), previous.begin(), previous.end());  @@4
    }
    return out;
}`,
    c: `
// encrypt(block, key, out) is AES on one 16-byte block.
// PKCS#7: adds n bytes of value n. out needs room for len + 16 values.
int pad(const int *msg, int len, int *out) {
    int n = 16 - len % 16;
    for (int i = 0; i < len; i++) out[i] = msg[i];
    for (int i = 0; i < n; i++) out[len + i] = n;
    return len + n;
}

int cbc_encrypt(const int *msg, int len, const int key[16], const int iv[16], int *out) {
    int n = pad(msg, len, out);  @@0
    const int *previous = iv;  @@1
    for (int i = 0; i < n; i += 16) {  @@2
        for (int j = 0; j < 16; j++) out[i + j] ^= previous[j];  @@3
        encrypt(out + i, key, out + i);  @@4
        previous = out + i;  @@4
    }
    return n;
}`,
  },

  ctr: {
    python: `
# encrypt(block, key) is AES on one 16-byte block. nonce is 8 bytes.
def ctr_encrypt(message, key, nonce):
    out = []  @@0
    for i in range(0, len(message), 16):  @@1
        counter = nonce + list((i // 16 + 1).to_bytes(8, "big"))  @@2
        stream = encrypt(counter, key)  @@2
        out += [p ^ s for p, s in zip(message[i:i + 16], stream)]  @@3
    return out`,
    java: `
// encrypt(block, key) is AES on one 16-byte block. nonce is 8 bytes.
static int[] ctrEncrypt(int[] message, int[] key, int[] nonce) {
    int[] out = new int[message.length];  @@0
    for (int i = 0; i < message.length; i += 16) {  @@1
        int[] counter = Arrays.copyOf(nonce, 16);  @@2
        long n = i / 16 + 1;  @@2
        for (int j = 15; j >= 8; j--, n >>= 8) counter[j] = (int) (n & 0xFF);  @@2
        int[] stream = encrypt(counter, key);  @@2
        for (int j = 0; j < 16 && i + j < message.length; j++)  @@3
            out[i + j] = message[i + j] ^ stream[j];  @@3
    }
    return out;
}`,
    cpp: `
// encrypt(block, key) is AES on one 16-byte block. nonce is 8 bytes.
vector<int> ctrEncrypt(const vector<int>& message, const vector<int>& key, const vector<int>& nonce) {
    vector<int> out(message.size());  @@0
    for (size_t i = 0; i < message.size(); i += 16) {  @@1
        vector<int> counter = nonce;  @@2
        counter.resize(16);  @@2
        long long n = i / 16 + 1;  @@2
        for (int j = 15; j >= 8; j--, n >>= 8) counter[j] = n & 0xFF;  @@2
        vector<int> stream = encrypt(counter, key);  @@2
        for (size_t j = 0; j < 16 && i + j < message.size(); j++)  @@3
            out[i + j] = message[i + j] ^ stream[j];  @@3
    }
    return out;
}`,
    c: `
// encrypt(block, key, out) is AES on one 16-byte block. nonce is 8 bytes.
void ctr_encrypt(const int *msg, int len, const int key[16], const int nonce[8], int *out) {
    int counter[16], stream[16];  @@0
    for (int i = 0; i < len; i += 16) {  @@1
        long long n = i / 16 + 1;  @@2
        for (int j = 0; j < 8; j++) counter[j] = nonce[j];  @@2
        for (int j = 15; j >= 8; j--, n >>= 8) counter[j] = n & 0xFF;  @@2
        encrypt(counter, key, stream);  @@2
        for (int j = 0; j < 16 && i + j < len; j++)  @@3
            out[i + j] = msg[i + j] ^ stream[j];  @@3
    }
}`,
  },
};
