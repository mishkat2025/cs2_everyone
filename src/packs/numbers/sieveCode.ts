// The sieve of Eratosthenes in pseudocode and four languages. A line ending
// in "@@N" belongs to line N of the pseudocode (see src/dsa/code.ts).

import type { Sources } from '../../dsa/code';

export const sievePseudocode = [
  'sieve(n):',
  '  crossed[k] ← false for every k from 2 to n',
  '  for p from 2 while p × p ≤ n:',
  '    if crossed[p]: skip to the next p',
  '    p is prime: for m from p × p to n, step p:',
  '      crossed[m] ← true',
  '  return every k from 2 to n with crossed[k] = false',
];

export const sieveSources: Sources = {
  python: `
def sieve(n):  @@0
    crossed = [False] * (n + 1)  @@1
    p = 2
    while p * p <= n:  @@2
        if not crossed[p]:  @@3
            for m in range(p * p, n + 1, p):  @@4
                crossed[m] = True  @@5
        p += 1
    return [k for k in range(2, n + 1) if not crossed[k]]  @@6`,
  java: `
static List<Integer> sieve(int n) {  @@0
    boolean[] crossed = new boolean[n + 1];  @@1
    for (int p = 2; p * p <= n; p++) {  @@2
        if (crossed[p]) continue;  @@3
        for (int m = p * p; m <= n; m += p) {  @@4
            crossed[m] = true;  @@5
        }
    }
    List<Integer> primes = new ArrayList<>();  @@6
    for (int k = 2; k <= n; k++) {  @@6
        if (!crossed[k]) primes.add(k);  @@6
    }
    return primes;  @@6
}`,
  cpp: `
vector<int> sieve(int n) {  @@0
    vector<bool> crossed(n + 1, false);  @@1
    for (int p = 2; p * p <= n; p++) {  @@2
        if (crossed[p]) continue;  @@3
        for (int m = p * p; m <= n; m += p) {  @@4
            crossed[m] = true;  @@5
        }
    }
    vector<int> primes;  @@6
    for (int k = 2; k <= n; k++) {  @@6
        if (!crossed[k]) primes.push_back(k);  @@6
    }
    return primes;  @@6
}`,
  c: `
// Writes the primes up to n into primes[] and returns how many there are.
int sieve(int n, int primes[]) {  @@0
    bool crossed[n + 1];  @@1
    for (int k = 0; k <= n; k++) crossed[k] = false;  @@1
    for (int p = 2; p * p <= n; p++) {  @@2
        if (crossed[p]) continue;  @@3
        for (int m = p * p; m <= n; m += p) {  @@4
            crossed[m] = true;  @@5
        }
    }
    int count = 0;  @@6
    for (int k = 2; k <= n; k++) {  @@6
        if (!crossed[k]) primes[count++] = k;  @@6
    }
    return count;  @@6
}`,
};
