# ADR-0021 · 状态准入与失败计划

- 状态：Accepted

## 背景

`App` 的三条指令各自用一段 `switch (this.state)` 声明"哪些状态不可能到达"，
这些分支全部标了 `istanbul ignore`——**主动放弃测试**。ADR-0010 的失败契约
（`SKIP_BECAUSE_BROKEN` 终态、恢复只能注销重注册）因此只能以散文表达，
三处失败处理各写一遍（中断于 mount → unmount + `NOT_MOUNTED`；
失败于 mount → unmount + `SKIP_BECAUSE_BROKEN`；失败于 load → 重试钩子决定）。

## 决策

1. `AppState` 移到 `src/AppState.ts`（与 `AppDirective` 一样），让 `AppCoordinator`
   能在不反向导入 `App` 的前提下使用它。
2. `AppCoordinator.admit({directive, state, startingInFlight, waitWhenStop, subject})`
   是一张纯表：返回 `reject(reason)` / `resolve` / `proceed`。三个 `switch` 与
   三处 `istanbul ignore` 全部消失。
3. `AppCoordinator.planFailure({directive, state, interrupted})` 返回 `keep` /
   `unmount+state` / `state` / `load-failure`；`App` 只负责执行计划
   （unmount、改状态、发 `*error` 钩子）。
4. 停止时 `waitForLoadingOrBootstrappingWhenStop` 只在 `LOADING_SOURCE_CODE` /
   `BOOTSTRAPPING` 下被调用（此前每次 stop 都会调）。

## 后果

- 非法迁移与失败契约**可断言**：`AppCoordinator.spec.ts` 新增 19 条用例，
  覆盖每个指令 × 每个状态。
- `App.ts` 的三个失败处理收敛成 `#failStart/#failStop/#failUpdate` 三个方法。
- 行为不变：15 个 `App/*.spec.ts` 全部保持绿色。
