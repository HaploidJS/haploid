# ADR-0001 · 全局导出探测：调用内闭合快照

- 状态：Accepted
- 关联提交：`bc4183e`

## 背景

`GlobalExportResolver.resolve(evalScript, src, global)` 需要回答“脚本在 window 上新增了哪个全局属性”。原实现把首/次/末属性记在**模块级可变变量**里，并且只在枚举序列的**前两项或最后一项**中寻找变化。

## 决策

1. 快照由单次 `resolve` 调用私有持有（`takeGlobalSnapshot`），不留模块级状态。
2. 判定改为**整窗口可枚举键集合的差集**，不依赖枚举顺序。
3. 回退链固定为：实时新增 → `src` 哈希缓存 → 抛 `Cannot find global exported object in ...`。

## 后果

- 修复了长期波动的 1~7 个失败（新增属性落在枚举中间时漏检），以及并发 app 互相覆盖快照的隐患。
- 每次 resolve 需要 O(属性数) 构建 Set；相对脚本执行开销可忽略。
- 缓存仍按 `src` 哈希共享，行为对调用方不变。
