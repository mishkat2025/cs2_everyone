// A Merkle tree in four languages: build it level by level, make a proof for
// one leaf and check that proof against the root. The "@@N" markers tie each
// line to a line of merklePseudocode in merkle.ts.
//
// Python and Java use the SHA-256 that comes with the language. C and C++
// have none in their standard library, so those two samples expect the
// sha256 function from the SHA-256 page.

import type { Sources } from '../../dsa/code';

export const merkleSources: Sources = {
  python: `
import hashlib

def sha256(data):
    return hashlib.sha256(data).digest()

def leaf_hash(leaf):
    return sha256(b'\\x00' + leaf)  @@0

def pair_hash(left, right):
    return sha256(b'\\x01' + left + right)  @@1

def build(leaves):
    level = [leaf_hash(leaf) for leaf in leaves]  @@0
    tree = [level]
    while len(level) > 1:
        above = [pair_hash(level[i], level[i + 1])  @@1
                 for i in range(0, len(level) - 1, 2)]  @@1
        if len(level) % 2 == 1:
            above.append(level[-1])  # no partner: it moves up unchanged
        level = above
        tree.append(level)
    return tree  # tree[-1][0] is the root  @@2

def proof(tree, index):
    path = []
    for level in tree[:-1]:
        sibling = index ^ 1  @@3
        if sibling < len(level):
            side = 'left' if sibling < index else 'right'  @@3
            path.append((level[sibling], side))  @@3
        index //= 2
    return path

def verify(leaf, path, root):
    h = leaf_hash(leaf)  @@4
    for sibling, side in path:
        h = pair_hash(sibling, h) if side == 'left' else pair_hash(h, sibling)  @@5
    return h == root  @@6`,
  java: `
static byte[] sha256(byte prefix, byte[]... parts) throws Exception {
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    digest.update(prefix);
    for (byte[] part : parts) digest.update(part);
    return digest.digest();
}

static byte[] leafHash(byte[] leaf) throws Exception {
    return sha256((byte) 0x00, leaf);  @@0
}

static byte[] pairHash(byte[] left, byte[] right) throws Exception {
    return sha256((byte) 0x01, left, right);  @@1
}

static List<List<byte[]>> build(List<byte[]> leaves) throws Exception {
    List<byte[]> level = new ArrayList<>();
    for (byte[] leaf : leaves) level.add(leafHash(leaf));  @@0
    List<List<byte[]>> tree = new ArrayList<>(List.of(level));
    while (level.size() > 1) {
        List<byte[]> above = new ArrayList<>();
        for (int i = 0; i + 1 < level.size(); i += 2)
            above.add(pairHash(level.get(i), level.get(i + 1)));  @@1
        // No partner: the last hash moves up unchanged.
        if (level.size() % 2 == 1) above.add(level.get(level.size() - 1));
        level = above;
        tree.add(level);
    }
    return tree;  // the root is the only hash on the last level  @@2
}

// Each entry is a sibling hash; left.get(i) says which side it sits on.
static List<byte[]> proof(List<List<byte[]>> tree, int index, List<Boolean> left) {
    List<byte[]> path = new ArrayList<>();
    for (int k = 0; k + 1 < tree.size(); k++, index /= 2) {
        int sibling = index ^ 1;  @@3
        if (sibling < tree.get(k).size()) {
            path.add(tree.get(k).get(sibling));  @@3
            left.add(sibling < index);  @@3
        }
    }
    return path;
}

static boolean verify(byte[] leaf, List<byte[]> path, List<Boolean> left, byte[] root) throws Exception {
    byte[] h = leafHash(leaf);  @@4
    for (int i = 0; i < path.size(); i++)
        h = left.get(i) ? pairHash(path.get(i), h) : pairHash(h, path.get(i));  @@5
    return Arrays.equals(h, root);  @@6
}`,
  cpp: `
using Bytes = vector<uint8_t>;
// SHA-256 over bytes, 32 bytes out. The SHA-256 page shows how it works.
Bytes sha256(const Bytes& data);

Bytes leafHash(const string& leaf) {
    Bytes data{0x00};
    data.insert(data.end(), leaf.begin(), leaf.end());  @@0
    return sha256(data);  @@0
}

Bytes pairHash(const Bytes& left, const Bytes& right) {
    Bytes data{0x01};
    data.insert(data.end(), left.begin(), left.end());  @@1
    data.insert(data.end(), right.begin(), right.end());  @@1
    return sha256(data);  @@1
}

vector<vector<Bytes>> build(const vector<string>& leaves) {
    vector<Bytes> level;
    for (const string& leaf : leaves) level.push_back(leafHash(leaf));  @@0
    vector<vector<Bytes>> tree{level};
    while (level.size() > 1) {
        vector<Bytes> above;
        for (size_t i = 0; i + 1 < level.size(); i += 2)
            above.push_back(pairHash(level[i], level[i + 1]));  @@1
        // No partner: the last hash moves up unchanged.
        if (level.size() % 2 == 1) above.push_back(level.back());
        level = above;
        tree.push_back(level);
    }
    return tree;  // tree.back()[0] is the root  @@2
}

// Each entry is a sibling hash and whether it sits on the left.
vector<pair<Bytes, bool>> proof(const vector<vector<Bytes>>& tree, size_t index) {
    vector<pair<Bytes, bool>> path;
    for (size_t k = 0; k + 1 < tree.size(); k++, index /= 2) {
        size_t sibling = index ^ 1;  @@3
        if (sibling < tree[k].size()) path.push_back({tree[k][sibling], sibling < index});  @@3
    }
    return path;
}

bool verify(const string& leaf, const vector<pair<Bytes, bool>>& path, const Bytes& root) {
    Bytes h = leafHash(leaf);  @@4
    for (const auto& [sibling, left] : path)
        h = left ? pairHash(sibling, h) : pairHash(h, sibling);  @@5
    return h == root;  @@6
}`,
  c: `
#define MAX 8
typedef struct { uint8_t h[32]; } Hash;
// SHA-256 of n bytes, written to out. The SHA-256 page shows how it works.
void sha256(const uint8_t *data, size_t n, uint8_t out[32]);

Hash leaf_hash(const char *leaf) {
    uint8_t data[1 + 64] = {0x00};
    size_t n = strlen(leaf);
    memcpy(data + 1, leaf, n);  @@0
    Hash out;
    sha256(data, 1 + n, out.h);  @@0
    return out;
}

Hash pair_hash(Hash left, Hash right) {
    uint8_t data[1 + 32 + 32] = {0x01};
    memcpy(data + 1, left.h, 32);  @@1
    memcpy(data + 33, right.h, 32);  @@1
    Hash out;
    sha256(data, sizeof data, out.h);  @@1
    return out;
}

// tree[k] is level k and size[k] its length. Returns the number of levels.
int build(const char *leaves[], int n, Hash tree[][MAX], int size[]) {
    for (int i = 0; i < n; i++) tree[0][i] = leaf_hash(leaves[i]);  @@0
    int k = 0;
    size[0] = n;
    while (size[k] > 1) {
        int m = 0;
        for (int i = 0; i + 1 < size[k]; i += 2)
            tree[k + 1][m++] = pair_hash(tree[k][i], tree[k][i + 1]);  @@1
        // No partner: the last hash moves up unchanged.
        if (size[k] % 2 == 1) tree[k + 1][m++] = tree[k][size[k] - 1];
        size[++k] = m;
    }
    return k + 1;  // tree[k][0] is the root  @@2
}

// Fills sibling[] and left[] (1 when the sibling sits on the left). Returns how many.
int proof(Hash tree[][MAX], const int size[], int levels, int index, Hash sibling[], int left[]) {
    int count = 0;
    for (int k = 0; k + 1 < levels; k++, index /= 2) {
        int s = index ^ 1;  @@3
        if (s < size[k]) { sibling[count] = tree[k][s]; left[count++] = s < index; }  @@3
    }
    return count;
}

int verify(const char *leaf, const Hash sibling[], const int left[], int count, Hash root) {
    Hash h = leaf_hash(leaf);  @@4
    for (int i = 0; i < count; i++)
        h = left[i] ? pair_hash(sibling[i], h) : pair_hash(h, sibling[i]);  @@5
    return memcmp(h.h, root.h, 32) == 0;  @@6
}`,
};
