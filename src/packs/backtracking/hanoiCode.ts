// The Tower of Hanoi in Python, Java, C++ and C. A line ending in "@@N"
// belongs to line N of hanoiPseudocode in hanoi.ts.

import type { Sources } from '../../dsa/code';

export const hanoiSources: Sources = {
  python: `
def hanoi(n, source, target, spare):  @@0
    if n == 1:  @@1
        print("move disc 1 from", source, "to", target)  @@2
        return  @@3
    hanoi(n - 1, source, spare, target)  @@4
    print("move disc", n, "from", source, "to", target)  @@5
    hanoi(n - 1, spare, target, source)  @@6

# hanoi(4, "A", "C", "B") prints the 15 moves.`,
  java: `
static void hanoi(int n, char source, char target, char spare) {  @@0
    if (n == 1) {  @@1
        System.out.println("move disc 1 from " + source + " to " + target);  @@2
        return;  @@3
    }
    hanoi(n - 1, source, spare, target);  @@4
    System.out.println("move disc " + n + " from " + source + " to " + target);  @@5
    hanoi(n - 1, spare, target, source);  @@6
}

// hanoi(4, 'A', 'C', 'B') prints the 15 moves.`,
  cpp: `
void hanoi(int n, char source, char target, char spare) {  @@0
    if (n == 1) {  @@1
        cout << "move disc 1 from " << source << " to " << target << "\\n";  @@2
        return;  @@3
    }
    hanoi(n - 1, source, spare, target);  @@4
    cout << "move disc " << n << " from " << source << " to " << target << "\\n";  @@5
    hanoi(n - 1, spare, target, source);  @@6
}

// hanoi(4, 'A', 'C', 'B') prints the 15 moves.`,
  c: `
void hanoi(int n, char source, char target, char spare) {  @@0
    if (n == 1) {  @@1
        printf("move disc 1 from %c to %c\\n", source, target);  @@2
        return;  @@3
    }
    hanoi(n - 1, source, spare, target);  @@4
    printf("move disc %d from %c to %c\\n", n, source, target);  @@5
    hanoi(n - 1, spare, target, source);  @@6
}

// hanoi(4, 'A', 'C', 'B') prints the 15 moves.`,
};
