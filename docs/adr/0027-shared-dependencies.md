# ADR-0027 · 共享依赖

- 状态：Accepted

## 背景

两个应用都用 React 时，各自加载一份。宿主能做的只有"自己加载一次、再通过 `externals` 递进去"，
而 `externals` 原本是**按应用**声明的、文档里没有、也只覆盖 UMD 的 `require`。
"整个宿主只加载一次"这件事没有任何机制保证。

## 决策

1. `externals` 的值可以是**共享依赖**：`{ src, global }`——脚本按 URL 加载，加载完读 `global`。
2. 加载按 URL 缓存，缓存放在**宿主作用域**（`__HAPLOID_GLOBAL_MAP_SHARED_DEPENDENCIES__`），
   所以跨应用、跨容器、跨 bundle 都只加载一次。
3. 缓存的是**加载动作**而不是值：同一个 URL 配不同的 `global` 各自读取，不会拿到别人的值。
4. `Chrome` 在**任何脚本执行之前**解析 externals（`load` 与 `executeEntryAndGetLifecycle`
   都会确保），所以入口的 `require("react")` 一定能拿到。
5. `Container` 新增容器级 `externals`，注册时合并进每个应用；应用自己的同名键优先。
6. 脚本元素登记为全局补丁（可撤销）；脚本没有暴露声明的 global 时，加载以一条点名的错误失败。

## 后果

- 宿主一份声明，整个容器的应用共享同一份 vendor；重复加载在机制上被消除。
- 只覆盖 UMD / 走 `require` 的入口。真正的 ESM（`import react from "react"`）需要应用构建时
  externalize 成全局，或走模块加载器（不在本轮范围）。
- 共享依赖的加载是**异步**的，所以它发生在入口执行之前；`Chrome.load` 与
  `executeEntryAndGetLifecycle` 都会等待它。
