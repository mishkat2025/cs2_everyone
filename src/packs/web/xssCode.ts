// The page-building code of the cross-site scripting page: pasting the comment
// in as it is, the same with a Content Security Policy header, and escaping it
// first. A line that ends in "@@N" belongs to line N of the pseudocode beside it.

import type { Sources } from '../../dsa/code';

export const rawPseudocode = [
  'store the comment exactly as typed',
  'html = "<article><b>" + author + "</b><p>" + comment + "</p></article>"',
  'the browser reads html and builds the tree of elements',
  'the browser runs every script it finds in the tree',
];

export const escapedPseudocode = [
  'store the comment exactly as typed',
  'safe = comment with & < > " \' replaced by &amp; &lt; &gt; &quot; &#39;',
  'html = "<article><b>" + author + "</b><p>" + safe + "</p></article>"',
  'the browser reads html and builds the tree of elements',
  'the comment is one text node: there is nothing to run',
];

export const policyPseudocode = [
  'store the comment exactly as typed',
  'html = "<article><b>" + author + "</b><p>" + comment + "</p></article>"',
  "send html with the header Content-Security-Policy: script-src 'self'",
  'the browser reads html and builds the tree of elements',
  'the browser refuses every script that is not a file from the site itself',
];

export const rawSources: Sources = {
  python: `
def render_comment(author, comment):
    return "<article><b>" + author + "</b><p>" + comment + "</p></article>"  @@1`,
  java: `
static String renderComment(String author, String comment) {
    return "<article><b>" + author + "</b><p>" + comment + "</p></article>";  @@1
}`,
  cpp: `
std::string renderComment(const std::string& author, const std::string& comment) {
    return "<article><b>" + author + "</b><p>" + comment + "</p></article>";  @@1
}`,
  c: `
// Writes the page into html, which holds size bytes.
void render_comment(const char *author, const char *comment, char *html, size_t size) {
    snprintf(html, size, "<article><b>%s</b><p>%s</p></article>", author, comment);  @@1
}`,
};

/** The vulnerable page again, now sent with a Content Security Policy header beside it. */
export const policySources: Sources = {
  python: `
def render_comment(author, comment):
    return "<article><b>" + author + "</b><p>" + comment + "</p></article>"  @@1

# Sent with every page: run script only from files on this site.
def page_headers():
    return {"Content-Security-Policy": "script-src 'self'"}  @@2`,
  java: `
static String renderComment(String author, String comment) {
    return "<article><b>" + author + "</b><p>" + comment + "</p></article>";  @@1
}

// Sent with every page: run script only from files on this site.
static Map<String, String> pageHeaders() {
    return Map.of("Content-Security-Policy", "script-src 'self'");  @@2
}`,
  cpp: `
std::string renderComment(const std::string& author, const std::string& comment) {
    return "<article><b>" + author + "</b><p>" + comment + "</p></article>";  @@1
}

// Sent with every page: run script only from files on this site.
std::map<std::string, std::string> pageHeaders() {
    return {{"Content-Security-Policy", "script-src 'self'"}};  @@2
}`,
  c: `
// Writes the page into html, which holds size bytes.
void render_comment(const char *author, const char *comment, char *html, size_t size) {
    snprintf(html, size, "<article><b>%s</b><p>%s</p></article>", author, comment);  @@1
}

// Sent with every page: run script only from files on this site.
const char *page_header(void) {
    return "Content-Security-Policy: script-src 'self'";  @@2
}`,
};

export const escapedSources: Sources = {
  python: `
ESCAPES = {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}

def escape_html(text):
    return "".join(ESCAPES.get(ch, ch) for ch in text)  @@1

def render_comment(author, comment):
    safe = escape_html(comment)  @@1
    return "<article><b>" + escape_html(author) + "</b><p>" + safe + "</p></article>"  @@2`,
  java: `
static String escapeHtml(String text) {
    StringBuilder out = new StringBuilder();
    for (char ch : text.toCharArray()) {  @@1
        switch (ch) {  @@1
            case '&': out.append("&amp;"); break;
            case '<': out.append("&lt;"); break;
            case '>': out.append("&gt;"); break;
            case '"': out.append("&quot;"); break;
            case '\\'': out.append("&#39;"); break;
            default: out.append(ch);
        }
    }
    return out.toString();
}

static String renderComment(String author, String comment) {
    String safe = escapeHtml(comment);  @@1
    return "<article><b>" + escapeHtml(author) + "</b><p>" + safe + "</p></article>";  @@2
}`,
  cpp: `
std::string escapeHtml(const std::string& text) {
    std::string out;
    for (char ch : text) {  @@1
        switch (ch) {  @@1
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            case '"': out += "&quot;"; break;
            case '\\'': out += "&#39;"; break;
            default: out += ch;
        }
    }
    return out;
}

std::string renderComment(const std::string& author, const std::string& comment) {
    std::string safe = escapeHtml(comment);  @@1
    return "<article><b>" + escapeHtml(author) + "</b><p>" + safe + "</p></article>";  @@2
}`,
  c: `
// Writes the escaped text into out and never more than size bytes.
void escape_html(const char *text, char *out, size_t size) {
    size_t used = 0;
    out[0] = '\\0';
    // The longest replacement is 6 characters, plus the zero that ends the string.
    for (; *text && used + 7 <= size; text++) {  @@1
        char same[2] = {*text, '\\0'};
        const char *safe = same;
        switch (*text) {  @@1
            case '&': safe = "&amp;"; break;
            case '<': safe = "&lt;"; break;
            case '>': safe = "&gt;"; break;
            case '"': safe = "&quot;"; break;
            case '\\'': safe = "&#39;"; break;
        }
        used += (size_t)snprintf(out + used, size - used, "%s", safe);
    }
}

// Writes the page into html, which holds size bytes.
void render_comment(const char *author, const char *comment, char *html, size_t size) {
    char name[256], safe[1024];
    escape_html(author, name, sizeof name);
    escape_html(comment, safe, sizeof safe);  @@1
    snprintf(html, size, "<article><b>%s</b><p>%s</p></article>", name, safe);  @@2
}`,
};
