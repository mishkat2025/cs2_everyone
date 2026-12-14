# R7 — Security and safety rules for demonstrations

- All payloads, accounts, tokens, records and packets are **fictional and inert**.
- **No real network requests** from demos. No real database. The SQL injection demo shows a string being built
  and parsed in a simulation, not an executed query.
- The XSS demo displays the payload as **escaped text** inside the simulation; user input is never inserted as
  HTML anywhere. No `eval`, no `new Function`, no `innerHTML` with user-controlled data.
- No downloadable lists of attack payloads or exploit steps beyond what a textbook explanation needs.
- Every attack demo gives the **defense** equal prominence (parameterized queries, output encoding, CSRF tokens,
  rate limiting, salted slow hashing, bounds checking).
- Do not store user input. Nothing leaves the browser.
