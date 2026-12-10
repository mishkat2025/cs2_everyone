// The login check of the "Brute force and lockouts" page as a small program
// in Python, Java, C++ and C, with the three defences. A line ending in "@@N"
// belongs to line N of PSEUDOCODE in bruteForce.ts.

import type { Sources } from '../../dsa/code';

export const bruteForceCode: Sources = {
  python: `
LOCK_AFTER, DELAY_CAP, RATE_TRIES, RATE_WINDOW = 5, 3600, 5, 60

class Account:
    def __init__(self, pin):
        self.pin = pin
        self.failures = 0     # wrong tries in a row
        self.locked = False
        self.not_before = 0   # no try is looked at before this time
        self.recent = []      # times of the latest tries, for the rate limit

# Returns "ok", "wrong", "locked" or "wait". Each defence can be switched off.
def try_pin(acc, guess, now, lockout, delay, rate_limit):
    if acc.locked:  @@1
        return "locked"  @@1
    if now < acc.not_before:  @@2
        return "wait"  @@2
    if rate_limit:  @@3
        acc.recent = [t for t in acc.recent if t > now - RATE_WINDOW]  @@3
        if len(acc.recent) >= RATE_TRIES:  @@3
            return "wait"  @@3
        acc.recent.append(now)  @@3
    if guess == acc.pin:  @@4
        acc.failures = 0  @@4
        return "ok"  @@4
    acc.failures += 1  @@5
    if lockout and acc.failures >= LOCK_AFTER:  @@6
        acc.locked = True  @@6
    if delay:  @@7
        acc.not_before = now + min(2 ** acc.failures, DELAY_CAP)  @@7
    return "locked" if acc.locked else "wrong"  @@8`,
  java: `
static final int LOCK_AFTER = 5, DELAY_CAP = 3600, RATE_TRIES = 5, RATE_WINDOW = 60;

static class Account {
    String pin;
    int failures = 0;         // wrong tries in a row
    boolean locked = false;
    long notBefore = 0;       // no try is looked at before this time
    ArrayDeque<Long> recent = new ArrayDeque<>(); // times of the latest tries
    Account(String pin) { this.pin = pin; }
}

// Returns "ok", "wrong", "locked" or "wait". Each defence can be switched off.
static String tryPin(Account a, String guess, long now, boolean lockout, boolean delay, boolean rateLimit) {
    if (a.locked) return "locked";  @@1
    if (now < a.notBefore) return "wait";  @@2
    if (rateLimit) {  @@3
        while (!a.recent.isEmpty() && a.recent.peekFirst() <= now - RATE_WINDOW) a.recent.pollFirst();  @@3
        if (a.recent.size() >= RATE_TRIES) return "wait";  @@3
        a.recent.addLast(now);  @@3
    }
    if (guess.equals(a.pin)) {  @@4
        a.failures = 0;  @@4
        return "ok";  @@4
    }
    a.failures++;  @@5
    if (lockout && a.failures >= LOCK_AFTER) a.locked = true;  @@6
    if (delay) a.notBefore = now + Math.min(1L << Math.min(a.failures, 30), DELAY_CAP);  @@7
    return a.locked ? "locked" : "wrong";  @@8
}`,
  cpp: `
const int LOCK_AFTER = 5, DELAY_CAP = 3600, RATE_TRIES = 5, RATE_WINDOW = 60;

struct Account {
    string pin;
    int failures = 0;         // wrong tries in a row
    bool locked = false;
    long long notBefore = 0;  // no try is looked at before this time
    deque<long long> recent;  // times of the latest tries, for the rate limit
};

// Returns "ok", "wrong", "locked" or "wait". Each defence can be switched off.
string tryPin(Account& a, const string& guess, long long now, bool lockout, bool delay, bool rateLimit) {
    if (a.locked) return "locked";  @@1
    if (now < a.notBefore) return "wait";  @@2
    if (rateLimit) {  @@3
        while (!a.recent.empty() && a.recent.front() <= now - RATE_WINDOW) a.recent.pop_front();  @@3
        if ((int)a.recent.size() >= RATE_TRIES) return "wait";  @@3
        a.recent.push_back(now);  @@3
    }
    if (guess == a.pin) {  @@4
        a.failures = 0;  @@4
        return "ok";  @@4
    }
    a.failures++;  @@5
    if (lockout && a.failures >= LOCK_AFTER) a.locked = true;  @@6
    if (delay) a.notBefore = now + min(1LL << min(a.failures, 30), (long long)DELAY_CAP);  @@7
    return a.locked ? "locked" : "wrong";  @@8
}`,
  c: `
enum { LOCK_AFTER = 5, DELAY_CAP = 3600, RATE_TRIES = 5, RATE_WINDOW = 60 };
enum Reply { OK, WRONG, LOCKED, WAIT };

typedef struct {
    char pin[8];
    int failures;             /* wrong tries in a row */
    int locked;
    long long not_before;     /* no try is looked at before this time */
    long long recent[RATE_TRIES]; /* times of the latest tries, oldest first */
    int count;
} Account;

/* Each defence can be switched off. */
enum Reply try_pin(Account *a, const char *guess, long long now, int lockout, int delay, int rate_limit) {
    if (a->locked) return LOCKED;  @@1
    if (now < a->not_before) return WAIT;  @@2
    if (rate_limit) {  @@3
        if (a->count == RATE_TRIES && a->recent[0] > now - RATE_WINDOW) return WAIT;  @@3
        if (a->count == RATE_TRIES) {  /* forget the oldest */  @@3
            memmove(a->recent, a->recent + 1, sizeof(long long) * (RATE_TRIES - 1));  @@3
            a->count--;  @@3
        }
        a->recent[a->count++] = now;  @@3
    }
    if (strcmp(guess, a->pin) == 0) {  @@4
        a->failures = 0;  @@4
        return OK;  @@4
    }
    a->failures++;  @@5
    if (lockout && a->failures >= LOCK_AFTER) a->locked = 1;  @@6
    if (delay) {  @@7
        long long wait = a->failures >= 12 ? DELAY_CAP : 1LL << a->failures;  @@7
        a->not_before = now + (wait < DELAY_CAP ? wait : DELAY_CAP);  @@7
    }
    return a->locked ? LOCKED : WRONG;  @@8
}`,
};
