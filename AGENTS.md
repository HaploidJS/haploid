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
- 单测存在**既有的一类失败**：`Cannot find global exported object in ...`（`LoadFromEntryPlugin` / `LoadFromAssetsMapPlugin` 等全局导出演染用例），依赖并发时序，单次运行失败数在 1~7 间波动；升级依赖前后表型一致，非回归。
- **E2E**：Cypress，baseUrl `http://localhost:10810/`；`scripts/boot-server.mjs` 托管 `e2e/` 并把 `haploid.(cjs|esm|system|umd).(min|dev).js(.map)` 重写到 `dist/`。`e2e/sdk-references/*` 与 `e2e/app-options/chrome-options/externals` 是独立 workspace，由 `npm run build:e2e` 构建。

## 源码布局

- `src/index.ts` 是公开 API 唯一入口：所有类型在此 re-export，内置插件以副作用 import 注册——**新增插件必须在此 import**。
- `src/tapable/` 是 vendored JS；`src/**/*.js` 与 `src/tapable/` 被 eslint/prettier 忽略，不按 TS 规则修改。
- Rollup 输出 `cjs/esm/system/umd` × `dev/min` 共 8 个产物到 `dist/`，同时产出 `types/src` 声明；banner 自动注入 package.json 的 name/version。
- `src/web-components.ts` 提供 `registerWebComponents()` custom element 封装。

## 提交

- commitlint：conventional，type ∈ `release/perf/ci/feat/fix/docs/style/refactor/test/revert/chore`，subject 至少 10 个字符。
- pre-commit：lint-staged（`*.ts` → prettier + `eslint --fix`；`*.{js,md}` → prettier）。
