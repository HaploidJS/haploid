# ADR-0018 · 指令前奏与指令枚举归位

- 状态：Accepted

## 背景

ADR-0016 把"哪个在途 promise 先等"抽成了表，但四条指令仍各自复制一段前奏：
拒绝 UNLOAD → 设置最新指令 → 造 `waitToX` 闭包。同时 `toDirectiveName()` 在 8 处把
`AppDirective` 强转成字符串联合——枚举的值本来就是那个字符串；`start` 的错误处理里
`if (err.interrupted)` 还连着写了两遍（前一遍只打日志）。

## 决策

1. `AppDirective` 移到自己的模块 `src/AppDirective.ts`：指令协议（`AppCoordinator` 的
   判据、`InFlightWork` 的顺序表）可以直接用它，不需要从 `App` 反向导入。
2. `AppCoordinator` 的 `latestDirective` / `continueWith` / `interrupts` 改用枚举，
   `toDirectiveName` 与 `DirectiveName` 一起删除。
3. 新增 `App#beginDirective()`：一条指令的前奏（拒绝 UNLOAD → 设指令 → 返回"等待之后
   该做什么"）只有一处；`continueWith` 与 `subject` 由各指令自己给。
4. `start` 的两处 `if (err.interrupted)` 合并。

## 后果

- 四个方法各自少 ~10 行，8 处强转归零，死分支消失。
- 零行为变化：13 个 `App/*.spec.ts` 全部保持绿色。
- `AppDirective` 仍从 `src/App.ts` re-export，`index.ts` 改为从 `AppDirective.ts` 导出。
