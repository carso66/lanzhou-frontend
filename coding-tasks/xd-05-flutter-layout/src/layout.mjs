// StarMall Flutter：Widget 树与约束布局（跨端第五篇练习）
//
// 不装 Flutter SDK、不跑模拟器：把 RenderObject 的布局协议抽象成纯函数模型。
// 核心口诀只有一句：**约束向下传，尺寸向上返**。
//
// 约束 BoxConstraints：{ minWidth, maxWidth, minHeight, maxHeight }
//   - 所有值非负；min <= max；max 允许 Infinity（无界）
//   - 省略时默认 min=0、max=Infinity
//
// 节点类型：
//   leaf   { id, type:'leaf', width, height }         // 有固有尺寸的叶子（Image / Text）
//   box    { id, type:'box', padding?, width?, height?, child }
//                                                     // Padding / SizedBox 组合
//   row    { id, type:'row', mainAxisSize?, crossAxisAlignment?, children:[node] }
//   column { id, type:'column', ...同上 }
//
// 简化约定（真实 Flutter 的默认值不同，但布局算法一致）：
//   - 主轴排列固定为 start
//   - crossAxisAlignment: 'start'（默认）| 'center' | 'stretch'
//   - mainAxisSize: 'max'（默认）| 'min'
//   - 子节点可带 flex（正整数）；flex 子节点平分剩余主轴空间
//
// 布局结果：
//   { id, type, size:{width,height}, offset:{x,y}, overflow, children:[...] }
//   - offset 是相对父节点的位置；根节点 offset 为 (0,0)
//   - overflow 表示该 Row/Column 的子节点总主轴尺寸超过父级给的上限

/**
 * TODO(1)：校验并归一化约束。
 * - 缺省字段：minWidth/minHeight = 0，maxWidth/maxHeight = Infinity
 * - 必须是 number 且不是 NaN；min 不允许 Infinity；所有值不能为负
 * - min > max 抛 RangeError
 * - 返回新的普通对象（不要返回入参本身）
 */
export function normalizeConstraints(constraints) {
  // TODO(1)
  return { minWidth: 0, maxWidth: 0, minHeight: 0, maxHeight: 0 };
}

/**
 * TODO(2)：把任意尺寸夹取到约束范围内。
 * - 先 normalizeConstraints
 * - width / height 必须能转为有限数字；NaN 抛 RangeError
 * - 返回 { width, height }
 * - Infinity 会被夹到 max，-Infinity 会被夹到 min
 */
export function constrainSize(constraints, width, height) {
  // TODO(2)
  return { width: 0, height: 0 };
}

/**
 * TODO(3)：布局叶子节点与 Padding/SizedBox 组合。
 * - node.type === 'leaf'：用固有 width/height 夹取到约束，子节点为空
 * - node.type === 'box'：
 *   1. padding 默认 0，必须是非负有限数
 *   2. 先用「父约束 - 2×padding」得到子约束；
 *      若显式给了 width/height，则对应方向变成紧约束（min = max = 显式值 - 2×padding，
 *      且不超过父级上限）
 *   3. 递归布局 child，child.offset = { x: padding, y: padding }
 *   4. 自身尺寸 = 子尺寸 + 2×padding，再夹取到父约束
 * - 返回标准布局结果 { id, type, size, offset:{x:0,y:0}, overflow:false, children }
 * - 未知 type 交给上层，这里只处理 leaf / box
 */
export function layoutBox(node, constraints) {
  // TODO(3)
  return {
    id: node?.id ?? 'unknown',
    type: node?.type ?? 'unknown',
    size: { width: 0, height: 0 },
    offset: { x: 0, y: 0 },
    overflow: false,
    children: [],
  };
}

/**
 * TODO(4)：布局 Row / Column。
 * 步骤：
 * 1. 主轴 / 交叉轴按 row 或 column 映射到宽高；
 * 2. 非 flex 子节点先用「主轴 0..max、交叉轴 0..max」布局，累加主轴尺寸；
 * 3. 剩余主轴 = max - 非 flex 总和（小于 0 按 0，并标记 overflow）；
 *    flex 子节点按 flex 比例拿到紧的主轴约束；
 * 4. mainAxisSize='max' 时主轴取 max，否则取子节点总和；结果夹取到约束；
 * 5. 交叉轴取子节点最大值（stretch 时取 max），center 时子节点居中偏移；
 * 6. 按 start 顺序排列主轴偏移；
 * 7. 子节点总主轴 > 自身主轴时 overflow = true。
 * - flex 必须是非负整数；无界主轴（max=Infinity）上出现 flex 抛 RangeError
 * - 返回标准布局结果
 */
export function layoutFlex(node, constraints) {
  // TODO(4)
  return {
    id: node?.id ?? 'unknown',
    type: node?.type ?? 'unknown',
    size: { width: 0, height: 0 },
    offset: { x: 0, y: 0 },
    overflow: false,
    children: [],
  };
}

/**
 * TODO(5)：布局入口。
 * - 先 normalizeConstraints
 * - leaf / box 转给 layoutBox，row / column 转给 layoutFlex
 * - 未知 type 抛 TypeError
 * - 返回结果；根节点 offset 固定为 { x: 0, y: 0 }
 */
export function layout(node, constraints) {
  // TODO(5)
  return {
    id: node?.id ?? 'unknown',
    type: node?.type ?? 'unknown',
    size: { width: 0, height: 0 },
    offset: { x: 0, y: 0 },
    overflow: false,
    children: [],
  };
}
