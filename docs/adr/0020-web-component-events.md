# ADR-0020 · web components 的事件镜像

- 状态：Accepted

## 背景

`ContainerElement` 把容器与应用的事件手抄成 DOM `CustomEvent`：容器 8 个、应用 16 个，
共 24 处 `fireEvent(...)`。容器或应用加一个事件就要改三个文件；事件镜像与
`attributeChangedCallback` 完全没有测试（`web-components.ts` 语句覆盖 72%）。
另外 `current` 属性在连接后既激活应用、又警告"这个属性连接后不生效"。

## 决策

1. 事件镜像改成两张表：`CONTAINER_EVENT_MIRROR` 与 `APP_EVENT_MIRROR`，键是事件名、
   值是载荷映射。类型是 `{ [K in keyof EventMap]: ... }`，所以**加事件漏掉一行会编译不过**。
2. `mirrorEvents()` 按表把事件转发到目标元素。
3. `attributeChangedCallback`：`current` 是唯一在连接后仍然生效的属性——它激活应用并
   **直接返回**，不再顺带警告；其它属性仍然警告。

## 后果

- 加一个事件只改一处（表），且漏改会被类型发现。
- `current` 的行为自洽。
- 覆盖率 72% → 89%，新增 5 条用例（容器事件、应用事件、`current` 生效、其它属性警告）。
