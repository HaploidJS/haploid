# ADR-0004 · 生命周期短路与 fns.call 契约

- 状态：Accepted
- 关联提交：`b3571b7`

## 背景

Lifecycle bail hook（bootstrap/mount/unmount/update）的“返回任意非 `undefined` 即接管、跳过默认实现”是隐式协议，哨兵常量在两个插件各定义一份。

## 决策

1. 导出唯一哨兵 `SKIP_DEFAULT_LIFECYCLE`；判据仍是“返回值非 `undefined`”，旧插件不受影响。
2. `lifecycle.fns.call(fnName, arg, { allowUndefined, onEach })`：两个位置参数改为选项对象。
3. 内置插件（SafeMode / AttachDOM）迁移完成，中英文档同步。

## 后果

- 短路协议显式、可发现；自定义元素属性与文档更新同步落地。
- `fns.call` 参数形态为破坏性变更（此前仅内置插件使用）。
