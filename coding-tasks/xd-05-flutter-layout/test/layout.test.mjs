import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeConstraints,
  constrainSize,
  layoutBox,
  layoutFlex,
  layout,
} from '../src/layout.mjs';

const leaf = (id, width, height) => ({ id, type: 'leaf', width, height });

test('normalizeConstraints：补默认值并校验非法输入', () => {
  assert.deepEqual(
    normalizeConstraints({ minWidth: 0, maxWidth: 390, minHeight: 10, maxHeight: 844 }),
    { minWidth: 0, maxWidth: 390, minHeight: 10, maxHeight: 844 },
  );
  assert.deepEqual(normalizeConstraints({}), {
    minWidth: 0,
    maxWidth: Infinity,
    minHeight: 0,
    maxHeight: Infinity,
  });

  assert.throws(() => normalizeConstraints({ minWidth: -1 }), RangeError);
  assert.throws(() => normalizeConstraints({ maxHeight: Number.NaN }), RangeError);
  assert.throws(
    () => normalizeConstraints({ minWidth: 400, maxWidth: 300 }),
    RangeError,
  );
  assert.throws(() => normalizeConstraints({ maxWidth: '390' }), RangeError);
});

test('constrainSize：上下夹取与 NaN 拒绝', () => {
  const c = { minWidth: 0, maxWidth: 200, minHeight: 0, maxHeight: 100 };
  assert.deepEqual(constrainSize(c, 250, 50), { width: 200, height: 50 });
  assert.deepEqual(constrainSize(c, -5, 500), { width: 0, height: 100 });

  const tight = { minWidth: 100, maxWidth: 200, minHeight: 50, maxHeight: 100 };
  assert.deepEqual(constrainSize(tight, 10, 10), { width: 100, height: 50 });
  assert.throws(() => constrainSize(c, Number.NaN, 10), RangeError);
});

test('layoutBox：叶子按固有尺寸取约束交集', () => {
  const result = layoutBox(leaf('image', 80, 80), {
    minWidth: 0,
    maxWidth: 120,
    minHeight: 0,
    maxHeight: 60,
  });
  assert.equal(result.id, 'image');
  assert.deepEqual(result.size, { width: 80, height: 60 });
  assert.deepEqual(result.offset, { x: 0, y: 0 });
  assert.deepEqual(result.children, []);

  const tight = layoutBox(leaf('page', 500, 500), {
    minWidth: 390,
    maxWidth: 390,
    minHeight: 844,
    maxHeight: 844,
  });
  assert.deepEqual(tight.size, { width: 390, height: 844 });
});

test('layoutBox：padding 收缩子约束并偏移子节点', () => {
  const node = {
    id: 'card',
    type: 'box',
    padding: 10,
    child: leaf('thumb', 50, 40),
  };
  const result = layoutBox(node, {
    minWidth: 0,
    maxWidth: 300,
    minHeight: 0,
    maxHeight: 200,
  });

  assert.deepEqual(result.size, { width: 70, height: 60 });
  assert.deepEqual(result.children[0].size, { width: 50, height: 40 });
  assert.deepEqual(result.children[0].offset, { x: 10, y: 10 });
});

test('layoutBox：显式宽高变成紧约束', () => {
  const node = {
    id: 'fixed-card',
    type: 'box',
    padding: 8,
    width: 200,
    height: 120,
    child: leaf('oversized', 500, 500),
  };
  const result = layoutBox(node, {
    minWidth: 0,
    maxWidth: 300,
    minHeight: 0,
    maxHeight: 200,
  });

  assert.deepEqual(result.size, { width: 200, height: 120 });
  assert.deepEqual(result.children[0].size, { width: 184, height: 104 });
  assert.deepEqual(result.children[0].offset, { x: 8, y: 8 });
});

test('layoutBox：父级紧约束优先于显式尺寸', () => {
  const node = {
    id: 'forced-card',
    type: 'box',
    width: 100,
    height: 50,
    child: leaf('content', 500, 500),
  };
  const result = layoutBox(node, {
    minWidth: 390,
    maxWidth: 390,
    minHeight: 200,
    maxHeight: 200,
  });

  assert.deepEqual(result.size, { width: 390, height: 200 });
  assert.deepEqual(result.children[0].size, { width: 390, height: 200 });
});

test('layoutFlex：Column 固定子节点超高时标记 overflow', () => {
  const result = layoutFlex(
    {
      id: 'detail',
      type: 'column',
      children: [leaf('banner', 390, 200), leaf('list', 390, 700)],
    },
    { minWidth: 390, maxWidth: 390, minHeight: 0, maxHeight: 600 },
  );

  assert.deepEqual(result.size, { width: 390, height: 600 });
  assert.equal(result.overflow, true);
  assert.deepEqual(result.children.map((c) => c.offset), [
    { x: 0, y: 0 },
    { x: 0, y: 200 },
  ]);
  assert.deepEqual(result.children[1].size, { width: 390, height: 600 });
});

