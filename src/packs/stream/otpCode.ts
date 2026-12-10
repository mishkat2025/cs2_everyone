// The one-time pad as a small program in Python, Java, C++ and C.
// A line that ends in "@@N" belongs to line N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const otpPseudocode = [
  'if length(pad) < length(message): error "the pad is too short"',
  'for i from 0 to length(message) − 1:',
  '  cipher[i] ← message[i] XOR pad[i]',
  'return cipher',
];

export const otpSources: Sources = {
  python: `
def one_time_pad(message, pad):
    if len(pad) < len(message):  @@0
        raise ValueError("the pad is too short")  @@0
    cipher = bytearray(len(message))
    for i in range(len(message)):  @@1
        cipher[i] = message[i] ^ pad[i]  @@2
    return bytes(cipher)  @@3

# Decrypting is the same call: one_time_pad(cipher, pad) gives the message back.`,
  java: `
static byte[] oneTimePad(byte[] message, byte[] pad) {
    if (pad.length < message.length)  @@0
        throw new IllegalArgumentException("the pad is too short");  @@0
    byte[] cipher = new byte[message.length];
    for (int i = 0; i < message.length; i++) {  @@1
        cipher[i] = (byte) (message[i] ^ pad[i]);  @@2
    }
    return cipher;  @@3
}

// Decrypting is the same call: oneTimePad(cipher, pad) gives the message back.`,
  cpp: `
vector<uint8_t> oneTimePad(const vector<uint8_t>& message, const vector<uint8_t>& pad) {
    if (pad.size() < message.size())  @@0
        throw invalid_argument("the pad is too short");  @@0
    vector<uint8_t> cipher(message.size());
    for (size_t i = 0; i < message.size(); i++) {  @@1
        cipher[i] = message[i] ^ pad[i];  @@2
    }
    return cipher;  @@3
}

// Decrypting is the same call: oneTimePad(cipher, pad) gives the message back.`,
  c: `
// Writes n bytes to cipher. Returns 0, or -1 if the pad is too short.
int one_time_pad(const uint8_t *message, size_t n,
                 const uint8_t *pad, size_t pad_len, uint8_t *cipher) {
    if (pad_len < n) return -1;  @@0
    for (size_t i = 0; i < n; i++) {  @@1
        cipher[i] = message[i] ^ pad[i];  @@2
    }
    return 0;  @@3
}

// Decrypting is the same call with the ciphertext in place of the message.`,
};
