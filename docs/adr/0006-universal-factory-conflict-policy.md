# ADR-0006 · universal 工厂的冲突策略

- 状态：Accepted

## 背景

`createUniversalFactory` 生成跨 bundle 共享单例（Atomic/Router/DevTool/GlobalExportResolver），每个实例有版本号，宿主 window 上可能已存在同名对象。

## 决策

1. 默认允许冲突时创建新实例并告警（DevTool / Atomic / GlobalExportResolver）；
2. Router **不允许冲突**（多实例会破坏全局 history 劫持的一致性），版本不符直接抛错；
3. 四个 `getUniversal*` 保留在公开出口，注释标明其为跨 bundle 协调机制而非偶然导出。

## 后果

- 同一宿主下多份 haploid 的行为可预期：Router 强一致，其余组件尽力共享并显式告警。
