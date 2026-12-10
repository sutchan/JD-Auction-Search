# 全站页面 SEO / GEO 方案（2026-12-10）

> 范围：GitHub Pages 站点 `https://sutchan.github.io/JD-Auction-Search/` 的全部公开页面。目标是把「一个落地页」扩成「四个检索意图入口 + 一个设计原型」，让传统搜索与生成式引擎都能按意图命中正确页面，而不是全部挤在首页互相竞争。所有数字来自仓库实文件与 `node scripts/seo-audit.js` 实测。

## 一、页面矩阵

| 页面 | URL | 主检索意图 | 主关键词 | 结构化数据 | 站内角色 |
|---|---|---|---|---|---|
| 首页 | `/` | 产品总览、下载与安装入口 | 京东夺宝岛搜索增强、夺宝岛商品搜索 | SoftwareApplication + FAQPage + WebSite | 枢纽页，向三个子页分发权重 |
| 安装指南 | `/install/` | 怎么装、装不上 | 京东夺宝岛油猴脚本安装、Chrome 扩展加载 | HowTo + BreadcrumbList | 承接「安装 / 加载 / 启用」操作型查询 |
| 工作原理 | `/how-it-works/` | 它怎么实现的、靠不靠谱 | 跨页聚合原理、接口重放、MV3 桥接 | TechArticle + BreadcrumbList | 承接开发者与技术评估型查询 |
| 常见问题 | `/faq/` | 出问题了怎么办 | 搜索栏不显示、只显示 60 条、聚合上限 | FAQPage + BreadcrumbList | 承接长尾故障排查，减少重复 Issue |
| 交互原型 | `/prototype/` | 设计系统、组件与交互参考 | 京东夺宝岛搜索 设计系统 / 原型 | CollectionPage + BreadcrumbList | 承接设计 / 前端参考型查询 |
| 404 | `/404.html` | —（不参与检索） | — | 无 | `noindex,follow`，把人导回三个主入口 |

## 二、逐页元信息

| 页面 | title（字符数） | description 要点 | H1 |
|---|---|---|---|
| `/` | 京东夺宝岛搜索增强（JD-Auction-Search）｜1paipai 商品搜索 · 油猴脚本 · Chrome 扩展（60） | 能力 + 形态 + 零后端 | 京东夺宝岛搜索增强 |
| `/install/` | 京东夺宝岛搜索增强安装指南｜油猴脚本与 Chrome 扩展（29） | 两条安装路径 + 验证步骤 | 安装指南 |
| `/how-it-works/` | 京东夺宝岛跨页聚合原理：接口重放、后台续搜与 DOM 兜底（29） | 数据流 + 预算 + 降级 | 工作原理 |
| `/faq/` | 京东夺宝岛搜索增强常见问题｜安装失败、冲突与聚合上限（26） | 14 条故障排查范围 | 常见问题 |
| `/prototype/` | 京东夺宝岛搜索增强 · 设计系统与交互原型（21） | 令牌 / 组件 / 状态机 | 京东夺宝岛搜索增强 / 设计系统与原型 |

约束：title 20–62 字符、description 60–165 字符、全站唯一；首页 title 固定 60 字符，正好贴住审计上限，不再加长。

## 三、关键词分工与冲突规避

主词只在一个页面出现于 title，其余页面用「限定词 + 长尾」承接，避免同站多页抢同一查询。

| 关键词簇 | 归属页 | 不在其他页做主词的原因 |
|---|---|---|
| 京东夺宝岛搜索增强 / 夺宝岛商品搜索 | 首页 | 品牌 + 产品总览词，子页只做锚文本 |
| 油猴脚本安装 / 扩展加载 / 启用验证 | 安装 | 首页只给「安装」入口，步骤全部下沉 |
| 跨页聚合 / 接口重放 / 请求预算 / DOM 兜底 | 工作原理 | 首页只保留一句能力描述，避免与原理页重复正文 |
| 安装失败 / 无响应 / 60 条 / 120 页上限 / 插件冲突 | FAQ | 首页仅 5 条基础问答，14 条排查型问答独占 FAQ 页 |
| 设计系统 / 组件库 / 交互原型 | 原型 | 与其他四页无关键词交集 |

内链锚文本与目标页主词一致（如「安装指南」「工作原理」「常见问题」），不使用「点击这里」。

