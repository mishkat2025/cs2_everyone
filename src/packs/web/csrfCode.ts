// The bank's side of the cross-site request forgery page as real code, twice:
// a transfer handler that trusts the session cookie alone, and one that also
// checks a secret form token. A line that ends in "@@N" belongs to line N of
// the pseudocode beside it. The SameSite word in the cookie follows the
// setting chosen on the page.

import type { Sources } from '../../dsa/code';
import type { SameSite } from './csrf';

const WORD: Record<SameSite, string> = { none: 'None', lax: 'Lax', strict: 'Strict' };

export function csrfPseudocode(token: boolean, sameSite: SameSite): string[] {
  const login = `on login: reply with Set-Cookie: session=<id>; Secure; HttpOnly; SameSite=${WORD[sameSite]}`;
  return token
    ? [
        `${login}, and put the session's secret token in a hidden field of every form`,
        'on a request to /transfer:',
        '    session = the session named by the Cookie header',
        '    if there is no such session: answer 401 and stop',
        "    if the request's csrf_token is not the session's token: answer 403 and stop",
        "    move the amount from the session's user to the account named in to, answer 200",
      ]
    : [
        login,
        'on a request to /transfer:',
        '    user = the session named by the Cookie header',
        '    if there is no such session: answer 401 and stop',
        '    move the amount from user to the account named in to, answer 200',
      ];
}

const vulnerable: Sources = {
  python: `
# Sessions by id: who is logged in. Balances in pounds.
SESSIONS = {"7c41ab90": "alice"}
BALANCES = {"alice": 2000, "bob": 0, "mallory": 0}

def session_cookie(session_id):  @@0
    return "session=" + session_id + "; Secure; HttpOnly; SameSite=SAMESITE"  @@0

def transfer(cookies, form):  @@1
    user = SESSIONS.get(cookies.get("session"))  @@2
    if user is None:  @@3
        return 401  @@3
    if form.get("to") not in BALANCES:
        return 400
    amount = int(form["amount"])  @@4
    BALANCES[user] -= amount  @@4
    BALANCES[form["to"]] += amount  @@4
    return 200  @@4`,
  java: `
// Sessions by id: who is logged in. Balances in pounds.
static final Map<String, String> SESSIONS = Map.of("7c41ab90", "alice");
static final Map<String, Integer> BALANCES = new HashMap<>(Map.of("alice", 2000, "bob", 0, "mallory", 0));

static String sessionCookie(String sessionId) {  @@0
    return "session=" + sessionId + "; Secure; HttpOnly; SameSite=SAMESITE";  @@0
}

static int transfer(Map<String, String> cookies, Map<String, String> form) {  @@1
    String user = SESSIONS.get(cookies.getOrDefault("session", ""));  @@2
    if (user == null) return 401;  @@3
    String to = form.get("to");
    if (to == null || !BALANCES.containsKey(to)) return 400;
    int amount = Integer.parseInt(form.get("amount"));  @@4
    BALANCES.merge(user, -amount, Integer::sum);  @@4
    BALANCES.merge(to, amount, Integer::sum);  @@4
    return 200;  @@4
}`,
  cpp: `
using Fields = std::map<std::string, std::string>;

// Sessions by id: who is logged in. Balances in pounds.
Fields sessions = {{"7c41ab90", "alice"}};
std::map<std::string, int> balances = {{"alice", 2000}, {"bob", 0}, {"mallory", 0}};

std::string sessionCookie(const std::string& sessionId) {  @@0
    return "session=" + sessionId + "; Secure; HttpOnly; SameSite=SAMESITE";  @@0
}

int transfer(const Fields& cookies, const Fields& form) {  @@1
    auto cookie = cookies.find("session");
    auto session = cookie == cookies.end() ? sessions.end() : sessions.find(cookie->second);  @@2
    if (session == sessions.end()) return 401;  @@3
    auto to = form.find("to");
    if (to == form.end() || balances.count(to->second) == 0) return 400;
    int amount = std::stoi(form.at("amount"));  @@4
    balances[session->second] -= amount;  @@4
    balances[to->second] += amount;  @@4
    return 200;  @@4
}`,
  c: `
// The one session: its id and who is logged in. Balances in pounds.
static const char *session_id = "7c41ab90", *session_user = "alice";
static const char *names[3] = {"alice", "bob", "mallory"};
static int balances[3] = {2000, 0, 0};

static int account(const char *name) {
    for (int i = 0; i < 3; i++)
        if (name != NULL && strcmp(names[i], name) == 0) return i;
    return -1;
}

void session_cookie(const char *id, char *out, size_t size) {  @@0
    snprintf(out, size, "session=%s; Secure; HttpOnly; SameSite=SAMESITE", id);  @@0
}

// cookie and to are NULL when the request did not carry them.
int transfer(const char *cookie, const char *to, int amount) {  @@1
    int known = cookie != NULL && strcmp(cookie, session_id) == 0;  @@2
    if (!known) return 401;  @@3
    int from = account(session_user), dest = account(to);
    if (dest < 0) return 400;
    balances[from] -= amount;  @@4
    balances[dest] += amount;  @@4
    return 200;  @@4
}`,
};

