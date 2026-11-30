import type { LeafPane, PaneNode, SplitDirection } from "../types";

let idCounter = 1;

export function nextNodeId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function createLeafPane(title = "Shell"): LeafPane {
  return {
    type: "leaf",
    id: nextNodeId("pane"),
    sessionId: null,
    title,
  };
}

export function splitPaneInTree(
  node: PaneNode,
  targetPaneId: string,
  direction: SplitDirection,
  newPane: LeafPane
): PaneNode {
  if (node.type === "leaf") {
    if (node.id !== targetPaneId) {
      return node;
    }
    return {
      type: "split",
      id: nextNodeId("split"),
      direction,
      ratio: 0.5,
      first: node,
      second: newPane,
    };
  }

  return {
    ...node,
    first: splitPaneInTree(node.first, targetPaneId, direction, newPane),
    second: splitPaneInTree(node.second, targetPaneId, direction, newPane),
  };
}

export function removePaneFromTree(
  node: PaneNode,
  targetPaneId: string
): PaneNode | null {
  if (node.type === "leaf") {
    return node.id === targetPaneId ? null : node;
  }

  const nextFirst = removePaneFromTree(node.first, targetPaneId);
  const nextSecond = removePaneFromTree(node.second, targetPaneId);

  if (!nextFirst) return nextSecond;
  if (!nextSecond) return nextFirst;

  if (nextFirst === node.first && nextSecond === node.second) {
    return node;
  }

  return {
    ...node,
    first: nextFirst,
    second: nextSecond,
  };
}

export function updateSplitRatio(
  node: PaneNode,
  splitId: string,
  ratio: number
): PaneNode {
  const clamped = Math.min(0.85, Math.max(0.15, ratio));
  if (node.type === "leaf") {
    return node;
  }
  if (node.id === splitId) {
    return { ...node, ratio: clamped };
  }
  return {
    ...node,
    first: updateSplitRatio(node.first, splitId, clamped),
    second: updateSplitRatio(node.second, splitId, clamped),
  };
}

export function updatePaneInTree(
  node: PaneNode,
  paneId: string,
  updater: (pane: LeafPane) => LeafPane
): PaneNode {
  if (node.type === "leaf") {
    return node.id === paneId ? updater(node) : node;
  }
  const first = updatePaneInTree(node.first, paneId, updater);
  const second = updatePaneInTree(node.second, paneId, updater);
  if (first === node.first && second === node.second) {
    return node;
  }
  return { ...node, first, second };
}

export function findFirstLeaf(node: PaneNode): LeafPane {
  if (node.type === "leaf") return node;
  return findFirstLeaf(node.first);
}

export function findPaneById(node: PaneNode, paneId: string): LeafPane | null {
  if (node.type === "leaf") {
    return node.id === paneId ? node : null;
  }
  return findPaneById(node.first, paneId) ?? findPaneById(node.second, paneId);
}

export function collectLeaves(node: PaneNode): LeafPane[] {
  if (node.type === "leaf") return [node];
  return [...collectLeaves(node.first), ...collectLeaves(node.second)];
}

export function countLeaves(node: PaneNode): number {
  if (node.type === "leaf") return 1;
  return countLeaves(node.first) + countLeaves(node.second);
}

export function findNeighborPane(
  node: PaneNode,
  activePaneId: string,
  step: -1 | 1
): string | null {
  const leaves = collectLeaves(node);
  if (leaves.length <= 1) return null;
  const idx = leaves.findIndex((p) => p.id === activePaneId);
  if (idx === -1) return leaves[0].id;
  const nextIdx = (idx + step + leaves.length) % leaves.length;
  return leaves[nextIdx].id;
}

