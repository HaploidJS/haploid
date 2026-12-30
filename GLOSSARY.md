# 词汇表

haploid 的领域语言。写代码、写文档、提 issue 时用这里的词，而不是同义词。

## 应用与容器

| 术语 | 含义 | 代码 |
| --- | --- | --- |
| **应用（App）** | 一个被容器托管的子应用，拥有自己的生命周期与 DOM | `App` |
| **应用 API（AppAPI）** | 插件作者能看到的应用的稳定面（只读状态、hooks、load/update、事件），**不含** start/stop/unload | `AppAPI`，见 [ADR-0007](docs/adr/0007-app-api-boundary.md) |
| **容器（Container）** | 托管一组应用、决定何时激活它们的宿主 | `Container` / `ManualContainer` / `RouterContainer` |
| **浏览器环境（Chrome）** | 一个应用自己的 window/document 影子层，装着它的 DOM 与脚本 | `Chrome` |
| **模块转换（ESM transform）** | 把一个 ES 模块转成经典脚本，好让它在 shadow 里同步求值；带 import 的模块拒绝 | `chrome/ESEngine/transformEsm`，见 [ADR-0025](docs/adr/0025-esm-in-sandbox.md) |
| **生命周期（Lifecycle）** | 应用的 bootstrap/mount/unmount/update 四个阶段及其记录 | `Lifecycle` |
| **事件总线（EventBus）** | 所有对外事件的唯一出口；吞掉监听器的异常，并把 hooks 桥接成事件 | `utils/EventBus` |

## 指令与激活

| 术语 | 含义 | 代码 |
| --- | --- | --- |
| **指令（Directive）** | 对应用下达的一次动作：start / stop / update / unload。同一时刻只有最新指令有效 | `AppDirective`，见 [ADR-0002](docs/adr/0002-app-directive-arbitration.md) |
| **中断（interrupted）** | 一个阶段因为新指令而提前放弃，不是失败 | `AppError.interrupted` |
| **在途工作（in-flight work）** | 一个指令留下的、还没结束的 promise；新指令要先等它 | `InFlightWork` |
| **准入（admission）** | 一个状态允不允许一条指令开始；非法迁移可断言 | `AppCoordinator.admit`，见 [ADR-0021](docs/adr/0021-app-state-admission.md) |
| **失败计划（failure plan）** | 一条指令失败后该进哪个状态；`SKIP_BECAUSE_BROKEN` 终态 | `AppCoordinator.planFailure` |
| **激活（activation）** | 把一个应用挂到容器根节点上的过程 | `Container.activateAppByName` |
| **激活代际（activation generation）** | 一次激活的令牌；await 之后若出现更新的代际，本次激活让位 | `createClaimArbiter`，见 [ADR-0003](docs/adr/0003-activation-generation.md) |
| **导航代际（navigation generation）** | 一次导航的令牌；被否决的导航不占用代际，因此不影响前一个 | `createReserveArbiter` |
| **激活请求（activation request）** | 容器与它的子类之间传递的"要激活谁、从哪来"的请求 | `ActivationRequest` |
| **重定向（reroute）** | 一次导航引发的重新裁决：哪些应用该被激活 | `Router.reroute` |
| **导航周期（navigation cycle）** | 一次导航从被提出到它的延迟事件被派发的全过程 | `router/NavigationCycle` |
| **否决（veto）** | 消费者否决一次导航，或要求改道到另一个 URL | `RerouteConsumer` |
| **消费者（consumer）** | 路由的参与者：对每次导航表态，并在导航被放行后动手 | `RerouteConsumer` |
| **就绪（domReady）** | 容器为一次导航完成激活的信号；周期保证批准的导航终会派发事件 | `NavigationCycle.Readiness` |

## 挂载

| 术语 | 含义 | 代码 |
| --- | --- | --- |
| **挂载账本（mount ledger）** | Lifecycle 对"挂载过没有、还欠一次 unmount 没有"的唯一记账 | `Lifecycle.hasEverMounted` / `Lifecycle.needsUnmount` |
| **挂起（suspend）** | keep-alive 模式下用 suspend 代替 unmount；应用仍然占着 DOM | `AttachDOMPlugin` |
| **恢复（resume）** | keep-alive 模式下用 resume 代替 mount | `AttachDOMPlugin` |

## 路由与全局

| 术语 | 含义 | 代码 |
| --- | --- | --- |
| **导航（navigation）** | URL 或 history state 的一次变化 | `router/types` |
| **延迟派发（delayed dispatch）** | 导航事件先被扣住，等消费者投票通过后再放行 | `router/DelayedEventDispatcher` |
| **全局补丁（global patch）** | haploid 对宿主 window/history 的一次改动，登记了安装与卸载方式 | `utils/globalPatches`，见 [ADR-0008](docs/adr/0008-global-keys-and-router-dispose.md) |
| **宿主资源（host resource）** | 一个 app 在宿主 window 上占着的定时器、XHR、observer、abort controller；销毁时统一释放 | `chrome/BOM/HostResources`，见 [ADR-0023](docs/adr/0023-host-resources.md) |
| **决策（decision）** | 容器对"激活哪个应用"给出的结论：activated / no-app / vetoed / redirected / superseded / failed | `Container.diagnostics`，见 [ADR-0026](docs/adr/0026-container-diagnostics.md) |
| **共享依赖（shared dependency）** | 宿主声明、整个宿主只加载一次的依赖；按 `{ src, global }` 描述，应用通过 `require` 拿到 | `utils/sharedDependencies`，见 [ADR-0027](docs/adr/0027-shared-dependencies.md) |
| **信道（channel）** | 应用之间消息的通道；消息带发送者，应用卸载即退订 | `utils/hub`，见 [ADR-0028](docs/adr/0028-app-hub.md) |
| **资产（assets）** | 一个应用的脚本与样式 | `AssetsMap` |
| **入口（entry）** | 应用的资源入口：URL、HTML、JS、JSON | `AppEntry` |
