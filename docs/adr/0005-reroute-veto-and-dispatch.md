# ADR-0005 · 路由 veto 语义与延迟派发

- 状态：Accepted（派发策略已形式化，见 [ADR-0015](0015-navigation-cycle.md)）
- 关联提交：`7e0c2b2`、`3c86a1e`

## 背景

Router 劫持 `history`/`addEventListener`，把 popstate/hashchange 延迟到消费者投票之后派发；原实现中一次被 veto 的导航会让**前一个合法导航**过期。

## 决策

1. 机制拆分到 `src/router/`：HistoryInterceptor（劫持 + 死循环检测）、NavigationCycle（一次导航的协议：投票、确认/取消、等 DOM 就绪）、DelayedEventDispatcher（捕获监听器 + 延迟派发）。导航队列由 `MinesweeperQueue` 直接承担。
2. 消费者通过 `reserve()` 先占位、检查通过后 `confirm()`——被 veto 的导航**不占用代际**，因此不影响前一个导航。
3. 只有已批准的事件会被派发；被取消的事件从队列丢弃。

## 后果

- 修复了 veto 误伤前一导航的竞态回归；Router 变为薄 facade，公开 API 不变。
- 延迟派发的时序不变量已由 `NavigationCycle` 形式化，并由 `DelayedEventDispatcher` 的
  属性测试与 `NavigationCycle` 的 spec 固定（见 [ADR-0015](0015-navigation-cycle.md)）。
