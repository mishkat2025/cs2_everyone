// Activity selection as small programs in Python, Java, C++ and C. A line
// ending in "@@N" belongs to line N of activityPseudocode in activity.ts.
// Each returns the positions of the chosen activities, earliest first.

import type { Sources } from '../../dsa/code';

export const activitySources: Sources = {
  python: `
def select_activities(start, finish):
    # Positions sorted by finish time; equal finishes by start time.
    order = sorted(range(len(start)), key=lambda i: (finish[i], start[i]))  @@0
    chosen = []
    last = 0  @@1
    for i in order:  @@2
        if start[i] >= last:  @@3
            chosen.append(i)  @@4
            last = finish[i]  @@4
        else:
            continue  # overlaps the last one chosen  @@5
    return chosen  @@6`,
  java: `
static List<Integer> selectActivities(int[] start, int[] finish) {
    Integer[] order = new Integer[start.length];
    for (int i = 0; i < order.length; i++) order[i] = i;
    // Sort by finish time; equal finishes by start time.
    Arrays.sort(order, (a, b) -> finish[a] != finish[b]  @@0
        ? finish[a] - finish[b] : start[a] - start[b]);  @@0
    List<Integer> chosen = new ArrayList<>();
    int last = 0;  @@1
    for (int i : order) {  @@2
        if (start[i] >= last) {  @@3
            chosen.add(i);  @@4
            last = finish[i];  @@4
        } else {
            continue;  // overlaps the last one chosen  @@5
        }
    }
    return chosen;  @@6
}`,
  cpp: `
vector<int> selectActivities(const vector<int>& start, const vector<int>& finish) {
    vector<int> order(start.size());
    for (size_t i = 0; i < order.size(); i++) order[i] = i;
    // Sort by finish time; equal finishes by start time.
    stable_sort(order.begin(), order.end(), [&](int a, int b) {  @@0
        return finish[a] != finish[b] ? finish[a] < finish[b] : start[a] < start[b];  @@0
    });
    vector<int> chosen;
    int last = 0;  @@1
    for (int i : order) {  @@2
        if (start[i] >= last) {  @@3
            chosen.push_back(i);  @@4
            last = finish[i];  @@4
        } else {
            continue;  // overlaps the last one chosen  @@5
        }
    }
    return chosen;  @@6
}`,
  c: `
// Writes the positions of the chosen activities into chosen[] and returns how many.
int select_activities(const int start[], const int finish[], int n, int chosen[]) {
    int order[64];
    for (int i = 0; i < n; i++) {  @@0
        // Insertion sort by finish time; equal finishes by start time.
        int j = i;  @@0
        while (j > 0 && (finish[order[j - 1]] > finish[i] ||  @@0
               (finish[order[j - 1]] == finish[i] && start[order[j - 1]] > start[i]))) {  @@0
            order[j] = order[j - 1];  @@0
            j--;  @@0
        }
        order[j] = i;  @@0
    }
    int count = 0;
    int last = 0;  @@1
    for (int k = 0; k < n; k++) {  @@2
        int i = order[k];  @@2
        if (start[i] >= last) {  @@3
            chosen[count++] = i;  @@4
            last = finish[i];  @@4
        } else {
            continue;  // overlaps the last one chosen  @@5
        }
    }
    return count;  @@6
}`,
};
