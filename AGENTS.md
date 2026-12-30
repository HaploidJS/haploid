# AGENTS.md — haploid

微前端框架库，兼容 single-spa 的生命周期模型；发布为 npm 包 `haploid`。

## 环境与安装

- Node `>=22`（`engines` + `.npmrc` 的 `engine-strict=true`），npm workspaces 含 3 个 `e2e/` 下的 webpack 示例。
- 安装用 `npm ci`；需要连 workspace 一起引导时用 `npm run bootstrap`。

## 命令的耦合关系（最重要）

`package.json` 的 scripts 本身不完整，构建链路由 npm 生命周期串起来：

- `npm run build` = `prebuild`（clean + **全量单测**）→ rollup 构建 → `postbuild`（**E2E**）。本地只想起构建时用 `npm run build --ignore-scripts`。
- `npm test` 只是 `npm run build` 的别名，同样触发前后钩子；单独跑单测用 `npm run test:unit`。
- CI（`.github/workflows/check-build.yml`）刻意拆开：`prebuild` → `build --ignore-scripts` → `build:e2e`。
- 发布：`npm run release` = lint + build + `update-version`（bumpp + conventional-changelog）。

## 测试

- **单测**：Jest + ts-jest，jsdom 环境，`*.spec.ts` 位于 `src/**/__tests__/`。`scripts/run-unit.mjs` 起在 10810 的静态服务托管 `mocks/`，支持 `?delay/?retry/?content/?headers` 控制响应；`jest.config.mjs` 把 `http://localhost:10810/*` 映射到 `mocks/*`。需要网络 fixture 时优先往 `mocks/` 加文件。
- 全局导出探测（`GlobalExportResolver.resolve`）的快照是**单次调用私有**的：`utils/global-prop.js` 用整窗口可枚举键集合做差集，不依赖属性枚举顺序，也不留模块级状态。给测试用 window 造全局名时，脚本内要用**自包含的唯一表达式**（如随机串），不要把 spec 里的变量插值进被执行的代码。
- **E2E**：Cypress，baseUrl `http://localhost:10810/`；`scripts/boot-server.mjs` 托管 `e2e/` 并把 `haploid.(cjs|esm|system|umd).(min|dev).js(.map)` 重写到 `dist/`。`e2e/sdk-references/*` 与 `e2e/app-options/chrome-options/externals` 是独立 workspace，由 `npm run build:e2e` 构建。首次使用需 `npx cypress install && npx cypress verify`；只跑单个 spec 用 `node scripts/run-e2e.mjs --spec <pattern>`。
- 单测只匹配 `src/**/__tests__/**/*.spec.ts`；一次看全量结果用 `node scripts/run-unit.mjs --no-bail`（默认 `--bail`）。
- 覆盖率使用 V8 provider；`coveragePathIgnorePatterns` 不要写裸 `.js`（正则会误伤路径里的 “haploidjs”）；新增源码应有对应用例。

## 源码布局

- `GLOSSARY.md` 是领域词汇表（App/Container/Chrome/指令/挂载账本/导航周期…），写代码与文档时用那里的词；`docs/adr/` 记录架构取舍，改动前先读相关的 ADR。
- `src/index.ts` 是公开 API 唯一入口：所有类型在此 re-export，内置插件以副作用 import 注册——**新增插件必须在此 import**。入口导出的类型所引用的每个类型名都必须能从入口 import（`src/__tests__/PublicSurface.spec.ts` 钉住这条规则）。
- 几个"一个概念一个 module"的地方：`src/utils/EventBus.ts`（事件管道 + hook→event 桥接）、`src/InFlightWork.ts`（指令等待顺序表）、`src/router/NavigationCycle.ts`（一次导航的协议）、`src/utils/globalPatches.ts`（全局补丁登记，安装/卸载成对）、`src/utils/assets.ts`（资产表 → 节点）。
- `src/tapable/` 是 vendored JS；`src/**/*.js` 与 `src/tapable/` 被 eslint/prettier 忽略，不按 TS 规则修改。
- Rollup 输出 `cjs/esm/system/umd` × `dev/min` 共 8 个产物到 `dist/`，同时产出 `types/src` 声明；banner 自动注入 package.json 的 name/version。
- `src/web-components.ts` 提供 `registerWebComponents()` custom element 封装。

## 发版

流程、前置条件与故障排查见 [`docs/release.md`](./docs/release.md)。要点：`npm run release`
会 lint、跑完整构建（单测 + E2E）、用 `bumpp` 改版本号与 CHANGELOG、提交
`release: publish vX.Y.Z` **并打上同名 tag**；随后推 tag、建 **GitHub Release**（发布
Release 才触发 CI）——CI 用 **Trusted Publishing**（OIDC）发布，仓库里不存 npm token。

## 提交

- commitlint：conventional，type ∈ `release/perf/ci/feat/fix/docs/style/refactor/test/revert/chore`，subject 至少 10 个字符。
- pre-commit：lint-staged（`*.ts` → prettier + `eslint --fix`；`*.{js,md}` → prettier）。
