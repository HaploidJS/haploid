# ADR-0025 · 沙箱里的 ES 模块

- 状态：Accepted

## 背景

`import()` 由宿主文档的模块加载器执行，模块的顶层 `window` 就是宿主 window。ADR-0009 的
BOM shadow 层对 ESM 完全失效：沙箱里的 ESM 拿着宿主的全局对象跑，隔离等于没有。

第四轮把"打印警告后静默退回宿主 realm"改成 **fail closed**（直接 reject）。安全上正确，
但功能上是回退：ESM 入口 + `sandbox: true` 的应用从"能跑（不安全）"变成"起不来"。

根因是**时序**：非 ESM 脚本靠"临时把 shadow 的 globals 铺到真实 window 上、跑完再撤"
来隔离，而 `import()` 的求值发生在覆盖被撤掉之后。

## 决策

1. 新增 `src/chrome/ESEngine/transformEsm.ts`：把一个模块转成**经典脚本**——
   保留声明，把 `export default` / `export <declaration>` / `export { a, b as c }`
   收集成一个返回的 exports 对象。
2. `ShadowESEngine.execESMScript` 先转换、再在 shadow 的 globals 覆盖生效期间
   **同步**求值（`ScopedEvaluator.evaluateReturning`），于是模块看到的 `window` 是 shadow ✓。
3. 转换器**刻意保守**：带 `import`（含动态）、`import.meta`、`export *`、re-export 的模块
   直接拒绝，错误信息说明原因与两条出路（打成无 import 的单文件，或关掉沙箱）。
   打包后的 ESM 入口正是"无 import"的形态，所以常见路径是通的。
4. `SimpleESEngine` 与 `ShadowESEngine` 共享同一套 ESM hook（环境覆盖）。

## 后果

- 沙箱 + 无 import 的 ESM 入口可以运行，且隔离是真的：用例断言模块里
  `window.__SANDBOX_LEAK__ = 1` 之后宿主 window 没有这个键、shadow 有。
- 带 import 的 ESM 在沙箱里仍不可用——但现在是**加载前就给出可执行的错误**，
  而不是静默丢到宿主 realm。
- 真正支持带 import 的模块需要 iframe realm（ADR-0009 的另一个立项）或运行时模块加载器，
  不在本轮范围。
