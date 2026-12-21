// The two ways to walk a graph. Breadth-first search keeps the nodes it still
// has to visit in a queue; depth-first search keeps them in a stack. That one
// difference is what changes the order.

import type { Sources } from '../dsa/code';

/** A graph as a list of neighbours for every node. Neighbours are in alphabetical order. */
export type Graph = Record<string, string[]>;

export interface GraphStep {
  /** Which line of the pseudocode this step belongs to. */
  line: number;
  note: string;
  /** The node being worked on. */
  current?: string;
  /** Nodes that are finished, in the order they were visited. */
  order: string[];
  /** The queue (front first) or the stack (bottom first). */
  frontier: string[];
  /** The edge being looked along in this step. */
  edge?: [string, string];
  /** The edges the walk actually used to reach each node. */
  tree: [string, string][];
}

export interface Traversal {
  id: string;
  name: string;
  summary: string;
  stats: { label: string; value: string }[];
  /** What holds the nodes still to visit. Decides how the page draws it. */
  frontier: 'queue' | 'stack';
  howItWorks: string[];
  pseudocode: string[];
  sources: Sources;
  run(graph: Graph, start: string): GraphStep[];
}

export const MAX_NODES = 10;
export const MAX_EDGES = 20;

/** Reads "A-B, A-C, B-D" into a graph, or explains what is wrong with it. */
export function parseGraph(text: string): { graph?: Graph; edges?: [string, string][]; error?: string } {
  const parts = text
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return { error: 'Enter some edges, for example "A-B, B-C".' };
  if (parts.length > MAX_EDGES) return { error: `Use at most ${MAX_EDGES} edges.` };

  const neighbours = new Map<string, Set<string>>();
  const edges: [string, string][] = [];
  for (const part of parts) {
    const match = part.match(/^([a-z])\s*-\s*([a-z])$/i);
    if (!match) return { error: `"${part}" is not an edge. Write two letters joined by a dash, for example "A-B".` };
    const [a, b] = [match[1].toUpperCase(), match[2].toUpperCase()];
    if (a === b) return { error: `"${part}" joins a node to itself. Use two different letters.` };
    if (!neighbours.has(a)) neighbours.set(a, new Set());
    if (!neighbours.has(b)) neighbours.set(b, new Set());
    if (!neighbours.get(a)!.has(b)) edges.push([a, b]);
    neighbours.get(a)!.add(b);
    neighbours.get(b)!.add(a);
  }
  if (neighbours.size > MAX_NODES) return { error: `Use at most ${MAX_NODES} different nodes.` };

  const graph: Graph = {};
  for (const node of [...neighbours.keys()].sort()) graph[node] = [...neighbours.get(node)!].sort();
  return { graph, edges };
}

const unreached = (graph: Graph, order: string[]) => {
  const missed = Object.keys(graph).filter((node) => !order.includes(node));
  return missed.length === 0 ? '' : ` ${missed.join(', ')} cannot be reached from ${order[0]}, so ${missed.length === 1 ? 'it was' : 'they were'} never visited.`;
};

