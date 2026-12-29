# ADR-0007 · AppAPI 的稳定面与内部面分离

- 状态：Accepted

## 背景

`App` 类同时承担内部编排（start/stop/update/unload）与对外契约。`AppAPI`（`app.api`）历史上刻意不暴露 start/stop/unload，Container 则通过具体类使用内部方法，seam 仅靠约定维持。

## 决策

1. `AppAPI` 是**插件作者的稳定面**：只读状态、hooks、load/update 与事件；不含 start/stop/unload。
2. `App` 具体类是**容器内部面**：Container/RouterContainer 与 web-components 使用其完整生命周期方法。
3. 该边界写入 `App.api` 的文档注释，并在此记录，避免未来把内部方法“顺手”加进 `AppAPI`。

3. `App.api` 与 `Lifecycle.api` 由 `utils/freezeProjection.ts` 生成：一个 helper 把一组
   getter 变成 frozen 投影，投影机制不再在两个类里各写一遍。

## 后果

- 公开契约保持窄小，破坏性升级更少；内部演进不受 `AppAPI` 约束。
- 若确有插件需要启停控制，应先评估以 hooks/事件形式暴露，而不是扩大 `AppAPI`。
