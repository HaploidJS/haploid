# 发版流程

haploid 的发版是**本地改版本 + 推 tag + 建 GitHub Release**，CI 在 Release 发布时把它发到 npm。

## 前置条件

|          | 要求                                                       |
| -------- | ---------------------------------------------------------- |
| npm 账号 | 2FA 已开启（npm 对发布强制要求）                           |
| 发布方式 | **Trusted Publishing**（OIDC）——见下面的"为什么不用 token" |
| `main`   | CI（`check-build.yml`）全绿                                |
| 工作区   | 干净，与 `origin/main` 同步                                |

## 为什么不用 token

npm 正在分阶段关闭"绕开 2FA 的 token"（classic / automation token）：

| 时间                 | 这类 token 不能再做的事                      |
| -------------------- | -------------------------------------------- |
| 2026-07-31（已生效） | 创建/删除 token、改 maintainer、管理组织成员 |
| **2027-02-28**       | **不能再直接发布**                           |

GitHub 的 changelog 定的日期是 2027-02-28，而 npm 自己的 access-token 文档还写着 January 2027——**按更早的那个规划**。

现在的发布用 OIDC 身份（`id-token: write`），仓库里**不存任何长期 token**。要让 npm 认这个身份，包必须先登记这个 workflow：

```bash
npm trust github haploid --repo HaploidJS/haploid --file publish-npm.yml --allow-publish
```

- 文件名**大小写敏感**，且必须指向**真正执行 publish 的那个 workflow**（`publish-npm.yml`）。
- `--allow-publish` 一定要带：2026-09-03 之后新建的 trusted publisher 默认**只能 stage**。
- 登记有 **2 天有效期**：加完必须尽快完成一次真实发布，否则配置自动过期。

## 版本号与 dist-tag

| tag 形态                  | npm dist-tag | 用途                              |
| ------------------------- | ------------ | --------------------------------- |
| `v2.1.0`                  | `latest`     | 正式版                            |
| `v2.1.0-beta.1`           | `latest`     | 预发布（bumpp 用 `-beta.N`）      |
| `v2.1.0-next.20240101.10` | `next`       | 下一版的试验版（tag 里含 `next`） |

CI 按 tag 里是否含 `next` 来选 dist-tag。

## 发版步骤

### 1. 在本地准备

```bash
git checkout main
git pull --ff-only
npm ci
```

### 2. 跑发版脚本

```bash
npm run release
```

它依次做三件事：

1. `npm run lint` —— prettier + eslint（**会改文件**，注意看 diff）。
2. `npm run build` —— `prebuild` 先 clean + 跑全量单测，rollup 出产物，`postbuild` 再跑 E2E。
   这一步很慢（十分钟量级），但它就是发版前的验收。
3. `npm run update-version` —— `bumpp` 改 `package.json` / `package-lock.json` 的版本号，
   跑 `npm run changelog` 更新 `CHANGELOG.md`，然后提交
   `release: publish vX.Y.Z`，**并在同一个提交上打 tag `vX.Y.Z`**。

`bumpp` 默认按 `package.json` 的版本升 patch；要升 minor/major：

```bash
npx bumpp --execute="npm run changelog" --commit "release: publish v%s" --all --minor
```

### 3. 检查发版提交

```bash
git show --stat HEAD        # 应当只有 CHANGELOG.md、package.json、package-lock.json
git tag --points-at HEAD    # 应当有 vX.Y.Z
```

### 4. 推送

```bash
git push origin main
git push origin vX.Y.Z
```

### 5. 建 GitHub Release

在 GitHub 上为这个 tag 建一个 Release 并发布（**发布 Release 才会触发 CI**；只推 tag 不会）。

CI 随后：

- 用 OIDC 身份向 npm 换发布权；
- `npm publish --access public --tag latest|next --provenance`。

### 6. 验证

```bash
npm view haploid version
npm view haploid dist-tags
npm view haploid@2.1.0 dist.attestations  # 应当有 provenance 证明
```

再确认 GitHub Release 上 CI 是绿的。

## 出错了怎么办

- **发布没发生**：去 Actions 看 `publish-npm` 的日志。常见错误见下。
- **版本发错了**：npm 上**已发布的版本不能删掉**（72 小时内可以 unpublish）。常规做法是
  `npm deprecate haploid@2.1.0 "有严重问题，请升级到 2.1.1"` ✓，再发一个补丁版 ✓。
- **tag 打错了**：删掉远端 tag 重来（`git push origin :refs/tags/vX.Y.Z`），但**已经发出去的版本
  就收不回来了** ✓。

## 故障排查

| 现象                          | 原因                                                             | 处理                                                                                             |
| ----------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `ENEEDAUTH`                   | npm < 11.5.1，或没有 `id-token: write`，或 workflow 文件名对不上 | workflow 里升级 npm ✓；确认 `permissions` ✓；确认 trusted publisher 登记的文件名**大小写**一致 ✓ |
| `E422`                        | trusted publisher 的仓库地址不匹配                               | 重新登记，用 `--repo HaploidJS/haploid` ✓                                                        |
| `npm token list` 返回 401     | npm 的已知问题                                                   | 去 npmjs.com 的 Access Tokens 页面看 ✓                                                           |
| 403 / "temporarily suspended" | 账号在 72 小时安全冻结里                                         | 等它自动过期 ✓；若没用过恢复码，联系 npm 支持 ✓                                                  |
| trusted publisher 失效        | 登记后超过 2 天没有发布                                          | 重新登记 ✓                                                                                       |
| 发布成功但 `latest` 没变      | 发了 `next` tag                                                  | 检查 dist-tag ✓                                                                                  |

### 账号被冻结时

npm 对"安全敏感动作"（**用恢复码登录** ✓、**改邮箱** ✓ 等）会施加 **72 小时只读冻结**：
不能发布、不能建 token、不能改包设置，但**能登录** ✓、能 `npm whoami` ✓。

冻结**不能提前解除**，72 小时后自动过期；再用恢复码**不会**延长它。

如果冻结期内你确认**没用过恢复码**，按"账号可能被盗"处理，**立刻联系 npm 支持**，
并在申诉里**逐字引用**那条提示语 ✓（这样才会进账号复核队列 ✓），期间不要再做发布或
publisher 相关的改动 ✓。

**不要把恢复码当 CLI 的 OTP 用** ✓——`npm publish --otp=<recovery code>` 会直接触发这道冻结 ✓。