export const bfs: Traversal = {
  id: 'bfs',
  name: 'Breadth-first search',
  summary:
    'Visit the start node, then all of its neighbours, then all of their neighbours, spreading out one ring at a time. The nodes waiting to be visited sit in a queue.',
  stats: [
    { label: 'Time', value: 'O(V + E)' },
    { label: 'Extra memory', value: 'O(V)' },
    { label: 'Uses a', value: 'Queue' },
    { label: 'Shortest paths', value: 'Yes' },
  ],
  frontier: 'queue',
  howItWorks: [
    'Put the start node in a queue and mark it as seen.',
    'Take the node at the front of the queue. Add each neighbour that has not been seen to the back of the queue.',
    'Because a queue is first in, first out, every node one step away is visited before any node two steps away.',
    'That is why the path BFS finds to a node uses the fewest edges possible.',
    'A node is marked as seen when it joins the queue, not when it leaves, so it is never added twice.',
    'Cost, with V the number of nodes and E the number of edges, each node keeping a list of its neighbours: every reachable node is taken from the queue once and every edge between reachable nodes is looked along twice, once from each end. That is O(V + E) in the worst and the average case. The best case is a start node with no edges: one visit, though a seen array for all V nodes, as in the Java, C++ and C code, still takes O(V) to set up. The C code keeps a grid of 0s and 1s instead of neighbour lists, so it checks all V possible neighbours of every node it visits: O(V²) in the worst case.',
  ],
  pseudocode: [
    'bfs(start):',
    '  mark start as seen and put it in the queue',
    '  while the queue is not empty:',
    '    node ← take from the front of the queue',
    '    for each neighbour of node:',
    '      if neighbour has not been seen:',
    '        mark it as seen and add it to the back of the queue',
  ],
  run(graph, start) {
    const steps: GraphStep[] = [];
    const seen = new Set([start]);
    const queue = [start];
    const order: string[] = [];
    const tree: [string, string][] = [];
    const snap = (line: number, note: string, current?: string, edge?: [string, string]) =>
      steps.push({ line, note, current, edge, order: [...order], frontier: [...queue], tree: [...tree] });

    snap(1, `Start at ${start}: mark it as seen and put it in the queue.`);
    while (queue.length > 0) {
      const node = queue.shift()!;
      order.push(node);
      snap(3, `Take ${node} from the front of the queue and visit it.`, node);
      for (const neighbour of graph[node]) {
        if (seen.has(neighbour)) {
          snap(5, `${neighbour} has already been seen, so skip it.`, node, [node, neighbour]);
        } else {
          seen.add(neighbour);
          queue.push(neighbour);
          tree.push([node, neighbour]);
          snap(6, `${neighbour} is new: mark it as seen and add it to the back of the queue.`, node, [node, neighbour]);
        }
      }
    }
    snap(2, `The queue is empty, so the search is finished. Order: ${order.join(' ')}.${unreached(graph, order)}`);
    return steps;
  },
  sources: {
    python: `
from collections import deque

def bfs(graph, start):  @@0
    seen = {start}  @@1
    queue = deque([start])  @@1
    order = []
    while queue:  @@2
        node = queue.popleft()  @@3
        order.append(node)
        for neighbour in graph[node]:  @@4
            if neighbour not in seen:  @@5
                seen.add(neighbour)  @@6
                queue.append(neighbour)  @@6
    return order`,
    java: `
static List<Integer> bfs(List<List<Integer>> graph, int start) {  @@0
    boolean[] seen = new boolean[graph.size()];
    List<Integer> order = new ArrayList<>();
    Queue<Integer> queue = new ArrayDeque<>();
    seen[start] = true;  @@1
    queue.add(start);  @@1
    while (!queue.isEmpty()) {  @@2
        int node = queue.remove();  @@3
        order.add(node);
        for (int neighbour : graph.get(node)) {  @@4
            if (!seen[neighbour]) {  @@5
                seen[neighbour] = true;  @@6
                queue.add(neighbour);  @@6
            }
        }
    }
    return order;
}`,
    cpp: `
vector<int> bfs(const vector<vector<int>>& graph, int start) {  @@0
    vector<bool> seen(graph.size(), false);
    vector<int> order;
    queue<int> q;
    seen[start] = true;  @@1
    q.push(start);  @@1
    while (!q.empty()) {  @@2
        int node = q.front();  @@3
        q.pop();  @@3
        order.push_back(node);
        for (int neighbour : graph[node]) {  @@4
            if (!seen[neighbour]) {  @@5
                seen[neighbour] = true;  @@6
                q.push(neighbour);  @@6
            }
        }
    }
    return order;
}`,
    c: `
#define N 8

int adj[N][N];  // adj[a][b] is 1 when a and b are joined

void bfs(int start) {  @@0
    int seen[N] = {0};
    int queue[N], front = 0, rear = 0;
    seen[start] = 1;  @@1
    queue[rear++] = start;  @@1
    while (front < rear) {  @@2
        int node = queue[front++];  @@3
        printf("%d ", node);
        for (int v = 0; v < N; v++) {  @@4
            if (adj[node][v] && !seen[v]) {  @@5
                seen[v] = 1;  @@6
                queue[rear++] = v;  @@6
            }
        }
    }
}`,
  },
};

