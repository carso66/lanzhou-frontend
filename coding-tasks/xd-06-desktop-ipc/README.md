# xd-06-desktop-ipc｜Electron / Tauri 主渲染进程 IPC 路由

> 对应课程：跨端与大前端课程 · 第六篇《Electron / Tauri 桌面端实战》
> 预计用时：50 分钟（时间盒 30–60 分钟）
>
> 零第三方依赖：无需 `npm install`，断网可跑，只用 Node.js 内置的 `node --test`。

## 任务背景

StarMall 桌面收银端基于 Electron 开发。上线前安全评审发现三个问题：

- 渲染进程里任意页面都能 `ipcRenderer.invoke('fs:delete', path)`，一个被 XSS 注入的营销页就能删掉本地订单缓存；
- 前端同学把回调函数直接塞进 IPC payload，主进程收到 `An object could not be cloned`，整个窗口白屏；
- 同一个通道，A 窗口能调、B 窗口不该调，但代码里只写了一层 `ipcMain.handle`，没有按窗口做权限区分。

这一篇讲桌面端的主进程 / 渲染进程边界。渲染进程默认是**不可信来源**：即使开了 `contextIsolation` 和 `sandbox`，preload 暴露出去的每个通道仍然是攻击面。工程上必须把三件事做在主进程：**通道白名单、发送者权限、payload 序列化与 schema 校验**。

> 本任务**不依赖 Electron / Tauri、不启动真实窗口**，练的是 IPC 路由模型。真实框架还涉及 `contextBridge`、`ipcMain.handle`、Tauri 的 `invoke_handler` 与 capability 配置；本题把它们收敛成「注册表 + 消息入口」两个纯函数，逻辑与生产代码同构。

## 学习目标

- 理解渲染进程不可信，主进程必须自己做授权而不是信任前端；
- 用「域:动作」命名通道，并建立按发送者过滤的白名单；
- 实现 Structured Clone / JSON 边界的序列化校验（函数、undefined、循环引用、宿主对象）；
- 用 schema 做最小的入参类型校验，脏数据不进入 handler；
- 设计统一错误码，让 IPC 失败可观测、可控，而不是让异常穿透主进程。

## 操作步骤

1. 打开 `src/ipc.mjs`，先读顶部通道注册项与返回结构，跑 `npm test` 看红。
2. **TODO(1)** `assertSerializable`：递归校验，错误信息带路径；用「进入时加入、返回时移除」的集合识别真正的循环引用。
3. **TODO(2)** `createRegistry`：校验 channel 命名、allow、schema 类型、handler；重复 channel 抛 `RangeError`。
4. **TODO(3)** `authorize`：通道不存在、sender 非法都返回 `false`；`'*'` 放行，否则查白名单。
5. **TODO(4)** `listChannelsFor`：按注册顺序返回该发送者可调用的通道，供设置页 / 调试面板展示。
6. **TODO(5)** `handleMessage`：按注释的 8 步顺序校验，任何失败都返回统一错误对象，绝不向外抛异常；handler 抛错收敛为 `HANDLER_ERROR`。
7. 全绿后对照 `solution/ipc.mjs`，重点看「授权检查」为什么放在序列化检查之前。
8. 在测试里补一个「同一个 payload 对象被两个字段共享但不成环」的用例，确认不会被误判为循环引用。

## 验收标准

```bash
cd coding-tasks/xd-06-desktop-ipc
npm test   # 13 个 test 全部通过
```

- [ ] 合法通道能注册，重复 channel 抛 `RangeError`，非法命名 / allow / schema / handler 抛 `TypeError`；
- [ ] 白名单按发送者生效，`'*'` 放行，未知通道与空 sender 返回 `false`；
- [ ] `listChannelsFor` 按注册顺序过滤；
- [ ] 普通嵌套数据可序列化，函数、undefined、NaN、BigInt、Date、循环引用被拒绝且错误信息带路径；
- [ ] 合法调用返回 handler 结果与 `{ id, channel, sender }` 上下文；
- [ ] 未注册通道返回 `CHANNEL_NOT_FOUND`；
- [ ] 越权发送者返回 `FORBIDDEN`，handler 不执行；
- [ ] schema 缺字段 / 类型不符返回 `INVALID_PAYLOAD`；
- [ ] 不可序列化 payload 返回 `INVALID_PAYLOAD`；
- [ ] handler 抛错返回 `HANDLER_ERROR`，主进程不崩溃；
- [ ] 缺 id / channel / sender / payload 返回 `INVALID_MESSAGE`。

## 提示

- 序列化错误的 `message` 要带路径（如 `payload.cb`），线上排查时这比「not serializable」有用得多。
- 授权检查放在序列化与 schema 之前：未授权的发送者不应该有能力让主进程去解析它的 payload。
- 错误码的顺序就是测试的顺序：先 `INVALID_MESSAGE`，再 `CHANNEL_NOT_FOUND`，再 `FORBIDDEN`，最后才是 payload 相关。

## 思考题

1. 为什么「前端已经限制了按钮只给管理员看」不能替代主进程授权？如果攻击者直接打开 DevTools 或在渲染进程执行脚本，按钮层的限制还能拦住什么？
2. Electron 使用 Structured Clone，Tauri 走 serde / JSON 序列化。两者对 `undefined`、`Date`、`Map`、循环引用的处理有什么差异？本题为什么选择「最保守的 JSON 子集」作为契约？
3. 白名单应该按窗口、按角色，还是按「窗口 + 当前登录用户」？如果同一个窗口在用户切换后权限要变化，注册表应该如何设计才不会留下旧权限？

## 参考答案

参考答案在 `solution/ipc.mjs`：

```bash
cp solution/ipc.mjs src/ipc.mjs && npm test
# 验证后请恢复 TODO 版本再交给学员
```
