// The secure-channel topics as small programs in Python, Java, C++ and C.
//
// They use the same toy hash, toy signature and toy numbers as the pages, so
// a reader can run them and get the values shown in the pictures. A line that
// ends in "@@N" belongs to line N of the pseudocode (see src/dsa/code.ts).
//
// String.raw keeps backslashes (such as '\0' in C) exactly as written.

import type { Sources } from '../../dsa/code';

const s = String.raw;

/* ---------- man in the middle: the unchecked and the checked key exchange ---------- */

const mitm: Sources = {
  python: s`
def mod_pow(base, exponent, modulus):
    result = 1
    base %= modulus
    while exponent > 0:
        if exponent & 1:
            result = result * base % modulus
        base = base * base % modulus
        exponent >>= 1
    return result

def toy_hash(text, modulus):
    h = 7
    for ch in text:
        h = (h * 31 + ord(ch)) % modulus
    return h

def sign(text, d, n):
    # only the holder of the private exponent d can compute this
    return mod_pow(toy_hash(text, n), d, n)

def verify(text, signature, e, n):
    # anyone can check it with the public key (e, n)
    return mod_pow(signature, e, n) == toy_hash(text, n)

# Vulnerable: uses whatever number arrives.
def shared_key_unchecked(their_public, my_private, p):
    return mod_pow(their_public, my_private, p)

# Fixed: refuses a key share that the named sender did not sign.
def shared_key_checked(sender, their_public, signature, e, n, my_private, p):
    if not verify(sender + ":" + str(their_public), signature, e, n):
        raise ValueError("key share was not signed by " + sender)
    return mod_pow(their_public, my_private, p)`,
  java: s`
static long modPow(long base, long exponent, long modulus) {
    long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if ((exponent & 1) == 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

static long toyHash(String text, long modulus) {
    long h = 7;
    for (char ch : text.toCharArray()) h = (h * 31 + ch) % modulus;
    return h;
}

// Only the holder of the private exponent d can compute this.
static long sign(String text, long d, long n) {
    return modPow(toyHash(text, n), d, n);
}

// Anyone can check it with the public key (e, n).
static boolean verify(String text, long signature, long e, long n) {
    return modPow(signature, e, n) == toyHash(text, n);
}

// Vulnerable: uses whatever number arrives.
static long sharedKeyUnchecked(long theirPublic, long myPrivate, long p) {
    return modPow(theirPublic, myPrivate, p);
}

// Fixed: refuses a key share that the named sender did not sign.
static long sharedKeyChecked(String sender, long theirPublic, long signature,
                             long e, long n, long myPrivate, long p) {
    if (!verify(sender + ":" + theirPublic, signature, e, n))
        throw new IllegalArgumentException("key share was not signed by " + sender);
    return modPow(theirPublic, myPrivate, p);
}`,
  cpp: s`
long long modPow(long long base, long long exponent, long long modulus) {
    long long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if (exponent & 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

long long toyHash(const string& text, long long modulus) {
    long long h = 7;
    for (unsigned char ch : text) h = (h * 31 + ch) % modulus;
    return h;
}

// Only the holder of the private exponent d can compute this.
long long sign(const string& text, long long d, long long n) {
    return modPow(toyHash(text, n), d, n);
}

// Anyone can check it with the public key (e, n).
bool verify(const string& text, long long signature, long long e, long long n) {
    return modPow(signature, e, n) == toyHash(text, n);
}

// Vulnerable: uses whatever number arrives.
long long sharedKeyUnchecked(long long theirPublic, long long myPrivate, long long p) {
    return modPow(theirPublic, myPrivate, p);
}

// Fixed: refuses a key share that the named sender did not sign.
long long sharedKeyChecked(const string& sender, long long theirPublic, long long signature,
                           long long e, long long n, long long myPrivate, long long p) {
    if (!verify(sender + ":" + to_string(theirPublic), signature, e, n))
        throw runtime_error("key share was not signed by " + sender);
    return modPow(theirPublic, myPrivate, p);
}`,
  c: s`
long long mod_pow(long long base, long long exponent, long long modulus) {
    long long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if (exponent & 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

long long toy_hash(const char *text, long long modulus) {
    long long h = 7;
    for (size_t i = 0; text[i] != '\0'; i++) h = (h * 31 + (unsigned char)text[i]) % modulus;
    return h;
}

// Only the holder of the private exponent d can compute this.
long long sign(const char *text, long long d, long long n) {
    return mod_pow(toy_hash(text, n), d, n);
}

// Anyone can check it with the public key (e, n).
int verify(const char *text, long long signature, long long e, long long n) {
    return mod_pow(signature, e, n) == toy_hash(text, n);
}

// Vulnerable: uses whatever number arrives.
long long shared_key_unchecked(long long their_public, long long my_private, long long p) {
    return mod_pow(their_public, my_private, p);
}

// Fixed: refuses a key share that the named sender did not sign.
// Returns -1 when the signature does not match.
long long shared_key_checked(const char *sender, long long their_public, long long signature,
                             long long e, long long n, long long my_private, long long p) {
    char signed_text[64];
    snprintf(signed_text, sizeof signed_text, "%s:%lld", sender, their_public);
    if (!verify(signed_text, signature, e, n)) return -1;
    return mod_pow(their_public, my_private, p);
}`,
};

