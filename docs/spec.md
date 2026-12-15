# 京东夺宝岛搜索增强 — 项目规范（Spec）

**项目名称**: JD-Auction-Search
**版本**: 1.6.28
**类型**: 油猴脚本（Tampermonkey / Violentmonkey）+ 浏览器扩展（Manifest V3）双产物，同一份 `src` 产出
**适用浏览器**: Chrome / Edge（扩展 111+）/ Firefox（推荐油猴脚本）
**目标站点**: 京东夺宝岛 / 拍拍列表页（`1paipai.jd.com`；接口捕获按路径含 auction/paimai/paipai 过滤）

---

## 1. 项目定位

为京东夺宝岛列表页注入商品关键词搜索能力。原生夺宝列表页不支持搜索、只能手动翻页。
本项目通过**接口观测 + 跨页聚合 + DOM 兜底**三套机制，提供跨页实时过滤的搜索体验。同一份 `src` 由 `build.js` 产出油猴单文件脚本与 MV3 扩展包，环境差异只收敛在 `src/platform/`。

核心特性：
- 关键词实时搜索（商品名 / ID / 分类名 / 店铺名 / 副标题）
- 跨页聚合（自动重放分页请求，汇总全部分页商品）
- **深度后台搜索**：显示当前结果的同时，后台分片续搜更多页（每片 20 页，触顶续搜至末页或全局上限 120 页）；一轮聚合未达真正末页时，后台按间隔持续续翻后续页面商品，每页新命中即时增量刷新结果面板（边搜边显）
- **排序维度深搜**：翻完默认维度后尝试其它排序值重放（最多 3 个排序轴），聚合不同排序下暴露的不同商品
- **候选模板回退**：拦截过程按分数缓存候选模板，最优模板无法分页重放时遍历候选取聚合最多者
- **请求预算**：重放请求串行 + 固定 220ms 间隔，单次搜索上限 300 次请求，触顶即停并如实提示
- 接口失效自动兜底（降级为页面 DOM 提取）
- **加载进度提示**：结果面板顶部吸顶状态条，仅在真实加载中且未全量完成时显示「正在继续加载 · 已聚合 N 条」；加载停止、失败或全量完成后自动隐藏
- 搜索历史本地持久化（`localStorage`，刷新保留，上限 10 条）
- 多语言界面（简体中文 / 英文，内置字典，按 `navigator.language` 选择）

---

## 2. 目录结构

