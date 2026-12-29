# ADR-0017 · 导航就绪由周期保证

- 状态：Accepted

## 背景

ADR-0015 把一次导航的协议沉进 `NavigationCycle`，但"DOM 就绪"仍由消费者自觉报告：
`Readiness` 按消费者数量计数，只有 `context.domReady()` 会报告。`RouterContainer` 在
veto / redirect / 被取代三个出口都不报告，于是一次"已批准"的导航可能永远不 flush——
正常流程里后一次导航会顺带 flush 前一次的事件，但"重定向到当前 URL"或"没有后续导航"时
事件就留在队列里。

## 决策

1. 报告是**幂等**的：`Readiness.report(index)` 只认每个消费者的第一次报告。消费者和周期
   都可以替同一个消费者报告，不会重复计数。
2. 消费者表态 `{ redirectUrl }` 时，周期替它报告：要改道的消费者不会对导航动手，没有
   什么可等。
3. 被否决的导航**直接返回**：事件已经丢弃，没有可 flush 的东西（此前会等待一个永远不会
   到来的报告，并在 flush 时对已丢弃的事件告警）。
4. `RouterContainer` 在全部四个出口报告就绪（幂等，所以重复无害）。

## 后果

- 保证的边界被如实写出：**每个放行的消费者都必须报告**（redirect 由周期代报）；
  周期不替"沉默的消费者"兜底——它无法区分"稍后会报告"与"永不报告"。
- `Container` 把 `onRootReady` 挂在钩子链的 `finally` 上：宿主的一个 tap 抛错不再让导航静默卡死。
- 消费者 interface 不再带一条协议义务：`accept(navigation, context)` 只表态与（可选地）
  报告。
- 新增测试：重定向不报告也会 flush、双重报告只算一次、被否决的导航不 flush 也不告警。
