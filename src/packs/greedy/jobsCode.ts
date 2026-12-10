// Job scheduling with deadlines as small programs in Python, Java, C++ and
// C. A line ending in "@@N" belongs to line N of jobsPseudocode in jobs.ts.
// Each fills slots[t] with the job done in slot t (or -1) and returns the
// total profit. Slot 0 is not used, so slot t means time t - 1 to t.

import type { Sources } from '../../dsa/code';

export const jobsSources: Sources = {
  python: `
def schedule(deadlines, profits):
    order = sorted(range(len(profits)), key=lambda i: -profits[i])  @@0
    slots = [-1] * (max(deadlines) + 1)  @@1
    for i in order:  @@2
        for t in range(deadlines[i], 0, -1):  @@3
            if slots[t] == -1:  @@4
                slots[t] = i  @@5
                break  @@5
        # if no slot was free, job i is skipped  @@6
    total = sum(profits[j] for j in slots if j != -1)  @@7
    return slots, total  @@7`,
  java: `
static int schedule(int[] deadlines, int[] profits, int[] slots) {
    Integer[] order = new Integer[profits.length];
    for (int i = 0; i < order.length; i++) order[i] = i;
    Arrays.sort(order, (a, b) -> profits[b] - profits[a]);  @@0
    Arrays.fill(slots, -1);  @@1
    for (int i : order) {  @@2
        for (int t = deadlines[i]; t >= 1; t--) {  @@3
            if (slots[t] == -1) {  @@4
                slots[t] = i;  @@5
                break;  @@5
            }
        }
        // if no slot was free, job i is skipped  @@6
    }
    int total = 0;  @@7
    for (int t = 1; t < slots.length; t++) if (slots[t] != -1) total += profits[slots[t]];  @@7
    return total;  @@7
}`,
  cpp: `
int schedule(const vector<int>& deadlines, const vector<int>& profits, vector<int>& slots) {
    vector<int> order(profits.size());
    for (size_t i = 0; i < order.size(); i++) order[i] = i;
    stable_sort(order.begin(), order.end(), [&](int a, int b) { return profits[a] > profits[b]; });  @@0
    slots.assign(*max_element(deadlines.begin(), deadlines.end()) + 1, -1);  @@1
    for (int i : order) {  @@2
        for (int t = deadlines[i]; t >= 1; t--) {  @@3
            if (slots[t] == -1) {  @@4
                slots[t] = i;  @@5
                break;  @@5
            }
        }
        // if no slot was free, job i is skipped  @@6
    }
    int total = 0;  @@7
    for (size_t t = 1; t < slots.size(); t++) if (slots[t] != -1) total += profits[slots[t]];  @@7
    return total;  @@7
}`,
  c: `
// slots[] needs room for 1 + the latest deadline entries.
int schedule(const int deadlines[], const int profits[], int n, int slots[], int latest) {
    int order[64];
    for (int i = 0; i < n; i++) {  @@0
        // Insertion sort, highest profit first.
        int j = i;  @@0
        while (j > 0 && profits[order[j - 1]] < profits[i]) { order[j] = order[j - 1]; j--; }  @@0
        order[j] = i;  @@0
    }
    for (int t = 0; t <= latest; t++) slots[t] = -1;  @@1
    for (int k = 0; k < n; k++) {  @@2
        int i = order[k];  @@2
        for (int t = deadlines[i]; t >= 1; t--) {  @@3
            if (slots[t] == -1) {  @@4
                slots[t] = i;  @@5
                break;  @@5
            }
        }
        // if no slot was free, job i is skipped  @@6
    }
    int total = 0;  @@7
    for (int t = 1; t <= latest; t++) if (slots[t] != -1) total += profits[slots[t]];  @@7
    return total;  @@7
}`,
};
