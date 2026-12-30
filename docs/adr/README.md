# Architecture Decision Records

本目录记录 haploid 的关键架构取舍。新增 ADR 时请在下方索引追加一行。

| 编号                                              | 标题                         | 状态                         |
| ------------------------------------------------- | ---------------------------- | ---------------------------- |
| [0001](0001-global-export-detection.md)           | 全局导出探测：调用内闭合快照 | Accepted                     |
| [0002](0002-app-directive-arbitration.md)         | 应用指令仲裁与 UNLOAD 锁定   | Accepted                     |
| [0003](0003-activation-generation.md)             | 激活代际：唯一令牌，最新者胜 | Accepted                     |
| [0004](0004-lifecycle-short-circuit.md)           | 生命周期短路与 fns.call 契约 | Accepted                     |
| [0005](0005-reroute-veto-and-dispatch.md)         | 路由 veto 语义与延迟派发     | Accepted（派发策略待形式化） |
| [0006](0006-universal-factory-conflict-policy.md) | universal 工厂的冲突策略     | Accepted                     |
| [0007](0007-app-api-boundary.md)                  | AppAPI 稳定面与内部面分离    | Accepted                     |
| [0008](0008-global-keys-and-router-dispose.md)    | 全局劫持面与 Router dispose  | Accepted                     |
| [0009](0009-sandbox-isolation-options.md)         | 沙箱隔离选项评估（iframe）   | Accepted（iframe 另立项）    |
| [0010](0010-failure-and-recovery-contract.md)     | 失败状态语义与恢复路径       | Accepted                     |
| [0011](0011-event-bus.md)                         | 事件管道收敛到 EventBus      | Accepted                     |
| [0012](0012-mount-ledger.md)                      | 挂载事实由 Lifecycle 记账    | Accepted                     |
| [0013](0013-public-surface-closure.md)            | 公开 interface 必须自闭合    | Accepted                     |
| [0014](0014-asset-resolution.md)                  | 资产解析：一份 module        | Accepted                     |
| [0015](0015-navigation-cycle.md)                   | 导航协议沉进 NavigationCycle | Accepted                     |
| [0016](0016-in-flight-order.md)                    | 指令等待顺序成为一张表   | Accepted                     |
| [0017](0017-navigation-readiness.md)               | 导航就绪由周期保证       | Accepted                     |
| [0018](0018-directive-prologue.md)                 | 指令前奏与指令枚举归位   | Accepted                     |
| [0019](0019-container-registry.md)                 | 容器注册表的不变量       | Accepted                     |
| [0020](0020-web-component-events.md)               | web components 的事件镜像 | Accepted                    |
| [0021](0021-app-state-admission.md)                | 状态准入与失败计划       | Accepted                     |
| [0022](0022-hook-event-table.md)                   | hook 与 event 的显式桥接表 | Accepted                   |
| [0023](0023-host-resources.md)                     | 宿主资源登记表           | Accepted                     |
| [0024](0024-reflected-properties.md)               | 伪元素的反射属性表       | Accepted                     |
| [0025](0025-esm-in-sandbox.md)                     | 沙箱里的 ES 模块         | Accepted                     |
| [0026](0026-container-diagnostics.md)              | 容器的决策可诊断         | Accepted                     |
| [0027](0027-shared-dependencies.md)                | 共享依赖                 | Accepted                     |
| [0028](0028-app-hub.md)                          | 应用之间的信道           | Accepted                     |
