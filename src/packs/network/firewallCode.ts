// The first-match firewall as a small program in Python, Java, C++ and C.
//
// A line that ends in "@@N" belongs to line N of the pseudocode (see
// src/dsa/code.ts). Each version tests an address against a block such as
// 198.51.100.0/24 by comparing the leading bits, exactly as firewall.ts does.

import type { Sources } from '../../dsa/code';

export const firewallPseudocode = [
  'for each rule, from the top of the table down:',
  '  if the rule is on and its protocol, source and port all fit the packet:',
  "    return the rule's action   (the first match wins)",
  'return the default action',
];

export const firewallSources: Sources = {
  python: `
def to_number(ip):
    a, b, c, d = (int(part) for part in ip.split("."))
    return (a << 24) | (b << 16) | (c << 8) | d

def in_block(ip, block):
    if block == "any":
        return True
    address, _, bits = block.partition("/")
    shift = 32 - int(bits or 32)  # only the leading bits must agree
    return to_number(ip) >> shift == to_number(address) >> shift

def decide(rules, packet, default):
    for rule in rules:  @@0
        if (rule["on"] and rule["protocol"] in ("any", packet["protocol"])  @@1
                and in_block(packet["source"], rule["source"])  @@1
                and rule["port"] in ("any", packet["port"])):  @@1
            return rule["action"]  @@2
    return default  @@3`,

  java: `
static class Rule {
    String action, protocol, source;
    int port;  // 0 means any port
    boolean on;
    Rule(String action, String protocol, String source, int port, boolean on) {
        this.action = action; this.protocol = protocol; this.source = source;
        this.port = port; this.on = on;
    }
}

static long toNumber(String ip) {
    long value = 0;
    for (String part : ip.split("\\\\.")) value = value * 256 + Integer.parseInt(part);
    return value;
}

static boolean inBlock(String ip, String block) {
    if (block.equals("any")) return true;
    String[] parts = block.split("/");
    int shift = 32 - (parts.length > 1 ? Integer.parseInt(parts[1]) : 32);
    return toNumber(ip) >> shift == toNumber(parts[0]) >> shift;
}

// port is 0 for a packet that has none, such as a ping
static String decide(Rule[] rules, String protocol, String source, int port, String fallback) {
    for (Rule rule : rules) {  @@0
        if (rule.on && (rule.protocol.equals("any") || rule.protocol.equals(protocol))  @@1
                && inBlock(source, rule.source)  @@1
                && (rule.port == 0 || rule.port == port)) {  @@1
            return rule.action;  @@2
        }
    }
    return fallback;  @@3
}`,

  cpp: `
struct Rule {
    string action, protocol, source;
    int port;  // 0 means any port
    bool on;
};

unsigned long long toNumber(const string& ip) {
    unsigned long long value = 0;
    stringstream in(ip);
    string part;
    while (getline(in, part, '.')) value = value * 256 + stoi(part);
    return value;
}

bool inBlock(const string& ip, const string& block) {
    if (block == "any") return true;
    size_t slash = block.find('/');
    int shift = 32 - (slash == string::npos ? 32 : stoi(block.substr(slash + 1)));
    return toNumber(ip) >> shift == toNumber(block.substr(0, slash)) >> shift;
}

// port is 0 for a packet that has none, such as a ping
string decide(const vector<Rule>& rules, const string& protocol, const string& source, int port, const string& fallback) {
    for (const Rule& rule : rules) {  @@0
        if (rule.on && (rule.protocol == "any" || rule.protocol == protocol)  @@1
                && inBlock(source, rule.source)  @@1
                && (rule.port == 0 || rule.port == port)) {  @@1
            return rule.action;  @@2
        }
    }
    return fallback;  @@3
}`,

  c: `
typedef struct {
    const char *action, *protocol, *source;
    int port;  // 0 means any port
    int on;
} Rule;

unsigned long long to_number(const char *ip) {
    unsigned a = 0, b = 0, c = 0, d = 0;
    sscanf(ip, "%u.%u.%u.%u", &a, &b, &c, &d);  // stops at a '/'
    return ((unsigned long long)a << 24) | (b << 16) | (c << 8) | d;
}

int in_block(const char *ip, const char *block) {
    if (strcmp(block, "any") == 0) return 1;
    const char *slash = strchr(block, '/');
    int shift = 32 - (slash ? atoi(slash + 1) : 32);
    return to_number(ip) >> shift == to_number(block) >> shift;
}

// port is 0 for a packet that has none, such as a ping
const char *decide(const Rule rules[], int n, const char *protocol, const char *source, int port, const char *fallback) {
    for (int i = 0; i < n; i++) {  @@0
        const Rule *rule = &rules[i];
        if (rule->on && (strcmp(rule->protocol, "any") == 0 || strcmp(rule->protocol, protocol) == 0)  @@1
                && in_block(source, rule->source)  @@1
                && (rule->port == 0 || rule->port == port)) {  @@1
            return rule->action;  @@2
        }
    }
    return fallback;  @@3
}`,
};
