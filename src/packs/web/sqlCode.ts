// The login check of the SQL injection page as real code, twice: with the
// input glued into the query, and with placeholders. A line that ends in
// "@@N" belongs to line N of the pseudocode beside it.
//
// Python uses its built-in sqlite3 module, Java uses JDBC, and C and C++ use
// the SQLite library.

import type { Sources } from '../../dsa/code';

export const gluedPseudocode = [
  `query = "SELECT * FROM users WHERE username = '" + username + "' AND password = '" + password + "'"`,
  'rows = database.run(query)',
  '    the database keeps each row where the condition is true',
  'if rows is not empty: log in as the first row',
  'else: answer "Wrong username or password"',
];

export const preparedPseudocode = [
  'query = "SELECT * FROM users WHERE username = ? AND password = ?"',
  'statement = database.prepare(query)',
  'statement.bind(1, username) and statement.bind(2, password)',
  '    the database keeps each row where the condition is true',
  'if rows is not empty: log in as the first row',
  'else: answer "Wrong username or password"',
];

export const gluedSources: Sources = {
  python: `
# Returns the username of the first matching row, or None.
def login(db, username, password):
    query = ("SELECT * FROM users WHERE username = '" + username +  @@0
             "' AND password = '" + password + "'")  @@0
    statement = db.execute(query)  @@1
    rows = statement.fetchall()  @@2
    if rows:  @@3
        return rows[0][1]  @@3
    return None  @@4`,
  java: `
// Returns the username of the first matching row, or null.
static String login(Connection db, String username, String password) throws SQLException {
    String query = "SELECT * FROM users WHERE username = '" + username  @@0
                 + "' AND password = '" + password + "'";  @@0
    ResultSet rows = db.createStatement().executeQuery(query);  @@1
    boolean found = rows.next();  @@2
    if (found) return rows.getString("username");  @@3
    return null;  @@4
}`,
  cpp: `
// Returns the username of the first matching row, or "" when none matches.
std::string login(sqlite3* db, const std::string& username, const std::string& password) {
    std::string query = "SELECT * FROM users WHERE username = '" + username +  @@0
                        "' AND password = '" + password + "'";  @@0
    sqlite3_stmt* rows = nullptr;
    if (sqlite3_prepare_v2(db, query.c_str(), -1, &rows, nullptr) != SQLITE_OK) return "";  @@1
    std::string who;
    if (sqlite3_step(rows) == SQLITE_ROW)  @@2
        who = reinterpret_cast<const char*>(sqlite3_column_text(rows, 1));  @@3
    sqlite3_finalize(rows);
    return who;  @@4
}`,
  c: `
// Returns 1 and copies the username into who when a row matches, else 0.
int login(sqlite3 *db, const char *username, const char *password, char who[32]) {
    char query[256];
    snprintf(query, sizeof query,  @@0
             "SELECT * FROM users WHERE username = '%s' AND password = '%s'",  @@0
             username, password);  @@0
    sqlite3_stmt *rows = NULL;
    if (sqlite3_prepare_v2(db, query, -1, &rows, NULL) != SQLITE_OK) return 0;  @@1
    int found = sqlite3_step(rows) == SQLITE_ROW;  @@2
    if (found) snprintf(who, 32, "%s", (const char *)sqlite3_column_text(rows, 1));  @@3
    sqlite3_finalize(rows);
    return found;  @@4
}`,
};

export const preparedSources: Sources = {
  python: `
# Returns the username of the first matching row, or None.
def login(db, username, password):
    query = "SELECT * FROM users WHERE username = ? AND password = ?"  @@0
    statement = db.cursor()  @@1
    statement.execute(query, (username, password))  @@2
    rows = statement.fetchall()  @@3
    if rows:  @@4
        return rows[0][1]  @@4
    return None  @@5`,
  java: `
// Returns the username of the first matching row, or null.
static String login(Connection db, String username, String password) throws SQLException {
    String query = "SELECT * FROM users WHERE username = ? AND password = ?";  @@0
    PreparedStatement statement = db.prepareStatement(query);  @@1
    statement.setString(1, username);  @@2
    statement.setString(2, password);  @@2
    ResultSet rows = statement.executeQuery();  @@3
    boolean found = rows.next();  @@3
    if (found) return rows.getString("username");  @@4
    return null;  @@5
}`,
  cpp: `
// Returns the username of the first matching row, or "" when none matches.
std::string login(sqlite3* db, const std::string& username, const std::string& password) {
    const char* query = "SELECT * FROM users WHERE username = ? AND password = ?";  @@0
    sqlite3_stmt* statement = nullptr;
    if (sqlite3_prepare_v2(db, query, -1, &statement, nullptr) != SQLITE_OK) return "";  @@1
    sqlite3_bind_text(statement, 1, username.c_str(), -1, SQLITE_STATIC);  @@2
    sqlite3_bind_text(statement, 2, password.c_str(), -1, SQLITE_STATIC);  @@2
    std::string who;
    if (sqlite3_step(statement) == SQLITE_ROW)  @@3
        who = reinterpret_cast<const char*>(sqlite3_column_text(statement, 1));  @@4
    sqlite3_finalize(statement);
    return who;  @@5
}`,
  c: `
// Returns 1 and copies the username into who when a row matches, else 0.
int login(sqlite3 *db, const char *username, const char *password, char who[32]) {
    const char *query = "SELECT * FROM users WHERE username = ? AND password = ?";  @@0
    sqlite3_stmt *statement = NULL;
    if (sqlite3_prepare_v2(db, query, -1, &statement, NULL) != SQLITE_OK) return 0;  @@1
    sqlite3_bind_text(statement, 1, username, -1, SQLITE_STATIC);  @@2
    sqlite3_bind_text(statement, 2, password, -1, SQLITE_STATIC);  @@2
    int found = sqlite3_step(statement) == SQLITE_ROW;  @@3
    if (found) snprintf(who, 32, "%s", (const char *)sqlite3_column_text(statement, 1));  @@4
    sqlite3_finalize(statement);
    return found;  @@5
}`,
};
