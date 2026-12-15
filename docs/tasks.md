# 京东夺宝岛搜索增强 — 任务唯一来源（Tasks）

> **规则（永久生效）**：本项目所有未完成 / 剩余任务（含功能、发布、文档、运维事项）只记录在本文件。
> 其他文档（README、docs/spec.md、docs/check_list.md、docs/README.md、CHANGELOG 等）只保留问题描述与指向本文件的链接，不再维护第二份任务清单。新增任务先写入本文件，完成后移入下方“已完成任务（归档）”。

## 进行中

_（当前无进行中任务）_

## 待办（Backlog）

> **生产就绪规划（2026-12-15）**：成熟度自评 **2.55 / 5（L2.5）**，目标 **L4.2**。拆解口径为**最小功能模块**——每项单文件 / 单脚本可交付、可独立验证、≤1.5 人日；完成即回填 `[x]` 并移入归档。
> 里程碑顺序不可颠倒：**M0 看得见**（遥测 / 诊断 / 远端开关）→ **M1 测得准**（E2E / 覆盖率 / 性能 / 供应链）→ **M2 用得好**（筛选 / 排序 / 对比 / 导出 / 盯价）→ **M3 发得出**（合规 / 双通道 / 商店 / 回滚）。M0 + M1 未完成前不对外推广。
> 规模：**106 项 / 约 66 人日 / 单人 10 周**（两人并行可压至 6–7 周）。**当前进度：7 / 106 项（3.5 人日），M0 遥测骨架 + 错误码 + 注入埋点 + 全局异常钩子已落地，下一项 `T-PROD-007` 聚合埋点。**

### M0 看得见（第 1–2 周 · P0 · 20 项 / ≈11.5 人日）

**遥测（默认匿名计数，可一键关闭）**
- [x] T-PROD-001 事件 schema `src/telemetry/schema.js` — 事件名与字段白名单、脱敏（禁 URL / 关键词 / 商品名 / 账号）、单事件 ≤512B｜0.5d
- [x] T-PROD-002 环形缓冲 `src/telemetry/buffer.js` — localStorage 独立命名空间、100 条、满则丢最旧｜0.5d
- [x] T-PROD-003 批量发送 `src/telemetry/transport.js` — 5s / 20 条合并、失败退避 3 次、`keepalive`｜0.5d
- [x] T-PROD-004 命名空间引导 `src/telemetry/index.js` — `window.__JDS__` 挂载 + `enabled` 总开关（关则 0 请求）｜0.5d
- [x] T-PROD-005 错误码表 `src/telemetry/codes.js` — 注入 / 模板 / 重放 / 解析 / 桥接五类，稳定编号｜0.5d
- [x] T-PROD-006 埋点·注入 — `enhancer.init` 成功/失败（含页面类型）｜0.5d
- [ ] T-PROD-007 埋点·聚合 — 页数桶（1/5/20/50+）× 结果（成功 / 降级 / 预算触顶）｜0.5d
- [ ] T-PROD-008 埋点·性能 — 首屏耗时桶 + 搜索会话结束（`search.js`）｜0.5d
- [x] T-PROD-009 全局错误捕获 — `error` / `unhandledrejection`，仅存错误码 + 堆栈首行哈希｜0.5d

**设置与诊断**
- [ ] T-PROD-010 设置面板 `src/ui/settings/panel.js` — 齿轮入口 + 弹层骨架（Shadow DOM，`jds-settings-*`）｜1d
- [ ] T-PROD-011 「匿名使用统计」开关 — 持久化 + 关闭即清空缓冲｜0.5d
- [ ] T-PROD-012 诊断导出 `src/ui/diagnostics.js` — 版本 / 页面类型 / 模板状态 / 预算余量 / 最近 5 错误，≤8KB｜0.5d
- [ ] T-PROD-013 诊断入口 — 失败态与设置面板双入口可触发｜0.25d

**远端配置（kill switch）**
- [ ] T-PROD-014 配置拉取 `src/config/remote.js` — 6h 缓存、失败 3 次静默跳过（fail-open，不影响搜索）｜1d
- [ ] T-PROD-015 配置 schema `src/config/schema.js` — `enabled / minSupportedVersion / budget / selectors / disabledHosts` 逐字段校验｜0.5d
- [ ] T-PROD-016 `enabled:false` 短路 — `enhancer.init` 早退：0 请求、0 UI｜0.5d
- [ ] T-PROD-017 `minSupportedVersion` 强提示 — toast + 更新链接，只提示不停用｜0.25d
- [ ] T-PROD-018 配置生效点 — 选择器覆盖合并进 `dom/selectors.js`、预算/间隔注入 `api/index.js`｜1d
- [ ] T-PROD-019 发布 `config.json` 到 Pages + `docs/ops/remote-config.md` 运维说明｜0.5d
- [ ] T-PROD-020 回归套件 `scripts/smoke/suites/telemetry.js` — ≥12 断言（schema / 缓冲 / 开关 / 配置降级 / 早退）｜1d
  - 进度（2026-12-15）：schema / 缓冲 / 开关 / 传输已覆盖 40 项断言；配置降级与早退随 T-PROD-014~017 补齐

### M1 测得准（第 3–5 周 · P0/P1 · 31 项 / ≈19.5 人日）

**E2E 基建**
- [ ] T-PROD-101 `playwright.config.js` — Chromium 111（最低）+ latest + Edge 三项目、trace on-first-retry｜0.5d
- [ ] T-PROD-102 `tests/e2e/fixtures.js` — mock 京东列表接口 + 1000 条商品工厂（分页/排序轴/业务错误）｜1d
- [ ] T-PROD-103 `tests/e2e/harness.js` — 扩展加载（`--load-extension`）与油猴注入两种启动方式｜1d
- [ ] T-PROD-104 CI 独立 job `e2e` — 浏览器缓存、15min 超时、失败上传 trace｜0.5d
- [ ] T-PROD-105 `tests/e2e/README.md` — 本地跑法与稳定选择器约定（`jds-*`）｜0.25d

