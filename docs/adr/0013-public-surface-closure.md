# ADR-0013 · 公开 interface 必须自闭合

- 状态：Accepted

## 背景

`src/index.ts` 导出的类型引用了 `AppDirective`、`AppError`、`RerouteConsumer`、
`RouterNavigation`，而这四个名字都没有从入口导出。插件作者读到
`app.latestDirective` 却无法命名它的类型，也无法 `instanceof AppError`，
更无法构造一个 `RerouteConsumer` 注册给 router。

## 决策

1. **入口导出的类型所引用的每一个类型名，都必须能从入口 import。**
   当前缺失的 `AppDirective`、`AppError`、`RerouteConsumer`、`RerouteDecision`、
   `RerouteContext`、`NavigationOutcome`、`RouterNavigation`、`IgnoreAsset`、
   `AppEntry`、`EntryType` 补齐。
2. `App` 具体类仍然只以 type 导出（它是容器内部面，见 ADR-0007）；
   `AppDirective` 是 enum，作为值导出。
3. 用一条 spec 钉住这条规则：`src/__tests__/PublicSurface.spec.ts` 从入口导入这些
   名字。类型级断言在编译期生效（ts-jest 做类型检查），因此漏导出会让测试挂掉。

## 后果

- 公开面可命名、可构造；插件作者与读代码的 agent 都不必猜。
- 这条规则可被测试守住，不需要靠评审记忆。
- 未来新增导出类型时，`AppAPI`/`AppEvent`/`Router` 的签名里出现的新类型名
  同样必须从入口导出。
