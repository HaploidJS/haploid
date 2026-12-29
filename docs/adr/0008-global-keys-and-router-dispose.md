# ADR-0008 · 全局劫持面与 Router dispose 契约

- 状态：Accepted

## 背景

Router 为了统一接管导航，会改写 `history.pushState/replaceState` 与 `window.addEventListener/removeEventListener`；各 universal 单例又在宿主 window 上放置带命名空间的键。此前没有任何卸载路径，测试或宿主切换场景无法恢复原状。

## 已登记的全局键（新增必须在此登记）

| 键                                                                                                                        | 归属                                       |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `__HAPLOID_ROUTER__` / `__HAPLOID_ATOMIC__` / `__HAPLOID_APP_LOAD_ATOMIC__`                                               | universal 单例（constant.ts）              |
| `__HAPLOID_RESOURCE_MANAGER__` / `__HAPLOID_GLOBAL_EXPORT_RESOLVER__` / `__HAPLOID_DOWNLOADER__` / `__HAPLOID_DEV_TOOL__` | 同上                                       |
| `__HAPLOID_GLOBAL_MAP_*__`                                                                                                | 跨 bundle 的 Map 存储名（ensureGlobalMap） |
| `__HAPLOID_MAP__*`                                                                                                        | Map 根节点键（动态避开占用）               |
| `__POWERED_BY_HAPLOID__`                                                                                                  | 注入给子应用的 env 标记                    |
| `__HAPLOID_EVAL_ENV__$n` / `__HAPLOID_EVAL_CTX__$n`                                                                       | ScopedEvaluator 私有 eval 上下文键         |
| `__HAPLOID_DISABLE_DEADLOOP_DETECT__`                                                                                     | 死循环检测开关（测试用）                   |
| `__HAPLOID_MAX_LOAD_CONCURRENCY__`                                                                                        | 只读：并发加载上限（宿主设置，haploid 不写） |

| `haploid-pretending-style`（宿主 `document.head` 上的 `<style>`）                                                          | 伪元素显示规则，首次构造 shadow document 时注入，可撤销 |
| `custom-element:haploid-{html,head,title,body,script,link}`                                                                | 6 个自定义元素，不可撤销 |

全局补丁登记表本身不占用新的 window 键：它存放在 `__HAPLOID_GLOBAL_MAP_*__` 之下，
因此多个 bundle 共享同一份登记。

## 决策

1. 安装与卸载成对：`Router.install()` / `Router.dispose()`；`dispose()` 依次恢复监听器捕获（Dispatcher）与 history 方法（Interceptor），并清空消费者与事件总线。
2. 恢复顺序固定为 **Dispatcher → Interceptor**，保证 interceptor 移除自身监听时 `window.removeEventListener` 已是原生实现。
3. 拦截器自身的 popstate/hashchange 监听**先于** Dispatcher 安装注册，避免被延迟捕获集吞掉。
4. 测试环境需要干净全局面时调用 `dispose()`；新增任何 `__HAPLOID_*` 全局键必须在本表登记。
5. **所有**对宿主的改动都登记在 `utils/globalPatches.ts`（安装 + 卸载成对），因此"haploid 改了我页面上的什么"是可枚举的；登记表随宿主 window 共享，多 bundle 不会互相踩踏。
6. 宿主 API（history / addEventListener）只捕获**一次**：捕获者是唯一会改写它的那一方（Interceptor / Dispatcher），其余模块复用其导出值。
7. Chrome 侧的 eval 键随 `Chrome.close()` 一起释放：键留在 window 上（避免旧求值读到新 app 的 env），但不再持有该 app 的 env 与 shadow window。

## 后果

- 支持宿主切换、多实例场景与可重复的测试环境；`install()` 可随时再次启用。
- 全局面显式化，便于审计对宿主的侵入程度。
- 登记表是新增全局键的唯一入口：`getGlobalPatchIds()` / `getGlobalPatchKeys()` 可直接断言。
