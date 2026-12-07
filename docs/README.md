# docs 文档与素材

本目录是项目文档集与展示素材的统一位置。

| 文档 | 用途 |
|------|------|
| [`spec.md`](./spec.md) | 项目规范（功能、架构、技术约定、版本历史） |
| [`version-management.md`](./version-management.md) | 版本号唯一来源、关联关系、变更流程与一致性校验规范 |
| [`check_list.md`](./check_list.md) | 发布前验收清单（不维护任务状态） |
| [`tasks.md`](./tasks.md) | 唯一任务来源（未完成 / 剩余任务与历史归档） |
| [`prototype-review.md`](./prototype-review.md) | 原型评审（信息架构 / 核心流程 / 交互一致性 / 视觉可用性 / 代码组织）与改进优先级（不维护任务状态） |
| [`seo/`](./seo/) | SEO/GEO：优化前基线、仓库 About/Topics 单一事实源、Wiki 源文件 |
| [`releases/`](./releases/) | 每个版本的结构化 Release 说明（发布工作流直接读取） |

## screenshots/

在 `docs/screenshots/` 放置以下扩展运行截图（PNG，建议 1280×720 或 800×600）：

| 文件名 | 内容 | README 引用 |
|--------|------|-------------|
| `search.png` | 搜索框输入关键词、结果面板实时过滤 | 效果预览·搜索过滤 |
| `empty.png` | 无匹配商品时的空状态提示 | 效果预览·空状态 |
| `history.png` | 聚焦搜索框显示的历史记录下拉 | 效果预览·搜索历史 |

> 注：`search.png` / `empty.png` / `history.png` 为真实扩展运行截图（在 `1paipai.jd.com` 夺宝岛列表页实拍），
> 风格与扩展红色令牌 #e1251b 一致，已用于 README 效果预览。

> 截图请勿包含个人隐私或登录信息。截图替换任务统一记录在 [`tasks.md`](./tasks.md)（T-RELEASE-03），本页不维护任务状态。

## social-preview-1280x640.jpg

GitHub 社交预览图（1280×640，JPEG < 1 MB），用于仓库分享卡片与 GitHub Pages 的 `og:image`。源图为 `social-preview.png`（1376×768），裁切版本由构建前的素材流程生成。

上传与仓库元信息配置记录见 [`tasks.md`](./tasks.md)（T-RELEASE-01 / T-RELEASE-02），本页不维护任务状态。

## SEO / GEO 资源

- [`seo/README.md`](./seo/README.md)：优化方案、前后对比、关键词矩阵与上线后观测口径。
- [`seo/baseline.json`](./seo/baseline.json)：优化前审计基线（score 29）。
- [`seo/after.json`](./seo/after.json)：优化后审计结果（score 100）。
- [`seo/repo-meta.json`](./seo/repo-meta.json)：About 描述与 Topics 的单一事实源。
- [`seo/wiki/`](./seo/wiki/)：GitHub Wiki 源文件（Home / Installation / How-It-Works / FAQ / Limits / Contributing / Sidebar / Footer）。
- 仓库根目录：`llms.txt`、`robots.txt`、`sitemap.xml`、`.nojekyll`、`CITATION.cff`。
