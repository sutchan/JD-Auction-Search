# SEO / GEO 优化记录（2026-12-07）

> 目标：让仓库页、README、落地页与 Wiki 在传统搜索与生成式引擎中都具备清晰、可引用、可验证的结构。所有指标来自仓库实文件或 GitHub API 实测，不含推算值。

## 一、优化前基线（v1.6.28，2026-12-07）

| 项目 | 优化前 |
|---|---|
| 仓库 About 描述 | `为京东夺宝岛网页版增加商品搜索功能`（14 字，未覆盖油猴 / 扩展 / 聚合） |
| Topics | 9 个：auction / browser-extension / greasemonkey / javascript / jd / jd-auction / shopping / tampermonkey / userscript |
| README 结构 | 10 个 H2，缺「项目速览」「使用说明」「示例」「相关链接」等固定段落 |
| README FAQ | 0 条问答式标题（原为表格式常见问题） |
| 落地页元信息 | title 29 字；description 83 字；无 canonical、Open Graph、Twitter Card、JSON-LD |
| AI 可读资源 | 无 `llms.txt`、`robots.txt`、`sitemap.xml`、`CITATION.cff` |
| Wiki | 未初始化（0 篇） |
| 社交预览图 | `docs/social-preview.png` 1376×768，994 KB（非 2:1） |
| Release 说明 | 仅 CHANGELOG 顶部段落，无安装 / 校验 / 链接结构 |
| 静态审计得分 | 29 / 100（`docs/seo/baseline.json`） |

## 二、优化后结果

| 项目 | 优化后 |
|---|---|
| 仓库 About 描述 | 139 字，覆盖「夺宝岛 / 搜索 / 跨页聚合 / 油猴 / 扩展」；已通过 API 写入线上 |
| Topics | 18 个，新增 `jd-auction-search`、`auction-search`、`cross-page-aggregation`、`product-search`、`keyword-search`、`manifest-v3`、`edge-extension` 等；已写入线上 |
| Homepage | `https://sutchan.github.io/JD-Auction-Search/`（GitHub Pages 已构建） |
| README | 15 个 H2，固定段落齐全；新增项目速览表、7 字段说明、示例、限制表、10 条 FAQ、相关链接表 |
| README_EN | 与中文版结构对齐（Overview / Usage / Examples / Limits / FAQ / Links） |
| 落地页 | title 60 字；description 127 字；canonical、OG、Twitter、SoftwareApplication + FAQPage JSON-LD 齐全 |
| AI 可读资源 | `llms.txt`、`robots.txt`（含 GPTBot / OAI-SearchBot / PerplexityBot 等）、`sitemap.xml`、`CITATION.cff` |
| Wiki | 8 篇已上线（Home / Installation / FAQ / How-It-Works / Limits / Contributing / Sidebar / Footer），与 `docs/seo/wiki/` 逐字一致 |
| 社交预览图 | `docs/social-preview-1280x640.jpg` 1280×640，90 KB（<1 MB） |
| Release 说明 | `docs/releases/v1.6.28.md` 结构化，Release 工作流校验必需段落 |
| 静态审计得分 | 100 / 100（`docs/seo/after.json`） |
| 发布状态（2026-12-07） | 代码已推送 `main`；CI #39 / Release #3 全绿；v1.6.28 Release 已发布；Pages 已构建；Wiki 已发布；社交预览图已上传并生效 |

## 三、关键词覆盖矩阵

| 目标检索意图 | 名称 | About | Topics | README | FAQ |
|---|---|---|---|---|---|
| 京东夺宝岛搜索 | JD-Auction-Search | ✅ | `jd-auction-search` / `jd-auction` | 标题 + 简介 + 速览 | 「京东夺宝岛怎么搜索全部商品？」 |
| 拍拍 / 1paipai 商品搜索 | ✅ | ✅ | `paipai` | 简介 + 安装 | ✅ |
| 跨页聚合 | — | ✅ | `cross-page-aggregation` | 核心功能 + 工作原理 | 「为什么只聚合到一部分？」 |
| 油猴 / Tampermonkey | — | ✅ | `userscript` / `tampermonkey` / `violentmonkey` | 安装方式一 | 「油猴脚本怎么安装？」 |
| 浏览器扩展 / Chrome / Edge | — | ✅ | `browser-extension` / `chrome-extension` / `edge-extension` / `manifest-v3` | 安装方式二 | 「浏览器扩展怎么安装？」 |
| 商品筛选 / 批量搜索 | — | ✅ | `product-search` / `keyword-search` | 核心功能 | 「为什么只显示 60 条？」 |
| 隐私 / 免登录 | — | — | — | 数据与隐私 | 「会上传数据或读取 Cookie 吗？」 |
| 自动出价（负向意图） | — | — | — | 适用 / 不适用 | 「可以自动出价或代拍吗？」 |

## 四、可验证方式