**E2E 关键路径 12 条**
- [ ] T-PROD-106 路径 1–2：首屏注入可见无抖动 + 首屏结果 ≤300ms｜0.5d
- [ ] T-PROD-107 路径 3：聚合中计数递增 + 吸顶状态条常驻｜0.5d
- [ ] T-PROD-108 路径 4：清空后原生列表恢复、无空白｜0.5d
- [ ] T-PROD-109 路径 5：历史下拉键盘（↑↓ / Enter / Esc / 删除）｜0.5d
- [ ] T-PROD-110 路径 6：预算触顶显示「已停止」而非「加载中」｜0.5d
- [ ] T-PROD-111 路径 7：接口空返回 → DOM 兜底出结果｜0.5d
- [ ] T-PROD-112 路径 8：空态含清除 + 推荐词｜0.25d
- [ ] T-PROD-113 路径 9：详情页全局搜索（不抓当前页 DOM）｜0.5d
- [ ] T-PROD-114 路径 10：扩展桥接捕获 → content 二次校验采用（含伪造消息拒绝）｜1d
- [ ] T-PROD-115 路径 11：销毁 / 切页后 0 请求、0 残留节点、0 定时器｜0.5d
- [ ] T-PROD-116 路径 12：键盘可达（Tab 完成搜索 → 翻页 → 清空）｜0.5d

**覆盖率与性能**
- [ ] T-PROD-117 c8 接入 — `npm run coverage`（lcov + text），源映射正确｜0.5d
- [ ] T-PROD-118 覆盖率门槛 — lines/statements ≥70%、`api/*` 与 `content/*` ≥80%，未达标退出 1｜0.5d
- [ ] T-PROD-119 `scripts/perf-budget.js` — 注入 P95 <80ms、首屏 P95 <300ms、吞吐 ≥8 页/s、30min 堆增长 <15%（CDP 采样）｜1.5d
- [ ] T-PROD-120 性能预算入 CI — 超限失败并输出对比表｜0.5d

**长稳与契约**
- [ ] T-PROD-121 `scripts/soak.js` — 30min × 200 轮搜索/清空，计时器与监听净增为 0｜1d
- [ ] T-PROD-122 契约套件 `suites/contract.js` — 20 条响应样本（扁平/嵌套/offset/业务错误/空列表）｜1d
- [ ] T-PROD-123 属性测试 `suites/fuzz.js` — 1000 次随机结构变形不抛错、不误解商品数组｜0.5d
- [ ] T-PROD-124 真机长稳一轮 — Chrome 实跑 30min，记录堆曲线与句柄数｜0.5d

**供应链与依赖**
- [ ] T-PROD-125 eslint 8→9 — `eslint.config.mjs` 迁移，规则与现状等价（0 error 0 warning）｜1d
- [ ] T-PROD-126 archiver 6→8、jsdom 30→31 — 升级后全量断言回归｜1d
- [ ] T-PROD-127 `.github/dependabot.yml` — weekly、按生态分组、单次 PR ≤5｜0.25d
- [ ] T-PROD-128 `npm audit --omit=dev --audit-level=high` 关进 `verify`｜0.25d
- [ ] T-PROD-129 SBOM（CycloneDX）生成并附 Release 资产｜0.5d

**跨浏览器矩阵**
- [ ] T-PROD-130 Firefox + Violentmonkey 跑同批 E2E（Shadow DOM / 键盘差异）｜1d
- [ ] T-PROD-131 Edge 通道（`channel: msedge`）接入矩阵｜0.5d

### M2 用得好（第 6–8 周 · P1/P2 · 33 项 / ≈23 人日）

**筛选（决策链第一段）**
- [ ] T-PROD-201 `state.filters` 模型 — 价格区间 / 剩余时间 / 标签，会话内持久化｜0.5d
- [ ] T-PROD-202 过滤管道 — 纯函数接入 `_applyFilter`，可单测、不改聚合｜0.5d
- [ ] T-PROD-203 筛选条 UI `src/ui/results/filters.js` — chip + 区间输入（`jds-filter-*`）｜1.5d
- [ ] T-PROD-204 筛选条响应式 — 640/860/1100 三档折叠为抽屉｜0.5d
- [ ] T-PROD-205 筛选计数与一键清除筛选｜0.25d

**排序**
- [ ] T-PROD-206 `src/ui/results/sort.js` — 价格 / 结束时间 / 出价人数，渲染层排序（并入 T-FEAT-02）｜1d
- [ ] T-PROD-207 排序与「聚合中增长」共存 — 保持用户已展开页码，不重置视图｜0.5d

**高亮与命中字段**
- [ ] T-PROD-208 `src/ui/highlight.js` — 关键词高亮（先转义再 `<mark>`）｜0.5d
- [ ] T-PROD-209 命中字段标签 — 复用 `product-tags`（并入 T-FEAT-03）｜0.5d

**收藏与对比**
- [ ] T-PROD-210 `src/store/favorites.js` — localStorage、上限 50、含 schema 版本迁移｜0.5d
- [ ] T-PROD-211 卡片收藏按钮 — `aria-pressed` + 乐观更新｜0.5d
- [ ] T-PROD-212 对比面板 `src/ui/results/compare.js` — ≤4 件并排，字段表（现价/封顶/出价/结束/成色）｜1.5d
- [ ] T-PROD-213 对比面板 a11y — table 语义、Esc 关闭、焦点回收｜0.5d

**导出**
- [ ] T-PROD-214 `src/utils/csv.js` — BOM + 引号转义 + 公式注入防护（`= + - @` 前缀）｜0.5d
- [ ] T-PROD-215 导出入口 — 仅导出当前筛选结果，文件名含关键词与时间戳｜0.5d

**盯价**
- [ ] T-PROD-216 `src/store/watches.js` — 阈值 / 截止时间 / 去重，上限 50｜0.5d
- [ ] T-PROD-217 `src/platform/notify.js` — 通知权限申请，被拒降级为页内提示｜0.5d
- [ ] T-PROD-218 `src/content/watch-tick.js` — 每分钟巡检：价格触线、临期 30min 提醒｜1d
- [ ] T-PROD-219 面板 tab 化 — 结果 / 收藏 / 盯价 / 对比 四态切换｜1d