export const dfs: Traversal = {
  id: 'dfs',
  name: 'Depth-first search',
  summary:
    'Follow one path as far as it goes, and only back up when it runs out. The nodes waiting to be visited sit on a stack, so the newest one found is the next one visited.',
  stats: [
    { label: 'Time', value: 'O(V + E)' },
    { label: 'Extra memory', value: 'O(V + E)' },
    { label: 'Uses a', value: 'Stack' },
    { label: 'Shortest paths', value: 'No' },
  ],
  frontier: 'stack',
  howItWorks: [
    'Push the start node on a stack.',
    'Pop the top node. If it has not been visited, visit it and push its unvisited neighbours.',
    'Because a stack is last in, first out, the search dives into the newest neighbour straight away and only returns to the others later.',
    'The same node can be pushed more than once, by different neighbours. The "already visited" check after popping throws the extra copies away.',
    'The recursive version of DFS does the same thing: the stack is then the call stack of the program.',
    'Neighbours are pushed last one first, so the first neighbour ends up on top and is visited first.',
    'Cost, with V the number of nodes and E the number of edges, each node keeping a list of its neighbours: every reachable node is visited once and every edge between reachable nodes is looked along twice, once from each end. That is O(V + E) in the worst and the average case. The best case is a start node with no edges: one visit, though a visited array for all V nodes, as in the Java, C++ and C code, still takes O(V) to set up. The C code keeps a grid of 0s and 1s instead of neighbour lists, so it checks all V possible neighbours of every node it visits: O(V²) in the worst case.',
    'Because a node can sit on the stack more than once, the stack can hold up to one entry per edge. That is why the extra memory is O(V + E) here, and O(V) for the recursive version.',
  ],
  pseudocode: [
    'dfs(start):',
    '  push start on the stack',
    '  while the stack is not empty:',
    '    node ← pop from the top of the stack',
    '    if node is already visited: skip it',
    '    mark node as visited',
    '    for each neighbour of node, last one first:',
    '      if neighbour is not visited: push it on the stack',
  ],
  run(graph, start) {
    const steps: GraphStep[] = [];
    const visited = new Set<string>();
    // Each entry remembers which node pushed it, to draw the edge the walk used.
    const stack: { node: string; from?: string }[] = [{ node: start }];
    const order: string[] = [];
    const tree: [string, string][] = [];
    const snap = (line: number, note: string, current?: string, edge?: [string, string]) =>
      steps.push({ line, note, current, edge, order: [...order], frontier: stack.map((entry) => entry.node), tree: [...tree] });

    snap(1, `Start at ${start}: push it on the stack.`);
    while (stack.length > 0) {
      const { node, from } = stack.pop()!;
      const edge: [string, string] | undefined = from ? [from, node] : undefined;
      snap(3, `Pop ${node} from the top of the stack.`, node, edge);
      if (visited.has(node)) {
        snap(4, `${node} was already visited through another path, so skip this copy.`, node, edge);
        continue;
      }
      visited.add(node);
      order.push(node);
      if (from) tree.push([from, node]);
      snap(5, `${node} has not been visited: visit it now.`, node, edge);
      for (const neighbour of [...graph[node]].reverse()) {
        if (visited.has(neighbour)) {
          snap(7, `${neighbour} is already visited, so do not push it.`, node, [node, neighbour]);
        } else {
          stack.push({ node: neighbour, from: node });
          snap(7, `${neighbour} is not visited yet: push it on the stack.`, node, [node, neighbour]);
        }
      }
    }
    snap(2, `The stack is empty, so the search is finished. Order: ${order.join(' ')}.${unreached(graph, order)}`);
    return steps;
  },
  sources: {
    python: `
def dfs(graph, start):  @@0
    visited = set()
    order = []
    stack = [start]  @@1
    while stack:  @@2
        node = stack.pop()  @@3
        if node in visited:  @@4
            continue  @@4
        visited.add(node)  @@5
        order.append(node)  @@5
        for neighbour in reversed(graph[node]):  @@6
            if neighbour not in visited:  @@7
                stack.append(neighbour)  @@7
    return order`,
    java: `
static List<Integer> dfs(List<List<Integer>> graph, int start) {  @@0
    boolean[] visited = new boolean[graph.size()];
    List<Integer> order = new ArrayList<>();
    Deque<Integer> stack = new ArrayDeque<>();
    stack.push(start);  @@1
    while (!stack.isEmpty()) {  @@2
        int node = stack.pop();  @@3
        if (visited[node]) continue;  @@4
        visited[node] = true;  @@5
        order.add(node);  @@5
        List<Integer> neighbours = graph.get(node);
        for (int i = neighbours.size() - 1; i >= 0; i--) {  @@6
            int neighbour = neighbours.get(i);
            if (!visited[neighbour]) stack.push(neighbour);  @@7
        }
    }
    return order;
}`,
    cpp: `
vector<int> dfs(const vector<vector<int>>& graph, int start) {  @@0
    vector<bool> visited(graph.size(), false);
    vector<int> order;
    stack<int> s;
    s.push(start);  @@1
    while (!s.empty()) {  @@2
        int node = s.top();  @@3
        s.pop();  @@3
        if (visited[node]) continue;  @@4
        visited[node] = true;  @@5
        order.push_back(node);  @@5
        for (int i = (int)graph[node].size() - 1; i >= 0; i--) {  @@6
            int neighbour = graph[node][i];
            if (!visited[neighbour]) s.push(neighbour);  @@7
        }
    }
    return order;
}`,
    c: `
#define N 8

int adj[N][N];  // adj[a][b] is 1 when a and b are joined

void dfs(int start) {  @@0
    int visited[N] = {0};
    int stack[N * N], top = -1;
    stack[++top] = start;  @@1
    while (top >= 0) {  @@2
        int node = stack[top--];  @@3
        if (visited[node]) continue;  @@4
        visited[node] = 1;  @@5
        printf("%d ", node);  @@5
        for (int v = N - 1; v >= 0; v--) {  @@6
            if (adj[node][v] && !visited[v]) stack[++top] = v;  @@7
        }
    }
}`,
  },
};

/** Every graph algorithm, in the order the sidebar lists them. */
export const traversals: Traversal[] = [bfs, dfs];
