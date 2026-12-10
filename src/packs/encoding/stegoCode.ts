// Hiding a message in the lowest bits of a list of colour values, and reading
// it back, in Python, Java, C++ and C. A line ending in "@@N" belongs to line
// N of the pseudocode.

import type { Sources } from '../../dsa/code';

export const stegoPseudocode = [
  'data = the length of the message as one byte, then one byte for each letter',
  'for each bit of data, in order: replace the lowest bit of the next colour value with it',
  'to read: join the lowest bits of the first 8 values into the length n',
  'n times: join the lowest bits of the next 8 values into one letter',
];

export const stegoSources: Sources = {
  python: `
def hide(values, message):
    data = [len(message)] + list(message.encode())  @@0
    for i in range(8 * len(data)):
        bit = (data[i // 8] >> (7 - i % 8)) & 1  @@1
        values[i] = (values[i] & 0xFE) | bit  @@1

def read_byte(values, start):
    byte = 0
    for i in range(start, start + 8):
        byte = (byte << 1) | (values[i] & 1)
    return byte

def reveal(values):
    n = read_byte(values, 0)  @@2
    message = ""
    for k in range(n):
        message += chr(read_byte(values, 8 * (k + 1)))  @@3
    return message`,
  java: `
static void hide(int[] values, String message) {
    int[] data = new int[message.length() + 1];
    data[0] = message.length();  @@0
    for (int k = 0; k < message.length(); k++) data[k + 1] = message.charAt(k);  @@0
    for (int i = 0; i < 8 * data.length; i++) {
        int bit = (data[i / 8] >> (7 - i % 8)) & 1;  @@1
        values[i] = (values[i] & 0xFE) | bit;  @@1
    }
}

static int readByte(int[] values, int start) {
    int value = 0;
    for (int i = start; i < start + 8; i++) {
        value = (value << 1) | (values[i] & 1);
    }
    return value;
}

static String reveal(int[] values) {
    int n = readByte(values, 0);  @@2
    StringBuilder message = new StringBuilder();
    for (int k = 0; k < n; k++) {
        message.append((char) readByte(values, 8 * (k + 1)));  @@3
    }
    return message.toString();
}`,
  cpp: `
void hide(vector<int>& values, const string& message) {
    vector<int> data = {(int)message.size()};  @@0
    for (char ch : message) data.push_back((unsigned char)ch);  @@0
    for (int i = 0; i < 8 * (int)data.size(); i++) {
        int bit = (data[i / 8] >> (7 - i % 8)) & 1;  @@1
        values[i] = (values[i] & 0xFE) | bit;  @@1
    }
}

int readByte(const vector<int>& values, int start) {
    int value = 0;
    for (int i = start; i < start + 8; i++) {
        value = (value << 1) | (values[i] & 1);
    }
    return value;
}

string reveal(const vector<int>& values) {
    int n = readByte(values, 0);  @@2
    string message;
    for (int k = 0; k < n; k++) {
        message += (char)readByte(values, 8 * (k + 1));  @@3
    }
    return message;
}`,
  c: `
void hide(int values[], const char message[]) {
    int n = (int)strlen(message);
    for (int i = 0; i < 8 * (n + 1); i++) {
        // Byte 0 of the data is the length. The letters follow.
        int byte = i < 8 ? n : (unsigned char)message[i / 8 - 1];  @@0
        int bit = (byte >> (7 - i % 8)) & 1;  @@1
        values[i] = (values[i] & 0xFE) | bit;  @@1
    }
}

int read_byte(const int values[], int start) {
    int value = 0;
    for (int i = start; i < start + 8; i++) {
        value = (value << 1) | (values[i] & 1);
    }
    return value;
}

// message needs room for the letters and the closing zero.
void reveal(const int values[], char message[]) {
    int n = read_byte(values, 0);  @@2
    for (int k = 0; k < n; k++) {
        message[k] = (char)read_byte(values, 8 * (k + 1));  @@3
    }
    message[n] = 0;
}`,
};