test('layoutFlex：Column 的 Expanded 子节点吃掉剩余高度', () => {
  const result = layoutFlex(
    {
      id: 'screen',
      type: 'column',
      children: [leaf('header', 390, 80), { ...leaf('body', 390, 0), flex: 1 }],
    },
    { minWidth: 390, maxWidth: 390, minHeight: 0, maxHeight: 600 },
  );

  assert.equal(result.overflow, false);
  assert.deepEqual(result.size, { width: 390, height: 600 });
  assert.deepEqual(result.children[1].size, { width: 390, height: 520 });
  assert.deepEqual(result.children[1].offset, { x: 0, y: 80 });
});

test('layoutFlex：Row 按 flex 比例分配主轴', () => {
  const result = layoutFlex(
    {
      id: 'row',
      type: 'row',
      children: [
        { ...leaf('a', 30, 20), flex: 1 },
        { ...leaf('b', 30, 20), flex: 2 },
      ],
    },
    { minWidth: 0, maxWidth: 300, minHeight: 0, maxHeight: 100 },
  );

  assert.deepEqual(result.size, { width: 300, height: 20 });
  assert.deepEqual(result.children.map((c) => c.size.width), [100, 200]);
  assert.deepEqual(result.children.map((c) => c.offset.x), [0, 100]);
});

test('layoutFlex：crossAxisAlignment=center 时交叉轴居中', () => {
  const result = layoutFlex(
    {
      id: 'row',
      type: 'row',
      crossAxisAlignment: 'center',
      children: [leaf('a', 10, 20), leaf('b', 10, 40)],
    },
    { minWidth: 0, maxWidth: 100, minHeight: 0, maxHeight: 100 },
  );

  assert.deepEqual(result.size, { width: 100, height: 40 });
  assert.deepEqual(result.children.map((c) => c.offset.y), [10, 0]);
});

test('layoutFlex：crossAxisAlignment=stretch 拉满交叉轴', () => {
  const result = layoutFlex(
    {
      id: 'row',
      type: 'row',
      crossAxisAlignment: 'stretch',
      children: [leaf('a', 50, 20), leaf('b', 50, 30)],
    },
    { minWidth: 0, maxWidth: 300, minHeight: 0, maxHeight: 100 },
  );

  assert.deepEqual(result.size, { width: 300, height: 100 });
  assert.deepEqual(result.children.map((c) => c.size.height), [100, 100]);
  assert.deepEqual(result.children.map((c) => c.offset.x), [0, 50]);
});

test('layoutFlex：mainAxisSize=min 时高度收缩为子节点总和', () => {
  const result = layoutFlex(
    {
      id: 'compact',
      type: 'column',
      mainAxisSize: 'min',
      children: [leaf('a', 100, 50), leaf('b', 120, 70)],
    },
    { minWidth: 0, maxWidth: 300, minHeight: 0, maxHeight: 600 },
  );

  assert.deepEqual(result.size, { width: 120, height: 120 });
  assert.deepEqual(result.children.map((c) => c.offset.y), [0, 50]);
});

test('layout：同一棵树在横竖屏下由约束决定尺寸', () => {
  const tree = {
    id: 'product-page',
    type: 'column',
    children: [leaf('banner', 844, 200), { ...leaf('content', 844, 0), flex: 1 }],
  };

  const portrait = layout(tree, {
    minWidth: 844,
    maxWidth: 844,
    minHeight: 0,
    maxHeight: 844,
  });
  const landscape = layout(tree, {
    minWidth: 844,
    maxWidth: 844,
    minHeight: 0,
    maxHeight: 390,
  });

  assert.deepEqual(portrait.children[1].size, { width: 844, height: 644 });
  assert.deepEqual(landscape.children[1].size, { width: 844, height: 190 });
  assert.equal(landscape.overflow, false);
  assert.deepEqual(landscape.offset, { x: 0, y: 0 });
});

test('layout：未知类型与无界主轴 flex 抛错', () => {
  assert.throws(
    () => layout({ id: 'mystery', type: 'stack' }, { maxWidth: 100, maxHeight: 100 }),
    TypeError,
  );
  assert.throws(
    () =>
      layout(
        {
          id: 'row',
          type: 'row',
          children: [{ ...leaf('grow', 10, 10), flex: 1 }],
        },
        { minWidth: 0, maxWidth: Infinity, minHeight: 0, maxHeight: 100 },
      ),
    RangeError,
  );
});
