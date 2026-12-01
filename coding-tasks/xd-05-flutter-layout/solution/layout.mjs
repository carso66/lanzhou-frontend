// 参考答案：StarMall Flutter 约束布局（约束向下，尺寸向上）
const ALLOWED_CROSS = new Set(['start', 'center', 'stretch']);
const ALLOWED_MAIN_SIZE = new Set(['max', 'min']);

const requireNumber = (value, name, { allowInfinity = true, fallback } = {}) => {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== 'number' || Number.isNaN(value)) {
    throw new RangeError(`${name} must be a number`);
  }
  if (value < 0) throw new RangeError(`${name} must not be negative`);
  if (!allowInfinity && !Number.isFinite(value)) {
    throw new RangeError(`${name} must be finite`);
  }
  return value;
};

export function normalizeConstraints(constraints) {
  if (constraints == null || typeof constraints !== 'object') {
    throw new RangeError('constraints must be an object');
  }

  const c = {
    minWidth: requireNumber(constraints.minWidth, 'minWidth', {
      allowInfinity: false,
      fallback: 0,
    }),
    maxWidth: requireNumber(constraints.maxWidth, 'maxWidth', { fallback: Infinity }),
    minHeight: requireNumber(constraints.minHeight, 'minHeight', {
      allowInfinity: false,
      fallback: 0,
    }),
    maxHeight: requireNumber(constraints.maxHeight, 'maxHeight', { fallback: Infinity }),
  };

  if (c.minWidth > c.maxWidth) throw new RangeError('minWidth > maxWidth');
  if (c.minHeight > c.maxHeight) throw new RangeError('minHeight > maxHeight');
  return c;
}

export function constrainSize(constraints, width, height) {
  const c = normalizeConstraints(constraints);
  const clamp = (value, min, max, name) => {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      throw new RangeError(`${name} must be a number`);
    }
    return Math.min(max, Math.max(min, value));
  };
  return {
    width: clamp(width, c.minWidth, c.maxWidth, 'width'),
    height: clamp(height, c.minHeight, c.maxHeight, 'height'),
  };
}

const layoutResult = (node, size, children = []) => ({
  id: node.id,
  type: node.type,
  size,
  offset: { x: 0, y: 0 },
  overflow: false,
  children,
});

export function layoutBox(node, constraints) {
  const c = normalizeConstraints(constraints);

  if (node?.type === 'leaf') {
    const width = requireNumber(node.width, 'leaf.width', { allowInfinity: false });
    const height = requireNumber(node.height, 'leaf.height', { allowInfinity: false });
    return layoutResult(node, constrainSize(c, width, height));
  }

  if (node?.type !== 'box') {
    throw new TypeError(`layoutBox cannot handle type: ${node?.type}`);
  }
  if (!node.child || typeof node.child !== 'object') {
    throw new TypeError(`box ${node.id} needs a child`);
  }

  const padding = requireNumber(node.padding, 'padding', {
    allowInfinity: false,
    fallback: 0,
  });
  const inner = {
    minWidth: Math.max(0, c.minWidth - 2 * padding),
    maxWidth: Math.max(0, c.maxWidth - 2 * padding),
    minHeight: Math.max(0, c.minHeight - 2 * padding),
    maxHeight: Math.max(0, c.maxHeight - 2 * padding),
  };

  if (node.width !== undefined) {
    const w = requireNumber(node.width, 'box.width', { allowInfinity: false });
    const outerW = Math.min(c.maxWidth, Math.max(c.minWidth, w));
    const tight = Math.max(0, outerW - 2 * padding);
    inner.minWidth = tight;
    inner.maxWidth = tight;
  }
  if (node.height !== undefined) {
    const h = requireNumber(node.height, 'box.height', { allowInfinity: false });
    const outerH = Math.min(c.maxHeight, Math.max(c.minHeight, h));
    const tight = Math.max(0, outerH - 2 * padding);
    inner.minHeight = tight;
    inner.maxHeight = tight;
  }

  const child = layoutNode(node.child, inner);
  child.offset = { x: padding, y: padding };

  const size = constrainSize(
    c,
    child.size.width + 2 * padding,
    child.size.height + 2 * padding,
  );
  return layoutResult(node, size, [child]);
}

