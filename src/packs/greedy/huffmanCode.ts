// Huffman coding as small programs in Python, Java, C++ and C. A line ending
// in "@@N" belongs to line N of huffmanPseudocode in huffman.ts. Every
// version breaks ties the way the page does: equal weights come out of the
// queue in the order they were made, so all five give the same codes.

import type { Sources } from '../../dsa/code';

export const huffmanSources: Sources = {
  python: `
import heapq

class Node:
    def __init__(self, weight, symbol=None, left=None, right=None):
        self.weight, self.symbol = weight, symbol
        self.left, self.right = left, right

def build(message):
    counts = {}  @@0
    for ch in message:  @@0
        counts[ch] = counts.get(ch, 0) + 1  @@0
    # Entries are (weight, order made, node): equal weights come out oldest first.
    queue = [(n, i, Node(n, ch)) for i, (ch, n) in enumerate(counts.items())]  @@1
    heapq.heapify(queue)  @@1
    made = len(queue)
    while len(queue) > 1:  @@2
        wx, _, x = heapq.heappop(queue)  @@3
        wy, _, y = heapq.heappop(queue)  @@3
        heapq.heappush(queue, (wx + wy, made, Node(wx + wy, None, x, y)))  @@4
        made += 1  @@4
    return queue[0][2]

def walk(node, code, codes):
    if node.symbol is not None:  @@5
        codes[node.symbol] = code or "0"  @@5
    else:
        walk(node.left, code + "0", codes)  @@5
        walk(node.right, code + "1", codes)  @@5

def encode(message, codes):
    return "".join(codes[ch] for ch in message)  @@6

def decode(bits, root):
    out, node = [], root  @@7
    for bit in bits:  @@7
        node = node.left if bit == "0" else node.right  @@7
        if node.symbol is not None:  @@7
            out.append(node.symbol)  @@7
            node = root  @@7
    return "".join(out)`,
  java: `
static class Node {
    int weight, id; char symbol; Node left, right;
    Node(int weight, int id, char symbol, Node left, Node right) {
        this.weight = weight; this.id = id; this.symbol = symbol;
        this.left = left; this.right = right;
    }
}

static Node build(String message) {
    Map<Character, Integer> counts = new LinkedHashMap<>();  @@0
    for (char ch : message.toCharArray()) counts.merge(ch, 1, Integer::sum);  @@0
    // Lightest first; equal weights come out oldest first.
    PriorityQueue<Node> queue = new PriorityQueue<>(  @@1
        (a, b) -> a.weight != b.weight ? a.weight - b.weight : a.id - b.id);  @@1
    int made = 0;
    for (Map.Entry<Character, Integer> e : counts.entrySet())  @@1
        queue.add(new Node(e.getValue(), made++, e.getKey(), null, null));  @@1
    while (queue.size() > 1) {  @@2
        Node x = queue.poll(), y = queue.poll();  @@3
        queue.add(new Node(x.weight + y.weight, made++, '\\0', x, y));  @@4
    }
    return queue.poll();
}

static void walk(Node node, String code, Map<Character, String> codes) {
    if (node.left == null) {  @@5
        codes.put(node.symbol, code.isEmpty() ? "0" : code);  @@5
    } else {
        walk(node.left, code + "0", codes);  @@5
        walk(node.right, code + "1", codes);  @@5
    }
}

static String encode(String message, Map<Character, String> codes) {
    StringBuilder out = new StringBuilder();
    for (char ch : message.toCharArray()) out.append(codes.get(ch));  @@6
    return out.toString();
}

static String decode(String bits, Node root) {
    StringBuilder out = new StringBuilder();
    Node node = root;  @@7
    for (char bit : bits.toCharArray()) {  @@7
        node = bit == '0' ? node.left : node.right;  @@7
        if (node.left == null) {  @@7
            out.append(node.symbol);  @@7
            node = root;  @@7
        }
    }
    return out.toString();
}`,
  cpp: `
struct Node { int weight; char symbol; int left, right; };
vector<Node> nodes;

int build(const string& message) {
    vector<char> symbols; vector<int> counts;  @@0
    for (char ch : message) {  @@0
        auto at = find(symbols.begin(), symbols.end(), ch);  @@0
        if (at == symbols.end()) { symbols.push_back(ch); counts.push_back(1); }  @@0
        else counts[at - symbols.begin()]++;  @@0
    }
    // Pairs (weight, node): lightest first, equal weights oldest first.
    priority_queue<pair<int, int>, vector<pair<int, int>>, greater<pair<int, int>>> queue;  @@1
    for (size_t i = 0; i < symbols.size(); i++) {  @@1
        nodes.push_back({counts[i], symbols[i], -1, -1});  @@1
        queue.push({counts[i], (int)i});  @@1
    }
    while (queue.size() > 1) {  @@2
        auto x = queue.top(); queue.pop();  @@3
        auto y = queue.top(); queue.pop();  @@3
        nodes.push_back({x.first + y.first, 0, x.second, y.second});  @@4
        queue.push({x.first + y.first, (int)nodes.size() - 1});  @@4
    }
    return queue.top().second;
}

void walk(int i, const string& code, map<char, string>& codes) {
    if (nodes[i].left == -1) {  @@5
        codes[nodes[i].symbol] = code.empty() ? "0" : code;  @@5
    } else {
        walk(nodes[i].left, code + "0", codes);  @@5
        walk(nodes[i].right, code + "1", codes);  @@5
    }
}

string encode(const string& message, map<char, string>& codes) {
    string out;
    for (char ch : message) out += codes[ch];  @@6
    return out;
}

string decode(const string& bits, int root) {
    string out;
    int i = root;  @@7
    for (char bit : bits) {  @@7
        i = bit == '0' ? nodes[i].left : nodes[i].right;  @@7
        if (nodes[i].left == -1) {  @@7
            out += nodes[i].symbol;  @@7
            i = root;  @@7
        }
    }
    return out;
}`,
  c: `
typedef struct { int weight; char symbol; int left, right; } Node;
Node nodes[512];
int made = 0;
char codes[256][64];

// The queue is a plain array of roots: take out the lightest (oldest among equals).
int take_lightest(int queue[], int *n) {
    int best = 0;
    for (int i = 1; i < *n; i++) {
        Node a = nodes[queue[i]], b = nodes[queue[best]];
        if (a.weight < b.weight || (a.weight == b.weight && queue[i] < queue[best])) best = i;
    }
    int id = queue[best];
    for (int i = best; i < *n - 1; i++) queue[i] = queue[i + 1];
    (*n)--;
    return id;
}

int build(const char *message) {
    int queue[256], n = 0;
    for (const char *p = message; *p; p++) {  @@0
        int i = 0;  @@0
        while (i < made && nodes[i].symbol != *p) i++;  @@0
        if (i == made) nodes[made++] = (Node){0, *p, -1, -1};  @@0
        nodes[i].weight++;  @@0
    }
    for (int i = 0; i < made; i++) queue[n++] = i;  @@1
    while (n > 1) {  @@2
        int x = take_lightest(queue, &n);  @@3
        int y = take_lightest(queue, &n);  @@3
        nodes[made] = (Node){nodes[x].weight + nodes[y].weight, 0, x, y};  @@4
        queue[n++] = made++;  @@4
    }
    return queue[0];
}

void walk(int i, char code[], int depth) {
    if (nodes[i].left == -1) {  @@5
        code[depth] = '\\0';  @@5
        strcpy(codes[(unsigned char)nodes[i].symbol], depth ? code : "0");  @@5
        return;
    }
    code[depth] = '0'; walk(nodes[i].left, code, depth + 1);  @@5
    code[depth] = '1'; walk(nodes[i].right, code, depth + 1);  @@5
}

void encode(const char *message, char out[]) {
    out[0] = '\\0';
    for (const char *p = message; *p; p++) strcat(out, codes[(unsigned char)*p]);  @@6
}

void decode(const char *bits, int root, char out[]) {
    int i = root, k = 0;  @@7
    for (const char *p = bits; *p; p++) {  @@7
        i = *p == '0' ? nodes[i].left : nodes[i].right;  @@7
        if (nodes[i].left == -1) {  @@7
            out[k++] = nodes[i].symbol;  @@7
            i = root;  @@7
        }
    }
    out[k] = '\\0';
}`,
};
