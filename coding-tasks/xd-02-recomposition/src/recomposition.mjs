// StarMall Android Compose：重组范围与依赖图（跨端第二篇练习）
//
// 这一题不装 Android Studio，也不跑模拟器：把 Compose 的重组判定抽象成
// 「状态键 → 读取者」的依赖图，用纯函数推演「改一个状态，哪些 Composable 会重组」。
//
// 组件树节点：
//   {
//     id: 'cart-badge',            // 唯一标识
//     reads: ['cartCount'],        // 组合期间读取的状态键（Compose 会登记依赖）
//     skippable: true,             // 参数是否全部稳定。默认 true；显式 false 表示
//                                  // 参数不稳定 / 未加 @Stable，父级重组时必然跟着重组
//     children: []                 // 子 Composable
//   }
//
// 状态：普通对象，键为字符串，例如 { cartCount: 3, qty: 1 }。
//
// 重组规则（与 Compose 的粗粒度心智模型一致）：
//   1. 节点 reads 命中 changedKeys            -> 自己重组，原因 'state'
//   2. 父级重组且 node.skippable === false    -> 跟着重组，原因 'parent'
//   3. 父级重组、参数稳定且没读变化键          -> 跳过（skippable）
//   4. 父级被跳过，不影响子节点因自身 reads 命中而独立重组
//
// 所有函数都是纯函数：不修改入参，不依赖全局状态。

/**
 * TODO(1)：比较前后两份状态，返回变化的键。
 * - prev / next 为 null / undefined 时按空对象 {} 处理
 * - 非对象（数组、字符串等）抛 TypeError
 * - 键的顺序：先按 prev 的键顺序，再补 next 新增的键
 * - 用 Object.is 判断是否变化（因此 NaN -> NaN 视为未变化）
 * - 只比较第一层，不做深比较
 *
 * 例：diffState({ cartCount: 1 }, { cartCount: 2, qty: 1 })
 *     -> ['cartCount', 'qty']
 */
export function diffState(prev, next) {
  // TODO(1)
  return [];
}

/**
 * TODO(2)：构建依赖索引，回答「这个状态键被哪些组件读取」。
 * - 先序遍历组件树
 * - 返回普通对象：{ [状态键]: [组件 id, ...] }
 * - 同一个节点对同一个键重复声明只记一次
 * - 节点没有 reads 时跳过
 *
 * 例：{ cartCount: ['cart-badge', 'cart-screen'], qty: ['quantity-stepper'] }
 */
export function collectReaders(tree) {
  // TODO(2)
  return {};
}

/**
 * TODO(3)：根据变化的键，推演需要重组的节点。
 * - changedKeys 默认 []
 * - tree 为 null 时返回空结果
 * - 返回 { recomposed, reasons, skipped, total }
 *   - recomposed：需要重组的组件 id 数组（先序）
 *   - reasons：{ [id]: 'state' | 'parent' }，只记录需要重组的节点
 *   - skipped：跳过的节点数
 *   - total：组件总数（recomposed.length + skipped）
 * - reads 命中优先记为 'state'；只有父级带动时记为 'parent'
 */
export function recomposeTree(tree, changedKeys = []) {
  // TODO(3)
  return { recomposed: [], reasons: {}, skipped: 0, total: 0 };
}

/**
 * TODO(4)：静态校验组件树，尽早暴露依赖图错误。
 * 校验项：
 * - 节点必须是对象，id 是非空字符串，且全树唯一
 * - reads 若存在，必须是非空字符串组成的数组
 * - skippable 若存在，必须是 boolean
 * - children 若存在，必须是数组
 * 失败抛 TypeError，message 带上节点 id 或位置；成功返回 true。
 */
export function validateTree(tree) {
  // TODO(4)
  return false;
}

/**
 * TODO(5)：端到端模拟一次状态变化。
 * - 先 diffState(prev, next) 得到 changedKeys
 * - 再 recomposeTree(tree, changedKeys)
 * - 返回 { changedKeys, recomposed, reasons, skipped, total }
 *
 * 这对应真实场景：点击「加入购物车」后 setState，观察哪些 Composable 被标记为失效。
 */
export function simulateStateChange(tree, prev, next) {
  // TODO(5)
  return { changedKeys: [], recomposed: [], reasons: {}, skipped: 0, total: 0 };
}
