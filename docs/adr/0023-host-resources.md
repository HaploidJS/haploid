# ADR-0023 · 宿主资源登记表

- 状态：Accepted

## 背景

`WindowNode` 把"这个 app 还在宿主 window 上占着什么"写在三个地方：七个字段声明、
构造函数里的七段填充、`onDestroy` 里的七个 `forEach + splice`（其中三个还各自包着
`try/catch`）。资源清单与释放逻辑靠人肉保持一致，漏一个就泄漏一个。

## 决策

1. 新增 `src/chrome/BOM/HostResources.ts`：一个 `Map<value, release>`。
   - `track(value, release)`：占用；
   - `forget(value)`：资源自己结束了（不释放）；
   - `releaseAll()`：按插入顺序释放全部，**单个释放抛错不会挡住其余**。
2. 七个 `patch*` 不再各持一个数组，统一 `track`；`onDestroy` 只剩一句
   `this.#resources.releaseAll()`。
3. `fetch` 的 abort controller 与 XHR 的 `forget` 语义保持不变：前者完成即忘记，
   后者 `loadend` 即忘记。

## 后果

- "这个 app 占了宿主什么"只有一个答案；destroy 不可能漏掉某一类。
- 三段 `try/catch` 收敛成登记表里的一条策略。
- 新增 `HostResources.spec.ts`：全部释放、忘记、单个抛错不影响其余。