**详情页与空态**
- [ ] T-PROD-220 详情页同店 / 同类推荐 — 复用聚合数据，0 新请求｜1d
- [ ] T-PROD-221 空态引导 — 推荐词 + 放宽条件建议（提价/去标签/缩短关键词）｜0.5d

**风控与错误 UX**
- [ ] T-PROD-222 403/429 指数退避 — 1s→2s→4s + 抖动（`paginator-rules.js`）｜0.5d
- [ ] T-PROD-223 连续 3 次降级 — 「仅当前页 + DOM」并给出明确提示｜0.5d
- [ ] T-PROD-224 `src/ui/error-ux.js` — 错误码 → 文案 + 动作（重试/换词/诊断/稍后）｜1d
- [ ] T-PROD-225 失败态动作按钮 — 接入空态与吸顶状态条｜0.5d

**i18n 与可访问性**
- [ ] T-PROD-226 `zh_TW` 字典 — 与 `zh_CN` 同构全量键｜1d
- [ ] T-PROD-227 i18n 缺键 CI 校验 + 硬编码中文扫描（排除注释与测试）｜0.5d
- [ ] T-PROD-228 axe-core 接入 E2E — serious / critical 必须为 0｜1d
- [ ] T-PROD-229 键盘全流程 — 筛选 / 排序 / 对比 / 导出｜0.5d
- [ ] T-PROD-230 `prefers-reduced-motion` + 高对比模式适配｜0.5d

**断言**
- [ ] T-PROD-231 `suites/filters.js` + `suites/sort.js` — ≥24 断言｜1d
- [ ] T-PROD-232 `suites/compare.js` + `suites/export.js` + `suites/watch.js` — ≥20 断言｜1.5d
- [ ] T-PROD-233 `suites/a11y.js` — aria 完整、id 唯一、焦点顺序静态校验｜0.5d

### M3 发得出（第 9–10 周 · P0/P1 · 19 项 / ≈12 人日）

**合规与隐私**
- [ ] T-PROD-301 `PRIVACY.md` — 采集项 / 用途 / 保存期 / 关闭方式（中英）｜0.5d
- [ ] T-PROD-302 `docs/ops/permissions.md` — 权限理由表（`notifications` 单独说明）｜0.25d
- [ ] T-PROD-303 `docs/ops/data-flow.md` — 数据流图（本地存储 / 出站 / 生命周期）｜0.5d
- [ ] T-PROD-304 `SECURITY.md` 补数据边界与威胁模型 5 条（伪造桥接 / 恶意响应 / 图源追踪 / 端点投毒 / 供应链）｜0.5d

**运维文档与 ADR**
- [ ] T-PROD-305 `docs/runbook.md` — 五场景：注入全失 / 聚合失败 / 风控 403 / 单页异常 / 版本回退｜1d
- [ ] T-PROD-306 ADR-001 单飞模型、ADR-002 桥接只读、ADR-003 200 行约束（是否放宽 300 行）｜1d
- [ ] T-PROD-307 ADR-004 版本唯一源、ADR-005 DOM 兜底与降级边界｜0.5d

**分发通道与回滚**
- [ ] T-PROD-308 `releases/stable/` 指针 + 构建 `--channel=stable|beta`｜1d
- [ ] T-PROD-309 油猴 `@updateURL` 改指 stable 通道（beta 独立入口）｜0.5d
- [ ] T-PROD-310 `scripts/rollback-stable.js` — 一条命令回切上一版并校验 SHA256｜0.5d
- [ ] T-PROD-311 回滚演练一次并记录耗时（目标 ≤10 分钟，写进 runbook）｜0.25d
- [ ] T-PROD-312 `docs/ops/version-policy.md` — 支持最近 2 个 minor、弃用流程｜0.5d

**商店与运营**
- [ ] T-PROD-313 真实运行截图 5 张（含筛选 / 对比）替换 AI 演示图（并入 T-RELEASE-03）｜1d
- [ ] T-PROD-314 Chrome Web Store 材料 — 单一用途 / 权限说明 / 隐私声明 / 截图（并入 T-RELEASE-05）｜1d
- [ ] T-PROD-315 AMO 材料与首次提交 — Firefox 优先分发（并入 T-FEAT-01）｜1d
- [ ] T-PROD-316 staged rollout 计划 — 20%→50%→100%，每档 24h 指标门限｜0.25d
- [ ] T-PROD-317 `docs/ops/incident.md` — SEV1–4 定义与响应时限｜0.5d

**收尾**
- [ ] T-PROD-318 `docs/check_list.md` 补「回滚演练」「商店材料」两项验收｜0.25d
- [ ] T-PROD-319 spec §4/§5 回填 M0–M2 新契约（遥测 / 配置 / 筛选 / 盯价）+ CHANGELOG 未发布段｜1d

### 工程债（跨里程碑，来源 2026-12-06 审查）

- [ ] T-QUAL-03 发布包入库策略：停止逐版本入库 zip，仅保留 `.user.js`，zip 走 Release 附件
- [ ] T-QUAL-04 拆分贴顶文件（host/extract/deep-search 等 199 行）与跨 world 重复的 `bodyToText`/`headersToObject`（可与 M1 并行）
- [ ] T-QUAL-05 收紧 `.gitignore` 的 `*.txt` / `*report.md` 规则，避免误伤文档与数据文件

> 旧编号并入关系：T-RELEASE-03→313、T-RELEASE-05→314、T-FEAT-01→315、T-FEAT-02→206、T-FEAT-03→208/209、T-QUAL-01→125~129、T-QUAL-02→104/117/118/130。原条目已移除，避免重复维护。

---

## 已完成任务（归档）

### M0 遥测骨架（2026-12-15，未发版）

