// The leaky comparison and the constant-time fix as small programs in four
// languages. The "@@N" markers tie each line to a line of LEAKY_PSEUDOCODE or
// CONSTANT_PSEUDOCODE in timing.ts (see src/dsa/code.ts).

import type { Sources } from '../../dsa/code';

/** Stops at the first byte that differs, so the time taken gives away how much of the guess was right. */
export const leakySources: Sources = {
  python: `
# Leaky: stops at the first byte that differs.
def leaky_equals(secret, guess):
    if len(guess) != len(secret):
        return False
    for i in range(len(secret)):  @@0
        if guess[i] != secret[i]:  @@1
            return False  @@2
    return True  @@3`,
  java: `
// Leaky: stops at the first byte that differs.
static boolean leakyEquals(byte[] secret, byte[] guess) {
    if (guess.length != secret.length) return false;
    for (int i = 0; i < secret.length; i++) {  @@0
        if (guess[i] != secret[i]) {  @@1
            return false;  @@2
        }
    }
    return true;  @@3
}`,
  cpp: `
#include <string>
using namespace std;

// Leaky: stops at the first byte that differs.
bool leaky_equals(const string& secret, const string& guess) {
    if (guess.size() != secret.size()) return false;
    for (size_t i = 0; i < secret.size(); i++) {  @@0
        if (guess[i] != secret[i]) {  @@1
            return false;  @@2
        }
    }
    return true;  @@3
}`,
  c: `
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

// Leaky: stops at the first byte that differs. Both buffers hold len bytes.
bool leaky_equals(const uint8_t *secret, const uint8_t *guess, size_t len) {
    for (size_t i = 0; i < len; i++) {  @@0
        if (guess[i] != secret[i]) {  @@1
            return false;  @@2
        }
    }
    return true;  @@3
}`,
};

/** Looks at every byte whatever happens, so the time taken is the same for every guess. */
export const constantSources: Sources = {
  python: `
# Fixed: looks at every byte, then answers.
# In real code use hmac.compare_digest(secret, guess).
def constant_time_equals(secret, guess):
    if len(guess) != len(secret):
        return False
    diff = 0  @@0
    for i in range(len(secret)):  @@1
        diff |= guess[i] ^ secret[i]  @@2
    return diff == 0  @@3`,
  java: `
// Fixed: looks at every byte, then answers.
// In real code use java.security.MessageDigest.isEqual(secret, guess).
static boolean constantTimeEquals(byte[] secret, byte[] guess) {
    if (guess.length != secret.length) return false;
    int diff = 0;  @@0
    for (int i = 0; i < secret.length; i++) {  @@1
        diff |= guess[i] ^ secret[i];  @@2
    }
    return diff == 0;  @@3
}`,
  cpp: `
#include <string>
using namespace std;

// Fixed: looks at every byte, then answers.
bool constant_time_equals(const string& secret, const string& guess) {
    if (guess.size() != secret.size()) return false;
    unsigned char diff = 0;  @@0
    for (size_t i = 0; i < secret.size(); i++) {  @@1
        diff |= guess[i] ^ secret[i];  @@2
    }
    return diff == 0;  @@3
}`,
  c: `
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

// Fixed: looks at every byte, then answers. Both buffers hold len bytes.
bool constant_time_equals(const uint8_t *secret, const uint8_t *guess, size_t len) {
    uint8_t diff = 0;  @@0
    for (size_t i = 0; i < len; i++) {  @@1
        diff |= guess[i] ^ secret[i];  @@2
    }
    return diff == 0;  @@3
}`,
};
