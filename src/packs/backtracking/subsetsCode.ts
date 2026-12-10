// Subsets and orderings in Python, Java, C++ and C. A line ending in "@@N"
// belongs to line N of choicePseudocode in subsets.ts. "Record" means print.
// The C versions keep each item as one character, to stay short.

import type { Sources } from '../../dsa/code';
import type { ChoiceMode } from './subsets';

export const choiceSources: Record<ChoiceMode, Sources> = {
  subsets: {
    python: `
def subsets(items, i, chosen):  @@0
    if i == len(items):  @@1
        print("{" + " ".join(chosen) + "}")  @@1
        return  @@1
    chosen.append(items[i])  @@2
    subsets(items, i + 1, chosen)  @@3
    chosen.pop()  @@4
    subsets(items, i + 1, chosen)  @@5

# subsets(["a", "b", "c"], 0, []) prints all 8 subsets.`,
    java: `
static void subsets(String[] items, int i, List<String> chosen) {  @@0
    if (i == items.length) {  @@1
        System.out.println("{" + String.join(" ", chosen) + "}");  @@1
        return;  @@1
    }
    chosen.add(items[i]);  @@2
    subsets(items, i + 1, chosen);  @@3
    chosen.remove(chosen.size() - 1);  @@4
    subsets(items, i + 1, chosen);  @@5
}

// subsets(new String[] {"a", "b", "c"}, 0, new ArrayList<>());`,
    cpp: `
void subsets(const vector<string>& items, size_t i, vector<string>& chosen) {  @@0
    if (i == items.size()) {  @@1
        cout << "{";  @@1
        for (size_t j = 0; j < chosen.size(); j++) cout << (j ? " " : "") << chosen[j];  @@1
        cout << "}\\n";  @@1
        return;  @@1
    }
    chosen.push_back(items[i]);  @@2
    subsets(items, i + 1, chosen);  @@3
    chosen.pop_back();  @@4
    subsets(items, i + 1, chosen);  @@5
}`,
    c: `
// items holds n one-letter items; chosen has room for n, and k are in use.
void subsets(const char items[], int n, int i, char chosen[], int k) {  @@0
    if (i == n) {  @@1
        printf("{");  @@1
        for (int j = 0; j < k; j++) printf(j ? " %c" : "%c", chosen[j]);  @@1
        printf("}\\n");  @@1
        return;  @@1
    }
    chosen[k] = items[i];  @@2
    subsets(items, n, i + 1, chosen, k + 1);  @@3
    // Removing the item is just forgetting it: k goes back down.  @@4
    subsets(items, n, i + 1, chosen, k);  @@5
}`,
  },

  orderings: {
    python: `
def permute(items, chosen, used):  @@0
    if len(chosen) == len(items):  @@1
        print(" ".join(chosen))  @@1
        return  @@1
    for i in range(len(items)):  @@2
        if used[i]:  @@3
            continue  @@3
        chosen.append(items[i])  @@4
        used[i] = True  @@4
        permute(items, chosen, used)  @@5
        chosen.pop()  @@6
        used[i] = False  @@6

# permute(["a", "b", "c"], [], [False] * 3) prints all 6 orderings.`,
    java: `
static void permute(String[] items, List<String> chosen, boolean[] used) {  @@0
    if (chosen.size() == items.length) {  @@1
        System.out.println(String.join(" ", chosen));  @@1
        return;  @@1
    }
    for (int i = 0; i < items.length; i++) {  @@2
        if (used[i]) continue;  @@3
        chosen.add(items[i]);  @@4
        used[i] = true;  @@4
        permute(items, chosen, used);  @@5
        chosen.remove(chosen.size() - 1);  @@6
        used[i] = false;  @@6
    }
}`,
    cpp: `
void permute(const vector<string>& items, vector<string>& chosen, vector<bool>& used) {  @@0
    if (chosen.size() == items.size()) {  @@1
        for (size_t j = 0; j < chosen.size(); j++) cout << (j ? " " : "") << chosen[j];  @@1
        cout << "\\n";  @@1
        return;  @@1
    }
    for (size_t i = 0; i < items.size(); i++) {  @@2
        if (used[i]) continue;  @@3
        chosen.push_back(items[i]);  @@4
        used[i] = true;  @@4
        permute(items, chosen, used);  @@5
        chosen.pop_back();  @@6
        used[i] = false;  @@6
    }
}`,
    c: `
// items holds n one-letter items; chosen has room for n, and k are in use.
void permute(const char items[], int n, char chosen[], int k, bool used[]) {  @@0
    if (k == n) {  @@1
        for (int j = 0; j < k; j++) printf(j ? " %c" : "%c", chosen[j]);  @@1
        printf("\\n");  @@1
        return;  @@1
    }
    for (int i = 0; i < n; i++) {  @@2
        if (used[i]) continue;  @@3
        chosen[k] = items[i];  @@4
        used[i] = true;  @@4
        permute(items, n, chosen, k + 1, used);  @@5
        used[i] = false;  @@6
    }
}`,
  },
};