- [x] T-PROD-001 事件 schema `src/telemetry/schema.js` — 事件名与字段白名单、脱敏（禁 URL / 关键词 / 商品名 / 账号）、单事件 ≤512B｜0.5d
- [x] T-PROD-002 环形缓冲 `src/telemetry/buffer.js` — localStorage 独立命名空间、100 条、满则丢最旧｜0.5d
- [x] T-PROD-003 批量发送 `src/telemetry/transport.js` — 5s / 20 条合并、失败退避 3 次、`keepalive`｜0.5d
- [x] T-PROD-004 命名空间引导 `src/telemetry/index.js` — `window.__JDS__` 挂载 + `enabled` 总开关（关则 0 请求）｜0.5d
- [x] T-PROD-005 错误码表 `src/telemetry/codes.js` — 注入 / 模板 / 重放 / 解析 / 桥接五类，稳定编号｜0.5d
- [x] T-PROD-006 埋点·注入 — `enhancer.init` 成功/失败（含页面类型）｜0.5d
- [x] T-PROD-009 全局错误捕获 — `error` / `unhandledrejection`，仅存错误码 + 堆栈首行哈希｜0.5d
- 交付口径：四模块挂 `window.__JDS__.JDSTelemetry`（不新增第二全局）；`ENDPOINT` 出厂为空即零出站；开关默认关闭，待 T-PROD-011/301 就绪后改默认开；`T.VERSION` 已登记为 `scripts/version.js` 文本派生物；`manifest.json` 脚本顺序登记于 `utils` 之后；40 项断言见 `scripts/smoke/suites/telemetry.js`（断言总数 232→272）；`docs/spec.md` 补 §5.4「匿名遥测与隐私契约」；埋点经 `content/instrument.js` 统一收口，`enhancer.init()` 三个出口已接入（INJ004/INJ005/成功）

### SEO / GEO 优化（2026-12-07，v1.6.28）

- [x] T-SEO-01 仓库 About 描述（139 字）与 Topics（18 个）、homepage 更新并写入线上
- [x] T-SEO-02 README / README_EN 结构化：项目速览、简介、功能、安装、使用、示例、限制、FAQ（≥10）、相关链接
- [x] T-SEO-03 社区文件核验与补强：LICENSE（MIT）、CONTRIBUTING（版本源/分支/门禁更新）、CODE_OF_CONDUCT、SECURITY
- [x] T-SEO-04 落地页 title/description、canonical、Open Graph、Twitter Card、SoftwareApplication + FAQPage JSON-LD
- [x] T-SEO-05 GEO 资源：llms.txt、robots.txt（AI 爬虫 + Sitemap）、sitemap.xml、CITATION.cff、.nojekyll
- [x] T-SEO-06 社交预览图 1280×640 JPEG（90 KB，<1 MB），并接入 og:image / twitter:image
- [x] T-SEO-07 Wiki 源文件 8 篇（Home / Installation / FAQ / How-It-Works / Limits / Contributing / Sidebar / Footer）
- [x] T-SEO-08 Release 说明结构化（docs/releases/v1.6.28.md），release.yml 校验变更 / 安装 / 验证 / 链接
- [x] T-SEO-09 新增 scripts/seo-audit.js（34 项断言）与 release-notes.js，接入 verify、CI、Release
- [x] T-SEO-10 前后对比与观测口径：docs/seo/baseline.json（29）→ after.json（100），报告见 docs/seo/README.md
- [x] T-SEO-11 Wiki 发布上线：8 篇已推送至 `.wiki.git`，与 `docs/seo/wiki/` 逐字一致；Pages 已构建，仓库代码已推送 `main`
- [x] T-RELEASE-02 社交预览图已上传并生效：仓库页 `og:image` 指向 repository-images，实测 91,773 bytes / image/jpeg
- [x] T-RELEASE-04 推送后 CI #39 与 Release #3 全绿；v1.6.28 Release 已发布，附 `.user.js` 与 `v1.6.28.zip` 双资产

### 全站页面 SEO / GEO（2026-12-10）

- [x] T-SEO-12 抽取共享样式 `assets/site.css`（273 行）：首页 190 行内联 CSS 外链化，补 skip-link / 页头 / 面包屑 / TOC / prose / 表格 / callout / 404 组件
- [x] T-SEO-13 新增 `/install/`（HowTo）、`/how-it-works/`（TechArticle）、`/faq/`（14 条 FAQPage）与 `noindex` 的 `/404.html`，均含 BreadcrumbList
- [x] T-SEO-14 首页改造：WebSite JSON-LD、theme-color、`rel=sitemap`、skip-link + `<main>`、h4→h3（14 处）、导航与文档卡片改内链、15 个装饰 SVG 补 `aria-hidden`
- [x] T-SEO-15 原型页改造：中文 H1、canonical/OG/Twitter/JSON-LD/CollectionPage、skip-link + `<main>`、文档链接改 GitHub blob、新增回首页/安装/FAQ
- [x] T-SEO-16 图片性能：4 张 PNG（约 3.9 MB）生成同内容 WebP（145 KB，−96%），页面改 `<picture>` 优先 WebP + PNG 回退，补 `width`/`height`/`fetchpriority`/`lazy`
- [x] T-SEO-17 索引配置：sitemap 收敛为 5 条 HTML 页面（移除 .md/llms.txt），robots 屏蔽内部任务与验收文档，llms.txt 新增页面地图
- [x] T-SEO-18 审计脚本扩展：34 → 47 断言 / 权重 187，逐页校验元信息、canonical、标题层级、JSON-LD、skip-link/main、外链 CSS、图片尺寸、内链可达与 sitemap 一致性
- [x] T-SEO-19 方案文档 `docs/seo/page-plan.md`（页面矩阵 / 关键词分工 / 抓取索引 / GEO / 性能 / 可访问性 / 验证 / 优先级），并更新 docs/seo/README.md、docs/README.md、README、README_EN 链接表
- [x] T-SEO-20 `.gitignore` 补 `/tmp/`，与「临时文件统一进 tmp/」约定一致

### 功能与交互缺陷整改（2026-12-10）

