# R2 — Renderer families and topic mapping (hypothesis; S0 confirms)

The catalog is large but repetitive. Building each family once is the real leverage.

| # | Family | Renderer | Example topics |
|---|---|---|---|
| 1 | Array bars and linear scan | SVG or DOM (canvas above ~200 items) | Sorting algorithms, linear, binary, jump, interpolation, exponential and ternary search, two pointers, sliding window, prefix sums, counting, radix and bucket sort |
| 2 | Grid and table | DOM or SVG | DP tables (LCS, edit distance, knapsack, coin change), pathfinding grids, mazes, flood fill, N-Queens, Sudoku |
| 3 | Graph | SVG | BFS, DFS, Dijkstra, A*, Bellman-Ford, Floyd-Warshall, Prim, Kruskal, topological sort, strongly connected components |
| 4 | Tree | SVG | BST, AVL, red-black, B-tree, heaps, tries, segment tree, Fenwick tree, traversals |
| 5 | Pointer structures | SVG | Linked, doubly and circular lists, deque, stacks, queues, circular queue, LRU cache, skip list |
| 6 | Hash structures | SVG or DOM | Chained and open-addressing hash tables, Bloom filter |
| 7 | Call stack and recursion tree | SVG | Recursion, Tower of Hanoi, subsets and permutations, memoized Fibonacci |
| 8 | String processing | DOM | Naive search, KMP, Rabin-Karp, Boyer-Moore, run-length, Huffman |
| 9 | Text-transform ciphers | DOM | Caesar, Atbash and ROT13, Vigenère, Playfair, rail fence, columnar, autokey, Hill |
| 10 | Bit, block and state | DOM or SVG | XOR, one-time pad, LFSR, RC4, DES, AES, ChaCha20, cipher modes, SHA-256, HMAC, Merkle tree, parity, Hamming, CRC |
| 11 | Number theory | DOM | Modular exponentiation, Miller-Rabin, CRT, Euclid, sieve, RSA, Diffie-Hellman, ElGamal, elliptic curves, secret sharing |
| 12 | Protocol sequence | SVG | TLS handshake, TCP handshake, JWT and one-time codes, certificate chains, man-in-the-middle, ARP spoofing, DNS cache poisoning |
| 13 | Attack and defense panel | DOM | SQL injection, XSS, CSRF, buffer overflow, timing attack, rainbow tables, brute force, replay attack |
| 14 | Packet and network flow | SVG | Firewall rules, port scanning, TCP/IP flows |
| 15 | Memory layout | SVG | Buffer overflow, stack frames |
| 16 | Computational geometry | SVG or canvas | Convex hull, closest pair of points |

The S0 audit's confirmed mapping and counts are in `docs/PROJECT_AUDIT.md` and `docs/TOPIC_INVENTORY.json`.
