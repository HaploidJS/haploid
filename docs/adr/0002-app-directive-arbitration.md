# ADR-0002 · 应用指令仲裁与 UNLOAD 锁定

- 状态：Accepted
- 关联提交：`15b9e74`

## 背景

`App` 的 start/stop/update/unload 各自复制了“等待在途 promise → 按 `#latestDirective` 取消或继续”的前奏，中断判定散落 34 处。

## 决策

1. 仲裁抽到 `src/AppCoordinator.ts`：`decideAfterWait`（reenter / cancel）与 `assertNotInterrupted`（阶段边界抛 interrupted）。
2. `AppDirective.UNLOAD` 一旦设置即**不可逆**：start/stop/update 直接拒绝，状态最终落 `NOT_LOADED`。
3. 公开 `AppAPI` 形状不变；错误文案与 `interrupted` 标志逐字保留。

## 后果

- 四个方法退化为“设指令 → 交给协调器 → 执行 stage”，时序只有一处可读、可单测。
- “unload 后不得再启动”成为显式契约（此前靠散落的 if 维持）。
