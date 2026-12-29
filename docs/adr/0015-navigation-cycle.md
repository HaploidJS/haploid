# ADR-0015 · 导航协议沉进 NavigationCycle

- 状态：Accepted

## 背景

消费者（`RerouteConsumer`）的 interface 直接拿到两个裸 controller：

```ts
accept(descriptor: RerouteDescriptor): Promise<unknown>;
// descriptor.cancelOneVoteVeto.veto() / .pass(url)
// descriptor.domReadyCounter.count()
```

于是每个消费者都必须知道协议本身：谁先投票、投票后要不要等结果、DOM 什么时候算就绪。
配套的实现也有同样的问题：

- `OneVoteVeto.isFinalVetoed()` 返回 `true | string[]`——同一个值既是布尔又是重定向列表；
- `Counter` 与 `OneVoteVeto` 都只服务这一个协议；
- `NavigationHistory` 只是 `MinesweeperQueue` 的转发（`top` 与 `current()` 返回同一个东西）；
- `RerouteDescriptor` 与 `router/types.ts` 里的 `CancelableEventRecord` 各自定义了一份同形的记录。

ADR-0005 把"派发策略待形式化"列为遗留项。

## 决策

1. `src/router/NavigationCycle.ts` 拥有一次导航的完整协议：问消费者、收集决定、
   确认或取消导航、等 DOM 就绪后派发延迟事件。
2. 消费者的 interface 变成：

   ```ts
   accept(navigation: RouterNavigation, context: RerouteContext): Promise<void>;
   ```

   `RerouteContext` 只有三件事：`vote(decision)`（表态）、`outcome`（所有消费者表态后的结果）、
   `domReady()`（DOM 就绪）。
3. **消费者先表态，再（可选）等结果，然后才动手**。这样"被否决的导航不会碰到消费者的副作用"
   这一语义被保留：否决由别的消费者提出时，本消费者不会激活应用。
4. 不表态的消费者视为"放行"（自动表态），与旧实现一致。
5. 删除 `OneVoteVeto`、`Counter`、`NavigationHistory`、`RerouteDescriptor`；
   `Router` 直接使用 `MinesweeperQueue`；`DelayedEventDispatcher` 复用
   `router/types.ts` 的 `CancelableEventRecord`。

## 后果

- 消费者 interface 不再暴露协议内部：没有 controller，没有"必须恰好调用一次"的要求。
- `true | string[]` 变成 `NavigationOutcome { vetoed, redirectUrls }`——可命名、可测试。
- **行为变化**：一个"先否决再抛错"的消费者现在按"坏掉的消费者"处理（不否决，也不拖住事件）；
  旧实现里否决会保留下来。正常消费者不受影响。
- `Router.reroute()` 从 70 行降到 20 行左右：协议在 `NavigationCycle` 里，Router 只处理
  历史队列与改道。
- 旧的 `RerouteDescriptor` / `OneVoteVeto` / `Counter` / `NavigationHistory` 的测试被
  `NavigationCycle` 自己的 spec 取代。
