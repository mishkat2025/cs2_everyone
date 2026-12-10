// One-time codes as a small program in four languages. The "@@N" markers tie
// each line to a line of TOTP_PSEUDOCODE in totp.ts (see src/dsa/code.ts).
//
// Python and Java have HMAC-SHA1 in their standard libraries. C and C++ do
// not, so those samples call an hmac_sha1 function from a crypto library.

import type { Sources } from '../../dsa/code';

export const totpSources: Sources = {
  python: `
import hashlib
import hmac
import struct

def totp(key, time, digits=6):  @@0
    counter = time // 30  @@1
    message = struct.pack(">Q", counter)  @@2
    mac = hmac.new(key, message, hashlib.sha1).digest()  @@3
    offset = mac[19] & 0x0F  @@4
    four = mac[offset:offset + 4]  @@5
    number = int.from_bytes(four, "big") & 0x7FFFFFFF  @@5
    code = number % 10 ** digits  @@6
    return str(code).zfill(digits)  @@7`,
  java: `
import java.nio.ByteBuffer;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

static String totp(byte[] key, long time, int digits) throws Exception {  @@0
    long counter = time / 30;  @@1
    byte[] message = ByteBuffer.allocate(8).putLong(counter).array();  @@2
    Mac hmac = Mac.getInstance("HmacSHA1");  @@3
    hmac.init(new SecretKeySpec(key, "HmacSHA1"));  @@3
    byte[] mac = hmac.doFinal(message);  @@3
    int offset = mac[19] & 0x0F;  @@4
    int number = ((mac[offset] & 0x7F) << 24)  @@5
               | ((mac[offset + 1] & 0xFF) << 16)  @@5
               | ((mac[offset + 2] & 0xFF) << 8)  @@5
               | (mac[offset + 3] & 0xFF);  @@5
    int modulus = 1;
    for (int i = 0; i < digits; i++) modulus *= 10;  @@6
    int code = number % modulus;  @@6
    return String.format("%0" + digits + "d", code);  @@7
}`,
  cpp: `
#include <cstdint>
#include <string>
#include <vector>
using namespace std;

// From a crypto library, for example OpenSSL. Returns the 20 bytes of HMAC-SHA1.
vector<uint8_t> hmac_sha1(const vector<uint8_t>& key, const vector<uint8_t>& message);

string totp(const vector<uint8_t>& key, uint64_t time, int digits) {  @@0
    uint64_t counter = time / 30;  @@1
    vector<uint8_t> message(8);  @@2
    for (int i = 7; i >= 0; i--) {  @@2
        message[i] = counter & 0xFF;  @@2
        counter >>= 8;  @@2
    }
    vector<uint8_t> mac = hmac_sha1(key, message);  @@3
    int offset = mac[19] & 0x0F;  @@4
    uint32_t number = ((uint32_t)(mac[offset] & 0x7F) << 24)  @@5
                    | ((uint32_t)mac[offset + 1] << 16)  @@5
                    | ((uint32_t)mac[offset + 2] << 8)  @@5
                    | (uint32_t)mac[offset + 3];  @@5
    uint32_t modulus = 1;
    for (int i = 0; i < digits; i++) modulus *= 10;  @@6
    string code = to_string(number % modulus);  @@6
    return string(digits - code.size(), '0') + code;  @@7
}`,
  c: `
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

// From a crypto library, for example OpenSSL. Writes the 20 bytes of HMAC-SHA1 to out.
void hmac_sha1(const uint8_t *key, size_t key_len,
               const uint8_t *message, size_t message_len, uint8_t out[20]);

// Writes the code to out, which needs room for digits + 1 characters.
void totp(const uint8_t *key, size_t key_len, uint64_t time, int digits, char *out) {  @@0
    uint64_t counter = time / 30;  @@1
    uint8_t message[8];  @@2
    for (int i = 7; i >= 0; i--) {  @@2
        message[i] = counter & 0xFF;  @@2
        counter >>= 8;  @@2
    }
    uint8_t mac[20];  @@3
    hmac_sha1(key, key_len, message, 8, mac);  @@3
    int offset = mac[19] & 0x0F;  @@4
    uint32_t number = ((uint32_t)(mac[offset] & 0x7F) << 24)  @@5
                    | ((uint32_t)mac[offset + 1] << 16)  @@5
                    | ((uint32_t)mac[offset + 2] << 8)  @@5
                    | (uint32_t)mac[offset + 3];  @@5
    uint32_t modulus = 1;
    for (int i = 0; i < digits; i++) modulus *= 10;  @@6
    sprintf(out, "%0*u", digits, (unsigned)(number % modulus));  @@7
}`,
};
