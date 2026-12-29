# ADR-0012 · 挂载事实由 Lifecycle 记账

- 状态：Accepted

## 背景

"这个应用挂载过没有？"有两个互相独立的答案：

- `App.unload()` 倒序扫描 `lifecycle.history`，找最后一个成功的 `unmount` 与任意
  `mount` 记录，判断"还欠一次 unmount 没有"；
- `AttachDOMPlugin` 用闭包里的 `everMounted` 标志回答同一个问题。

两者可以不一致（例如 mount 失败、补偿性的 unmount 也失败时），而且
`LifecycleAPI.history` 把内部可变数组原样交给调用方，谁都能改。

## 决策

1. 挂载事实由 **Lifecycle** 记账，对外只读：
   - `hasEverMounted`：挂载阶段至少成功过一次（bail hook 接管也算）；
   - `needsUnmount`：还有一条 `mount` 记录没有被成功的 `unmount` 抵消。
2. `App.unload()` 改用 `needsUnmount`；`AttachDOMPlugin` 改用 `hasEverMounted`，
   删掉自己的闭包标志。
3. `history` 改为只读快照（每次返回新的数组与新的记录对象），不再外泄内部数组。

## 后果

- 挂载事实只有一处记账：keep-alive 的 resume/suspend 判定与 unload 的补偿性 unmount
  不再各算各的。
- `needsUnmount` 的语义是"记录层面还欠一次 unmount"，因此 keep-alive 挂起中的应用
  在 unload 时仍会真正 unmount 一次——这与旧行为一致（旧的扫描也是这个语义）。
- `history` 的类型收紧为 `readonly LifecycleHistory[]`，且每次访问返回新数组；
  这是对公开 interface 的收紧，读取行为不变。
