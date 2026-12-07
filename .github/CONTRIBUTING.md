# 贡献指南（Contributing）

感谢你考虑为 **京东夺宝岛搜索增强（JD-Auction-Search）** 做出贡献。本文件说明参与开发、测试和提交 Pull Request 的方式。

## 开始之前

- 阅读 [README.md](../README.md)，了解项目定位、双产物与功能边界。
- 设计类变更先查阅 [docs/spec.md](../docs/spec.md)、[docs/check_list.md](../docs/check_list.md) 与唯一任务来源 [docs/tasks.md](../docs/tasks.md)。
- 重要功能或破坏性变更，先在 Issue 中说明动机与影响面，再更新任务和规范文档后实现。
- 安全问题不要公开开 Issue，按 [SECURITY.md](./SECURITY.md) 私下报告。

## 开发环境

```bash
npm install              # 安装开发依赖（jsdom 用于冒烟测试）
npm run lint             # ESLint，要求 0 error / 0 warning
npm test                 # jsdom 全链路冒烟测试
npm run build:all        # 同时构建油猴脚本与 MV3 扩展 zip
npm run check:userscript # 校验构建出的 .user.js 元数据与挂载
npm run verify           # 完整门禁（CI 使用同一套命令）
```

要求 Node.js 18+。仓库使用 npm，`package-lock.json` 必须随依赖变更一起提交。

## 分支与提交

仓库只有 `main` 一个长期分支。请从 `main` 切出短期分支：

| 分支 | 用途 |
|---|---|
| `main` | 生产代码，保持可发布 |
| `feat/<topic>` | 新功能 |
| `fix/<topic>` | 缺陷修复 |
| `docs/<topic>` | 文档与 SEO 内容 |
| `chore/<topic>` | 构建、依赖、工作流维护 |

提交信息使用 Conventional Commits：

```text
<type>: <description>

[可选正文]

[可选页脚]
```

类型：`feat` / `fix` / `docs` / `refactor` / `style` / `test` / `chore` / `perf`。描述不超过 50 字符，动词开头，不以句号结尾。

## 版本号与发布

唯一版本源是仓库根目录 [`VERSION`](../VERSION)。**不要手工修改** `package.json`、`manifest.json`、`metadata.json` 或 README 中的版本字段；它们由同步脚本维护。

```bash
npm run version:check  # 只读校验所有版本槽位是否一致
npm run version:sync   # 按 VERSION 同步到全部项目文件
node scripts/bump-version.js X.Y.Z  # 发布节点写入 VERSION 并同步
```

规则：

- 日常 PR 不改版本号；版本号只在发布节点变更。
- 修复 / 文档 / 重构默认 patch；新增功能 minor；破坏性变更 major。
- 发布前更新 `CHANGELOG.md` 的对应小节，并在 `docs/releases/vX.Y.Z.md` 准备发布说明。
- 发布工作流只上传当前版本 zip 与 `.user.js`，并创建 annotated tag 与 GitHub Release。

当前版本见 [`VERSION`](../VERSION)；完整规范见 [docs/version-management.md](../docs/version-management.md)。

## 代码质量

- 源码文件超过 **200 行**时按职责拆分；新增文件必须登记到 `manifest.json` 的 `content_scripts`，构建脚本会校验遗漏。
- 环境差异只能放在 `src/platform/`；其余模块不得直接访问浏览器扩展 API。
- 关键逻辑写中文注释；函数超过 20 行考虑拆分；不要遗留 `console.log` / `debugger`。
- UI 变更需说明对 Shadow DOM、设计令牌和移动端宽度的影响。
- 提交前跑 `npm run verify`，确保 lint、测试、双产物构建与用户脚本校验全部通过。

## 提交 Pull Request

1. 从 `main` 切出分支并提交改动；
2. 向 `main` 发起 PR，标题遵循提交规范；
3. PR 描述包含：变更摘要、动机、测试命令与结果、影响的文件或产物；
4. 勾选 PR 模板中的审查清单；
5. 至少一位维护者 approve 后 squash merge。

## 行为准则

参与本项目即表示你同意遵守 [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)。
