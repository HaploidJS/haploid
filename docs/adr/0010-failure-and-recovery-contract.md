# ADR-0010 · 失败后的状态语义与恢复路径

- 状态：Accepted

## 背景

子应用在任一阶段超时/失败后进入 `SKIP_BECAUSE_BROKEN`，而 `App.start()` 对该状态直接拒绝。此前该行为只有代码分支，没有成文契约。

## 决策

1. `SKIP_BECAUSE_BROKEN` 是**终止态**：不允许再次 `start()`，避免在半初始化状态上继续。
2. 恢复途径显式化：
    - 加载期失败且消费者通过 `encounterLoadingSourceCodeFailure` 返回 `retry`，进入 `LOAD_ERROR`，可重试 `start()`；
    - 其它阶段失败：由容器销毁该 app（`unregisterApp` / `destroy`）后**重新注册**，而不是隐式重置。
3. 不提供隐式 `reset()`：隐式重置会把半初始化的 Chrome/Lifecycle 留在不确定状态；重建是更可推理的路径。
4. 错误始终通过事件暴露：`loaderror`/`starterror`/`stoperror`/`updateerror`/`appactivateerror`，调用方据此决定重试或重建。

## 后果

- 失败处理可预测；宿主可据此实现“失败重建”策略（常见做法是重建容器或重新注册 app）。
- 文档（advanced/timeouts）需说明该契约，测试锁定 `SKIP_BECAUSE_BROKEN` 拒绝启动的行为。