export function layoutFlex(node, constraints) {
  const c = normalizeConstraints(constraints);
  const isRow = node?.type === 'row';
  if (!isRow && node?.type !== 'column') {
    throw new TypeError(`layoutFlex cannot handle type: ${node?.type}`);
  }

  const mainMin = isRow ? c.minWidth : c.minHeight;
  const mainMax = isRow ? c.maxWidth : c.maxHeight;
  const crossMin = isRow ? c.minHeight : c.minWidth;
  const crossMax = isRow ? c.maxHeight : c.maxWidth;

  const mainAxisSize = node.mainAxisSize ?? 'max';
  if (!ALLOWED_MAIN_SIZE.has(mainAxisSize)) {
    throw new TypeError(`invalid mainAxisSize: ${mainAxisSize}`);
  }
  const crossAlignment = node.crossAxisAlignment ?? 'start';
  if (!ALLOWED_CROSS.has(crossAlignment)) {
    throw new TypeError(`invalid crossAxisAlignment: ${crossAlignment}`);
  }
  if (mainAxisSize === 'max' && !Number.isFinite(mainMax)) {
    throw new RangeError('mainAxisSize=max requires a bounded main axis');
  }
  if (crossAlignment === 'stretch' && !Number.isFinite(crossMax)) {
    throw new RangeError('crossAxisAlignment=stretch requires a bounded cross axis');
  }

  const children = Array.isArray(node.children) ? node.children : [];
  const flexOf = (child) => {
    const flex = child?.flex ?? 0;
    if (!Number.isInteger(flex) || flex < 0) {
      throw new RangeError(`flex must be a non-negative integer: ${flex}`);
    }
    return flex;
  };

  const childCrossMin = crossAlignment === 'stretch' ? crossMax : 0;
  const makeConstraints = (minMain, maxMain) =>
    isRow
      ? {
          minWidth: minMain,
          maxWidth: maxMain,
          minHeight: childCrossMin,
          maxHeight: crossMax,
        }
      : {
          minWidth: childCrossMin,
          maxWidth: crossMax,
          minHeight: minMain,
          maxHeight: maxMain,
        };

  const mainSizeOf = (result) => (isRow ? result.size.width : result.size.height);
  const crossSizeOf = (result) => (isRow ? result.size.height : result.size.width);

  const layouts = new Array(children.length);
  let flexTotal = 0;
  let inflexibleMain = 0;

  children.forEach((child, index) => {
    const flex = flexOf(child);
    if (flex > 0) {
      flexTotal += flex;
      return;
    }
    layouts[index] = layoutNode(child, makeConstraints(0, mainMax));
    inflexibleMain += mainSizeOf(layouts[index]);
  });

  let overflow = false;
  let remaining = mainMax - inflexibleMain;
  if (flexTotal > 0) {
    if (!Number.isFinite(mainMax)) {
      throw new RangeError('flex children require a bounded main axis');
    }
    if (remaining < 0) {
      remaining = 0;
      overflow = true;
    }
    children.forEach((child, index) => {
      const flex = flexOf(child);
      if (flex === 0) return;
      const share = (remaining * flex) / flexTotal;
      layouts[index] = layoutNode(child, makeConstraints(share, share));
    });
  }

  const totalMain = layouts.reduce((sum, result) => sum + mainSizeOf(result), 0);
  let mainSize = mainAxisSize === 'min' ? totalMain : mainMax;
  mainSize = Math.min(mainMax, Math.max(mainMin, mainSize));
  if (totalMain > mainSize) overflow = true;

  const childCrosses = layouts.map(crossSizeOf);
  let crossSize =
    crossAlignment === 'stretch'
      ? crossMax
      : childCrosses.length > 0
        ? Math.max(...childCrosses)
        : 0;
  crossSize = Math.min(crossMax, Math.max(crossMin, crossSize));

  let cursor = 0;
  layouts.forEach((result) => {
    const childMain = mainSizeOf(result);
    const childCross = crossSizeOf(result);
    const crossOffset =
      crossAlignment === 'center' ? (crossSize - childCross) / 2 : 0;
    result.offset = isRow
      ? { x: cursor, y: crossOffset }
      : { x: crossOffset, y: cursor };
    cursor += childMain;
  });

  return {
    id: node.id,
    type: node.type,
    size: isRow
      ? { width: mainSize, height: crossSize }
      : { width: crossSize, height: mainSize },
    offset: { x: 0, y: 0 },
    overflow,
    children: layouts,
  };
}

const layoutNode = (node, constraints) => {
  if (node == null || typeof node !== 'object') {
    throw new TypeError('layout node must be an object');
  }
  if (node.type === 'leaf' || node.type === 'box') {
    return layoutBox(node, constraints);
  }
  if (node.type === 'row' || node.type === 'column') {
    return layoutFlex(node, constraints);
  }
  throw new TypeError(`unknown layout node type: ${node.type}`);
};

export function layout(node, constraints) {
  const normalized = normalizeConstraints(constraints);
  const result = layoutNode(node, normalized);
  result.offset = { x: 0, y: 0 };
  return result;
}
