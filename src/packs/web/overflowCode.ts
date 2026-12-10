// The copy at the heart of the buffer overflow page as real code, twice: a
// loop that never checks the end of the buffer, and one that does. A line that
// ends in "@@N" belongs to line N of the pseudocode beside it.
//
// Only C lets the first loop write past the end. Python and Java check every
// index and stop with an error, and so does C++ when it uses at().

import type { Sources } from '../../dsa/code';

export const uncheckedPseudocode = [
  'check_password(input):  buf = 8 bytes on the stack',
  '    for i = 0, 1, 2, ...:',
  '        buf[i] = input[i]        (nothing checks that i < 8)',
  '        if input[i] is the zero byte: stop',
  '    ok = (buf holds the same text as the password)',
  '    check the canary, if the compiler added one',
  '    return ok: restore the frame pointer, jump to the return address',
];

export const boundedPseudocode = [
  'check_password(input):  buf = 8 bytes on the stack',
  '    for i = 0 while i < 7 and input[i] is not the zero byte:',
  '        buf[i] = input[i]',
  '    buf[i] = the zero byte, which ends the text',
  '    ok = (buf holds the same text as the password)',
  '    check the canary, if the compiler added one',
  '    return ok: restore the frame pointer, jump to the return address',
];

export const uncheckedSources: Sources = {
  python: `
PASSWORD = b"tulip42"

# data is the input as bytes with a zero byte at the end, as in C.
def check_password(data):  @@0
    buf = bytearray(8)  @@0
    i = 0  @@1
    while True:  @@1
        buf[i] = data[i]  # past the end, Python raises IndexError  @@2
        if data[i] == 0:  @@3
            break  @@3
        i += 1
    ok = bytes(buf[:i]) == PASSWORD  @@4
    return ok  @@6`,
  java: `
static final String PASSWORD = "tulip42";

// input holds the characters followed by a zero byte, as in C.
static boolean checkPassword(byte[] input) {  @@0
    byte[] buf = new byte[8];  @@0
    int i = 0;  @@1
    while (true) {  @@1
        buf[i] = input[i];  // past the end, Java throws ArrayIndexOutOfBoundsException  @@2
        if (input[i] == 0) break;  @@3
        i++;
    }
    boolean ok = new String(buf, 0, i, StandardCharsets.US_ASCII).equals(PASSWORD);  @@4
    return ok;  @@6
}`,
  cpp: `
const std::string password = "tulip42";

bool checkPassword(const char* input) {  @@0
    std::array<char, 8> buf{};  @@0
    for (size_t i = 0; ; i++) {  @@1
        buf.at(i) = input[i];  // at() checks i and throws; buf[i] would not, just like C  @@2
        if (input[i] == '\\0') break;  @@3
    }
    bool ok = password == buf.data();  @@4
    return ok;  @@6
}`,
  c: `
static const char *password = "tulip42";

// Should run only after the right password. The attack jumps here.
void open_vault(void) {
    puts("Vault open.");
}

int check_password(const char *input) {  @@0
    char buf[8];  @@0
    for (size_t i = 0; ; i++) {  @@1
        buf[i] = input[i];  // nothing stops i at 8  @@2
        if (input[i] == '\\0') break;  @@3
    }
    int ok = strcmp(buf, password) == 0;  @@4
    // with -fstack-protector the compiler checks the canary here  @@5
    return ok;  @@6
}`,
};

export const boundedSources: Sources = {
  python: `
PASSWORD = b"tulip42"

# data is the input as bytes with a zero byte at the end, as in C.
def check_password(data):  @@0
    buf = bytearray(8)  @@0
    i = 0  @@1
    while i < len(buf) - 1 and data[i] != 0:  @@1
        buf[i] = data[i]  @@2
        i += 1
    buf[i] = 0  @@3
    ok = bytes(buf[:i]) == PASSWORD  @@4
    return ok  @@6`,
  java: `
static final String PASSWORD = "tulip42";

// input holds the characters followed by a zero byte, as in C.
static boolean checkPassword(byte[] input) {  @@0
    byte[] buf = new byte[8];  @@0
    int i = 0;  @@1
    for (; i < buf.length - 1 && input[i] != 0; i++)  @@1
        buf[i] = input[i];  @@2
    buf[i] = 0;  @@3
    boolean ok = new String(buf, 0, i, StandardCharsets.US_ASCII).equals(PASSWORD);  @@4
    return ok;  @@6
}`,
  cpp: `
const std::string password = "tulip42";

bool checkPassword(const char* input) {  @@0
    std::array<char, 8> buf{};  @@0
    size_t i = 0;  @@1
    for (; i < buf.size() - 1 && input[i] != '\\0'; i++)  @@1
        buf[i] = input[i];  @@2
    buf[i] = '\\0';  @@3
    bool ok = password == buf.data();  @@4
    return ok;  @@6
}`,
  c: `
static const char *password = "tulip42";

// Should run only after the right password.
void open_vault(void) {
    puts("Vault open.");
}

int check_password(const char *input) {  @@0
    char buf[8];  @@0
    size_t i = 0;  @@1
    for (; i < sizeof buf - 1 && input[i] != '\\0'; i++)  @@1
        buf[i] = input[i];  @@2
    buf[i] = '\\0';  @@3
    int ok = strcmp(buf, password) == 0;  @@4
    // with -fstack-protector the compiler checks the canary here  @@5
    return ok;  @@6
}`,
};