```
JD-Auction-Search/
├── manifest.json            # Manifest V3 配置（仅扩展产物使用；content_scripts 顺序即构建顺序）
├── VERSION                  # 唯一可编辑版本源（纯 x.y.z）；其余版本位置均为派生物
├── build.js                 # 构建入口：--target=userscript|extension|all（默认 userscript），实现见 scripts/build/
├── metadata.json            # 扩展元数据（名称/描述/关键词）
├── package.json             # 工程配置（lint/test/build/check/verify/clean）
├── package-lock.json        # 依赖锁文件（入库，CI 用 npm ci）
├── .github/workflows/       # ci.yml：PR/main 校验与产物上传；release.yml：v* 标签构建并发布 Release
├── CHANGELOG.md             # 版本变更日志
├── README.md / README_EN.md # 使用文档
├── index.html               # GitHub Pages 落地页（OG/Twitter/canonical/JSON-LD）
├── install/                 # 安装指南（HowTo + BreadcrumbList）
├── how-it-works/            # 工作原理（TechArticle + BreadcrumbList）
├── faq/                     # 常见问题（FAQPage 14 条）
├── 404.html                 # 错误页（noindex,follow，不入 sitemap）
├── assets/site.css          # 站点共享样式（落地页与文档页共用）
├── llms.txt / robots.txt    # GEO：AI 可读摘要与爬虫声明
├── sitemap.xml              # Pages 站点地图（仅 5 个 HTML 页面）
├── .nojekyll                # 关闭 GitHub Pages 的 Jekyll 处理
├── CITATION.cff             # 可引用的项目元数据
├── releases/                # 构建产物（jd-auction-search.user.js / jd-auction-search-v*.zip）
├── prototype/               # 设计原型（index.html 设计系统）
├── docs/                    # 文档集：spec.md（规范）/ check_list.md（验收）/ tasks.md（唯一任务来源）
│   ├── seo/                 # SEO/GEO 基线、全站页面方案（page-plan.md）、仓库元信息与 Wiki 源文件
│   ├── releases/            # 每个版本的结构化 Release 说明
│   └── ...                  # 展示素材、版本管理规范等
├── icons/                   # 扩展图标（16/48/128 PNG，manifest 引用）
├── _locales/                # 扩展商店展示用语言包（zh_CN / en；运行时文案内置在 utils/i18n.js）
├── scripts/
│   ├── smoke.js             #   测试入口（272 断言；用例分片见 smoke/）
│   ├── smoke/
│   │   ├── harness.js       #     断言计数、路径/版本/源文件清单
│   │   ├── static-checks.js #     版本一致性 / manifest 完整性 / node --check
│   │   ├── dom-env.js       #     jsdom 页面环境（按 manifest 顺序加载 src）
│   │   └── suites/          #     core（i18n/价格/安全/DOM/解析）、api（拦截/桥接）、pagination（分片/深搜）、ui（渲染/历史/销毁）
│   ├── version.js           #   版本单一来源内核：派生物清单、check()/sync()
│   ├── build/
│   │   ├── config.js        #     路径/版本（读 VERSION）/CLI 参数
│   │   ├── fs-utils.js      #     文件头版本同步、递归复制、产物清单
│   │   ├── userscript.js    #     油猴产物：manifest 校验 + 元数据头 + IIFE 拼接
│   │   └── extension.js     #     扩展产物：dist 组装 + zip 打包 + 清理
│   ├── check-userscript.js  #   构建产物校验（以页面上下文执行 .user.js 并断言）
│   ├── check-prototype.js   #   原型与设计系统一致性校验
│   ├── seo-audit.js         #   SEO/GEO 静态审计（README/meta/社区文件/落地页/GEO 资源）
│   ├── seo-page-audit.js    #   全站逐页审计（元信息/标题层级/JSON-LD/内链/sitemap 一致性）
│   ├── release-notes.js     #   Release 说明结构校验与草稿生成
│   └── bump-version.js      #   版本 CLI：--check 校验 / 无参从 VERSION 同步 / 传参写入并同步
├── src/
│   ├── platform/            # 唯一的环境差异层
│   │   ├── adapter.js       #   kind 识别 / storage / injectCss / onBridgeMessage
│   │   └── bridge.js        #   仅扩展：主世界旁路观测 fetch/XHR 并 postMessage 回传
│   ├── content.js           # 主入口：document-start 先 hook()，DOMContentLoaded 再 init()
│   ├── api/                 # 接口层：观测 / 模板 / 分页 / 深搜
│   │   ├── index.js         #   命名空间引导（MAX_SORT_AXES / REQUEST_INTERVAL_MS / MAX_REQUESTS_PER_RUN）
│   │   ├── interceptor.js   #   fetch/XHR 观测，捕获真实列表请求；扩展走桥接分支
│   │   ├── template.js      #   请求模板打分选优、锁定、首页缓存、候选模板缓存
│   │   ├── paginator.js     #   分页重放（串行 + 间隔 + 预算、fromPage/分片续搜/finished 元信息）
│   │   ├── paginator-rules.js # 分页重放辅助（absUrl/findPageParam/buildPageRequest）
│   │   └── paginator-deep.js  # 排序维度深搜（collectSortAxes/applySortAxis/replayTemplateDeep）
│   ├── content/             # 内容编排层
│   │   ├── instrument.js    #   埋点接线（inject/session/error + 全局异常钩子，无遥测时静默）
│   │   ├── enhancer.js      #   主增强器：hook/init/状态/生命周期/页面判断
│   │   ├── search.js        #   搜索编排：响应处理/过滤/跨页自动加载/清除恢复
│   │   ├── deep-search.js   #   后台深度搜索（分片续搜循环 + 边搜边显合并）
│   │   └── resume-search.js  #   后台持续续搜（一轮未达末页后按间隔续翻后续页面）
│   ├── dom/                 # 京东页面 DOM 适配层
│   │   ├── index.js         #   命名空间引导
│   │   ├── selectors.js     #   京东选择器集中配置（单一维护点）
│   │   ├── observer.js      #   列表变化观察（搜索态跳过原生更新）
│   │   ├── extract.js       #   DOM 商品字段提取（含商品性校验）
│   │   ├── price-text.js    #   原生卡片价格文本回查（带缓存）
│   │   ├── native-list.js   #   原生列表显隐辅助（hideNativeProducts/showNativeProducts）
│   │   └── filter.js        #   浏览态原生列表关键词过滤
│   ├── ui/                  # 界面层
│   │   ├── index.js         #   命名空间引导
│   │   ├── tokens.js        #   设计令牌（中性灰 + 京东红，按 scope 注入）
│   │   ├── styles.js        #   内联样式聚合（令牌+工具栏+组件）
│   │   ├── components.js    #   Shadow DOM 工具栏组件样式
│   │   ├── toolbar.js       #   工具栏外壳（Shadow DOM 注入/挂载 + setLoadingHint）
│   │   ├── toolbar/
│   │   │   ├── events.js    #   输入防抖/提交/键盘导航/失焦收起
│   │   │   ├── history.js   #   搜索历史持久化（JDSPlatform.storage）与下拉渲染
│   │   │   └── history-item.js # 单条历史项构建（防 XSS/交互）
│   │   ├── results.js       #   结果面板公开 API（展示/隐藏/空态/销毁）
│   │   ├── results/
│   │   │   ├── host.js      #   面板宿主：覆盖层/定位/网格容器
│   │   │   └── styles.js    #   面板与浅 DOM 组件样式
│   │   ├── products.js      #   商品卡渲染（内联样式，脱离原生 DOM）
│   │   ├── price-render.js  #   价格区渲染（主价/划线原价）
│   │   ├── countdown.js     #   拍卖倒计时单例计时器（每秒递减刷新剩余时间）
│   │   └── skeleton.js      #   骨架屏 fallback
│   ├── telemetry/           # 匿名遥测（window.__JDS__.JDSTelemetry，不额外暴露全局）
│   │   ├── index.js         #   开关（默认关闭）/ 运行时版本 / emit 统一入口
│   │   ├── schema.js        #   事件白名单 + 值域收敛（ID，禁 URL/关键词）+ FNV-1a 哈希
│   │   ├── codes.js         #   稳定错误码表（INJ/TPL/RPL/PAR/BRG 五类，编号只增不改）
│   │   ├── buffer.js        #   环形缓冲 100 条（localStorage 持久化，坏数据自愈）
│   │   └── transport.js     #   5s 合并 / 单批 20 条 / 1s-2s-4s 退避；端点为空即零出站
│   └── utils/               # 工具层
│       ├── index.js         #   命名空间引导
│       ├── i18n.js          #   国际化（内置 zh-CN/en 字典，navigator.language 决定）
│       ├── extract.js       #   商品基础字段提取（多态兼容）
│       ├── price.js         #   价格解析（分单位归一/文本解析）
│       ├── format.js        #   文本格式化（HTML 转义/价格格式化）
│       ├── transform.js     #   响应转换（提取数组/去重）
│       └── ui-shared.js     #   Toast 样式内联注入 / Shadow DOM 查询
```

`docs/spec.md`、`docs/check_list.md`、`docs/tasks.md` 三者构成项目文档集：规范、验收、任务分别单一维护，任务不在这两份文档中重复记录。

**命名空间约定**：每个模块 IIFE 形如 `(function (global) { ... })(window.__JDS__ || (window.__JDS__ = {}));`，页面只暴露一个 `window.__JDS__`；模块内部裸引用一律走 `global.X`，避免依赖全局污染。

---

## 3. 架构与数据流