## 四、标题层级与内链拓扑

- 每页唯一 H1；正文从 H2 起，禁止跳级（审计逐页检查 `h(n+1) - h(n) > 1`）。
- 首页原 14 处 h4 已改为 h3，卡片标题不再越过父级章节。
- 拓扑为「首页 → 三个子页 → 互相回链 → 页脚全站导航」：首页导航与文档卡片指向子页；子页面包屑回首页、页脚含五个入口与 GitHub；FAQ 末尾再导回安装与原理。
- 文档类卡片不再直连 `.md` 原文（浏览器里是纯文本），改为站内 HTML 页；原始规范与更新日志走 GitHub blob，避免污染页面索引。

## 五、抓取与索引

| 配置 | 实现 |
|---|---|
| `sitemap.xml` | 仅 5 条 HTML 页面，`lastmod` 统一 2026-12-10；不含 `.md` / `.txt` / `llms.txt`，404 不入表 |
| `robots.txt` | 允许全部页面与 AI 爬虫（GPTBot / OAI-SearchBot / ChatGPT-User / PerplexityBot / ClaudeBot / Google-Extended / Bytespider）；`Disallow` 内部任务与验收文档（`/docs/tasks.md`、`/docs/check_list.md`、`/docs/prototype-review.md`、`/docs/seo/`、`/tmp/`），不屏蔽图片目录 |
| canonical | 每页自指绝对 URL，带尾斜杠，与 sitemap 完全一致 |
| `noindex` | 仅 `404.html`，同时 `follow` 保留链接权重 |
| `llms.txt` | 新增「页面地图」，逐页一行摘要 + 全部页面 URL，供生成式引擎直接定位 |
| 语言与地区 | 全站 `lang="zh-CN"`、`og:locale=zh_CN`，`viewport` 统一 `width=device-width, initial-scale=1.0` |

## 六、结构化数据

- 首页：`SoftwareApplication`（名称、版本、许可证、操作系统、免费）+ `FAQPage`（5 条）+ `WebSite`。
- 安装页：`HowTo`（分步安装）+ `BreadcrumbList`。
- 原理页：`TechArticle` + `BreadcrumbList`。
- FAQ 页：`FAQPage`（14 条，问答与可见正文逐条一致）+ `BreadcrumbList`。
- 原型页：`CollectionPage` + `BreadcrumbList`。

审计要求每页 JSON-LD 可 `JSON.parse`，且类型集合与上表匹配；解析失败记为 `INVALID_JSON` 直接判负。

## 七、GEO 内容规范

1. **首屏 answer 块**：安装 / 原理 / FAQ 三页在正文开头给出「一段话结论 + 站内跳转」，让摘要型引擎无需通读即可引用。
2. **显式更新日期**：三页均标注「最后更新：2026-12-10」，不写版本号，避免 bump 后漂移。
3. **可引用事实而非形容词**：预算写成「单片 20 页、全局 120 页、跨轮 200 页、每轮 300 次请求、220 ms 串行间隔」，而不是「很快 / 很稳」。
4. **术语一致**：跨页统一使用「跨页聚合」「后台续搜」「DOM 兜底」「请求预算」，与 README、Wiki、`llms.txt` 同词。
5. **表格化对比**：双形态差异、预算上限、源码索引均用表格，便于抽取成结构化答案。
6. **负向意图显式声明**：只读搜索、不自动出价、零后端、不读 Cookie，避免 AI 归纳出错误能力。

## 八、性能与媒体

| 项 | 优化前 | 优化后 |
|---|---|---|
| 首页 CSS | 190 行内联 `<style>` | 外链 `assets/site.css`，可缓存、可复用 |
| 横幅 | `banner.png` 1584×672 / 1,060 KB | `banner.webp` 54 KB，PNG 回退 |
| 搜索截图 | 1,021 KB | 60 KB |
| 空状态 | 1,071 KB | 19 KB |
| 历史下拉 | 807 KB | 13 KB |
| 四图合计 | 约 3.9 MB | 145 KB（约 −96%） |

实现要点：`<picture>` + `type="image/webp"` 优先、PNG 回退；全部 `<img>` 带 `width` / `height` 消除 CLS；首屏横幅 `fetchpriority="high"`，其余 `loading="lazy"` `decoding="async"`；装饰 SVG 一律 `aria-hidden="true" focusable="false"`。

