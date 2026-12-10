// Signing and checking a JSON Web Token as a small program in four
// languages. The "@@N" markers tie each line to a line of JWT_PSEUDOCODE in
// jwt.ts (see src/dsa/code.ts). This is the careful server: it accepts HS256
// only, compares the signature in constant time and always looks at "exp".
//
// Python has Base64, HMAC and JSON in its standard library and Java has the
// first two. C and C++ have none of them, so those samples call functions
// from libraries, declared at the top.

import type { Sources } from '../../dsa/code';

export const jwtSources: Sources = {
  python: `
import base64
import hashlib
import hmac
import json

def b64url(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()

def unb64url(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))

def sign(header, payload, key):  @@0
    data = b64url(header.encode()) + "." + b64url(payload.encode())  @@1
    mac = hmac.new(key, data.encode(), hashlib.sha256).digest()  @@2
    return data + "." + b64url(mac)  @@2

# Returns the claims if the token can be trusted, or None if not.
def verify(token, key, now):  @@3
    parts = token.split(".")  @@4
    if len(parts) != 3:  @@4
        return None  @@4
    header = json.loads(unb64url(parts[0]))  @@5
    if header.get("alg") != "HS256":  @@6
        return None  @@6
    data = (parts[0] + "." + parts[1]).encode()  @@7
    expected = hmac.new(key, data, hashlib.sha256).digest()  @@7
    if not hmac.compare_digest(expected, unb64url(parts[2])):  @@8
        return None  @@8
    payload = json.loads(unb64url(parts[1]))  @@9
    if "exp" in payload and payload["exp"] <= now:  @@10
        return None  @@10
    return payload  @@11`,
  java: `
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

static byte[] hmacSha256(byte[] key, String data) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(key, "HmacSHA256"));
    return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
}

// Reads one field of a flat JSON object. Real code uses a JSON library.
static String field(String json, String name) {
    Matcher m = Pattern.compile("\\"" + name + "\\"\\\\s*:\\\\s*\\"?([^\\",}\\\\s]*)").matcher(json);
    return m.find() ? m.group(1) : null;
}

static String sign(String header, String payload, byte[] key) throws Exception {  @@0
    Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();  @@1
    String data = b64.encodeToString(header.getBytes(StandardCharsets.UTF_8))  @@1
            + "." + b64.encodeToString(payload.getBytes(StandardCharsets.UTF_8));  @@1
    return data + "." + b64.encodeToString(hmacSha256(key, data));  @@2
}

// Returns the claims if the token can be trusted, or null if not.
static String verify(String token, byte[] key, long now) throws Exception {  @@3
    String[] parts = token.split("\\\\.", -1);  @@4
    if (parts.length != 3) return null;  @@4
    Base64.Decoder b64 = Base64.getUrlDecoder();  @@5
    String header = new String(b64.decode(parts[0]), StandardCharsets.UTF_8);  @@5
    if (!"HS256".equals(field(header, "alg"))) return null;  @@6
    byte[] expected = hmacSha256(key, parts[0] + "." + parts[1]);  @@7
    if (!MessageDigest.isEqual(expected, b64.decode(parts[2]))) return null;  @@8
    String payload = new String(b64.decode(parts[1]), StandardCharsets.UTF_8);  @@9
    String exp = field(payload, "exp");  @@10
    if (exp != null && Long.parseLong(exp) <= now) return null;  @@10
    return payload;  @@11
}`,
  cpp: `
#include <string>
using namespace std;

// From libraries: Base64url without "=" padding, HMAC-SHA256, and
// reading one field of a JSON object ("" when it is missing).
string base64url_encode(const string& bytes);
string base64url_decode(const string& text);
string hmac_sha256(const string& key, const string& message);
string json_field(const string& json, const string& name);

string sign(const string& header, const string& payload, const string& key) {  @@0
    string data = base64url_encode(header) + "." + base64url_encode(payload);  @@1
    return data + "." + base64url_encode(hmac_sha256(key, data));  @@2
}

// Returns the claims if the token can be trusted, or "" if not.
string verify(const string& token, const string& key, long long now) {  @@3
    size_t dot1 = token.find('.');  @@4
    size_t dot2 = token.find('.', dot1 + 1);  @@4
    if (dot1 == string::npos || dot2 == string::npos) return "";  @@4
    if (token.find('.', dot2 + 1) != string::npos) return "";  @@4
    string header = base64url_decode(token.substr(0, dot1));  @@5
    if (json_field(header, "alg") != "HS256") return "";  @@6
    string expected = hmac_sha256(key, token.substr(0, dot2));  @@7
    string sent = base64url_decode(token.substr(dot2 + 1));  @@8
    unsigned char diff = sent.size() != expected.size();  @@8
    for (size_t i = 0; i < expected.size() && i < sent.size(); i++) {  @@8
        diff |= expected[i] ^ sent[i];  @@8
    }
    if (diff != 0) return "";  @@8
    string payload = base64url_decode(token.substr(dot1 + 1, dot2 - dot1 - 1));  @@9
    string exp = json_field(payload, "exp");  @@10
    if (!exp.empty() && stoll(exp) <= now) return "";  @@10
    return payload;  @@11
}`,
  c: `
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

// From libraries: Base64url without "=" padding, HMAC-SHA256, and reading
// one field of a JSON object (returns 0 when it is missing).
size_t base64url_encode(const uint8_t *data, size_t len, char *out);
size_t base64url_decode(const char *text, size_t len, uint8_t *out);
void hmac_sha256(const uint8_t *key, size_t key_len,
                 const uint8_t *message, size_t message_len, uint8_t out[32]);
int json_field(const char *json, const char *name, char *out, size_t size);

// Writes the token to out.
void sign(const char *header, const char *payload, const char *key, char *out) {  @@0
    size_t n = base64url_encode((const uint8_t *)header, strlen(header), out);  @@1
    out[n++] = '.';  @@1
    n += base64url_encode((const uint8_t *)payload, strlen(payload), out + n);  @@1
    uint8_t mac[32];  @@2
    hmac_sha256((const uint8_t *)key, strlen(key), (const uint8_t *)out, n, mac);  @@2
    out[n++] = '.';  @@2
    n += base64url_encode(mac, 32, out + n);  @@2
    out[n] = '\\0';
}

// Returns 1 if the token can be trusted, and writes its claims to payload
// (room for 256 bytes). Returns 0 if not.
int verify(const char *token, const char *key, long long now, char *payload) {  @@3
    const char *dot1 = strchr(token, '.');  @@4
    const char *dot2 = dot1 ? strchr(dot1 + 1, '.') : NULL;  @@4
    if (!dot2 || strchr(dot2 + 1, '.')) return 0;  @@4
    // Refuse parts too long for the buffers below.
    if (dot1 - token > 340 || dot2 - dot1 > 341 || strlen(dot2 + 1) > 43) return 0;  @@4
    char header[256], value[32];  @@5
    header[base64url_decode(token, dot1 - token, (uint8_t *)header)] = '\\0';  @@5
    if (!json_field(header, "alg", value, sizeof value)) return 0;  @@6
    if (strcmp(value, "HS256") != 0) return 0;  @@6
    uint8_t expected[32], sent[33];  @@7
    hmac_sha256((const uint8_t *)key, strlen(key), (const uint8_t *)token, dot2 - token, expected);  @@7
    size_t sent_len = base64url_decode(dot2 + 1, strlen(dot2 + 1), sent);  @@8
    uint8_t diff = sent_len != 32;  @@8
    for (size_t i = 0; i < 32 && i < sent_len; i++) diff |= expected[i] ^ sent[i];  @@8
    if (diff != 0) return 0;  @@8
    payload[base64url_decode(dot1 + 1, dot2 - dot1 - 1, (uint8_t *)payload)] = '\\0';  @@9
    if (json_field(payload, "exp", value, sizeof value) && atoll(value) <= now) return 0;  @@10
    return 1;  @@11
}`,
};