```
页面加载（document-start）
  └─ content.js → enhancer.hook()（幂等）
       ├─ 油猴路径：直接包裹页面 window.fetch / XMLHttpRequest（页面主世界，@grant none）
       └─ 扩展路径：监听 bridge.js 的 postMessage 回传（主世界旁路观测，只读响应）
  └─ DOMContentLoaded → enhancer.init()
       ├─ dom/observer 监听列表变化
       └─ ui/toolbar 注入搜索栏（Shadow DOM）
                    │
用户输入关键词
  └─ ui/toolbar/events → content/search 编排
       ├─ 即时：用「当前已聚合」的商品先渲染结果面板（不等待全量分页）
       ├─ 后台：api/paginator 重放分页 → 跨页聚合；每翻完一页 onPage 回调
       │        增量合并新命中并刷新结果面板（边搜边显、计数实时增长）
       ├─ 深搜：排序维度深搜 + 候选模板回退，聚合更多不同分页/维度的商品
       ├─ 分片续搜：单片 20 页，翻满未到末页则继续下一片，直到末页或全局 120 页上限
       ├─ 后台持续续搜：一轮结束仍未达真正末页时，按 `RESUME_INTERVAL_MS`（1.5s）间隔在后台续翻后续页；
       │        每轮先重置请求预算；末页 / 无模板 / 跨轮 200 页刹车 / 销毁时停止
       ├─ 预算：单次搜索最多 300 次请求（串行 + 220ms 间隔），触顶即停并提示
       ├─ 过滤：关键词匹配（name/id/category/shop/subtitle）
       ├─ 兜底：api 不可用时 dom/extract 从页面 DOM 提取
       └─ ui/results 展示结果面板（fixed 覆盖层遮挡原生列表，原生列表始终存活）
                    │
清空搜索
  └─ 隐藏结果面板，原生列表（始终未被 display:none）天然恢复显示
```

**双运行形态与拦截可靠性**
- 油猴脚本以 `@grant none` 运行在页面主世界，看到的 `fetch` / `XMLHttpRequest` 就是页面自己的，捕获到的模板与真实请求完全一致——这是跨页聚合生效的前提。
- MV3 扩展的 content script 处在隔离世界（isolated world），改写的是自己的包装副本，页面请求不经过它。因此扩展改为在主世界注入 `src/platform/bridge.js`（`world: "MAIN"`、`run_at: document_start`），只**旁路观测**响应体，用 `postMessage` 把 `{ type:'capture', url, template, data }` 回传给 content 侧；content 侧再用 `_isAuctionUrl` / `_isListResponse` 二次校验后才采用。
- 桥接只读不写：不修改页面响应，不注入远程代码。

**样式隔离策略**
- 工具栏：Shadow DOM（`:host`），由 `ui/styles.js` 组合令牌+组件样式注入
- 结果面板：浅 DOM（挂载 `#jds-results-host`，fixed 全屏 `pointer-events:none` 覆盖层），由 `results/styles.js` 注入；搜索态时 `.jds-results-panel.is-visible` 白底覆盖层遮挡原生列表，**原生列表不被 `display:none`**（避免京东虚拟列表卸载后无法恢复）
- 设计令牌 `ui/tokens.js` 与 `prototype/styles/tokens.css` 设计系统保持一致

---

## 4. 功能清单

| 功能 | 说明 | 状态 |
|------|------|------|
| 实时关键词搜索 | 输入即过滤，覆盖 name/id/分类/店铺/副标题 | ✅ |
| 跨页聚合 | api/paginator 重放分页，汇总全部分页 | ✅ |
| 接口兜底 | api 失败时降级 dom/extract DOM 提取 | ✅ |
| 搜索历史持久化 | `JDSPlatform.storage`（油猴=localStorage，扩展同实现），刷新保留，上限 10 | ✅ |
| 历史下拉交互 | 聚焦显示、单条删除、一键清空、focusout 收起 | ✅ |
| 结果面板 | 覆盖层、骨架屏、空状态、加载更多 | ✅ |
| 原生列表遮挡 | 搜索态用结果面板覆盖层遮挡，原生列表始终存活，清除即恢复 | ✅ |
| 深度后台搜索 | 边搜边显 + 分片续搜（单片 20 页，续搜至末页/全局 120 页上限）；一轮未达末页后台持续续翻 | ✅ |
| 排序维度深搜 | 含默认维度（null）+ 最多 3 个排序轴，聚合不同商品 | ✅ |
| 候选模板回退 | 最优模板失败则遍历候选模板聚合最多者 | ✅ |
| 请求预算 | 串行 + 220ms 间隔 + 单次 300 次上限，触顶停止 | ✅ |
| 加载进度提示 | 面板顶部吸顶状态条，仅真实加载中显示「正在继续加载 · 已聚合 N 条」；停止/完成自动隐藏 | ✅ |
| 双产物 | 同一 src → `.user.js` 单文件 + MV3 扩展 zip | ✅ |
| 多语言 | 简体中文 / 英文（内置字典 + `navigator.language`） | ✅ |
| 设计令牌 | 中性灰 + 京东红，Shadow/浅 DOM 双 scope | ✅ |

---

## 5. 技术约定

