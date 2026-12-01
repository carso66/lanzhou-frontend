// 参考答案：StarMall Compose 重组范围与依赖图
const isRecord = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export function diffState(prev, next) {
  const before = prev ?? {};
  const after = next ?? {};
  if (!isRecord(before) || !isRecord(after)) {
    throw new TypeError('diffState expects plain state objects');
  }

  const keys = [
    ...Object.keys(before),
    ...Object.keys(after).filter((key) => !Object.hasOwn(before, key)),
  ];

  return keys.filter((key) => !Object.is(before[key], after[key]));
}

export function collectReaders(tree) {
  const index = {};

  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.reads)) {
      for (const key of node.reads) {
        if (typeof key !== 'string' || key.length === 0) continue;
        const readers = (index[key] ??= []);
        if (!readers.includes(node.id)) readers.push(node.id);
      }
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child);
    }
  };

  walk(tree);
  return index;
}

function validateNode(node, seen, path) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    throw new TypeError(`invalid node at ${path}`);
  }
  if (typeof node.id !== 'string' || node.id.length === 0) {
    throw new TypeError(`node at ${path} needs a non-empty string id`);
  }
  if (seen.has(node.id)) {
    throw new TypeError(`duplicate node id: ${node.id}`);
  }
  seen.add(node.id);

  if (node.reads !== undefined) {
    if (!Array.isArray(node.reads)) {
      throw new TypeError(`node ${node.id}: reads must be an array`);
    }
    for (const key of node.reads) {
      if (typeof key !== 'string' || key.length === 0) {
        throw new TypeError(`node ${node.id}: reads must contain non-empty strings`);
      }
    }
  }

  if (node.skippable !== undefined && typeof node.skippable !== 'boolean') {
    throw new TypeError(`node ${node.id}: skippable must be boolean`);
  }

  if (node.children !== undefined) {
    if (!Array.isArray(node.children)) {
      throw new TypeError(`node ${node.id}: children must be an array`);
    }
    node.children.forEach((child, index) =>
      validateNode(child, seen, `${path}.children[${index}]`),
    );
  }
}

export function validateTree(tree) {
  validateNode(tree, new Set(), 'tree');
  return true;
}

export function recomposeTree(tree, changedKeys = []) {
  const empty = { recomposed: [], reasons: {}, skipped: 0, total: 0 };
  if (tree == null) return empty;
  validateTree(tree);

  const changed = new Set(changedKeys);
  const recomposed = [];
  const reasons = {};
  let skipped = 0;
  let total = 0;

  const walk = (node, parentRecomposed) => {
    total += 1;
    const reads = Array.isArray(node.reads) ? node.reads : [];
    const byState = reads.some((key) => changed.has(key));
    const byParent = parentRecomposed && node.skippable === false;
    const shouldRecompose = byState || byParent;

    if (shouldRecompose) {
      recomposed.push(node.id);
      reasons[node.id] = byState ? 'state' : 'parent';
    } else {
      skipped += 1;
    }

    for (const child of node.children ?? []) {
      walk(child, shouldRecompose);
    }
  };

  walk(tree, false);
  return { recomposed, reasons, skipped, total };
}

export function simulateStateChange(tree, prev, next) {
  const changedKeys = diffState(prev, next);
  return { changedKeys, ...recomposeTree(tree, changedKeys) };
}
