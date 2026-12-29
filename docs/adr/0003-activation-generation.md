# ADR-0003 · 激活代际：唯一令牌，最新者胜

- 状态：Accepted
- 关联提交：`3c86a1e`

## 背景

Container 用 name 比较、RouterContainer 用自增序号分别实现“await 之后若出现更新的激活则让位”，两套机制无法区分**同名连续激活**。

## 决策

1. 统一为 `utils/ActivationArbiter` 的唯一代际令牌，但**两种风格各自一个工厂**：
    - `createClaimArbiter()`：`claim(label)` 进入即占用新一代（Container 使用）；
    - `createReserveArbiter()`：`reserve()` + `confirm()` 通过自身检查后才占用（RouterContainer 使用）。
   两种风格共享一个内部计数器，但 interface 上不再并排出现——调用方拿不到自己不用的方法。
2. 同名 app 的连续两次激活也会正确让位（后者胜，前者 rejected）。
3. `noappactivated` 在仲裁判定**之前**发出，保证每次导航都有事件；过期请求只是不再重复挂载。

## 后果

- 竞争语义单一来源，`Container.cancel-*` 与 `Router/*` 用例共享。
- 同名连续激活的行为变化已同步到 `activate-app.spec.ts`。
- 通知类事件不再因仲裁丢失。