- **一份源码，两种产物**：`build.js --target=all` 同时产出 `releases/jd-auction-search.user.js`（元数据头 + 按 `manifest.content_scripts[0].js` 顺序拼接、IIFE 包裹）与 `releases/jd-auction-search-v<ver>.zip`
- **环境差异收敛**：只有 `src/platform/` 知道自己在哪种宿主里；其余模块一律通过 `window.__JDS__.JDSPlatform` 取存储 / 样式注入 / 桥接能力。新增宿主只需实现 `kind` / `storage` / `injectCss` / `onBridgeMessage`
- **Manifest V3（仅扩展）**：无 background、无 `permissions` / `host_permissions` / `web_accessible_resources`；入口脚本首位 `platform/adapter.js`；第二个 content_scripts 挂 `platform/bridge.js`（`world: "MAIN"`、`document_start`）；`minimum_chrome_version: "111"`
- **油猴元数据**：`@match *://1paipai.jd.com/*`、`@exclude *://1paipai.jd.com/search*`、`@run-at document-start`、`@noframes`、`@grant none`、`@updateURL`/`@downloadURL` 指向本仓库 `main` 的 `releases/jd-auction-search.user.js`
- **注入范围**：manifest 的页面脚本与 MAIN world 桥接均排除 `*://1paipai.jd.com/search*`；运行时 `_isSupportedPage()` 再按 `hostname === 1paipai.jd.com` 且路径非 `/search` 兜底，普通京东搜索页（`search.jd.com`）或旧版宽匹配加载时不挂钩接口、不注入 UI
- **请求纪律**：重放串行，固定 `REQUEST_INTERVAL_MS = 220`；`MAX_REQUESTS_PER_RUN = 300`；全局页数 `GLOBAL_MAX = 120`；排序轴 `MAX_SORT_AXES = 3`（含默认维度）；后台续搜轮间隔 `RESUME_INTERVAL_MS = 1500`，跨轮硬刹车 `GLOBAL_HARD_MAX = 200` 页
- **选择器集中**：所有京东 DOM 依赖集中在 `dom/selectors.js`，改版只改一处
- **模块契约**：每个模块 IIFE 接收 `window.__JDS__` 单一命名空间；`manifest.json` 的脚本列表即构建顺序，`build.js` 会校验「src 下每个 js 都已登记」「无重复登记」「MAIN world 桥接不得混入页面序列」
- **构建预检**：`build.js` 在打包前强制 manifest 与 package 版本一致；扩展打包前校验 dist 内 manifest 声明的脚本/图标/默认语言包齐全，并清理暂存目录（失败也清理）
- **安全**：HTML 转义（`utils/format.js`）、无内联事件、无外部网络请求；桥接消息带一次性令牌并二次校验 URL、来源与响应结构；商品图主机限制为 `*.jd.com` / `*.360buyimg.com`
- **版本单一来源**：根目录 `VERSION`（纯文本 `x.y.z`，无 `v` 前缀）是唯一可编辑版本源；其余全部位置均为派生物，禁止手工修改。派生物清单集中在 `scripts/version.js`，由 `npm run version:sync` 自动写入、`npm run version:check` 只读校验；`npm test` 与 `npm run verify`、CI/Release 均强制校验。改版本只做三步：改 `VERSION` → `npm run version:sync` → `npm run verify`。也可用 `node scripts/bump-version.js <ver>` 一步写入 `VERSION` 并同步。规则：仅接受 `x.y.z`，禁止降级，同版本空跑不写入。
- **质量门禁**：`npm run verify` = `version:check` → lint（0 error 0 warning）→ `proto:check` → `seo:check`（SEO/GEO 100 分）→ `release:check` → `npm test`（272 断言）→ `build:all` → `check:userscript`（把产物当真脚本执行并断言 19 项）
- **CI / 发布**：`ci.yml` 使用只读 `contents` 权限、15 分钟超时与 `checkout/setup-node/upload-artifact@v6`；`release.yml` 由 `v*` 标签触发，先校验标签与唯一源 `VERSION` 一致并跑完整门禁，再创建 GitHub Release；发布说明只接受 `docs/releases/v<ver>.md`，资产只上传当前版本 `.user.js` 与 `jd-auction-search-v<ver>.zip`，不带历史 zip
- **构建可复现**：扩展 zip 打包时固定条目时间戳，同一源码连续构建 SHA256 一致（便于 Release 资产校验）
- **文件规模**：任何单个源码文件不得超过 200 行（`npm test` 会静态检查）；构建与测试脚本同样通过 `scripts/build/`、`scripts/smoke/` 拆分控制规模
- **产物体积预算**：油猴单文件产物 < 300 KB（`npm run check:userscript` 守卫；当前 ≈ 250 KB）。2026-12-15 由 250 KB 上调，为 M0–M2 规划的新模块（遥测 / 设置面板 / 诊断导出 / 筛选排序）预留空间；再上调须同步本行与脚本阈值

---

## 5.1 原型与代码一致性约定

`prototype/` 是高保真设计系统原型，作为 UI 实现的单一可信源参考。目录结构固定为 `index.html` + `styles/{tokens,layout,components}.css` + `js/{spec,data,search,app}.js`，以经典 `<script src>` 顺序加载，保证 `file://` 直开可用。为避免原型与扩展代码脱节，约定如下：

- **版本号同步**：原型导航（`#proto-version`）与页脚显示的版本号必须与唯一源 `VERSION` 一致；`npm run version:sync` 会替换 `prototype/index.html` 内的版本字面量并由 `npm run version:check` 校验，因此版本值至少保留一处字面量（footer 由 `app.js` 读取导航文本后拼接）。
- **设计令牌单一来源**：设计变量（颜色 / 间距 `--space-*` / 字体栈 / 圆角 / 阴影）以 `ui/tokens.js` 为权威，原型 `styles/tokens.css` 与之对齐；改动令牌需两处同改，并补注释说明维护约定。原型色值卡随主题动态读取 CSS 变量，避免"深色色块配浅色色值"。
- **卡片结构对齐**：原型商品卡的信息层级、价格区（现价 / 起拍 / 划线原价 / 出价人数 / 倒计时）与 `ui/products.js` + `ui/price-render.js` 保持一致；命中字段以 `product-tags` 单独标注，状态不再重复渲染两遍。
- **交互行为对齐**：搜索防抖（`DEBOUNCE_MS`）、历史下拉（锚定 `.ext-search-wrap`，点击外部/Esc 收起）、分页聚合（首屏 `DEMO_PAGE=12`、结果区内滚动，真实实现 `PAGE_SIZE=60`）等交互以 `ui/toolbar/*` + `ui/results.js` 为权威，原型须如实反映，不得用静态截断提示替代。
- **数据真实性**：原型演示数据为 62 条示例商品（演示分页按 12 条/批），英雄区指标仅展示诚实可验证项：62 示例商品 / 6 检索字段 / 12 组件（6/4/2）/ 5 加载状态；不得再出现未经验证的包体大小或延迟数值。

---

## 5.2 搜索链路并发与容错契约

