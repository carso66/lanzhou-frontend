// StarMall NestJS 模块依赖图与切面链（Node 第五篇：NestJS 工程化）
//
// 不安装 @nestjs/*，用纯对象模拟 Nest 的两块核心机制：
//   1. 模块图：imports 构成有向图，必须先解析依赖模块，再解析自己；
//   2. DI 容器：provider 声明 deps，容器按依赖递归实例化，模块内单例；
//      一个模块只能注入「自己的 provider」或「直接 import 的模块 exports 出来的 provider」。
// 再往上一层，把一次请求经过的五层切面串起来：
//   中间件 -> 守卫 -> 拦截器(before) -> 管道 -> 处理器 -> 拦截器(after) -> 异常过滤器。
//
// 模块描述：
//   {
//     name: 'OrderModule',
//     imports: ['DbModule'],
//     providers: { ORDER_SERVICE: { deps: ['ORDER_REPO'], create: (repo) => ({ repo }) } },
//     exports: ['ORDER_SERVICE'],
//   }

export class DiError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DiError';
  }
}

export class ForbiddenError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ForbiddenError';
    this.status = 403;
  }
}

/**
 * TODO(1)：模块依赖图拓扑排序。
 * - 校验 modules 是数组、每个模块有非空 name、imports 是数组
 * - 模块名重复 -> DiError(`duplicate module name: X`)
 * - import 了不存在的模块 -> DiError(`unknown module "X" imported by "Y"`)
 * - 循环依赖 -> DiError，消息形如 `circular module dependency: A -> B -> A`
 * - 返回模块名数组：被依赖的模块排在前，同一层按声明顺序稳定输出
 * - 不修改入参
 */
export function resolveModuleOrder(modules) {
  throw new Error('TODO(1): resolveModuleOrder 尚未实现');
}

/**
 * TODO(2)：计算每个模块可见的 provider。
 * - 返回 Map<模块名, { own: Map<token, provider>, visible: Map<token, provider> }>
 * - own 是本模块 providers；visible = own + 直接 import 模块的 exports
 * - exports 只能导出本模块自己的 provider，否则 DiError(`module "M" exports unknown provider "T"`)
 * - provider 必须有 create 函数，deps 必须是数组（省略视为 []）
 * - 注意：不向上透传（A import B import C，A 看不到 C 的 export）
 */
export function collectProviders(modules) {
  throw new Error('TODO(2): collectProviders 尚未实现');
}

/**
 * TODO(3)：DI 容器。
 * - createContainer(modules) 复用 collectProviders 的可见性规则
 * - get(moduleName, token)：返回实例；provider 找不到 ->
 *     DiError(`provider "T" is not available in module "M"`)
 * - 依赖递归解析：provider.deps 在「声明它的模块」上下文里解析
 * - 同一个 (模块, token) 只实例化一次（模块内单例）
 * - provider 循环依赖 -> DiError(`circular provider dependency: M:A -> M:B -> M:A`)
 * - trace() 返回按实例化完成顺序排列的 'Module:Token' 数组
 * - has(moduleName, token) 判断是否可见
 */
export function createContainer(modules) {
  throw new Error('TODO(3): createContainer 尚未实现');
}

/**
 * TODO(4)：五层切面执行链。
 * spec = { middleware, guards, interceptors, pipes, handler, filter }：
 *   middleware: [{ name, use(ctx, next) }]，必须先执行完中间件再进入守卫
 *   guards:     [{ name, canActivate(ctx) => boolean }]，false 时抛 ForbiddenError
 *   interceptors:[{ name, before?(ctx), after?(ctx, result) }]，before 正序，after 逆序
 *   pipes:      [{ name, transform(value, ctx) }]，依次转换 ctx.params
 *   handler:    (value, ctx) => result
 *   filter:     (error, ctx) => result | undefined（返回 undefined 表示继续抛出）
 * - ctx.trace 若存在就复用，否则新建；每次进入阶段 push：
 *     `mw:name`、`guard:name`、`interceptor:name:before`、`pipe:name`、`handler`、
 *     `interceptor:name:after`、`filter`
 * - 返回最终结果（after 可以替换结果）
 * - 中间件不调用 next 视为短路，后续阶段不执行
 */
export async function runNestPipeline(spec = {}, ctx = {}) {
  throw new Error('TODO(4): runNestPipeline 尚未实现');
}
