# R8 — Correctness oracles and test patterns

**Principle:** displayed values must be computationally correct. Hash and standard cipher outputs shown as
"real" come from WebCrypto or an audited library. Educational step-by-step implementations must reproduce them
exactly. **Verify every vector below against its primary source (FIPS-197, FIPS-180-4, RFC 4231) before it
enters the test suite; do not trust this document over the standard.**

| Topic | Check |
|---|---|
| Sorting | Output is a permutation of the input and non-decreasing; agrees with the platform sort; stable algorithms preserve the order of equal keys (test with tagged duplicates); counters equal the number of `compare` / `swap` events in the trace |
| Searching | Agrees with a reference on sorted inputs; returns "not found" correctly; handles empty and single-element arrays and duplicates |
| Graph traversal and paths | Dijkstra agrees with Bellman-Ford on non-negative graphs; BFS levels equal unweighted shortest distances; Prim and Kruskal produce the same total weight; correct behavior on disconnected graphs; negative-weight handling |
| BST, AVL, heap | After every operation: BST ordering holds; AVL balance factors are within ±1; heap property holds; in-order traversal of a BST is sorted |
| Caesar | Decrypt(encrypt(x)) = x for every shift 0 to 25; shift 13 is self-inverse; non-letters are preserved |
| RSA (toy) | Textbook example: p = 61, q = 53, n = 3233, e = 17, d = 2753; message 65 encrypts to 2790 and decrypts back to 65. Banner: toy parameters, not secure |
| Diffie-Hellman (toy) | p = 23, g = 5, a = 6, b = 15 gives A = 8, B = 19, shared secret 2 on both sides |
| SHA-256 | `""` → `e3b0c442 98fc1c14 9afbf4c8 996fb924 27ae41e4 649b934c a495991b 7852b855`; `"abc"` → `ba7816bf 8f01cfea 414140de 5dae2223 b00361a3 96177a9c b410ff61 f20015ad` |
| AES-128 | FIPS-197 Appendix B: key `2b7e151628aed2a6abf7158809cf4f3c`, plaintext `3243f6a8885a308d313198a2e0370734` → ciphertext `3925841d02dc09fbdc118597196a0b32`; also check intermediate states after each round against the standard's tables |
| DES | Classic worked example: key `133457799BBCDFF1`, plaintext `0123456789ABCDEF` → `85E813540F0AB405` |
| HMAC-SHA-256 | RFC 4231 test case 2: key `"Jefe"`, data `"what do ya want for nothing?"` → `5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843` |

## Engine contract tests (run for every topic)

1. `reset()` returns exactly the initial state.
2. `next()` applied k times then `prev()` k times returns the identical state.
3. `seek(n)` equals the state reached by n successive `next()` calls.
4. Changing speed never changes the trace.
5. Rapid repeated `next`, `prev`, `play`, `pause` never skips or duplicates a step.
6. Counters at the final step equal the trace's `result.stats`.
7. `dispose()` leaves no timers, frames or listeners (verify with fake timers).

## Other test layers

Characterization tests for existing simulations (golden final states for fixed inputs); a registry-driven
browser smoke test per topic (page loads, controls respond, no console errors); automated accessibility scan;
bundle-size and Lighthouse checks against R6; screenshot comparison of unchanged areas. Add a testing library
only with a written justification.