聚合链路只允许一条在途：预热定时器、首屏搜索、详情页延时重试、后台续搜都必须通过 `enhancer._loadSingle()` 进入，内部复用 `_loadPromise`（失败吞掉、不向调用方抛错），任何直接调用 `_autoLoadProducts()` 的入口视为违规。后台续搜轮次额外让位：`_loadPromise || state._loadingAll` 为真时重新排程，不与在途聚合并行。

失败计数只反映「连续颗粒无收」：每轮起点记录商品数快照，结束由 `_noteLoadOutcome(baselineCount)` 判定——有新数据清零 `_loadRetries`，否则自增；拦截器收到商品时直接复位。禁止把计数当全局累计状态。

分页重放对异常分级处理：默认排序轴失败向上抛出（交由上层换候选模板），额外排序轴失败只置 `finished=false` 并继续，不清空已聚合结果；HTTP 200 但 `_isBusinessErrorPayload(data)` 为真（`success/ok === false` 或 code 不在 `0/200/ok/success/true`）不得当作末页——首屏抛错换模板，中途页保留已完成页并标未完成。

去重合并语义：`deduplicateProducts` 以 id（缺失时用名称+图片指纹）为键保留首次出现位置，命中重复项时用后到值刷新易变字段（`FRESH_FIELDS`：价格 / 出价人数 / 状态 / 倒计时等），稳定字段（名称、图片、链接、分类等）不被空值覆盖，顺序稳定以避免面板跳动。

清空搜索与续搜停止：仅「从搜索态退出」（上一次渲染 `state.searchMode === true`）才调用 `_cancelBackgroundResume()` 置 `_resumeStopped` 并清定时器；浏览态自身的刷新不得停链。用户重新输入关键词进入搜索态时复位 `_resumeStopped = false`。

面板尺寸：结果面板宽度由样式表统一声明（`width: 1230px; max-width: 100%`）并按 1100/860/640px 三档降列，不得在 JS 中写死内联宽度；倒计时按注册时记录的绝对截止时间戳每 tick 重算，避免累减漂移。

---

## 5.3 语义化 ID 约定

为便于调试定位（DevTools 选择器、自动化脚本、问题复现），原型与运行代码的可交互结构一律带语义化 id，命名规则固定为 `<前缀>-<区域>-<角色>`，用小写 kebab-case。

**运行代码（`src/`）以 `jds-` 为前缀**：

| ID | 位置 | 含义 |
|----|------|------|
| `jds-search-wrapper` | `ui/toolbar.js` | 工具栏宿主（页面级，浅 DOM） |
| `jds-toolbar` / `jds-search-box` | `ui/toolbar.js` | 工具栏区域 / 搜索框容器（Shadow DOM） |
| `jds-search-input` / `jds-search-clear` / `jds-search-btn` | `ui/toolbar.js` | 输入框 / 清除 / 提交 |
| `jds-count` / `jds-loading-hint` | `ui/toolbar.js` | 命中计数 / 聚合中提示 |
| `jds-history` / `jds-history-head` / `jds-history-title` / `jds-history-list` / `jds-history-empty` / `jds-history-clear` | `ui/toolbar.js` | 历史下拉各部件 |
| `jds-results-host` / `jds-results-panel` / `jds-results-style` | `ui/results/host.js` | 结果面板宿主 / 面板 / 样式表 |
| `jds-product-grid` / `jds-empty-overlay` / `jds-empty-title` / `jds-empty-desc` / `jds-empty-action` / `jds-load-more` | `ui/results*`、`ui/products.js` | 网格、空态、加载更多 |
| `jds-card-<productId>` | `ui/products.js` | 单个商品卡（商品 id 规整为 `[A-Za-z0-9_-]`，原值存 `data-jds-card-id`） |
| `jds-countdown-<seq>` | `ui/price-render.js` | 倒计时元素 |

- 同一角色在页面上有多份（如每张卡的价格行）时，**不使用重复 id**，改用 `data-jds-role="..."` 属性；id 只用于唯一节点。
- 内部模块取节点优先用 id 查询（`#jds-*`），类名只用于样式，避免样式重命名打断逻辑。

**原型（`prototype/index.html` + `js/app.js`）以 `proto-` 为前缀**，与代码一一对应：`proto-toolbar`、`proto-search-input`、`proto-search-clear`、`proto-search-submit`、`proto-history-panel`、`proto-history-list`、`proto-history-clear`、`proto-history-empty`、`proto-count-wrap` / `proto-count`、`proto-status` / `proto-status-text` / `proto-status-action`、`proto-product-grid`、`proto-mode-group`、`proto-phone-input` / `proto-phone-submit` / `proto-phone-count` / `proto-phone-list`、`proto-theme-toggle`、`proto-toast-stack` 等；商品卡不复用重复 id，单卡以 `data-proto-card-id` 标记，卡内重复节点用 `data-proto-role`。页内锚点（`#top` / `#demo` / `#tokens` / `#components` / `#patterns` / `#mobile`）保持语义名不变，避免破坏外链深链接。

**落地页（根 `index.html`）以 `page-` 为前缀**：`page-nav`、`page-theme-toggle`；章节锚点（`#features` / `#screenshots` / `#architecture` / `#install` / `#docs` / `#faq`）同为对外深链接，保持不变。子页面（`install/`、`how-it-works/`、`faq/`、`404.html`）沿用同一前缀与 `skip-link` + `<main id="main">` 结构，样式统一来自 `assets/site.css`。

---

## 5.4 匿名遥测与隐私契约

遥测是 `window.__JDS__.JDSTelemetry`（`src/telemetry/*`，不额外暴露第二个全局），与搜索链路同处一个命名空间但完全解耦：埋点任何异常都必须被吞掉，不得影响搜索主流程。

**默认关闭**：开关存 `localStorage['jds_telemetry']`（值为 `'1'` 才开启）。未开启时 `emit()` 直接返回 `null`，不读不写队列。默认关闭的次序不可颠倒——必须先有设置面板（`T-PROD-011`）与隐私政策（`T-PROD-301`），才能把默认值改为开启。