## 九、移动端与可访问性

- 每页首个可聚焦元素为「跳到主要内容」skip link，目标 `#main`；`<main id="main">` 作为唯一主地标。
- 导航、面包屑、页脚导航均带 `aria-label`，当前页用 `aria-current="page"`。
- 主题切换按钮维护 `aria-pressed` 与动态 `aria-label`；深色模式跟随 `prefers-color-scheme`，`localStorage` 记住选择。
- `prefers-reduced-motion` 下关闭入场动画；断点 960 / 860 / 600 px，网格逐级降为单列。
- 正文对比度沿用设计令牌（浅色 `#18181b` on `#ffffff`，深色 `#fafafa` on `#09090b`），链接使用主色并在 hover 加下划线。

## 十、验证方式

1. **静态审计（可重复）**：`node scripts/seo-audit.js` —— 47 个断言 / 权重 187，逐页检查 title、description、canonical、唯一 H1、标题跳级、JSON-LD 类型、skip-link、main、外链 CSS、图片尺寸、内链可达性，并交叉校验 sitemap 清单、robots 屏蔽、llms 覆盖、404 noindex、WebP 预算。
2. **机器 diff**：`node scripts/seo-audit.js --json > docs/seo/after.json`，与 `docs/seo/baseline.json` 对比 score 与逐项 pass。
3. **线上核对**：Pages 构建后访问 `/`、`/install/`、`/how-it-works/`、`/faq/`、`/prototype/`、`/404.html`、`/robots.txt`、`/sitemap.xml`、`/llms.txt`，确认 200 与 JSON-LD 可解析。
4. **富媒体结果**：Google Rich Results Test 校验 FAQPage / HowTo / BreadcrumbList；Schema Markup Validator 复核 TechArticle。
5. **性能实测**：Lighthouse（移动端）记录 LCP / CLS / TBT 前后值；图片体积以 `Get-ChildItem` 实测字节为准，不写推算值。
6. **效果观测**：Search Console / Bing 提交 sitemap 后记录收录页数与查询词；生成式引擎用固定 5 条 prompt（见 `docs/seo/README.md`）记录是否引用正确页面。

## 十一、优先级与预期效果

| 优先级 | 项目 | 预期效果 |
|---|---|---|
| P0 | 拆出安装 / 原理 / FAQ 三页，元信息与结构化数据齐备 | 三个高意图查询各有独立落点，首页不再独自承载全部关键词；FAQ 富结果有机会直接展开 |
| P0 | 修正 sitemap（去 `.md`、补新页）与 canonical、404 noindex | 消除「把纯文本当页面」的抓取浪费，索引集合与真实页面一致 |
| P0 | 图片 WebP 化 + 尺寸属性 + 外链 CSS | 移动端首屏传输从约 3.9 MB 降到约 0.15 MB，LCP 与 CLS 明显改善 |
| P1 | 每页 GEO answer 块、更新日期、术语统一 | 生成式引擎更易抽取「是什么 / 怎么装 / 为什么停了」的准确答案 |
| P1 | 内链拓扑与锚文本规范化、面包屑 | 权重向安装与 FAQ 集中，降低跳出率 |
| P1 | skip-link、main 地标、aria-hidden、reduced-motion | 键盘与读屏可用，移动端可访问性审计不再报结构性问题 |
| P2 | 原型页 CollectionPage 与设计词覆盖 | 承接设计 / 前端参考流量，不与产品词冲突 |
| P2 | `llms.txt` 页面地图、robots 屏蔽内部文档 | AI 引擎少抓内部台账，多引用公开页 |

## 十二、限制

- 本站为 GitHub Pages 静态托管，无法配置服务端重定向与 HTTP 头（CSP、缓存策略由 Pages 决定），性能优化只能落在资源体积与加载优先级上。
- 关键词效果依赖重新索引，本方案不预填任何排名、流量或 AI 引用数据；观测口径见 `docs/seo/README.md` 第五节。
- 原型页保留独立样式体系（`prototype/styles/`），不复用 `assets/site.css`，避免设计系统令牌被站点样式覆盖。
- 三页版本号不写入正文，仅保留「最后更新」日期，避免 `VERSION` 变更后出现版本漂移。
