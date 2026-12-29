# ADR-0019 · 容器注册表的不变量

- 状态：Accepted

## 背景

`Container` 用 `#appsProxy` 包装注册数组：只有经过代理的 `push/splice/...` 才会发
`appregisteredchange`，而 `RouterContainer` 的"注册后重新裁决"完全依赖这个事件。
但 `protected get appsOtherThanAPI()` 把**原始数组**交给了子类，不变量只写在注释里，
全仓库也没有任何测试断言这个事件。另外 `getHotVisitApps()` 首次调用后缓存，而 LRU
每次 `afterstart` 都在 touch，列表永远不会刷新。

## 决策

1. `appsOtherThanAPI` 返回**冻结的快照**（`Object.freeze([...this.#apps])`）：
   子类拿到的是副本，运行时的 push 也改不到容器内部；改数组的路径只有一条。
   名字直接从 `#apps` 派生，`#appNameRegistry`（同一事实的第二份记录）删除；
   同一批内的重名由批内 Set 兜住。
2. `afterstart` 里 touch 之后把 `#hotKeys` 置空：热访问列表跟着 LRU 失效。
3. 新增 `Container/appregisteredchange.spec.ts`：注册、批量注册、注销、以及
   `RouterContainer` 因此重新裁决，各一条。

## 后果

- "改数组必须走代理"由类型与测试兜底，不再只靠注释。
- 热访问列表不再过期（`preload: 'auto'` 的第二次注册能拿到最新的热访问集合）。