**零出站**：`JDSTelemetry.ENDPOINT` 为空字符串的构建（当前全部构建）不发起任何网络请求，`sendNow()` 立即返回 `0`；队列仅在本机 `localStorage['jds_telemetry_q']` 内滚动。

**白名单与脱敏**（`schema.js`）：事件名必须已在 `EVENTS` 登记，未登记事件整体丢弃；字段按事件白名单逐个取值，值只接受布尔、有限数字（取整、`|n| ≤ 1e6`）与匹配 `^[A-Za-z0-9_.+-]{1,24}$` 的短标识——因此 URL、搜索关键词、商品名、账号等自由文本无法进入。异常信息一律经 `T.hash()`（FNV-1a 32 位、base36、截断 200 字符）压成不可逆短标识。单事件序列化后 ≤ 512 字节，超限先丢 `k`（运行形态）再整体丢弃。

**错误码**（`codes.js`）：异常只上报稳定码，不上报原始 message。码制为「六类前缀 + 三位序号」——`INJ` 注入 / `TPL` 模板 / `RPL` 重放 / `PAR` 解析 / `BRG` 桥接 / `RUN` 运行期，例如 `RPL002` 表示重放超时。编号**只增不改**，废弃码保留（避免历史日志失去可读性），禁止复用；`T.isCode()` 只认表内值，`T.codeName()` 供诊断面板反查语义名。运行期异常由 `Instrument.bindGlobalErrors()` 在 document-start 绑定 `error` / `unhandledrejection`，只记 `RUN001`/`RUN002` + 首行哈希（`T.hash`），**绝不外发原始 message 或堆栈**；绑定幂等，重复调用返回 `false`。

**接线**（`content/instrument.js`）：内容层不直接调 `emit()`，统一经 `JDSContent.Instrument`——`initOk(page)` / `initFail(page, code)` / `session()`。接线层在遥测模块缺失、开关关闭或未达采集条件时静默返回（`undefined`），调用方无需判空，埋点永不抛错。`enhancer.init()` 的三个出口已接入：非目标页早退（`INJ005`）、依赖模块缺失（`INJ004`）、挂载成功（`ok:true` + `list`/`detail`）。

**缓冲与出站**（`buffer.js` / `transport.js`）：环形队列上限 100 条，超限丢最旧；读取到坏 JSON 时清空该键自愈。发送为 5s 合并、单批 ≤ 20 条，失败批次放回队首并按 1s/2s/4s（±20% 抖动）重试，连续 3 次失败后停止本轮重试、事件留在队列等下次会话补发。投递使用载入时抓取的原生 `fetch` 快照（`credentials: 'omit'`、`keepalive: true`），避免被本项目注册的请求拦截器二次包裹。

**版本口径**：`JDSTelemetry.VERSION` 是运行时版本字面量，属于 `scripts/version.js` 的文本派生物（正则 `T\.VERSION = '(\d+\.\d+\.\d+)'`），禁止手改。

---

## 5.5 任务记录唯一来源

`docs/tasks.md` 是本项目**唯一**的未完成 / 剩余任务来源（single source of truth），涵盖功能、发布、文档、运维等所有待办。

- 新增任务、待办、Backlog 只写入 `docs/tasks.md`；原任务完成后从待办区移入同文件的「已完成任务（归档）」。
- 其他文档（README / README_EN / CHANGELOG / `docs/spec.md` / `docs/check_list.md` / `docs/README.md` / 源码注释等）发现「待办 / TODO / 待验证 / 未实施 / 未闭环」等任务型表述时，先登记到 `docs/tasks.md`，原位置只保留问题证据或方案正文，并链接到任务文件。
- 禁止新建第二份任务清单；`docs/check_list.md` 的验收项与 `.github/PULL_REQUEST_TEMPLATE.md` 的提交前检查属于流程模板，不维护项目任务状态。

---

## 6. 版本历史

### v1.6.22
- **文档目录合并**：`openspec/` 并入 `docs/`，规范与验收清单路径改为 `docs/spec.md`、`docs/check_list.md`，`openspec/` 目录移除
- **引用同步**：README / README_EN / 落地页、PR 模板、CONTRIBUTING、SUPPORT、任务文档与规范内部路径全部改指新位置

### v1.6.21
- **任务治理**：`docs/tasks.md` 成为唯一任务来源；`openspec/check_list.md` 发布前待办与旧 `openspec/tasks.md` Backlog 全部迁入，删除冗余任务文档
- **规范**：新增 §5.3「任务记录唯一来源」，README / README_EN / docs/README / PR 模板引用同步

### v1.6.20
- **加载提示改吸顶状态条**：`#jds-loading-hint` 从 Shadow DOM 工具栏下方（绝对定位锚到视口角落，窄屏/滚动后难发现）迁入结果面板内部顶端，`position: sticky; top: 0` 随面板滚动常驻；白底 + 细边 + 轻阴影 + 红点呼吸动画，`role=status` / `aria-live=polite`
- **提示跨结果集重建保留**：结果面板重渲染会清空内容，新增 `_resetPanelContent()` 在清空后把提示节点插回面板顶部，避免续搜状态条被一并移除
- **续搜单轮只翻一个分片**：`_resumeRound()` 由「轮内 while 翻到末页/硬刹车」改为单次 `loadAllProducts(CHUNK)`，一轮结束即返回由排程器间隔下一轮，避免单轮长时间占用主线程、失去边搜边显节奏
- **lint 修复**：`deep-search.js` 的 `finally` 中早退 `return` 改为 `if (this._inited)` 包裹，消除 `no-unsafe-finally`
- **测试**：断言 156→176（提示在面板内/吸顶/结构、结果集重建后保留、单轮单分片、预算触顶真实最后页）