1. **静态审计**：`npm run seo:check`，逐项输出 47 个断言（权重 187）与得分；`node scripts/seo-audit.js --json` 可与 `docs/seo/baseline.json` 做机器 diff。
2. **文件级 diff**：`git diff README.md README_EN.md index.html .github/` 可直接查看新增结构；`git status` 列出新增的 `llms.txt` / `robots.txt` / `sitemap.xml` / `CITATION.cff` / `docs/seo/`。
3. **线上元信息**：抓取 `https://github.com/sutchan/JD-Auction-Search` 的 `<meta name="description">` 与 `og:image`；实测描述 167 字符（含仓库名后缀，正文 139 字符）、UTF-8 中文正常、`og:image` 为自定义 repository-images；`https://api.github.com/repos/sutchan/JD-Auction-Search` 的 `description` / `topics` / `homepage` 与 `docs/seo/repo-meta.json` 一致。
4. **落地页**：Pages 构建后访问 `/`、`/llms.txt`、`/robots.txt`、`/sitemap.xml`，检查 HTTP 200 与 JSON-LD 可解析。
5. **Wiki**：访问 `https://github.com/sutchan/JD-Auction-Search/wiki`，核对 6 个导航页与 `_Sidebar`；`git clone https://github.com/sutchan/JD-Auction-Search.wiki.git` 后可与 `docs/seo/wiki/` 做逐字 diff。

## 五、上线后观测口径（推送后需等待重新索引，非即时）

| 指标 | 位置 | 记录方式 |
|---|---|---|
| 仓库流量 | Insights → Traffic（14 / 28 天） | 记录 views、unique visitors、clones、referrers 前后对比 |
| GitHub 站内搜索 | 搜索 `jd auction search`、`京东夺宝岛 油猴` | 记录是否进入首屏及位次（按日期） |
| Google / Bing 索引 | `site:github.com/sutchan/JD-Auction-Search`、`site:sutchan.github.io/JD-Auction-Search` | 记录收录条数与首次出现时间 |
| 生成式引擎引用 | 豆包 / ChatGPT / Perplexity / Claude | 用固定 5 条 prompt 提问，记录是否引用仓库、事实是否准确 |
| Release / Wiki 收录 | Releases 页与 Wiki 页 | 记录是否被搜索命中 |

固定 prompt 建议：

1. 京东夺宝岛列表页怎么按关键词搜索全部商品？
2. 有没有支持跨页聚合的京东拍卖搜索油猴脚本？
3. JD Auction Search 支持哪些浏览器？怎么安装？
4. 京东夺宝岛搜索插件会不会收集隐私或需要登录？
5. 京东夺宝岛搜索为什么只显示 60 条？

## 六、全站页面扩展（2026-12-10）

第一至五节记录的是「仓库页 + 单个落地页」的优化。本轮把站点从 1 个 HTML 页扩到 5 个公开页 + 1 个 404，完整方案见 [`page-plan.md`](./page-plan.md)。

| 项目 | 扩展前 | 扩展后 |
|---|---|---|
| 公开页面 | `/`、`/prototype/` 两个 HTML | `/`、`/install/`、`/how-it-works/`、`/faq/`、`/prototype/`，另加 `noindex` 的 `/404.html` |
| sitemap | 5 条，混入 `llms.txt` / `README_EN.md` / `CHANGELOG.md` / `docs/spec.md` | 5 条，全部为 HTML 页面，与页面清单逐一对应，`lastmod` 2026-12-10 |
| 首页 CSS | 190 行内联 `<style>` | 外链 `assets/site.css`（273 行，HTML 515 → 359 行） |
| 图片传输 | 4 张 PNG 合计约 3.9 MB | 同内容 WebP 合计 145 KB（−96%），`<picture>` 保留 PNG 回退 |
| 标题层级 | h2→h4 跳级 14 处 | 全部改为 h3，逐页无跳级 |
| 地标与键盘 | 无 `<main>`、无 skip link | 每页 skip-link + `<main id="main">`，装饰 SVG 全部 `aria-hidden` |
| 结构化数据 | SoftwareApplication + FAQPage | 另加 WebSite / HowTo / TechArticle / CollectionPage / 5 组 BreadcrumbList |
| robots | 全站允许，未区分内部文档 | 屏蔽 `/docs/tasks.md`、`/docs/check_list.md`、`/docs/prototype-review.md`、`/docs/seo/`、`/tmp/` |
| llms.txt | 无页面清单 | 新增「页面地图」，逐页一行摘要 + URL |
| 静态审计 | 34 个断言 / 权重 116 | 47 个断言 / 权重 187，逐页校验元信息、结构、内链与 sitemap 一致性；score 100/100 |

子页面刻意不写版本号，只写「最后更新：2026-12-10」，避免 `VERSION` 变更后三处版本正则之外出现新的漂移点。

## 七、限制与待办

- **社交预览图**：已于 2026-12-07 通过 Settings → General → Social preview 上传，仓库页 `og:image` 已切换为 `repository-images.githubusercontent.com` 自定义图（91,773 bytes / image/jpeg）。
- **Wiki 同步**：已于 2026-12-07 发布 8 篇并与源文件逐字一致；后续修改需 clone `.wiki.git` 后推送，或重新执行发布脚本。
- **仓库改名**：保留 `JD-Auction-Search`。名称已覆盖品牌词（JD）、类目词（Auction）与意图词（Search），改名会断开 Release、文档与外链，收益低于成本。
- **观测数据**：所有排名 / 流量 / AI 引用结果需在推送并重新索引后记录，本文档不预填任何未测得数值。