- [x] T-FIX-01 统一单飞：预热 / 首搜 / 详情页重试 / 续搜全部走 `_loadSingle()` 复用 `_loadPromise`，续搜遇到在途聚合时让位重排
- [x] T-FIX-02 重试计数不再毒化：`_noteLoadOutcome(baseline)` 仅「连续无新增」累加，接口返回商品即清零
- [x] T-FIX-03 排序轴异常隔离：额外轴失败只放弃该轴并保留已聚合结果，默认维度失败才换候选模板
- [x] T-FIX-04 清空搜索停止后台续搜且不误杀：仅从搜索态退出时 `_cancelBackgroundResume()`，浏览态刷新不再断开续搜链
- [x] T-FIX-05 结果面板宽度收敛：CSS `width:1230px; max-width:100%` + 1100/860/640 三档降列，删除 JS 内联宽度
- [x] T-FIX-06 倒计时按绝对截止时间戳重算，消除累减漂移
- [x] T-FIX-07 HTTP 200 业务错误识别：首屏抛错换模板，中途保留已完成页并标未完成
- [x] T-FIX-08 搜索态 DOM 兜底：聚合为空且非详情页时从当前 DOM 提取并清除失败标记
- [x] T-FIX-09 重复商品刷新易变字段：`FRESH_FIELDS` 合并价格 / 出价人数 / 状态 / 倒计时，稳定字段不被空值覆盖
- [x] T-FIX-10 新增 `scripts/smoke/suites/hardening.js`（20 项断言）覆盖上述行为；断言 212→232，spec 补 §5.2 并发与容错契约

> 以下为从 openspec/tasks.md 原样迁移的历史完成记录，仅作归档，不再维护状态。

### v1.6.28（审查整改）
- [x] 桥接一次性令牌 + 严格同源 + 载荷结构白名单，封堵同页脚本伪造 capture
- [x] XHR `responseType='json'` 安全读取，修复整页漏捕；桥接侧同步兜底
- [x] 聚合代际 `cancelRun()`，destroy 后在途分页立即停止
- [x] 商品图 URL 主机白名单（jd.com / 360buyimg.com）
- [x] lint 清零（2 条未用变量）；新增 4 条回归断言（208→212）；文档口径与预算表述校正
- [x] 删除根残留 `cond`，补 `engines.node`；剩余依赖/覆盖率/发布包事项登记为 T-QUAL-01~05

### v1.6.27（版本管理机制）
- [x] 新增根 `VERSION` 作为唯一可编辑版本源，全部版本展示位降为派生物，禁止多处手动维护
- [x] 新增 `scripts/version.js` 集中派生物清单与校验/同步内核；`bump-version.js` 收敛为 `--check` / 同步 / 写入三种模式
- [x] 全链消费方（build/smoke/原型/油猴校验/CI/Release）改从 VERSION 读取，`verify` 与 CI 前置 `version:check`
- [x] 修正 README / README_EN / spec / check_list 版本与断言数漂移；版本 1.6.27 全链同步

### 原型重构（v1.6.26 快照 / 2026-12-06）
- [x] T-PROTO-01 修复搜索历史下拉定位（锚点改为 `.ext-search-wrap`），补齐 `role=combobox` / ↑↓ / Enter / Esc
- [x] T-PROTO-02 空状态补「清除搜索」出口与推荐词，文案对齐 `src/utils/i18n.js`
- [x] T-PROTO-03 结果区改 `var(--background)`，与 v1.6.26 白底一致
- [x] T-PROTO-04 Hero 指标改为 62 示例 / 6 字段 / 12 组件 / 5 状态，删除 66、26.82 KB、≤120ms
- [x] T-PROTO-05 新增独立聚合状态条（默认 `max-height:0`，完成自动收起，停止保留"继续"）
- [x] T-PROTO-06 检索扩展为名称/编号/分类/品牌/店铺/标签六字段，并标注「命中 · 品牌」
- [x] T-PROTO-07 历史下拉键盘全流程 + 删除按钮常显
- [x] T-PROTO-08 全局 `:focus-visible`、`aria-live` 收敛到计数、`scroll-padding-top` 修锚点遮挡
- [x] T-PROTO-09 拆分为 `index.html` + 3 CSS + 4 JS，静态内联样式归零，新增 `npm run proto:check`（40 项断言）并接入 `verify` / CI / Release
- [x] 验证：`npm run lint` 0 error、`npm test` 211/0、`npm run proto:check` 通过；headless 截图复核明暗双主题、720/900/1440 三档宽度

### v1.6.26
- [x] 结果面板 `.jds-results-panel` 灰色背景 `#f4f4f4` 改为白底 `#fff`，搜索态与空状态不再出现整块灰底
- [x] 新增 UI 断言锁定面板白底且不含灰色底；版本 1.6.26 全链同步

### v1.6.25
- [x] 「继续加载」提示由真实 `isLoading` / `_allLoaded` / 聚合条数驱动，停止、失败或全量完成后自动隐藏，不再固定展示演示文案
- [x] 后台续搜每轮同步加载状态；连续失败 3 次、无模板或触顶硬上限时隐藏提示；深度加载排程期间保持提示稳定
- [x] 新增 `scripts/smoke/suites/hint.js` 回归套件，覆盖停止隐藏、加载显示、计数更新、完成隐藏；断言 206→210
- [x] 版本 1.6.25 全链同步；CHANGELOG 与 spec/README 提示口径同步

### v1.6.24
- [x] 全量审查并修复渲染、价格、倒计时、空白关键词、输入法 Enter、历史损坏、骨架/空态切换等边界问题
- [x] 分页修复：预算触顶/中途页失败不再误判末页，续搜连续失败 3 次停止；续搜与深度加载销毁后不再更新 UI
- [x] 安全修复：DOM 兜底详情链接接入 `jd.com` 主机白名单；同分模板按 body 完整度优选
- [x] 新增 `scripts/smoke/suites/reviews.js` 回归套件；断言 179→206，`npm run verify` 全绿（lint 0/0、206/0、build:all、油猴 19/0）
- [x] 版本 1.6.24 全链同步；CHANGELOG 新增对应小节

