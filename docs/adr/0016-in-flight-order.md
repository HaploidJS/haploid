# ADR-0016 · 指令等待顺序成为一张表

- 状态：Accepted

## 背景

`App` 的 start/stop/update/unload 各自复制同一段前奏：拒绝 UNLOAD → 设置最新指令 →
按方法专属的顺序检查三个在途 promise → 对不可能的状态拒绝 → 拼 hook 链。ADR-0002 把
"中断判据"抽到了 `AppCoordinator`，但**"哪个在途 promise 先等"的顺序仍然散在四处**，
它的唯一文档是 `App.ts` 里一段 25 行的注释。

四段顺序并不相同：

| 指令   | 先等                                   | 看了状态之后再等 |
| ------ | -------------------------------------- | ---------------- |
| start  | updating → starting → stopping         | —                |
| stop   | stopping → updating                    | starting         |
| update | updating → starting → stopping         | —                |
| unload | unloading → updating → starting → stopping | —            |

## 决策

1. 新增 `src/InFlightWork.ts`：
   - `InFlightWork` 是一个应用**在途工作**的四个槽位（starting/stopping/updating/unloading）；
   - `WAIT_ORDER` 是上面那张表，是唯一知道"哪个 promise 赢"的地方；
   - `firstInFlight(directive, work)` / `secondInFlight(directive, work)` 返回要等的
     promise（或 null）。
2. `App` 的四个方法各自退化成一次查表；顺序表由 `InFlightWork` 的 spec 直接断言。
3. 四个 promise 字段（`#startingPromise` 等）合并成 `App` 里的一个 `#work` 对象。
4. **保留** stop 的两段等待：先看状态、再等 starting。合并成一段会改变
   "在 MOUNTING 状态下 stop 会拒绝"这一行为。

## 后果

- 顺序是可读、可测的一张表；`App.ts` 里 25 行的时序注释由表的注释与 spec 取代。
- 四个方法各自少了一段手写的等待级联。
- **没有**改变任何时序：表逐字复刻了四处原有的顺序，`App` 的 13 个 spec 全部保持绿色。
- 状态准入（哪个状态允许新建 promise）仍然留在各指令自己的 `switch` 里：它是每条指令
  自己的契约，做成数据表只会让代码更难读。