### v1.6.19
- **后台持续续搜**：一轮分片聚合结束仍未达真正末页时，不再停在残缺结果；按 `RESUME_INTERVAL_MS`（1.5s）间隔在后台持续续翻后续页面商品，边搜边显。每轮先 `beginRun()` 重置请求预算；末页 / 无模板 / 跨轮 200 页硬刹车 / 组件销毁时停止；续搜定时器在 `destroy` 清理
- **结构**：续搜编排拆到 `src/content/resume-search.js`（`_scheduleBackgroundResume` / `_resumeRound` / `_resumePageProgress`），manifest 登记；`api/index.js` 新增 `beginRun()` 与 `RESUME_INTERVAL_MS`
- **测试**：断言 144→156（续搜从记录起点翻页、增量合并、末页停止并置 `_allLoaded`、无模板守卫）

### v1.6.18
- **结果卡片对齐原生**：白底无框、1:1 浅灰底主图（`contain`）、红价 + 划线原价、出价人数右对齐、标签行（备件库自营/99成新）、13px 两行标题、灰色时间行、红底通栏「立即出价」；网格 5 列 / 10px 间距 / 面板白底
- **结构**：标签逻辑拆到 `src/ui/product-tags.js`（src 41→42）；manifest 登记
- **测试**：断言 137→144（结构顺序、标签行、出价按钮与整卡链接）

### v1.6.17
- **结果完整性根因修复**：末页前短页不再提前终止；支持 offset/start + limit 型分页，无参数时注入 `page` 试探；最优模板只有「已证明可分页」才短路候选，所有列表模板都进候选池且仅锁定可分页模板；首页缓存取条数最多者；响应解析取「最像商品」的数组并放宽递归到 6 层；桥接补读 Request 对象 body；预算耗尽跳过排序轴、续片收尾
- **搜索匹配字段**：补充品牌（`brandName`）与 `tags/keywords/labels`
- **测试**：断言 130→137（短页、注入分页、候选不短路、顶层非商品数组、深层嵌套、品牌/标签匹配）

### v1.6.16
- **多分片丢数据（P1）**：`_autoLoadProducts` 成功分支把 `state.products` 覆盖为「本分片 items」→ 改为 `_mergeProducts()` 并集去重；>20 页或候选模板多轮聚合不再只剩最后一片
- **失败空态不触发（P1）**：`_loadRetries` 仅在 `finally` 自增，触发条件 `<3` 与判定 `>=3` 用同一计数，第 3 次结束后不再有新调用 → 在 `finally` 内收口：计数≥3 且无商品即置 `_apiFailed` + toast（去重）并刷新；详情页重试后仍空也置失败标记
- **主机校验安全**：`_isAuctionUrl`、桥接 `isJdHost` 改为 `new URL(url, location.href)` 解析 `hostname`（`jd.com` 或 `.jd.com` 结尾），拒绝查询串/路径伪造 `.jd.com` 的外站地址；桥接与 XHR 的相对 URL 先绝对化再判定与回传，避免漏捕获
- **XHR 监听泄漏**：桥接 `load` 监听改 `{once:true}`
- **分页展开被重置**：同一结果集仅变长时按用户已展开页码补渲染，`renderProducts` 不再强制回第 1 页
- **测试**：断言 125→130，新增伪造域名、相对 URL、多分片并集回归

### v1.6.15
- **代码审查与缺陷修复**：候选模板遍历短路（`finished=true` 的首页候选会阻断可分页候选）、排序轴收敛（含默认维度共 3 轴）、`MutationObserver` 非法 `data-*` 通配、结果面板滚动帧逐帧 `querySelector` + 重复写宽、商品详情链接主机白名单（拒绝 `//evil.com` 跳出站）、中文输入法组字期触发全量过滤、历史项点击双次刷新、后台翻页逐页重建网格（改为 180ms 尾随节流）、首屏盲目预热（改为等首次搜索按需触发）、定时器/样式残留泄漏
- **语义化 ID 规范化**：运行代码补齐 `jds-toolbar` / `jds-search-box` / `jds-search-clear` / `jds-history-*` / `jds-empty-*` / `jds-loading-hint` 等 id，内部查询改 id 优先；商品卡 id 规整为合法标识符并保留 `data-jds-card-id`；原型统一改 `proto-*` 前缀，修复 `renderHistory` 重写 `innerHTML` 导致列表引用游离与 id 重复、历史关键词 `innerHTML` 注入风险
- **模块拆分**：`build.js`（212 行）拆为 `scripts/build/{config,fs-utils,userscript,extension}.js` + 薄入口；`scripts/smoke.js`（486 行）拆为 `scripts/smoke/{harness,static-checks,dom-env,suites/*}.js`；lint 覆盖 `scripts/**/*.js`，断言 121→125
- **版本同步扩展**：`bump-version.js` 现覆盖 src + scripts + build.js + 两个 HTML 入口，`version:sync` 一并校验

### v1.6.14
- **迁移为油猴脚本**：同一份 src 新增 `userscript` 产物（`releases/jd-auction-search.user.js`，`@grant none` 页面上下文），扩展形态保留；`build.js` 支持 `--target=userscript|extension|all`
- **修复隔离世界导致拦截失效（P0）**：扩展 content script 包裹不到页面自身请求 → 新增 `src/platform/bridge.js` 主世界旁路观测 + `postMessage` 回传，content 侧二次校验；油猴路径直接在主世界包裹，从机制上绕开该缺陷
- **修复默认排序商品永不聚合**：`_collectSortAxes` 识别到 sort 参数时丢弃了 `null` 默认维度 → 改为 `[null].concat(...)` 并保留最多 3 个排序轴
- **新增请求刹车（P1）**：`REQUEST_INTERVAL_MS=220` 串行间隔 + `MAX_REQUESTS_PER_RUN=300` 单次预算；全局页数上限 200→120；顺带修复 `rawFetch` 未绑定的 Illegal invocation
- **平台适配层**：`src/platform/adapter.js` 统一 `kind` / `storage` / `injectCss` / `onBridgeMessage`；历史改用 `JDSPlatform.storage`，i18n 去掉 chrome.i18n 依赖，样式改内联注入（删除 `src/styles.css`、`src/background.js`，manifest 去掉 storage/permissions/web_accessible_resources）
- **命名空间收敛**：38 个模块 IIFE 统一挂 `window.__JDS__`，页面不再暴露多个全局；模块内裸引用全部走 `global.X`
- **修复既有语法污染**：`src/ui/results/styles.js` 首行混入中文说明，导致整文件语法错误、结果面板样式从未生效
- **测试夹具重写**：从 `vm.createContext` 改为 jsdom `runScripts: 'outside-only'` + `window.eval`，与真实页面上下文一致；断言 108→121（平台层 / 桥接 / 预算 / 排序轴 / localStorage）
- **工程**：新增 `.github/workflows/ci.yml`（npm ci → lint → test → build → check-userscript）、`scripts/check-userscript.js`（构建产物 19 项断言）、`package-lock.json` 入库