### v1.6.23
- [x] 页面类型守卫：仅 `1paipai.jd.com` 的非 `/search` 路径注入，普通京东搜索页不挂钩接口/不注入 UI
- [x] `manifest.json` 两个 content script 增加 `exclude_matches`；油猴头自动生成 `@exclude`
- [x] 新增 3 条页面类型守卫断言；断言 176→179
- [x] 版本 1.6.23 全链同步；CHANGELOG / spec 更新

### v1.6.22
- [x] `openspec/spec.md` → `docs/spec.md`、`openspec/check_list.md` → `docs/check_list.md`，删除空目录 `openspec/`
- [x] README / README_EN / 落地页、PR 模板、CONTRIBUTING、SUPPORT、任务文档自身引用同步为新路径
- [x] 版本 1.6.22 全链同步；CHANGELOG 新增对应小节

### v1.6.21
- [x] 迁移全部未完成任务至 `docs/tasks.md`（发布运营 5 项 + 功能增强 3 项），历史已完成任务一并归档
- [x] 删除冗余 `openspec/tasks.md`；`openspec/check_list.md`、`docs/README.md`、README / README_EN、PR 模板、`CONTRIBUTING.md` 与 `openspec/spec.md` §5.3 同步唯一任务来源口径
- [x] 版本 1.6.21 全链同步；CHANGELOG 新增对应小节

### v1.6.20
- [x] 「继续加载中」提示从工具栏角落迁到结果面板顶端吸顶状态条（sticky、白底细边、红点呼吸、`role=status`）
- [x] 结果集重建时保留提示节点（`_resetPanelContent()`），避免续搜状态条被清空
- [x] 后台续搜单轮只翻一个分片（移除轮内 while），恢复「间隔续翻、边搜边显」节奏
- [x] 修复 `deep-search.js` finally 早退 lint 错误；`styles.js` 拆分宿主 CSS 到 `host.js` 保持单文件 ≤200 行
- [x] 测试：断言 156→176（提示结构/重建保留/单轮单分片/预算真实最后页）；`npm run verify` 全绿
- [x] 工作流审查：`ci.yml` 增加只读权限/15 分钟超时，actions 升级 v6；新增 `release.yml`（`v*` 标签校验版本→完整门禁→创建 Release 并上传双产物）
- [x] 构建可复现：扩展 zip 固定条目时间戳，连续构建 SHA256 一致
- [x] 版本 1.6.20 全链同步；CHANGELOG / spec / check_list / README / README_EN / 原型更新

### v1.6.19
- [x] 后台持续续搜：一轮分片聚合未达真正末页时，按 1.5s 间隔在后台持续续翻后续页面商品，边搜边显；每轮重置请求预算，末页/无模板/跨轮 200 页刹车/销毁时停止
- [x] 续搜编排拆到 `src/content/resume-search.js`（`_scheduleBackgroundResume`/`_resumeRound`/`_resumePageProgress`），manifest 登记；`api/index.js` 新增 `beginRun()` 与 `RESUME_INTERVAL_MS`
- [x] 测试：断言 144→156（续搜起点翻页、增量合并、末页停止置位、无模板守卫）；lint 0/0；`npm run verify` 全绿
- [x] 版本 1.6.19 全链同步；CHANGELOG / spec / check_list / README / README_EN / 原型更新

### v1.6.18
- [x] 结果面板卡片对齐京东原生商品卡（用户截图基准）：白底无框/轻悬停阴影、1:1 浅灰底 `contain` 主图、红价+划线原价、出价人数右对齐、标签行、13px 两行标题、灰色时间、红底通栏「立即出价」
- [x] 卡片结构顺序改为 价格→标签→标题→时间→按钮；整卡仍为详情链接
- [x] 标签模块拆出 `src/ui/product-tags.js`（接口多态/标题派生/DOM 文本三种来源），manifest 登记（src 41→42）
- [x] `extract.js` DOM 兜底补充「备件库自营 / 成色」标签
- [x] 测试：断言 137→144；lint 0/0；`npm run verify` 全绿
- [x] 版本 1.6.18 全链同步；CHANGELOG / spec / check_list / README / README_EN / 原型更新

### v1.6.17
- [x] 定位「搜索结果不齐全」的 8 个聚合/匹配根因（短页误判、无分页参数放弃、首页模板短路、候选池只收最优、首页缓存先到先得、响应解析遮挡、Request body 丢失、预算被排序轴吃光、匹配字段过窄）
- [x] 分页终止只认「空页 / 整页重复」，去掉「短页即末页」
- [x] `_findPageParam` 支持 offset/start + limit 偏移型分页；完全无参数时注入 `page` 试探
- [x] `loadAllProducts` 仅对「已证明可分页」的最优模板走快路径，其余候选继续回退；候选池收录所有列表模板，仅锁定可分页模板
- [x] `_captureFirstPage` 保留条数最多的首页；`extractProductsFromResponse` 取最像商品的数组、递归深度 4→6
- [x] 桥接 fetch 异步 clone 读取 `Request` body，补齐分页参数
- [x] 预算耗尽跳过排序轴；深搜续片遇 `_budgetHit` 收尾
- [x] 搜索匹配补充品牌/标签字段
- [x] 测试：断言 130→137；`npm run verify` 全绿
- [x] 版本 1.6.17 全链同步；CHANGELOG / spec / check_list / README / README_EN 更新

### v1.6.16
- [x] 复查上一轮交付（git/版本/manifest/CI/README 数字/spec ID 表）并在 CI 上确认 v1.6.15 全绿（run 18）
- [x] 修复 `_autoLoadProducts` 覆盖赋值导致多分片 / 候选多轮聚合只剩最后一片（P1，改 `_mergeProducts` 并集）
- [x] 修复 `_loadRetries` 耗尽后永不进入「接口失败」空态（在 `finally` 自增后收口置 `_apiFailed` + toast；详情页重试仍空同样置位）
- [x] 安全：`_isAuctionUrl` 与桥接 `isJdHost` 改 `new URL` 解析 hostname，拒绝 `.jd.com` 伪地址；桥接/XHR 相对 URL 绝对化后判定与回传
- [x] 修复桥接 XHR `load` 监听未 `once` 的累积泄漏
- [x] 修复后台增量刷新重置「加载更多」分页（同一结果集变长时保留已展开页码）
- [x] 测试：断言 125→130（伪造域名、相对 URL 捕获、多分片并集回归）；`npm run verify` 全绿
- [x] 版本 1.6.16 全链同步；CHANGELOG / spec / check_list / README / README_EN 更新

