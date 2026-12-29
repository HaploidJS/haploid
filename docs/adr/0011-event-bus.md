# ADR-0011 · 事件管道收敛到 EventBus

- 状态：Accepted

## 背景

`App`、`Lifecycle`、`Container`、`Router`、`DevTool` 各自声明一个 `EventEmitter`，
各自手写 `on/once/off`，各自手写一个吞掉监听器异常的 `#emit`；`App` 与 `Lifecycle`
还各自逐字复制了一遍"hook → event"的桥接循环（`/(^before|^after|error$)/`）。
`utils/ProtectedEventEmitter` 只有 interface、没有实现，也没有 spec——一个没有 adapter
的 seam。

## 决策

1. 新增 `utils/EventBus.ts`：
   - `EventBus<Events>` 是抽象基类，提供 `on/once/off`（interface 与
     `ProtectedEventEmitter` 一致），内部持有 emitter；
   - `emit()` 是 protected，且**吞掉监听器抛出的异常**——事件不得弄坏发出它的东西；
   - `bridgeHooksToEvents()` 是唯一的"hook → event"规则：名字匹配
     `/(^before|^after|error$)/` 的 hook 会被转发成同名事件。
2. 五个类改为继承 `EventBus`，删掉各自的 emitter 字段与 `on/once/off/#emit`。
3. `Container` 保留 `on/once/off` 的覆写：容器销毁后注册监听器必须抛错
   （"is destroying or destroyed"），这条规则属于容器，不属于事件管道。

## 后果

- 事件管道的实现只有一份；新增一个事件不再需要改四处。
- `ProtectedEventEmitter` 从"没有 adapter 的 seam"变成真正的 seam。
- 桥接规则只有一处：hook 与 event 的同名关系由 `bridgeHooksToEvents` 保证。
- `emit` 变为 protected：外部无法伪造事件（此前 `#emit` 也是私有的，行为不变）。