/* ---------- certificate chains: the browser's check ---------- */

const certs: Sources = {
  python: s`
def mod_pow(base, exponent, modulus):
    result, base = 1, base % modulus
    while exponent > 0:
        if exponent & 1:
            result = result * base % modulus
        base = base * base % modulus
        exponent >>= 1
    return result

def toy_hash(text, modulus):
    h = 7
    for ch in text:
        h = (h * 31 + ord(ch)) % modulus
    return h

# The signed text: every field except the signature.
def body(c):
    return "|".join([c["subject"], c["issuer"], c["from"], c["to"], str(c["n"]), str(c["e"])])

def verify(chain, site, today, trusted):  @@0
    if chain[0]["subject"] != site:  @@1
        return "wrong name"  @@1
    for i, cert in enumerate(chain):  @@2
        if today < cert["from"] or today > cert["to"]:  @@3
            return "out of date"  @@3
        roots = [r for r in trusted if r["subject"] == cert["issuer"]]  @@4
        issuer = roots[0] if roots else None  @@4
        if issuer is None and i + 1 < len(chain) and chain[i + 1]["subject"] == cert["issuer"]:  @@5
            issuer = chain[i + 1]  @@5
        if issuer is None:  @@6
            return "unknown issuer"  @@6
        h = toy_hash(body(cert), issuer["n"])  @@7
        if mod_pow(cert["signature"], issuer["e"], issuer["n"]) != h:  @@8
            return "bad signature"  @@8
        if roots:  @@9
            inside = issuer["from"] <= today <= issuer["to"]  @@9
            return "trusted" if inside else "out of date"  @@9
    return "unknown issuer"`,
  java: s`
record Cert(String subject, String issuer, String from, String to, long n, long e, long signature) {
    // The signed text: every field except the signature.
    String body() { return subject + "|" + issuer + "|" + from + "|" + to + "|" + n + "|" + e; }
}

static long modPow(long base, long exponent, long modulus) {
    long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if ((exponent & 1) == 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

static long toyHash(String text, long modulus) {
    long h = 7;
    for (char ch : text.toCharArray()) h = (h * 31 + ch) % modulus;
    return h;
}

static String verify(List<Cert> chain, String site, String today, List<Cert> trusted) {  @@0
    if (!chain.get(0).subject().equals(site)) return "wrong name";  @@1
    for (int i = 0; i < chain.size(); i++) {  @@2
        Cert cert = chain.get(i);  @@2
        if (today.compareTo(cert.from()) < 0 || today.compareTo(cert.to()) > 0) return "out of date";  @@3
        Cert root = null;  @@4
        for (Cert r : trusted) if (r.subject().equals(cert.issuer())) { root = r; break; }  @@4
        Cert issuer = root;  @@4
        if (issuer == null && i + 1 < chain.size() && chain.get(i + 1).subject().equals(cert.issuer()))  @@5
            issuer = chain.get(i + 1);  @@5
        if (issuer == null) return "unknown issuer";  @@6
        long h = toyHash(cert.body(), issuer.n());  @@7
        if (modPow(cert.signature(), issuer.e(), issuer.n()) != h) return "bad signature";  @@8
        if (root != null) {  @@9
            boolean inside = today.compareTo(root.from()) >= 0 && today.compareTo(root.to()) <= 0;  @@9
            return inside ? "trusted" : "out of date";  @@9
        }
    }
    return "unknown issuer";
}`,
  cpp: s`
struct Cert {
    string subject, issuer, from, to;
    long long n, e, signature;
    // The signed text: every field except the signature.
    string body() const {
        return subject + "|" + issuer + "|" + from + "|" + to + "|" + to_string(n) + "|" + to_string(e);
    }
};

long long modPow(long long base, long long exponent, long long modulus) {
    long long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if (exponent & 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

long long toyHash(const string& text, long long modulus) {
    long long h = 7;
    for (unsigned char ch : text) h = (h * 31 + ch) % modulus;
    return h;
}

string verify(const vector<Cert>& chain, const string& site, const string& today,  @@0
              const vector<Cert>& trusted) {  @@0
    if (chain[0].subject != site) return "wrong name";  @@1
    for (size_t i = 0; i < chain.size(); i++) {  @@2
        const Cert& cert = chain[i];  @@2
        if (today < cert.from || today > cert.to) return "out of date";  @@3
        const Cert* root = nullptr;  @@4
        for (const Cert& r : trusted) if (r.subject == cert.issuer) { root = &r; break; }  @@4
        const Cert* issuer = root;  @@4
        if (!issuer && i + 1 < chain.size() && chain[i + 1].subject == cert.issuer)  @@5
            issuer = &chain[i + 1];  @@5
        if (!issuer) return "unknown issuer";  @@6
        long long h = toyHash(cert.body(), issuer->n);  @@7
        if (modPow(cert.signature, issuer->e, issuer->n) != h) return "bad signature";  @@8
        if (root) return (today >= root->from && today <= root->to) ? "trusted" : "out of date";  @@9
    }
    return "unknown issuer";
}`,
  c: s`
typedef struct {
    const char *subject, *issuer, *from, *to;
    long long n, e, signature;
} Cert;

long long mod_pow(long long base, long long exponent, long long modulus) {
    long long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if (exponent & 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

long long toy_hash(const char *text, long long modulus) {
    long long h = 7;
    for (size_t i = 0; text[i] != '\0'; i++) h = (h * 31 + (unsigned char)text[i]) % modulus;
    return h;
}

const char *verify(const Cert *chain, int length, const char *site, const char *today,  @@0
                   const Cert *trusted, int trusted_count) {  @@0
    if (strcmp(chain[0].subject, site) != 0) return "wrong name";  @@1
    for (int i = 0; i < length; i++) {  @@2
        const Cert *cert = &chain[i];  @@2
        if (strcmp(today, cert->from) < 0 || strcmp(today, cert->to) > 0) return "out of date";  @@3
        const Cert *root = NULL;  @@4
        for (int r = 0; r < trusted_count && !root; r++)  @@4
            if (strcmp(trusted[r].subject, cert->issuer) == 0) root = &trusted[r];  @@4
        const Cert *issuer = root;  @@4
        if (!issuer && i + 1 < length && strcmp(chain[i + 1].subject, cert->issuer) == 0)  @@5
            issuer = &chain[i + 1];  @@5
        if (!issuer) return "unknown issuer";  @@6
        char body[160];  /* the signed text: every field except the signature */  @@7
        snprintf(body, sizeof body, "%s|%s|%s|%s|%lld|%lld",  @@7
                 cert->subject, cert->issuer, cert->from, cert->to, cert->n, cert->e);  @@7
        long long h = toy_hash(body, issuer->n);  @@7
        if (mod_pow(cert->signature, issuer->e, issuer->n) != h) return "bad signature";  @@8
        if (root) return (strcmp(today, root->from) >= 0 && strcmp(today, root->to) <= 0) ? "trusted" : "out of date";  @@9
    }
    return "unknown issuer";
}`,
};