### v1.6.15
- [x] 全量代码审查（src 41 文件 + build.js + smoke.js）：逐文件通读，确认命名空间/增量合并/价格模型/桥接只读等既有设计无问题
- [x] 修复分页候选模板短路（`finished=true` 的首页候选阻断可分页候选），改为 `bestFinished` + 仅最优模板提前返回
- [x] 修复排序轴预算翻倍（含默认维度共 4 维 → 收敛为 3 轴）
- [x] 修复 `MutationObserver` 非法 `data-*` 通配过滤（懒加载 `data-src→src` 漏观察）
- [x] 修复中文输入法组字期触发全量过滤（`isComposing` 跳过 + `compositionend` 补一次）
- [x] 修复历史项点击双次刷新、后台翻页逐页重建网格（180ms 尾随节流）、结果面板滚动帧逐帧查询与写样式
- [x] 修复定时器/样式残留（`destroy` 补过滤/详情重试定时器、`#jds-results-style`、导航缓存）；首屏无模板不预热
- [x] 安全：`getProductUrl` 增加详情链接主机白名单（拒绝 `//evil.com` 跳出站）；原型历史关键词改 `textContent` 防注入
- [x] 语义化 ID：代码补 `jds-toolbar` / `jds-search-box` / `jds-search-clear` / `jds-history-*` / `jds-empty-*` / `jds-loading-hint`，内部查询 id 优先；卡片 id 规整 + `data-jds-card-id`
- [x] 语义化 ID：原型统一 `proto-*` 前缀并同步 JS 引用；修复 `renderHistory` 破坏性重建导致的节点游离、重复 id、重复绑定
- [x] 拆分 `build.js`（212 行 → 33 行入口 + `scripts/build/*`四模块）与 `scripts/smoke.js`（486 行 → 35 行入口 + `scripts/smoke/{harness,static-checks,dom-env,suites/*}`）
- [x] lint 覆盖 `scripts/**/*.js`；`bump-version.js` 扩展至 src + scripts + build.js + 两个 HTML 入口
- [x] 测试：断言 121→125（站外链接、卡片 id、空态 id、样式随销毁移除）；`npm run verify` 全绿
- [x] 文档同步：README / README_EN / openspec 三文档 / CHANGELOG 补 v1.6.15，版本号全量同步 1.6.15

### v1.6.14
- [x] 审查项目并评估迁移可行性：确认只有 `chrome.storage.local` / `chrome.runtime.getURL` / `chrome.i18n` 三处外部 API 绑定，其余为纯 DOM 逻辑；同时定位隔离世界导致接口拦截对页面请求无效（P0）、请求量无刹车（P1）
- [x] 平台适配层：新增 `src/platform/adapter.js`（`kind` / `storage` / `injectCss` / `onBridgeMessage`），历史与 i18n 去掉 chrome 依赖，样式改内联注入
- [x] 修复 P0 拦截失效：新增 `src/platform/bridge.js` 主世界旁路观测 + `postMessage` 回传（仅扩展）；油猴以 `@grant none` 直接在页面主世界包裹
- [x] 修复 P1 请求量：`REQUEST_INTERVAL_MS=220`、`MAX_REQUESTS_PER_RUN=300`、`GLOBAL_MAX` 200→120；修 `rawFetch` 未绑定导致 Illegal invocation
- [x] 修复 `_collectSortAxes` 丢弃默认维度（默认排序商品永不聚合），`MAX_SORT_AXES` 收敛为 3
- [x] 命名空间收敛至 `window.__JDS__`（38 个模块 footer + 内部裸引用改 `global.X`），页面不再暴露多个全局
- [x] 修复 `src/ui/results/styles.js` 首行混入中文说明导致整文件语法错误（结果面板样式此前从未生效）
- [x] 重建构建流程：`build.js --target=userscript|extension|all`，生成元数据头 + 按 manifest 顺序拼接 + 校验脚本登记完整性
- [x] 清理技术债：删除 `src/styles.css` / `src/background.js`，manifest 去掉 permissions / host_permissions / web_accessible_resources
- [x] 测试夹具重写（jsdom `runScripts: 'outside-only'` + `window.eval`），断言 108→121，新增平台层/桥接/预算/排序轴/localStorage 覆盖
- [x] 新增 `scripts/check-userscript.js`（构建产物 19 项断言）与 `npm run verify` 一键门禁
- [x] 新增 `.github/workflows/ci.yml`（npm ci → lint → test → build → check → 产物上传）；`package-lock.json` 入库
- [x] 文档同步：README / README_EN / openspec 三文档 / CHANGELOG 更新为双产物口径；版本号全量同步 v1.6.14

### v1.6.13
- [x] 完善工作区配置：补充 `JD-Auction-Search.code-workspace`（Chrome 调试 launch、`files.associations` 关联 jsonc、`files.exclude` 增加 `smoke.out.txt`）；版本号全量同步 v1.6.13

### v1.6.12
- [x] 完善 VS Code 工作区配置：编辑器格式/ESLint 自动修复、搜索与文件排除、`manifest.json` JSON Schema 校验；添加推荐扩展与 npm 任务；版本号全量同步 v1.6.12

### v1.6.11
- [x] 对齐 prototype 设计令牌系统：`ui/tokens.js` 补充 `--space-*` 间距标尺（4px base，对齐 prototype/index.html）并同步字体栈；`components.js`/`results/styles.js`/`styles.js` 硬编码 px 间距统一改用 `--space-*` 变量；视觉与交互细节对齐 prototype 扩展演示区块；版本号全量同步 v1.6.11，重建 releases v1.6.11.zip