const fixed: Sources = {
  python: `
import hmac

# Sessions by id: who is logged in, and the secret token put in that user's forms.
# A real bank makes the token with secrets.token_hex(16) when the user logs in.
SESSIONS = {"7c41ab90": {"user": "alice", "token": "b81f4e2a"}}
BALANCES = {"alice": 2000, "bob": 0, "mallory": 0}

def session_cookie(session_id):  @@0
    return "session=" + session_id + "; Secure; HttpOnly; SameSite=SAMESITE"  @@0

def transfer(cookies, form):  @@1
    session = SESSIONS.get(cookies.get("session"))  @@2
    if session is None:  @@3
        return 401  @@3
    # compare_digest takes the same time however much of the token is right.
    if not hmac.compare_digest(form.get("csrf_token", ""), session["token"]):  @@4
        return 403  @@4
    if form.get("to") not in BALANCES:
        return 400
    amount = int(form["amount"])  @@5
    BALANCES[session["user"]] -= amount  @@5
    BALANCES[form["to"]] += amount  @@5
    return 200  @@5`,
  java: `
// Sessions by id: who is logged in, and the secret token put in that user's forms.
// A real bank makes the token with SecureRandom when the user logs in.
record Session(String user, String token) {}
static final Map<String, Session> SESSIONS = Map.of("7c41ab90", new Session("alice", "b81f4e2a"));
static final Map<String, Integer> BALANCES = new HashMap<>(Map.of("alice", 2000, "bob", 0, "mallory", 0));

static String sessionCookie(String sessionId) {  @@0
    return "session=" + sessionId + "; Secure; HttpOnly; SameSite=SAMESITE";  @@0
}

static int transfer(Map<String, String> cookies, Map<String, String> form) {  @@1
    Session session = SESSIONS.get(cookies.getOrDefault("session", ""));  @@2
    if (session == null) return 401;  @@3
    // isEqual takes the same time however much of the token is right.
    byte[] sent = form.getOrDefault("csrf_token", "").getBytes(StandardCharsets.UTF_8);  @@4
    if (!MessageDigest.isEqual(sent, session.token().getBytes(StandardCharsets.UTF_8))) return 403;  @@4
    String to = form.get("to");
    if (to == null || !BALANCES.containsKey(to)) return 400;
    int amount = Integer.parseInt(form.get("amount"));  @@5
    BALANCES.merge(session.user(), -amount, Integer::sum);  @@5
    BALANCES.merge(to, amount, Integer::sum);  @@5
    return 200;  @@5
}`,
  cpp: `
using Fields = std::map<std::string, std::string>;

// Sessions by id: who is logged in, and the secret token put in that user's forms.
struct Session { std::string user, token; };
std::map<std::string, Session> sessions = {{"7c41ab90", {"alice", "b81f4e2a"}}};
std::map<std::string, int> balances = {{"alice", 2000}, {"bob", 0}, {"mallory", 0}};

// Looks at every character, so the time taken does not hint at how much was right.
bool sameText(const std::string& a, const std::string& b) {
    unsigned char diff = a.size() != b.size();
    for (size_t i = 0; i < a.size() && i < b.size(); i++) diff |= a[i] ^ b[i];
    return diff == 0;
}

std::string sessionCookie(const std::string& sessionId) {  @@0
    return "session=" + sessionId + "; Secure; HttpOnly; SameSite=SAMESITE";  @@0
}

int transfer(const Fields& cookies, const Fields& form) {  @@1
    auto cookie = cookies.find("session");
    auto session = cookie == cookies.end() ? sessions.end() : sessions.find(cookie->second);  @@2
    if (session == sessions.end()) return 401;  @@3
    auto token = form.find("csrf_token");  @@4
    if (token == form.end() || !sameText(token->second, session->second.token)) return 403;  @@4
    auto to = form.find("to");
    if (to == form.end() || balances.count(to->second) == 0) return 400;
    int amount = std::stoi(form.at("amount"));  @@5
    balances[session->second.user] -= amount;  @@5
    balances[to->second] += amount;  @@5
    return 200;  @@5
}`,
  c: `
// The one session: its id, who is logged in, and the secret token put in their forms.
static const char *session_id = "7c41ab90", *session_user = "alice", *session_token = "b81f4e2a";
static const char *names[3] = {"alice", "bob", "mallory"};
static int balances[3] = {2000, 0, 0};

static int account(const char *name) {
    for (int i = 0; i < 3; i++)
        if (name != NULL && strcmp(names[i], name) == 0) return i;
    return -1;
}

// Looks at every character, so the time taken does not hint at how much was right.
static int same_text(const char *a, const char *b) {
    size_t n = strlen(a), m = strlen(b);
    unsigned char diff = n != m;
    for (size_t i = 0; i < n && i < m; i++) diff |= (unsigned char)(a[i] ^ b[i]);
    return diff == 0;
}

void session_cookie(const char *id, char *out, size_t size) {  @@0
    snprintf(out, size, "session=%s; Secure; HttpOnly; SameSite=SAMESITE", id);  @@0
}

// cookie, to and token are NULL when the request did not carry them.
int transfer(const char *cookie, const char *to, int amount, const char *token) {  @@1
    int known = cookie != NULL && strcmp(cookie, session_id) == 0;  @@2
    if (!known) return 401;  @@3
    if (token == NULL || !same_text(token, session_token)) return 403;  @@4
    int from = account(session_user), dest = account(to);
    if (dest < 0) return 400;
    balances[from] -= amount;  @@5
    balances[dest] += amount;  @@5
    return 200;  @@5
}`,
};

/** The server code for the chosen defences: with or without the token check, and the cookie's SameSite word. */
export function csrfSources(token: boolean, sameSite: SameSite): Sources {
  const base = token ? fixed : vulnerable;
  const fill = (text: string) => text.replace('SameSite=SAMESITE', `SameSite=${WORD[sameSite]}`);
  return { python: fill(base.python), java: fill(base.java), cpp: fill(base.cpp), c: fill(base.c) };
}
