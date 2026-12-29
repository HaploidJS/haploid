# ADR-0022 · hook 与 event 的显式桥接表

- 状态：Accepted

## 背景

`bridgeHooksToEvents` 靠一条运行时正则 `/(^before|^after|error$)/` 判断哪些 hook
要桥接成事件，然后 `emit(key as keyof Events, ...)` 强转。编译器无法知道
hook 与 event 是否成对：加一个 `before*` hook 而不加事件会静默发出未声明的事件；
反过来，`AppEvent.unloaderror` 一直是个幽灵（有声明、无 hook、从不触发），
`APP_EVENT_MIRROR` 被类型逼着为它留了一行，唯一的测试是 `it.skip`。

## 决策

1. `bridgeHooksToEvents(hooks, emit, debugName, table)` 增加第四参数：
   `HookEventTable<Hooks, Events> = { [K in keyof Hooks]: K extends keyof Events ? K : null }`。
2. 表里**每个 hook 一行**：有事件孪生就写事件名，没有就写 `null`。类型保证
   "没有孪生却给了事件名"编译不过，而新增 hook 会**强制**新增一行。
3. `App` 用 `APP_HOOK_EVENTS`、`Lifecycle` 用 `LIFECYCLE_HOOK_EVENTS`；
   幽灵事件 `unloaderror` 删除（连带 `APP_EVENT_MIRROR` 的一行与那条 `it.skip`）。

## 后果

- hook 与 event 的对应关系集中在一处、可编译验证，不再依赖命名约定。
- 幽灵事件消失；`hooks-break.spec.ts` 里那条 `it.skip` 换成真正覆盖
  "监听器抛错不会击穿发射者"的用例。