### v1.6.10
- [x] 修复版本同步脚本：bump-version.js 正则仅匹配 `.js` 之后文件头版本，避免污染路径（native-list.js/observer.js）；修正已损坏文件头；工具栏/倒计时元素补充语义化 id；版本号全量同步 v1.6.10

### v1.6.8
- [x] 完善项目文档：修正 spec.md 目录树（移除 icons/、补 countdown.js、补 v1.6.6/v1.6.7 版本历史）、check_list.md（断言数 108/拍卖倒计时验收）、README 版本同步命令、docs/README 截图说明；版本号全量同步 v1.6.8
- [x] 补全扩展图标：生成 icons/（icon16/48/128.png，红底白锤搜索风格）、manifest 增加 icons 与 action.default_icon、build.js 打包 icons/ 目录、spec.md 目录树补回 icons/

### v1.6.7
- [x] 重构 build.js：模块化拆分、zip 打包 Promise 化、构建失败设置退出码；版本号全量同步 v1.6.7

### v1.6.6
- [x] 去除 README/README_EN 关于 PNG 图标的可选说明（manifest 未引用图标）；版本号全量同步 v1.6.6

### v1.6.5
- [x] 文档更新：README/README_EN 补「拍卖倒计时」说明、断言数 108、README_EN 徽章→1.6.5；版本号全量同步 v1.6.5

### v1.6.4
- [x] 修复拍卖倒计时不跳动：新增 `src/ui/countdown.js` 单例计时器，渲染时注册，重渲染/销毁时清理

### v1.6.3
- [x] 规范与版本号统一：openspec 三文档、prototype 设计系统、版本同步脚本文件头对齐至 v1.6.3
- [x] 代码审查：全量源码 ESLint 0 错、冒烟测试 97/0 全绿、无超 200 行文件、安全与性能达规范

### v1.6.2
- [x] 卡片新增拍卖时间展示（`.p-time`），信息层级调整（价格区上移、名称置底）

### v1.6.1
- [x] 卡片价格与名称显示微调：修复底部边距过高（`.jds-product-body` flex:1 撑满 + 移除 `.note` 多余 margin-top）
- [x] 货币符号 `.jds-price-yen` 与现价整数同色（`var(--primary)`）
- [x] 现价整数 `.jds-price-int` 字号 16→20px；商品名 `.jds-product-name` 字号 14→12px

### v1.6.0
- [x] 价格渲染重构：结果卡片 class 对齐京东语义（`.p-price`/`.origin-price`/`.note`，作用域隔离 `#jds-results-host`）
- [x] 修复 `.p-price` 不显示（移除 `priceEqualsOrig` 对主价行跳过）
- [x] 现价取数修复：提取层优先取 `div.p-price > i` 文本，避免杂文干扰
- [x] `.origin-price` 与现价同行（新增 `.jds-product-price-row` 横向 flex）
- [x] 出价人数渲染移出 `priceEqualsOrig` 分支，与价格平级
- [x] 卡片下边距优化（body 14→12px，网格 40→28px）
- [x] API 加载失败兜底增强：保留增量数据、未达重试上限保持等待、达上限才标记失败空态（不再永久放弃重试）

### v1.5.5
- [x] src 架构重构：拆分 `api/`、`content/`、`dom/`、`ui/`、`utils/` 多层模块，各层 `index.js` 命名空间引导
- [x] 结果面板样式迁移至 `ui/results/styles.js`（浅 DOM 组件 CSS），工具栏样式收敛 Shadow DOM
- [x] 设计令牌 `ui/tokens.js` 引入，与 prototype 设计系统对齐，支持 Shadow/浅 DOM 双 scope 注入
- [x] 搜索历史持久化落地：`ui/toolbar/history.js` + `storage` 权限 + 下拉 focusout 收起
- [x] 国际化收敛（zh_CN / en，`default_locale`），`getMessage` 优先 chrome.i18n
- [x] 打包输出目录改为 `releases/`（build.js + clean 脚本 + README 说明）
- [x] 文档重构：README 使用说明优化 + SEO/GEO，openspec 三文档重建
- [x] 生成真实预览截图 `docs/screenshots/`（search/history/empty），README 预览区恢复引用
- [x] 搜索召回增强：放宽拦截主机白名单至 `*.jd.com`、候选模板回退、清除搜索覆盖层遮挡（替代 `display:none` 恢复）
- [x] 深度后台搜索：边搜边显（onPage 增量刷新）+ 排序维度深搜 + 分片续搜（单片 20 页续搜至末页/200 页上限）；新增 `paginator-deep.js`/`deep-search.js`/`history-item.js`
- [x] 代码审查修复：XHR 重复监听、init 依赖判空、decodeURIComponent 保护、observer 容器兜底、死代码移除、rAF 清理

### v1.5.3
- [x] 搜索历史持久化（chrome.storage.local），下拉关闭改 Shadow focusout
- [x] 恢复国际化（chrome.i18n 优先，移除 zh_TW），_locales 重建
- [x] 文档与 SEO/GEO 优化

### v1.5.2
- [x] DOM 提取商品性校验（跳过无详情链接且无主图的非商品项）
- [x] 修复清空搜索后原生列表空白（隐藏整个列表容器）
- [x] 修复价格重复显示（现价等于封顶价时，主价行始终渲染、不再重复渲染划线原价行）
- [x] 集成测试增强（非商品项过滤、隐藏/恢复容器断言）

### v1.5.1
- [x] 修复分页重放缺 Referer 导致翻页失败
- [x] 样式幂等注入、observer 150ms 节流、价格缓存 O(1)
- [x] 搜索匹配扩展分类名/店铺名/副标题
- [x] 测试增强（分页 Referer、列表评分、分页参数识别）

### v1.5.0
- [x] 工程化：ESLint + CI（lint+test+build 接入 PR/推送）
- [x] 集成测试（jsdom，47 断言）
- [x] 选择器集中化（src/dom/selectors.js）
- [x] 结果渲染分页（首屏 60 + 加载更多）
- [x] i18n 单一来源、UI 易用性提升

### v1.4.0
- [x] 基础搜索增强与 UI 初版

---
