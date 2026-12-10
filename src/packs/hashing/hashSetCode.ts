// Removing repeats with a hash set, as pseudocode and as a small program in
// Python, Java, C++ and C. A line ending in "@@N" belongs to pseudocode line N.
// Python, Java and C++ have a hash set built in. C does not, so the C version
// builds a small one with the same hash as the picture: a number is its own
// hash, a word the sum of its letters.

import type { Sources } from '../../dsa/code';

export const hashSetPseudocode = [
  'unique(list):',
  '  seen ← an empty hash set; out ← an empty list',
  '  for each x in list:',
  '    if seen contains x: skip it  (a repeat)',
  '    add x to seen; append x to out',
  '  return out',
];

export const hashSetSources: Sources = {
  python: `
def unique(items):  @@0
    seen, out = set(), []  @@1
    for x in items:  @@2
        if x in seen:  @@3
            continue  @@3
        seen.add(x)  @@4
        out.append(x)  @@4
    return out  @@5`,

  java: `
static List<String> unique(List<String> items) {  @@0
    Set<String> seen = new HashSet<>();  @@1
    List<String> out = new ArrayList<>();  @@1
    for (String x : items) {  @@2
        if (seen.contains(x)) continue;  @@3
        seen.add(x);  @@4
        out.add(x);  @@4
    }
    return out;  @@5
}`,

  cpp: `
vector<string> uniqueItems(const vector<string>& items) {  @@0
    unordered_set<string> seen;  @@1
    vector<string> out;  @@1
    for (const string& x : items) {  @@2
        if (seen.count(x)) continue;  @@3
        seen.insert(x);  @@4
        out.push_back(x);  @@4
    }
    return out;  @@5
}`,

  c: `
#define BUCKETS 7

typedef struct Node {
    const char *value;
    struct Node *next;
} Node;

Node *buckets[BUCKETS];

int hash(const char *s) {
    if (isdigit((unsigned char)*s)) return atoi(s) % BUCKETS;  // a number is its own hash
    int sum = 0;
    for (; *s; s++) sum += *s - 'a' + 1;  // a word: a = 1 ... z = 26
    return sum % BUCKETS;
}

int contains(const char *value) {
    for (Node *n = buckets[hash(value)]; n; n = n->next)
        if (strcmp(n->value, value) == 0) return 1;
    return 0;
}

void add(const char *value) {
    Node *n = malloc(sizeof(Node));
    n->value = value;
    n->next = buckets[hash(value)];
    buckets[hash(value)] = n;
}

// Copies the first copy of each value into out; returns how many there are.
int unique(const char *items[], int count, const char *out[]) {  @@0
    int kept = 0;  @@1
    for (int i = 0; i < count; i++) {  @@2
        if (contains(items[i])) continue;  @@3
        add(items[i]);  @@4
        out[kept++] = items[i];  @@4
    }
    return kept;  @@5
}`,
};