/* ---------- forward secrecy: two ways to agree a session key ---------- */

const forward: Sources = {
  python: s`
def mod_pow(base, exponent, modulus):
    result, base = 1, base % modulus
    while exponent > 0:
        if exponent & 1:
            result = result * base % modulus
        base = base * base % modulus
        exponent >>= 1
    return result

def toy_hash(text, modulus):
    h = 7
    for ch in text:
        h = (h * 31 + ord(ch)) % modulus
    return h

# Design 1: the client sends the session key K locked with the server's RSA key.
def rsa_client(K, e, n):
    return mod_pow(K, e, n)  # c, which crosses the wire  @@1

def rsa_server(c, d, n):
    return mod_pow(c, d, n)  # K again  @@2

# Design 2: fresh Diffie-Hellman numbers, the server's share signed with d.
def dh_client_share(a, g, p):
    return mod_pow(g, a, p)  @@4

def dh_server_share(b, g, p, d, n):
    B = mod_pow(g, b, p)  @@5
    s = mod_pow(toy_hash("server:" + str(B), n), d, n)  @@5
    return B, s  @@5

def dh_client_key(B, s, a, p, e, n):
    if mod_pow(s, e, n) != toy_hash("server:" + str(B), n):  @@6
        raise ValueError("B was not signed by the server")  @@6
    return mod_pow(B, a, p)  @@6

def dh_server_key(A, b, p):
    return mod_pow(A, b, p)  @@7

# Later: Eve has stolen d. A recorded c gives her K straight away.
def eve_open_rsa(c, d, n):
    return mod_pow(c, d, n)  @@9
# There is no eve_open_dh: A, B and s do not give K without a or b.  @@10`,
  java: s`
static long modPow(long base, long exponent, long modulus) {
    long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if ((exponent & 1) == 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

static long toyHash(String text, long modulus) {
    long h = 7;
    for (char ch : text.toCharArray()) h = (h * 31 + ch) % modulus;
    return h;
}

// Design 1: the client sends the session key K locked with the server's RSA key.
static long rsaClient(long K, long e, long n) { return modPow(K, e, n); }  @@1
static long rsaServer(long c, long d, long n) { return modPow(c, d, n); }  @@2

// Design 2: fresh Diffie-Hellman numbers, the server's share signed with d.
static long dhClientShare(long a, long g, long p) { return modPow(g, a, p); }  @@4

static long[] dhServerShare(long b, long g, long p, long d, long n) {  @@5
    long B = modPow(g, b, p);  @@5
    long s = modPow(toyHash("server:" + B, n), d, n);  @@5
    return new long[] { B, s };  @@5
}

static long dhClientKey(long B, long s, long a, long p, long e, long n) {
    if (modPow(s, e, n) != toyHash("server:" + B, n))  @@6
        throw new IllegalArgumentException("B was not signed by the server");  @@6
    return modPow(B, a, p);  @@6
}

static long dhServerKey(long A, long b, long p) { return modPow(A, b, p); }  @@7

// Later: Eve has stolen d. A recorded c gives her K straight away.
static long eveOpenRsa(long c, long d, long n) { return modPow(c, d, n); }  @@9
// There is no eveOpenDh: A, B and s do not give K without a or b.  @@10`,
  cpp: s`
long long modPow(long long base, long long exponent, long long modulus) {
    long long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if (exponent & 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

long long toyHash(const string& text, long long modulus) {
    long long h = 7;
    for (unsigned char ch : text) h = (h * 31 + ch) % modulus;
    return h;
}

// Design 1: the client sends the session key K locked with the server's RSA key.
long long rsaClient(long long K, long long e, long long n) { return modPow(K, e, n); }  @@1
long long rsaServer(long long c, long long d, long long n) { return modPow(c, d, n); }  @@2

// Design 2: fresh Diffie-Hellman numbers, the server's share signed with d.
long long dhClientShare(long long a, long long g, long long p) { return modPow(g, a, p); }  @@4

pair<long long, long long> dhServerShare(long long b, long long g, long long p, long long d, long long n) {  @@5
    long long B = modPow(g, b, p);  @@5
    long long s = modPow(toyHash("server:" + to_string(B), n), d, n);  @@5
    return {B, s};  @@5
}

long long dhClientKey(long long B, long long s, long long a, long long p, long long e, long long n) {
    if (modPow(s, e, n) != toyHash("server:" + to_string(B), n))  @@6
        throw runtime_error("B was not signed by the server");  @@6
    return modPow(B, a, p);  @@6
}

long long dhServerKey(long long A, long long b, long long p) { return modPow(A, b, p); }  @@7

// Later: Eve has stolen d. A recorded c gives her K straight away.
long long eveOpenRsa(long long c, long long d, long long n) { return modPow(c, d, n); }  @@9
// There is no eveOpenDh: A, B and s do not give K without a or b.  @@10`,
  c: s`
long long mod_pow(long long base, long long exponent, long long modulus) {
    long long result = 1;
    base %= modulus;
    while (exponent > 0) {
        if (exponent & 1) result = result * base % modulus;
        base = base * base % modulus;
        exponent >>= 1;
    }
    return result;
}

long long toy_hash(const char *text, long long modulus) {
    long long h = 7;
    for (size_t i = 0; text[i] != '\0'; i++) h = (h * 31 + (unsigned char)text[i]) % modulus;
    return h;
}

/* Design 1: the client sends the session key K locked with the server's RSA key. */
long long rsa_client(long long K, long long e, long long n) { return mod_pow(K, e, n); }  @@1
long long rsa_server(long long c, long long d, long long n) { return mod_pow(c, d, n); }  @@2

/* Design 2: fresh Diffie-Hellman numbers, the server's share signed with d. */
long long dh_client_share(long long a, long long g, long long p) { return mod_pow(g, a, p); }  @@4

long long share_hash(long long B, long long n) {
    char text[32];
    snprintf(text, sizeof text, "server:%lld", B);
    return toy_hash(text, n);
}

void dh_server_share(long long b, long long g, long long p, long long d, long long n,  @@5
                     long long *B, long long *s) {  @@5
    *B = mod_pow(g, b, p);  @@5
    *s = mod_pow(share_hash(*B, n), d, n);  @@5
}

/* Returns -1 when B was not signed by the server. */
long long dh_client_key(long long B, long long s, long long a, long long p, long long e, long long n) {
    if (mod_pow(s, e, n) != share_hash(B, n)) return -1;  @@6
    return mod_pow(B, a, p);  @@6
}

long long dh_server_key(long long A, long long b, long long p) { return mod_pow(A, b, p); }  @@7

/* Later: Eve has stolen d. A recorded c gives her K straight away. */
long long eve_open_rsa(long long c, long long d, long long n) { return mod_pow(c, d, n); }  @@9
/* There is no eve_open_dh: A, B and s do not give K without a or b. */  @@10`,
};

export const channelCode = { mitm, certs, forward };
