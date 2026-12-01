// 参考答案：StarMall SwiftUI @State / @Binding 数据流
const parsePath = (path) => {
  if (typeof path !== 'string' || path.length === 0) {
    throw new TypeError(`path must be a non-empty string: ${String(path)}`);
  }
  const parts = path.split('.');
  if (parts.some((part) => part.length === 0)) {
    throw new TypeError(`path contains an empty segment: ${path}`);
  }
  return parts;
};

const isObjectLike = (value) => value !== null && typeof value === 'object';

const cloneContainer = (value) =>
  Array.isArray(value) ? value.slice() : isObjectLike(value) ? { ...value } : {};

export function readPath(store, path) {
  const parts = parsePath(path);
  let current = store;
  for (const part of parts) {
    if (!isObjectLike(current)) return undefined;
    current = current[part];
  }
  return current;
}

export function writePath(store, path, value) {
  const parts = parsePath(path);
  const root = cloneContainer(store);
  let container = root;
  let source = store;

  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    const sourceChild = isObjectLike(source) ? source[part] : undefined;
    const next = isObjectLike(sourceChild)
      ? cloneContainer(sourceChild)
      : /^\d+$/.test(parts[i + 1])
        ? []
        : {};
    container[part] = next;
    container = next;
    source = sourceChild;
  }

  container[parts[parts.length - 1]] = value;
  return root;
}

export function resolveViewState(view, store) {
  if (!isObjectLike(view)) throw new TypeError('view must be an object');

  const local = isObjectLike(view.local) ? view.local : {};
  const bindings = isObjectLike(view.bindings) ? view.bindings : {};
  const reads = Array.isArray(view.reads) ? view.reads : [];
  const values = {};

  for (const key of reads) {
    const inLocal = Object.hasOwn(local, key);
    const inBindings = Object.hasOwn(bindings, key);
    if (inLocal && inBindings) {
      throw new TypeError(
        `view ${view.id}: "${key}" is declared as both @State and @Binding`,
      );
    }
    if (inLocal) {
      values[key] = local[key];
    } else if (inBindings) {
      values[key] = readPath(store, bindings[key]);
    } else {
      values[key] = undefined;
    }
  }

  return values;
}

export function renderTree(tree, store) {
  if (tree == null) return [];

  const seen = new Set();
  const snapshot = [];

  const walk = (node) => {
    if (!isObjectLike(node) || Array.isArray(node)) {
      throw new TypeError('view node must be an object');
    }
    if (typeof node.id !== 'string' || node.id.length === 0) {
      throw new TypeError('view node needs a non-empty string id');
    }
    if (seen.has(node.id)) throw new TypeError(`duplicate view id: ${node.id}`);
    seen.add(node.id);

    snapshot.push({ id: node.id, values: resolveViewState(node, store) });

    const children = Array.isArray(node.children) ? node.children : [];
    for (const child of children) walk(child);
  };

  walk(tree);
  return snapshot;
}

const findView = (node, viewId) => {
  if (!isObjectLike(node)) return null;
  if (node.id === viewId) return node;
  for (const child of Array.isArray(node.children) ? node.children : []) {
    const found = findView(child, viewId);
    if (found) return found;
  }
  return null;
};

export function applyBindingEdit(tree, store, viewId, bindingName, nextValue) {
  const view = findView(tree, viewId);
  if (!view) throw new TypeError(`view not found: ${viewId}`);

  const local = isObjectLike(view.local) ? view.local : {};
  if (Object.hasOwn(local, bindingName)) {
    throw new TypeError(
      `view ${viewId}: "${bindingName}" is local @State, not a @Binding`,
    );
  }

  const bindings = isObjectLike(view.bindings) ? view.bindings : {};
  if (!Object.hasOwn(bindings, bindingName)) {
    throw new TypeError(`view ${viewId} has no @Binding named "${bindingName}"`);
  }

  const path = bindings[bindingName];
  const before = renderTree(tree, store);
  const oldValue = readPath(store, path);

  if (Object.is(oldValue, nextValue)) {
    return { store, path, changed: false, dirtyViewIds: [], before, after: before };
  }

  const nextStore = writePath(store, path, nextValue);
  const after = renderTree(tree, nextStore);
  const beforeById = new Map(before.map((entry) => [entry.id, entry.values]));

  const dirtyViewIds = after
    .filter((entry) => {
      const oldValues = beforeById.get(entry.id) ?? {};
      const keys = new Set([...Object.keys(oldValues), ...Object.keys(entry.values)]);
      return [...keys].some((key) => !Object.is(oldValues[key], entry.values[key]));
    })
    .map((entry) => entry.id);

  return { store: nextStore, path, changed: true, dirtyViewIds, before, after };
}
