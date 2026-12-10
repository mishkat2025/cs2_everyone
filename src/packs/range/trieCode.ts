// The trie as a small program in four languages. "@@N" ties a line to line N
// of the pseudocode in trie.ts.

import type { Sources } from '../../dsa/code';

export const trieSources: Sources = {
  python: `
class Node:
    def __init__(self):
        self.child = {}
        self.end = False

class Trie:
    def __init__(self):
        self.root = Node()

    def insert(self, word):  @@0
        node = self.root  @@1
        for c in word:  @@2
            if c not in node.child:  @@3
                node.child[c] = Node()  @@3
            node = node.child[c]  @@4
        node.end = True  @@5

    def search(self, word):  @@6
        node = self.root  @@7
        for c in word:  @@8
            if c not in node.child:  @@9
                return False  @@9
            node = node.child[c]  @@10
        return node.end  @@11

    def starts_with(self, prefix):  @@12
        node = self.root
        for c in prefix:  @@13
            if c not in node.child:  @@13
                return False  @@13
            node = node.child[c]  @@13
        return True  @@14

    def delete(self, word):  @@15
        path = [self.root]  @@16
        for c in word:  @@16
            if c not in path[-1].child:  @@16
                return  @@16
            path.append(path[-1].child[c])  @@16
        if not path[-1].end:  @@16
            return  @@16
        path[-1].end = False  @@17
        for i in range(len(word), 0, -1):  @@18
            if path[i].child or path[i].end:  @@18
                break
            del path[i - 1].child[word[i - 1]]  @@19`,
  java: `
class Trie {
    static class Node {
        Node[] child = new Node[26];
        boolean end;
        boolean hasChildren() {
            for (Node n : child) if (n != null) return true;
            return false;
        }
    }
    Node root = new Node();

    void insert(String word) {  @@0
        Node node = root;  @@1
        for (char c : word.toCharArray()) {  @@2
            if (node.child[c - 'a'] == null)  @@3
                node.child[c - 'a'] = new Node();  @@3
            node = node.child[c - 'a'];  @@4
        }
        node.end = true;  @@5
    }

    boolean search(String word) {  @@6
        Node node = root;  @@7
        for (char c : word.toCharArray()) {  @@8
            if (node.child[c - 'a'] == null) return false;  @@9
            node = node.child[c - 'a'];  @@10
        }
        return node.end;  @@11
    }

    boolean startsWith(String prefix) {  @@12
        Node node = root;
        for (char c : prefix.toCharArray()) {  @@13
            if (node.child[c - 'a'] == null) return false;  @@13
            node = node.child[c - 'a'];  @@13
        }
        return true;  @@14
    }

    void delete(String word) {  @@15
        Node[] path = new Node[word.length() + 1];  @@16
        path[0] = root;  @@16
        for (int i = 0; i < word.length(); i++) {  @@16
            path[i + 1] = path[i].child[word.charAt(i) - 'a'];  @@16
            if (path[i + 1] == null) return;  @@16
        }
        if (!path[word.length()].end) return;  @@16
        path[word.length()].end = false;  @@17
        for (int i = word.length(); i > 0; i--) {  @@18
            if (path[i].hasChildren() || path[i].end) break;  @@18
            path[i - 1].child[word.charAt(i - 1) - 'a'] = null;  @@19
        }
    }
}`,
  cpp: `
struct Node {
    Node* child[26] = {};
    bool end = false;
    bool hasChildren() const {
        for (Node* n : child) if (n) return true;
        return false;
    }
};

struct Trie {
    Node* root = new Node();

    void insert(const string& word) {  @@0
        Node* node = root;  @@1
        for (char c : word) {  @@2
            if (!node->child[c - 'a'])  @@3
                node->child[c - 'a'] = new Node();  @@3
            node = node->child[c - 'a'];  @@4
        }
        node->end = true;  @@5
    }

    bool search(const string& word) const {  @@6
        Node* node = root;  @@7
        for (char c : word) {  @@8
            if (!node->child[c - 'a']) return false;  @@9
            node = node->child[c - 'a'];  @@10
        }
        return node->end;  @@11
    }

    bool startsWith(const string& prefix) const {  @@12
        Node* node = root;
        for (char c : prefix) {  @@13
            if (!node->child[c - 'a']) return false;  @@13
            node = node->child[c - 'a'];  @@13
        }
        return true;  @@14
    }

    void remove(const string& word) {  @@15
        vector<Node*> path = {root};  @@16
        for (char c : word) {  @@16
            Node* next = path.back()->child[c - 'a'];  @@16
            if (!next) return;  @@16
            path.push_back(next);  @@16
        }
        if (!path.back()->end) return;  @@16
        path.back()->end = false;  @@17
        for (int i = word.size(); i > 0; i--) {  @@18
            if (path[i]->hasChildren() || path[i]->end) break;  @@18
            delete path[i];  @@19
            path[i - 1]->child[word[i - 1] - 'a'] = nullptr;  @@19
        }
    }
};`,
  c: `
typedef struct Node {
    struct Node *child[26];
    bool end;
} Node;

Node *new_node(void) { return calloc(1, sizeof(Node)); }

bool has_children(const Node *n) {
    for (int i = 0; i < 26; i++) if (n->child[i]) return true;
    return false;
}

void insert(Node *root, const char *word) {  @@0
    Node *node = root;  @@1
    for (const char *p = word; *p; p++) {  @@2
        if (!node->child[*p - 'a'])  @@3
            node->child[*p - 'a'] = new_node();  @@3
        node = node->child[*p - 'a'];  @@4
    }
    node->end = true;  @@5
}

bool search(const Node *root, const char *word) {  @@6
    const Node *node = root;  @@7
    for (const char *p = word; *p; p++) {  @@8
        if (!node->child[*p - 'a']) return false;  @@9
        node = node->child[*p - 'a'];  @@10
    }
    return node->end;  @@11
}

bool starts_with(const Node *root, const char *prefix) {  @@12
    const Node *node = root;
    for (const char *p = prefix; *p; p++) {  @@13
        if (!node->child[*p - 'a']) return false;  @@13
        node = node->child[*p - 'a'];  @@13
    }
    return true;  @@14
}

void delete_word(Node *root, const char *word) {  @@15
    Node *path[11] = {root};  // words have at most 10 letters  @@16
    int n = strlen(word);  @@16
    for (int i = 0; i < n; i++) {  @@16
        path[i + 1] = path[i]->child[word[i] - 'a'];  @@16
        if (!path[i + 1]) return;  @@16
    }
    if (!path[n]->end) return;  @@16
    path[n]->end = false;  @@17
    for (int i = n; i > 0; i--) {  @@18
        if (has_children(path[i]) || path[i]->end) break;  @@18
        free(path[i]);  @@19
        path[i - 1]->child[word[i - 1] - 'a'] = NULL;  @@19
    }
}`,
};
