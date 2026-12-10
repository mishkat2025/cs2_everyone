// The longest increasing subsequence as small programs in Python, Java, C++
// and C. A line ending in "@@N" belongs to line N of lisPseudocode in lis.ts.

import type { Sources } from '../../dsa/code';

export const lisSources: Sources = {
  python: `
def lis(a):
    n = len(a)
    length = [1] * n  @@0
    prev = [-1] * n  @@0
    for i in range(1, n):  @@1
        for j in range(i):  @@2
            if a[j] < a[i] and length[j] + 1 > length[i]:  @@3
                length[i] = length[j] + 1  @@4
                prev[i] = j  @@4
    end = length.index(max(length))  @@5
    answer = []
    while end != -1:  @@6
        answer.insert(0, a[end])  @@6
        end = prev[end]  @@6
    return answer  @@7`,
  java: `
static List<Integer> lis(int[] a) {
    int n = a.length;
    int[] len = new int[n], prev = new int[n];
    for (int i = 0; i < n; i++) { len[i] = 1; prev[i] = -1; }  @@0
    for (int i = 1; i < n; i++) {  @@1
        for (int j = 0; j < i; j++) {  @@2
            if (a[j] < a[i] && len[j] + 1 > len[i]) {  @@3
                len[i] = len[j] + 1;  @@4
                prev[i] = j;  @@4
            }
        }
    }
    int end = 0;  @@5
    for (int i = 1; i < n; i++) if (len[i] > len[end]) end = i;  @@5
    List<Integer> answer = new ArrayList<>();
    while (end != -1) {  @@6
        answer.add(0, a[end]);  @@6
        end = prev[end];  @@6
    }
    return answer;  @@7
}`,
  cpp: `
vector<int> lis(const vector<int>& a) {
    int n = a.size();
    vector<int> len(n, 1), prev(n, -1);  @@0
    for (int i = 1; i < n; i++) {  @@1
        for (int j = 0; j < i; j++) {  @@2
            if (a[j] < a[i] && len[j] + 1 > len[i]) {  @@3
                len[i] = len[j] + 1;  @@4
                prev[i] = j;  @@4
            }
        }
    }
    int end = 0;  @@5
    for (int i = 1; i < n; i++) if (len[i] > len[end]) end = i;  @@5
    vector<int> answer;
    while (end != -1) {  @@6
        answer.insert(answer.begin(), a[end]);  @@6
        end = prev[end];  @@6
    }
    return answer;  @@7
}`,
  c: `
#define MAX_N 100

/* Writes the subsequence into out and returns its length. n must be at least 1. */
int lis(const int a[], int n, int out[]) {
    int len[MAX_N], prev[MAX_N];
    for (int i = 0; i < n; i++) { len[i] = 1; prev[i] = -1; }  @@0
    for (int i = 1; i < n; i++) {  @@1
        for (int j = 0; j < i; j++) {  @@2
            if (a[j] < a[i] && len[j] + 1 > len[i]) {  @@3
                len[i] = len[j] + 1;  @@4
                prev[i] = j;  @@4
            }
        }
    }
    int end = 0;  @@5
    for (int i = 1; i < n; i++) if (len[i] > len[end]) end = i;  @@5
    int count = len[end], k = count;
    while (end != -1) {  @@6
        out[--k] = a[end];  @@6
        end = prev[end];  @@6
    }
    return count;  @@7
}`,
};