### v1.6.7
- 重构构建脚本 build.js：模块化拆分、zip 打包 Promise 化、构建失败设置退出码；版本号全量同步至 v1.6.7

### v1.6.6
- 补充项目文档：修正 spec.md 目录树与版本历史、check_list.md 断言数（97→108）与拍卖倒计时验收项、README 贡献章节版本同步命令描述、docs/README 截图说明

### v1.6.5
- 文档更新：README/README_EN 补充「拍卖倒计时」功能说明、修正测试断言数（108）与 README_EN 版本徽章（1.5.5→1.6.5）；版本号全量同步至 v1.6.5

### v1.6.4
- 修复拍卖倒计时不跳动：新增 `src/ui/countdown.js` 单例计时器，解析剩余时间文案每秒递减刷新；`price-render.js` 渲染时注册；重渲染/销毁时 `clearCountdowns()` 释放；`manifest.json` 注册脚本

### v1.6.3
- 规范与版本号统一：openspec 三文档（spec/tasks/check_list）、prototype 设计系统、版本同步脚本文件头统一对齐至 v1.6.3
- 代码审查结论：全量源码通过 ESLint（0 错误）、冒烟测试 97/0 全绿、无超 200 行文件、XSS 防护（textContent/escapeHtml/SAFE_URL_RE）与接口白名单（`JD_HOST_RE`/`SAFE_URL_RE`）到位、资源清理与幂等守卫完善，无需语法/安全/性能修复

### v1.6.2
- 卡片新增拍卖时间展示（`.p-time`），信息层级调整（价格区上移、名称置底），选择器集中维护 `TIME`

### v1.6.1
- 卡片价格与名称显示微调：修复搜索结果卡片底部边距过高（`.jds-product-body` 加 `flex:1` 撑满卡片剩余高度，移除 `.note` 多余 `margin-top`）
- 货币符号 `.jds-price-yen` 颜色改为主色 `var(--primary)`，与现价整数 `.jds-price-int` 同色
- 现价整数 `.jds-price-int` 字号 16→20px；商品名 `.jds-product-name` 字号 14→12px

### v1.6.0
- 价格渲染重构：结果卡片价格 class 对齐京东原生语义——现价/起拍价 `.p-price`、原价 `.origin-price`、出价人数 `.note`（作用域隔离 `#jds-results-host`，不污染页面）
- 修复 `.p-price` 不显示：移除 `priceEqualsOrig` 对主价行的跳过（夺宝岛商品当前价常等于封顶价，扩展卡片原不渲染主价行），现价与出价人数始终显示
- 修复现价取数错位：京东现价实际位于 `div.p-price > i`，提取层（`extract.js`/`price-text.js`）优先取 `.p-price i` 文本，避免混入「起拍/封顶」杂文
- 原价与现价同行：新增 `.jds-product-price-row` 横向 flex 容器，`.origin-price` 与 `.p-price` 基线对齐同行
- 出价人数渲染移出 `priceEqualsOrig` 分支，与价格分支平级，避免连坐吞掉
- 卡片下边距优化：`.jds-product-body` 底部内边距 14→12px，结果网格容器 `padding-bottom` 40→28px

### v1.5.5
- 架构重构：src 拆分为 `api/`、`content/`、`dom/`、`ui/`、`utils/` 多层模块，各模块 `index.js` 命名空间引导
- 结果面板样式迁移至 `ui/results/styles.js`（浅 DOM 组件 CSS），工具栏样式收敛 Shadow DOM
- 设计令牌 `ui/tokens.js` 引入，与 prototype 设计系统对齐，支持 Shadow/浅 DOM 双 scope 注入
- 搜索历史持久化落地（`ui/toolbar/history.js` + `storage` 权限 + 下拉 focusout 收起）
- 国际化收敛（zh_CN / en，`default_locale`），`getMessage` 优先 chrome.i18n
- 打包输出目录改为 `releases/`
- 文档重构：README 优化使用说明 + SEO/GEO，openspec 三文档重建
- 搜索召回增强：放宽拦截主机白名单至 `*.jd.com`，新增候选模板回退；清除搜索后覆盖层遮挡替代 `display:none` 恢复
- 深度后台搜索：边搜边显（onPage 增量刷新）+ 排序维度深搜 + 分片续搜（单片 20 页续搜至末页/200 页上限）；新增 `paginator-deep.js`/`deep-search.js`/`history-item.js`

### v1.5.3
- 搜索历史持久化（chrome.storage.local），下拉关闭由 document pointerdown 改为 Shadow focusout
- 恢复国际化（chrome.i18n 优先，移除 zh_TW），_locales 重建
- 文档与 SEO/GEO 优化

### v1.5.2
- DOM 提取商品性校验（跳过无详情链接且无主图的非商品项）
- 修复清空搜索后原生列表空白（隐藏整个列表容器）
- 修复价格重复显示（现价等于封顶价时，主价行始终渲染、不再重复渲染划线原价行）
- 集成测试增强

### v1.5.1
- 修复分页重放缺 Referer 导致翻页失败
- 样式幂等注入、observer 节流、价格缓存 O(1)
- 搜索匹配扩展分类名/店铺名/副标题

### v1.5.0
- 工程化：ESLint + CI（lint+test+build）
- 集成测试（jsdom，47 断言）
- 选择器集中化、DOM 提取健壮性、结果分页加载更多
- i18n 单一来源、UI 易用性提升

### v1.4.0
- 基础搜索增强与 UI 初版
