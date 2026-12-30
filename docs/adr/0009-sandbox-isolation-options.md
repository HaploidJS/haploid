# ADR-0009 · 沙箱隔离选项评估（proxy / BOM 影子层 / iframe）

- 状态：Accepted（本决定：短期以 BOM 影子层为主线，iframe 作为可选项单独立项）

## 背景

haploid 对子应用的隔离有两层：`sandbox` 代理模式（`WindowNode` + Proxy）与默认的 BOM 影子层（`NodeProxy`/`DocumentShadow` + `ScopedEvaluator` 间接 eval）。企业选型常问“是否支持 iframe 级隔离”。

## 对比

| 方案                   | DOM/事件一致性                     | 隔离强度                                             | 成本                                                  |
| ---------------------- | ---------------------------------- | ---------------------------------------------------- | ----------------------------------------------------- |
| proxy 沙箱（现状可选） | 高                                 | 中：`with`/eval 逃逸面由 `escapeKeys` 约束           | 低                                                    |
| BOM 影子层（现状默认） | 高                                 | 中：全局键受命名空间约束，document/window 为影子对象 | 中                                                    |
| iframe                 | 低（跨 frame 通信、样式/滚动割裂） | 高                                                   | 高：DOM 挂载、事件桥接、keep-alive/预加载语义都要重做 |

## 决策

1. 继续以 **BOM 影子层**为默认、`sandbox` 代理为可选，不隐式引入 iframe。
2. iframe 隔离作为**独立提案**：需要明确的威胁模型、性能预算与 keep-alive/preload 兼容性评估后再实施；当前仅在本文登记触发条件（合规要求强隔离、宿主无法接受任何全局共享）。
3. 将全局键控制在 `__HAPLOID_*` 命名空间（见 ADR-0008），并把 `escapeKeys` 写入部署建议，降低影子层逃逸面。

## 补充决定（2026-12-29）

沙箱模式下的 ESM 此前只打印一句警告就退回宿主 realm 求值——`import()` 由宿主文档的模块加载器执行，
顶层 `window` 就是宿主 window，BOM shadow 层的隔离对 ESM 完全失效。

决定：**fail closed**。`ShadowESEngine.execESMScript` 直接 reject（错误信息说明原因），
而不是静默降级；`ESEngine` 的 interface 也写明契约——"要么在自己的 realm 里求值，要么 reject"。

后续（见 [ADR-0025](0025-esm-in-sandbox.md)）：无 import 的 ESM 入口通过"转成经典脚本 +
同步求值"在 shadow 里跑起来了；带 import 的模块仍然拒绝，真正支持它需要 iframe realm。

## 后果

- 保持 DOM 一致性与调度性能优势；隔离强度叙事需面向客户明确说明。
- 若未来启用 iframe 模式，将是破坏性的运行时形态变化，需要单独版本规划。
