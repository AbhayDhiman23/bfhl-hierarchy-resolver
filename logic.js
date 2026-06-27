// logic.js — all the BFHL processing logic, separated from server boilerplate

const NODE_REGEX = /^([A-Z])->([A-Z])$/;

function processData(data) {
  const invalid_entries = [];
  const duplicate_edges = [];
  const seenEdges = new Set();       // "A->B" strings we've already accepted
  const validEdgesInOrder = [];      // [parent, child] pairs, first-occurrence only

  // ---- Step 1: validate + dedupe ----
  for (const raw of data) {
    const trimmed = typeof raw === "string" ? raw.trim() : raw;

    if (typeof trimmed !== "string" || trimmed === "") {
      invalid_entries.push(raw);
      continue;
    }

    const match = NODE_REGEX.exec(trimmed);
    if (!match) {
      invalid_entries.push(raw);
      continue;
    }

    const [, parent, child] = match;
    if (parent === child) {
      // self-loop, e.g. A->A
      invalid_entries.push(raw);
      continue;
    }

    const edgeKey = `${parent}->${child}`;
    if (seenEdges.has(edgeKey)) {
      duplicate_edges.push(edgeKey);
      continue;
    }
    seenEdges.add(edgeKey);
    validEdgesInOrder.push([parent, child]);
  }

  // ---- Step 2: build adjacency + resolve multi-parent (first parent wins) ----
  const parentOf = new Map();   // child -> parent (first-encountered wins)
  const childrenOf = new Map(); // parent -> [children] (in insertion order, post multi-parent resolution)
  const allNodes = new Set();

  for (const [parent, child] of validEdgesInOrder) {
    allNodes.add(parent);
    allNodes.add(child);

    if (parentOf.has(child)) {
      // child already has a parent from an earlier edge -> discard this edge silently
      continue;
    }
    parentOf.set(child, parent);

    if (!childrenOf.has(parent)) childrenOf.set(parent, []);
    childrenOf.get(parent).push(child);
  }

  // ---- Step 3: group nodes into connected components (via parent/child links) ----
  const undirected = new Map();
  const addUndirected = (a, b) => {
    if (!undirected.has(a)) undirected.set(a, new Set());
    if (!undirected.has(b)) undirected.set(b, new Set());
    undirected.get(a).add(b);
    undirected.get(b).add(a);
  };
  for (const [child, parent] of parentOf) addUndirected(parent, child);

  const visited = new Set();
  const groups = [];
  for (const node of allNodes) {
    if (visited.has(node)) continue;
    const stack = [node];
    const group = [];
    visited.add(node);
    while (stack.length) {
      const cur = stack.pop();
      group.push(cur);
      for (const neighbor of undirected.get(cur) || []) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          stack.push(neighbor);
        }
      }
    }
    groups.push(group);
  }

  // ---- Step 4: for each group, detect cycle or build tree ----
  const hierarchies = [];

  for (const group of groups) {
    const rootCandidates = group.filter((n) => !parentOf.has(n));
    const hasCycle = detectCycle(group, childrenOf);

    if (hasCycle || rootCandidates.length === 0) {
      const root = [...group].sort()[0];
      hierarchies.push({
        root,
        tree: {},
        has_cycle: true,
      });
      continue;
    }

    const root = rootCandidates.sort()[0];
    const tree = { [root]: buildTree(root, childrenOf) };
    const depth = computeDepth(root, childrenOf);

    hierarchies.push({ root, tree, depth });
  }

  // ---- Step 5: sort hierarchies for stable output (by root) and build summary ----
  hierarchies.sort((a, b) => (a.root < b.root ? -1 : a.root > b.root ? 1 : 0));

  const validTrees = hierarchies.filter((h) => !h.has_cycle);
  const cycleGroups = hierarchies.filter((h) => h.has_cycle);

  let largest_tree_root = null;
  if (validTrees.length > 0) {
    let best = validTrees[0];
    for (const h of validTrees.slice(1)) {
      if (
        h.depth > best.depth ||
        (h.depth === best.depth && h.root < best.root)
      ) {
        best = h;
      }
    }
    largest_tree_root = best.root;
  }

  const summary = {
    total_trees: validTrees.length,
    total_cycles: cycleGroups.length,
    largest_tree_root,
  };

  return { hierarchies, invalid_entries, duplicate_edges, summary };
}

// Detect a cycle within a group using DFS over directed parent->child edges
function detectCycle(group, childrenOf) {
  const WHITE = 0,
    GRAY = 1,
    BLACK = 2;
  const color = new Map(group.map((n) => [n, WHITE]));

  function dfs(node) {
    color.set(node, GRAY);
    for (const child of childrenOf.get(node) || []) {
      if (color.get(child) === GRAY) return true; // back edge -> cycle
      if (color.get(child) === WHITE && dfs(child)) return true;
    }
    color.set(node, BLACK);
    return false;
  }

  for (const node of group) {
    if (color.get(node) === WHITE) {
      if (dfs(node)) return true;
    }
  }
  return false;
}

// Recursively build nested tree object from a root
function buildTree(node, childrenOf) {
  const children = childrenOf.get(node) || [];
  const obj = {};
  for (const child of children) {
    obj[child] = buildTree(child, childrenOf);
  }
  return obj;
}

// Depth = number of nodes on the longest root-to-leaf path (root counts as 1)
function computeDepth(node, childrenOf) {
  const children = childrenOf.get(node) || [];
  if (children.length === 0) return 1;
  let maxChildDepth = 0;
  for (const child of children) {
    maxChildDepth = Math.max(maxChildDepth, computeDepth(child, childrenOf));
  }
  return 1 + maxChildDepth;
}

module.exports = { processData };