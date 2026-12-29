# ADR-0014 · 资产解析：一份 module，两条入口

- 状态：Accepted

## 背景

应用加载资源有两条路径：`assetsMap` 选项（宿主直接给资产表）与 `entry`（先取入口，
入口可能是 HTML / JS / JSON）。两条路径各自实现了一遍"资产表 → 节点"：

- `ignoreAsset` 过滤在两个插件里逐字重复；
- `toAbsolutePath` 的基准不一致：`assetsMap` 路径把 js 绝对化到宿主页面，却把 css
  原样留下；`entry` 路径把两者都绝对化到入口的 url；
- `resolveAssetsFromEntry` 就地改写调用方的 `entry.url`（`entry.url = entry.url.trim()`），
  看起来像纯函数其实不是；
- 两个插件 tap 同一个 bail hook，谁先注册谁赢，但这条优先级没有写下来。

两边覆盖率都在 96% 以上，所以这些分歧不会被现有测试发现。

## 决策

1. 新增 `utils/assets.ts`，它是唯一知道"资产怎么变成节点"的地方：
   - `buildAssetNodes(assetsMap, baseHref?)`：选出入口脚本、决定脚本类型、把 url 绝对化；
   - `buildDocumentAssetNodes(documentElement, baseHref)`：HTML 入口的节点构造（此前在
     `resolveAssetsFromEntry` 里另写一份）；
   - `filterIgnoredAssets(nodes, ignoreAsset?)`：丢弃被忽略的资产；
   - `ResolvedAssets`：一个入口解析结果的类型名（此前是 10 字段匿名类型），
     **格式是判别字段**——`js` / `json` / `html` 三条分支各自只带自己的字段，
     调用方 switch 格式而不是读 flag（`isHTML` 那一套已经删除）。
2. 两条路径都走它。相对 url 的基准显式化：**入口的资产以入口的 url 为基准，宿主给的
   资产表以宿主页面的 url 为基准**。
3. `resolveAssetsFromEntry` 不再改写调用方的 `entry`；`entry.url` 的 trim 变成局部值。
4. 优先级写下来：`assetsMap` 与 `entry` 同时存在时，`assetsMap` 优先（内置插件的注册
   顺序即 bail hook 的顺序）。

## 后果

- **行为变化**：宿主给的 `assetsMap` 中的相对 css 现在会被绝对化（此前只有 js 被绝对化）。
  绝对 url 不受影响；相对 css 的解析基准从"应用文档的 base"变成"宿主页面的 url"。
- 两条路径对同一份资产表产出相同的节点，由 `plugins/__tests__/assets-parity.spec.ts`
  对拍固定——这条测试此前无法通过。
- 资产规则集中在一个 module：改"哪些脚本是入口脚本"或"怎么绝对化"只有一处。
