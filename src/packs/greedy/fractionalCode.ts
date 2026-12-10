// The fractional knapsack as small programs in Python, Java, C++ and C. A
// line ending in "@@N" belongs to line N of fractionalPseudocode in
// fractional.ts. Each returns the total value and fills taken[] with how
// much of each item's weight went in the bag.

import type { Sources } from '../../dsa/code';

export const fractionalSources: Sources = {
  python: `
def fractional_knapsack(weights, values, capacity):
    n = len(weights)
    ratio = [values[i] / weights[i] for i in range(n)]  @@0
    order = sorted(range(n), key=lambda i: -ratio[i])  @@1
    taken = [0] * n
    room, total = capacity, 0.0  @@2
    for i in order:  @@3
        if room == 0:  @@4
            break  @@4
        if weights[i] <= room:  @@5
            taken[i] = weights[i]  @@5
            room -= weights[i]  @@5
            total += values[i]  @@5
        else:
            taken[i] = room  @@6
            total += values[i] * room / weights[i]  @@6
            room = 0  @@6
    return total, taken  @@7`,
  java: `
static double fractionalKnapsack(int[] weights, int[] values, int capacity, int[] taken) {
    int n = weights.length;
    double[] ratio = new double[n];
    Integer[] order = new Integer[n];
    for (int i = 0; i < n; i++) {  @@0
        ratio[i] = (double) values[i] / weights[i];  @@0
        order[i] = i;
    }
    Arrays.sort(order, (a, b) -> Double.compare(ratio[b], ratio[a]));  @@1
    int room = capacity;  @@2
    double total = 0;  @@2
    for (int i : order) {  @@3
        if (room == 0) break;  @@4
        if (weights[i] <= room) {  @@5
            taken[i] = weights[i];  @@5
            room -= weights[i];  @@5
            total += values[i];  @@5
        } else {
            taken[i] = room;  @@6
            total += (double) values[i] * room / weights[i];  @@6
            room = 0;  @@6
        }
    }
    return total;  @@7
}`,
  cpp: `
double fractionalKnapsack(const vector<int>& weights, const vector<int>& values, int capacity, vector<int>& taken) {
    int n = weights.size();
    vector<double> ratio(n);
    vector<int> order(n);
    for (int i = 0; i < n; i++) {  @@0
        ratio[i] = (double)values[i] / weights[i];  @@0
        order[i] = i;
    }
    stable_sort(order.begin(), order.end(), [&](int a, int b) { return ratio[a] > ratio[b]; });  @@1
    taken.assign(n, 0);
    int room = capacity;  @@2
    double total = 0;  @@2
    for (int i : order) {  @@3
        if (room == 0) break;  @@4
        if (weights[i] <= room) {  @@5
            taken[i] = weights[i];  @@5
            room -= weights[i];  @@5
            total += values[i];  @@5
        } else {
            taken[i] = room;  @@6
            total += (double)values[i] * room / weights[i];  @@6
            room = 0;  @@6
        }
    }
    return total;  @@7
}`,
  c: `
double fractional_knapsack(const int weights[], const int values[], int n, int capacity, int taken[]) {
    double ratio[64];
    int order[64];
    for (int i = 0; i < n; i++) {  @@0
        ratio[i] = (double)values[i] / weights[i];  @@0
        taken[i] = 0;
    }
    for (int i = 0; i < n; i++) {  @@1
        // Insertion sort, best value per weight first.
        int j = i;  @@1
        while (j > 0 && ratio[order[j - 1]] < ratio[i]) { order[j] = order[j - 1]; j--; }  @@1
        order[j] = i;  @@1
    }
    int room = capacity;  @@2
    double total = 0;  @@2
    for (int k = 0; k < n; k++) {  @@3
        int i = order[k];  @@3
        if (room == 0) break;  @@4
        if (weights[i] <= room) {  @@5
            taken[i] = weights[i];  @@5
            room -= weights[i];  @@5
            total += values[i];  @@5
        } else {
            taken[i] = room;  @@6
            total += (double)values[i] * room / weights[i];  @@6
            room = 0;  @@6
        }
    }
    return total;  @@7
}`,
};
