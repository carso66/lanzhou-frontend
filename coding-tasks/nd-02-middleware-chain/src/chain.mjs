// StarMall 中间件链路模拟（Node 第二篇：Express 5 / Koa 洋葱模型）
//
// 本任务不启动 HTTP 服务，也不安装 express / koa：把中间件抽象成纯函数，
// 用返回值与执行轨迹（trace）来断言「顺序、错误冒泡、next 语义」。
//
// 两套模型的差异：
//   Koa 洋葱：await next() 之前的代码正序进入，之后的代码逆序返回；
//            同一层重复调用 next() 直接报错（防止下游执行两次）。
//   Express 线性：注册顺序就是执行顺序，next() 只向前走、不回头；
//            next(err) 跳过后面所有普通中间件，直到遇到错误中间件；
//            错误中间件再 next() 则回到普通链路继续（恢复），next(err2) 继续冒泡。
//
// 约定：
//   - 普通中间件：(ctx, next) => void | Promise<void>
//   - 错误中间件：(err, ctx, next) => void | Promise<void>（Express 里靠 4 个参数区分）
//   - 只有调用 next() 才会继续；不调用就代表短路（响应已结束）。

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

/**
 * TODO(1)：Koa 洋葱模型。
 * - 入参是中间件函数数组，返回 dispatch(ctx)
 * - 每层拿到 (ctx, next)；await next() 后继续执行本层剩余代码
 * - 同一层第二次调用 next() 必须以 Error('next() called multiple times') reject
 * - 中间件同步抛错 / 返回 rejected Promise 都要向上一层冒泡
 * - dispatch 返回的 Promise 在整条链路走完后 resolve
 */
export function composeOnion(middlewares) {
  throw new Error('TODO(1): composeOnion 尚未实现');
}

/**
 * TODO(2)：Express 5 线性模型。
 * 返回 app：
 *   app.use(fn)        注册普通中间件
 *   app.useError(fn)   注册错误中间件
 *   app.handle(ctx)    执行链路，返回 Promise<{ status, body, error, log }>
 * 语义：
 *   - 按注册顺序执行；没有错误时错误中间件被跳过
 *   - next() 继续下一层；next(err) 跳到下一个错误中间件
 *   - 错误中间件调用 next()（无参数）后，恢复执行它后面的普通中间件
 *   - 不调用 next() 视为短路，后面的中间件不再执行
 *   - 没有任何中间件设置 status 时默认 404；错误一路冒泡到末尾则 status=500 且 error 为该错误
 */
export function createExpressApp() {
  throw new Error('TODO(2): createExpressApp 尚未实现');
}

/**
 * TODO(3)：鉴权顺序审计（纯函数）。
 * registrations 是「按注册顺序」排列的数组：
 *   { kind: 'guard', name: 'auth', protects: ['/admin'] }      // protects 省略表示全局
 *   { kind: 'route', name: 'PATCH /admin/price', path: '/admin/price', needs: ['auth'] }
 * 规则：
 *   - 只有「注册在该路由之前」且路径覆盖该路由的 guard 才有效
 *   - protects 按路径前缀匹配：'/admin' 覆盖 '/admin' 与 '/admin/users'，不覆盖 '/administrator'
 *   - 返回 [{ route, path, missing }]，missing 是缺失的 guard 名（保持 needs 顺序）
 *   - 未知 kind 抛 TypeError
 */
export function auditAuthOrder(registrations) {
  throw new Error('TODO(3): auditAuthOrder 尚未实现');
}
