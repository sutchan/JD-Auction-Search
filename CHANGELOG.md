# Changelog

## 未发布（基于 v1.6.28，生产成熟度 M0 进行中）

### 新增（M0 可观测性底座）
- 匿名遥测骨架 `src/telemetry/{index,schema,codes,buffer,transport}.js`（挂在唯一全局下 `window.__JDS__.JDSTelemetry`，已登记进 `manifest.json` 脚本顺序）：
  - `index.js`：开关（`localStorage['jds_telemetry']`，**默认关闭**）+ 运行时版本 `T.VERSION`（版本派生物）+ 统一 `emit()` 入口，异常一律吞掉不影响搜索链路
  - `schema.js`：事件白名单（`session_start` / `inject` / `aggregate` / `perf` / `error`）+ 值域收敛（只收布尔、取整数字、`^[A-Za-z0-9_.+-]{1,24}$` 短标识，URL/关键词/商品名天然进不来）+ FNV-1a 哈希处理原始错误信息；白名单查表走 `hasOwnProperty`，封堵 `constructor`/`toString` 等原型链属性被当成合法事件
  - `codes.js`：稳定错误码表 22 条（`INJ`/`TPL`/`RPL`/`PAR`/`BRG`/`RUN` 六类 + 三位序号，只增不改），`isCode()` 只认表内值、`codeName()` 供诊断反查
  - `buffer.js`：环形缓冲上限 100 条（超限保新弃旧），坏 JSON 自愈，发送失败可回队首补发
  - `transport.js`：5s 合并 / 单批 ≤ 20 条 / 1s-2s-4s 退避重试（±20% 抖动）；**`ENDPOINT` 为空即零出站**，使用载入时的原生 `fetch` 快照避免与请求拦截器互相干扰
- 埋点接线 `src/content/instrument.js`：内容层统一经 `JDSContent.Instrument`（`initOk` / `initFail` / `session` / `error`）上报，遥测缺失或开关关闭时静默；`enhancer.init()` 三个出口接入——非目标页早退 `INJ005`、依赖模块缺失 `INJ004`、挂载成功 `ok:true` + `list`/`detail`
- 全局异常捕获：`Instrument.bindGlobalErrors()` 在 document-start 绑定 `error` / `unhandledrejection`（幂等），只上报 `RUN001`/`RUN002` + 首行 FNV-1a 哈希，原始 message 与堆栈不出本机

### 工程
- 新增 `scripts/smoke/suites/telemetry.js`（40 项断言）：默认关闭、白名单裁剪、URL 丢弃、原型链事件名拒绝、错误码唯一性与反查、体积上限、队列封顶与自愈、端点为空零请求、批量上限、失败重投与开关清空
- `scripts/version.js` 增加 `src/telemetry/index.js` 的 `T.VERSION` 文本派生物，`npm run version:check` 覆盖运行时版本字面量
- 油猴产物体积预算 250 KB → 300 KB（当前 ≈ 250 KB）：为 M0–M2 新模块预留空间，阈值同步写入 `docs/spec.md`「产物体积预算」，避免只存在于脚本里的魔数
- `docs/spec.md` 新增 §5.4「匿名遥测与隐私契约」（后续「任务记录唯一来源」顺延为 §5.5），目录树补 `src/telemetry/`；断言口径 232→272

## 未发布（基于 v1.6.28，静态审查整改）

### 修复（高优先级）
- 聚合链路统一单飞：新增 `_loadSingle()` 复用 `_loadPromise`，预热定时器、首屏搜索、详情页延时重试与后台续搜共用同一在途 Promise，异常在单飞层吞掉；续搜遇在途聚合让位重排，避免多条重放链路并行互相覆盖
- 重试计数毒化：新增 `_noteLoadOutcome(baselineCount)`，仅「本轮无新增」累加 `_loadRetries`，接口返回商品即清零，模板晚到不再永久卡死后续重放
- 排序轴异常隔离：额外排序轴重放失败只置 `finished=false` 并继续，不再丢弃该模板已聚合结果；默认维度失败仍抛给上层换候选模板

### 修复（中优先级）
- 清空搜索即停止后台续搜（`_cancelBackgroundResume()` 置 `_resumeStopped` + 清定时器），重新进入搜索态自动复位；仅「从搜索态退出」时触发，浏览态刷新不再误杀续搜链
- 结果面板宽度收敛：`width:1230px; max-width:100%` 由 CSS 声明，删除 JS 内联宽度；网格 1100/860/640px 三档降列（5→4→3→2）
- 倒计时按注册时的绝对截止时间戳重算，消除逐秒累减漂移
- HTTP 200 + 业务错误（`success/ok=false` 或异常 code）不再按「0 条」判末页：首屏抛错换模板，中途页保留已完成页并标未完成
- 搜索态聚合为空且非详情页时，从当前 DOM 兜底提取商品并清除失败标记
- 同 ID 重复商品保留首现位置，用后到值刷新价格 / 出价人数 / 状态 / 倒计时等易变字段（`FRESH_FIELDS`），稳定字段不被空值覆盖

### 工程
- 新增 `scripts/smoke/suites/hardening.js`（20 项断言）：单飞复用、失败吞掉、重试计数、排序轴容错、业务错误识别、去重刷新、倒计时截止时间、清空停止续搜、面板宽度规则
- `docs/spec.md` 新增 §5.2「搜索链路并发与容错契约」，后续小节顺延；断言口径 212→232
- `npm run verify` 全绿

## v1.6.28 (fix: 审查整改——桥接信任边界、XHR 漏捕与销毁取消)

### 安全
- 桥接通道新增一次性令牌：content 写入 `data-jds-bridge-token`，桥接回传携带；content 端严格同源校验并拒绝无令牌消息，封堵同页脚本伪造 capture
- 桥接载荷增加结构白名单（模板/商品数据必须为对象），畸形注入不再进入模板与首页缓存

### 修复
- XHR `responseType='json'` 时读取 `responseText` 抛错导致整页漏捕；新增 `_readXhrPayload` 统一归一，桥接侧同样回退序列化 `response`
- 新增聚合代际 `cancelRun()`：`destroy` 后分页循环立即停止，不再继续发出最多 300 次请求
- 商品图 URL 增加主机白名单（`*.jd.com` / `*.360buyimg.com`），阻断接口数据指向第三方追踪域

### 工程
- 清除 2 条 lint 告警，`npm run lint` 恢复 0 error 0 warning
- 新增 4 条回归断言（桥接结构校验、XHR json/text 读取、取消代际），断言 208→212
- 文档口径校正：断言数统一 212，README 请求预算表述改为「每轮 300 次 + 单片 20 / 全局 120 / 跨轮 200 页」
- 删除仓库根残留 0 字节 `cond`；`package.json` 增加 `engines.node >= 18`

## v1.6.27 (refactor: 版本号单一来源)

### 版本管理机制
- 新增根目录 `VERSION`（纯 `x.y.z` 文本）作为唯一可编辑版本源；package / lock / manifest / metadata / 全部源码文件头 / 两个 HTML / README / README_EN / spec / check_list 全部降为派生物，禁止手工修改
- 新增 `scripts/version.js` 集中声明派生物清单与 `check()` / `sync()`；`scripts/bump-version.js` 收敛为 CLI：`--check` 只读校验、无参从 VERSION 全量同步、传参写入 VERSION 后同步（仅 `x.y.z`、禁止降级、同版本空跑不写入）
- 构建、冒烟、原型校验、油猴交付物校验与 CI/Release 标签校验一律从 `VERSION` 读取；`npm run verify` 与 `npm test` 前置版本一致性门禁，CI/Release 由 `version:sync` 改为 `version:check`
- 修正文档漂移：README / README_EN / spec / check_list 版本由 1.6.22 同步至 1.6.27，断言数 176 修正为 211（历史版本段落不改）

## v1.6.26 (style: 结果面板去除灰色背景)

- 结果面板 `.jds-results-panel` 背景由 `#f4f4f4` 改为 `#fff`，搜索态与空状态不再出现整块灰色底
- 新增 UI 断言：面板宿主样式必须为白底且不含 `#f4f4f4`

## v1.6.25 (fix: 继续加载提示跟随真实状态)

### 修复
- 结果面板「继续加载」提示不再固定展示：仅当 `state.isLoading && !state._allLoaded && products.length > 0` 时显示，计数取真实已聚合条数；加载停止、失败或全量完成后自动隐藏
- 后台续搜每轮开始标记为加载中；连续失败 3 次、无模板或触顶硬上限时才隐藏提示；深度加载排程续搜期间保持状态，避免提示闪烁
- 新增 `scripts/smoke/suites/hint.js` 回归套件：停止态隐藏、真实加载中显示且计数正确、聚合数增长后计数更新、全量完成隐藏；断言 206→210

## v1.6.24 (fix: 全面审查修复渲染、分页与边界状态)

### 渲染与价格
- 结果增量渲染按「关键词 + 首项 id + 条数增长」判定，换词强制整表重建；后台新增卡片只追加到当前已展开的分页边界，修复「加载更多」后重复卡片
- 价格统一走 `parsePrice()`，支持 `1,288.00` 千分位字符串；原价取多态字段；现价等于封顶价时不再重复渲染划线原价
- 价格文本回查仅接受精确同名卡片，避免 `iPhone 15` 误取 `iPhone 15 Pro` 的价格；原生列表有详情 id 的卡片不再回退关键词全文匹配误显

### 倒计时、空态与交互
- 绝对日期（`YYYY-MM-DD` / `M月D日`）不再被当成剩余时长误倒计时
- 骨架屏/空态互换时移除旧分页按钮与骨架残留；加载态隐藏旧空态；旧结果网格断开时自动重建
- 纯空白关键词不再误过滤、不再进入搜索态；原生列表恢复全部卡片
- 输入法组字期间按 Enter 不再直接提交搜索；Toast 每次显示前重新定位
- 搜索历史读取过滤非字符串并限制 10 条；数字关键词写入不再抛错

### 请求与生命周期
- 请求预算触顶保留 `finished=false`，由后台续搜换一轮预算继续，避免停在约 100 页；中途页 403/网络失败不再误判末页，回传最后成功页供重试
- 续搜连续失败 3 次自动停止，避免每 1.5s 永久重试；销毁后忽略迟到的续搜进度与异常、深度加载回调
- 同 URL 同分请求模板按 body 完整度优选，带分页参数的 POST 不再被无 body GET 占位
- DOM 提取详情链接接入主机白名单（仅 `jd.com` / 当前站点）；短详情 id 优先于查询串数字；无 id 卡片使用稳定名称指纹

### 测试
- 新增 `scripts/smoke/suites/reviews.js` 回归套件，覆盖价格、增量渲染、倒计时、预算/中途失败、模板优选、DOM 白名单、生命周期与空白关键词等边界；断言 179→206
- `npm run verify` 全绿：lint 0/0、206/0、`build:all`、`check:userscript` 19/0


## v1.6.23 (fix: 收窄脚本注入范围，京东搜索页不再注入)

### 修复
- **页面类型守卫**：`AuctionSearchEnhancer._isSupportedPage()` 仅允许 `1paipai.jd.com` 的非 `/search` 路径；`content.js` 在挂钩接口前先行判断，普通京东搜索页（`search.jd.com`）即使因旧版宽匹配被加载，也不会挂钩 fetch/XHR、不注入工具栏与结果面板
- **manifest 排除**：页面脚本与 MAIN world 桥接脚本新增 `exclude_matches: *://1paipai.jd.com/search*`；油猴元数据头从 manifest 同步生成 `@exclude`，避免夺宝岛站内搜索路径注入
- 结果面板背景与商品卡样式未改动，仍保持原有视觉

### 测试
- 新增 3 条页面类型断言：列表页允许注入、`search.jd.com` 搜索页不注入、`1paipai.jd.com/search` 不注入；断言 176→179

## v1.6.22 (docs: openspec 合并到 docs)

### 文档治理
- `openspec/spec.md` → `docs/spec.md`、`openspec/check_list.md` → `docs/check_list.md`，删除空目录 `openspec/`
- 项目文档集统一在 `docs/`：`spec.md`（规范）、`check_list.md`（验收）、`tasks.md`（唯一任务来源）三份分别单一维护
- README / README_EN / 落地页、PR 模板、CONTRIBUTING、SUPPORT、任务文档与规范内部路径全部同步为新位置

## v1.6.21 (docs: 任务记录统一到 docs/tasks.md)

### 文档治理
- 新增 `docs/tasks.md` 作为项目**唯一任务来源**，集中记录全部未完成 / 剩余任务（发布运营 5 项、功能增强 3 项），并归档历史已完成任务
- `openspec/check_list.md`「发布前」未完成任务迁移到 `docs/tasks.md`（T-RELEASE-01~05），原位置仅保留指向；删除冗余的 `openspec/tasks.md`
- `openspec/spec.md` 新增 §5.3「任务记录唯一来源」，目录树同步；README / README_EN 任务链接、`docs/README.md` 素材说明、PR 模板与 CONTRIBUTING 均改指 `docs/tasks.md`
- 规范明确：其他文档只保留问题证据与方案正文，不再维护第二份任务清单

## v1.6.20 (fix: 继续加载提示改为结果面板吸顶状态条)

### 体验修复
- **提示位置**：`#jds-loading-hint` 原先挂在 Shadow DOM 工具栏下方，缺少定位祖先时实际锚到视口右下角，窄屏或滚动后很难发现；现迁入结果面板内部顶端，`position: sticky; top: 0` 随面板滚动常驻
- **视觉**：白底 + 底部细边 + 轻阴影 + 红点呼吸动画，`role=status` / `aria-live=polite`，与京东原生列表的克制风格一致
- **重建保留**：结果集切换/重渲染会清空面板，新增 `_resetPanelContent()` 在清空后把提示节点插回顶部，避免续搜状态条被一并移除

### 续搜与稳定性
- **单轮单分片**：`_resumeRound()` 每轮只翻一个分片（`CHUNK=20` 页）后返回，由排程器间隔 1.5s 继续，避免单轮长时间占用主线程、失去「边搜边显」节奏
- **lint**：`deep-search.js` 的 `finally` 早退 `return` 改为 `if (this._inited)` 包裹，消除 `no-unsafe-finally`
- **结构**：结果宿主外壳 CSS 从 `results/styles.js` 移到 `results/host.js`，两个文件均保持 ≤200 行

### 测试
- 断言 156→176：提示在面板内/吸顶结构、结果集重建后提示保留且仍可见、续搜单轮只翻一个分片、预算触顶回传真实最后页
- `npm run verify` 全绿：lint 0/0、176/0、`build:all`、`check:userscript` 19/0

### 工程
- `ci.yml`：补充只读 `contents` 权限与 15 分钟超时，`checkout` / `setup-node` / `upload-artifact` 升级到 v6，消除 Node 20 弃用告警
- 新增 `release.yml`：推送 `v*` 标签时校验标签与 `package.json` 版本一致，跑完整门禁后创建 GitHub Release，并上传 `.user.js` 与 `v*.zip`；Release 说明取自 CHANGELOG 当前版本段
- 扩展 zip 固定条目时间戳，重复构建 SHA256 一致，避免 Release 资产随构建时间产生二进制漂移

## v1.6.19 (feat: 后台持续续搜后续页面商品)

### 行为
- **后台持续续搜**：一轮分片聚合结束仍未达真正末页时，不再停在残缺结果；按 `RESUME_INTERVAL_MS`（1.5s）间隔在后台持续续翻后续页面商品，边搜边显，命中数实时增长
- **预算按轮重置**：每开一轮续搜先 `beginRun()` 重置请求计数与触顶标记，首轮 300 次预算用尽后后续页面仍有额度继续聚合
- **终止纪律**：到达末页 / 无真实列表模板 / 跨轮 200 页硬刹车 / 组件销毁时停止；续搜定时器在 `destroy` 清理，避免卸载后残留回调
- **续搜链修复**：一轮结束后若仍未达末页，自动排程下一轮（此前只跑一轮就停）；`items === null`（模板不可分页）按收尾处理，避免每 1.5s 空跑；轮内每片前检查销毁标记

### 结构调整
- 续搜编排独立为 `src/content/resume-search.js`（`_scheduleBackgroundResume` / `_resumeRound` / `_resumePageProgress`），manifest 已登记；`api/index.js` 新增 `beginRun()` 与 `RESUME_INTERVAL_MS`

### 测试
- 断言 144→156：新增「续搜从记录起点翻页」「新商品增量合并」「末页停止并置 `_allLoaded`」「无模板守卫不发起重放」「倒计时天数单位/英文归零文案」
- `npm run verify` 全绿：lint 0/0、156/0、`build:all`、`check:userscript` 19/0

### 体验微调
- **加载提示脱离计数同行**：「（已聚合 N 条，继续加载中）」从工具栏计数行内嵌改为工具栏下方悬浮状态条（绝对定位，不占用工具栏横向/纵向布局空间）；带淡入上移动效，前置三点呼吸动画；`setLoadingHint` 写入独立文本节点
- **加载提示更醒目**：由工具栏右下角灰色小字改为工具栏正下方居中的红色胶囊（红底白字加粗），并叠加柔和红色光晕脉冲，三点动画同步改白，进行中状态一眼可辨
- **倒计时文案国际化**：`已开拍`/`已结束`/`天` 不再硬编码，改走内置字典（en 为 `Started`/`Ended`/`d`），英文界面下倒计时归零与天数单位不再混入中文

## v1.6.18 (feat: 搜索结果卡片对齐京东原生商品卡风格)

### 样式（结果卡片）
- **卡片外壳**：去掉边框/大圆角/悬停上浮，改为白底无框 + 极轻悬停阴影，网格间距 10px、面板底色 `#f4f4f4`，与原生列表的紧凑节奏一致
- **主图**：1:1 浅灰底（`#f7f7f7`），`object-fit: contain` 完整展示商品（原生不裁切主体），移除悬停放大
- **价格行**：现价红 `#e1251b`（¥ 14px / 整数 20px 加粗 / 小数 12px）+ 划线原价 12px 灰；出价人数移到价格行右侧（`2人已出价`），不再单独占行
- **标签行**：新增「备件库自营 / 99成新」标签（首枚红描边、其余灰描边），接口多态字段、DOM 卡片文本、标题「【99成新】」均可派生
- **标题与时间**：标题 13px 两行截断；拍卖时间改为灰色单行文案（去掉红/黄胶囊底），位置移到标题之后
- **出价按钮**：新增原生同款红底通栏「立即出价」按钮（整卡仍为详情链接），悬停加深

### 结构调整
- 标签逻辑独立为 `src/ui/product-tags.js`（`_getProductTags` / `_buildTagsRow`），`products.js` 回到 200 行内；manifest 已登记（src 41→42）

### 测试
- 断言 137→144：新增「出价人数与价格同行」「红底立即出价按钮」「价格→标签→标题→时间→按钮顺序」「标签行渲染/首枚红描边」「整卡为链接」「按钮文案」
- `npm run verify` 全绿：lint 0/0、144/0、`build:all`、`check:userscript` 19/0

## v1.6.17 (fix: 搜索结果不齐全的根因修复)

### 修复（聚合完整性）
- **末页前短页被误判为末页**：`_replayTemplate` 见到「本页条数 < 首页条数」就停止翻页；接口在下架/过滤后常出现偏少但非末页的页，导致后续页全部丢失。改为只用「空页」「整页重复」两种确定信号终止（最多多 1 次请求确认末页）
- **无分页参数直接放弃**：`_findPageParam` 只认页码型参数，识别不到就退回「已捕获首页」→ 永远只有一页。新增 `offset/start/begin/from/skip + limit/pageSize/size/rows` 偏移型分页支持；彻底识别不到时向 URL 注入 `page` 试探重放（服务端忽略时首页重复会自动终止，不会死循环）
- **首页模板短路候选**：只要最优模板返回了商品就提前 `return`，即使它根本不能分页 → 其它可分页候选永不尝试。改为仅当模板「已证明可分页」时才走快路径
- **候选池只收最优模板**：低分但真正可分页的列表接口从不入池，最优模板不可分页时无候选可回退。改为所有列表模板都入池（按分数裁剪），锁定模板也只在「已证明可分页」时执行
- **首页缓存先到先得**：先到达的小列表（推荐/相关拍卖）会占住 `_firstPageProducts`，真正首页无法覆盖。改为保留条数最多的那个
- **响应解析漏商品**：顶层 `data` 等键是数组但不是商品时直接返回该数组，真正列表被遮挡；嵌套超过 4 层的列表也找不到。改为取「最像商品」的数组 + 递归深度放宽到 6
- **Request 对象 body 丢失**：桥接对 `fetch(new Request(...))` 只取 URL，`page/pageSize` 所在 body 丢失 → 无法分页。改为异步 clone 读取并补进模板
- **预算被排序轴提前吃光**：预算耗尽后仍尝试额外排序轴。改为预算耗尽即跳过排序轴，把预算留给默认维度的连续翻页；深搜续片也在预算打满时收尾

### 修复（搜索匹配）
- **匹配字段过窄**：只匹配名称/ID/分类/店铺/副标题，品牌（`brandName`）与标签数组里的关键词不命中，看着像「搜不全」。补充品牌、`tags/keywords/labels` 字段

### 测试
- 断言 130→137：新增「短页不提前判末页」「无分页参数注入 page 可翻页」「首页模板不短路可分页候选」「顶层非商品数组不遮挡列表」「5 层嵌套可提取」「品牌字段匹配」「标签数组匹配」
- `npm run verify` 全绿：lint 0/0、137/0、`build:all`、`check:userscript` 19/0

## v1.6.16 (fix: 复查发现的分片丢数据、失败空态与主机校验问题)

### 修复（功能与稳定性）
- **多分片结果被末片覆盖**：`_autoLoadProducts` 聚合成功后将 `state.products` 直接赋值为 `items`，而 `items` 只是本分片（≤20 页）的结果；前序分片与拦截器增量已由 `onPage` 合并进 `state.products` → 改为 `_mergeProducts(items)` 做并集去重（>20 页或候选多轮聚合不再只剩最后一片）
- **重试耗尽后永不落入失败空态**：`_loadRetries` 只在 `finally` 自增，而加载触发条件与 `_apiFailed` 判定都用 `<3 / >=3` 判断同一计数，第 3 次结束后计数恰为 3 且不再触发新一轮 → 面板永久停在骨架屏。改为在 `finally` 自增后若「计数≥3 且无任何商品」即置 `_apiFailed` 并刷新一次（附 toast，带去重）
- **详情页重试后仍空却挂骨架**：详情页延时重试仍无全局数据时未置失败标记 → 补 `_apiFailed`，展示空态并可一键清空搜索

### 修复（安全）
- **主机校验改用 URL 解析**：`_isAuctionUrl` 与桥接 `isJdHost` 原先用字符串正则匹配 `.jd.com`，形如 `https://evil.com/auction?x=.jd.com/` 的伪地址可通过 → 统一 `new URL(url, location.href)` 取 `hostname`，要求 `jd.com` 或 `.jd.com` 结尾；顺带修正桥接/XHR 相对地址（`/auction-list?...`）无法解析与重放的问题
- **XHR `load` 监听泄漏**：桥接 `send` 每次挂永久监听 → 改 `{once:true}`，长期驻留页面不再累积监听器

### 修复（体验）
- **分页展开被增量刷新重置**：后台深搜每 ~180ms 刷新结果时 `renderProducts` 从第 1 页重建，用户点开的「加载更多」回缩为 60 条 → 同一结果集仅变长（首项 id 不变且总数增加）时按上次展开页码补渲染，点击时同步分页快照；换关键词/结果集仍从第 1 页开始

### 测试
- 断言 125→130：新增「路径/查询串伪造 jd 域被拒」「相对列表地址可识别」「桥接捕获相对路径并绝对化」「多分片结果取并集（4 条而非末片 2 条）」
- `npm run verify` 全绿：lint 0 error 0 warning、130/0、`build:all`、`check:userscript` 19/0；CI（run 18，HEAD 2b77d56）success

## v1.6.15 (fix: 全量代码审查 + 语义化 ID + 模块拆分)

### 修复（功能与稳定性）
- **候选模板遍历短路**：`paginator.loadAllProducts` 在任一候选返回 `finished=true` 就提前 `return`，而「无分页参数」的候选只给首页数据也标 `finished` → 最优模板缺失时后续可分页候选永不尝试（表现为仍只能搜当前页）。改为维护 `bestFinished`，仅当命中最优模板且拿到数据才提前返回
- **排序轴预算翻倍**：`_collectSortAxes` 实际跑「1 默认 + 3 排序」共 4 维，与「最多 3 轴」不符 → 收敛为含默认维度共 3 轴
- **`MutationObserver` 非法 `attributeFilter`**：`data-*` 不支持通配，懒加载图片 `data-src→src` 反而漏观察 → 改为 `['class','style','src','href']`
- **中文输入法打字触发全量过滤**：`input` 事件未判 `e.isComposing`，拼音每个字母都进防抖队列 → 组字期跳过，`compositionend` 补一次最终过滤
- **历史项点击重复刷新**：同时调用 `onInput()` 与 `onSearch()`，同一次点击走两遍全量过滤+重渲染 → 优先 `onSearch`
- **结果面板滚动逐帧查询与写样式**：滚动帧内每帧 `querySelector('#auction_nav…')` 并重复写 `width/maxWidth` → 新增 `_getAuctionNav()` 缓存（`isConnected` 失效后重查），宽度只在初始化写一次，帧内只更新 `top`
- **定时器/样式残留**：`destroy` 只清预热定时器 → 补齐过滤节流、详情重试定时器、`#jds-results-style`、导航缓存；详情页 1.5s 重试回调先判 `_inited`
- **首屏盲目预热**：`init` 后 2s 无条件触发全量加载（最多 120 页 / 300 请求）→ 改为无请求模板时不预热，等首次搜索按需触发

### 修复（安全）
- **商品详情链接主机白名单**：`getProductUrl` 原仅用 `SAFE_URL_RE`（放行 `//`），接口若返回 `//evil.com` 会把卡片 href 指向站外 → 新增 `isSafeDetailUrl()`，要求 `http(s)` 且 host 为 `*.jd.com` 或同源
- **原型历史关键词注入**：`prototype` 的历史列表用 `innerHTML` 拼接 `localStorage` 里的关键词 → 改为 `textContent` 构建节点

### 语义化 ID
- 运行代码补齐并统一 `jds-<区域>-<角色>`：`jds-toolbar`、`jds-search-box`、`jds-search-clear`、`jds-history-head/title/list/empty/clear`、`jds-empty-title/desc/action`、`jds-loading-hint`；内部查询由类名改为 id 优先（类名只服务样式）
- 商品卡 id 规整为合法标识符（`jds-card-<id>`，非法字符转 `_`），原始 id 保留在 `data-jds-card-id`；重复节点（价格行等）改用 `data-jds-role`
- 原型统一 `proto-` 前缀（`proto-toolbar` / `proto-search-*` / `proto-history-*` / `proto-product-grid` / `proto-card-<id>` / `proto-toast-stack` 等），修复 `renderHistory()` 重写 `historyEl.innerHTML` 导致 `#proto-history-list` 引用游离、`#proto-history-clear` 重复 id、清空按钮重复绑定的原型 bug

### 重构
- `build.js`（212 行）拆为 `scripts/build/{config,fs-utils,userscript,extension}.js` + 33 行入口
- `scripts/smoke.js`（486 行）拆为 `scripts/smoke/{harness,static-checks,dom-env}.js` + `suites/{core,api,pagination,ui}.js`，入口 35 行
- lint 覆盖范围扩至 `scripts/**/*.js`；`bump-version.js` 覆盖 src + scripts + build.js + 两个 HTML 入口
- 所有源码/脚本单文件均 ≤ 200 行（`npm test` 静态检查）

### 测试
- 断言 121→125：新增「拒绝站外详情链接」「卡片 id 语义化且合法」「空态带语义化 id」「结果面板样式随销毁移除」
- `npm run verify` 全绿：lint 0 error 0 warning、125/0、`build:all`、`check:userscript` 19/0

## v1.6.14 (feat: 迁移为油猴脚本 + 修复拦截失效与请求失控)

### 迁移（新增油猴产物，扩展形态保留）
- 新增 `src/platform/adapter.js` 平台适配层：`kind`（`extension` / `userscript`）、`storage.get/set/remove`、`injectCss`、`onBridgeMessage`；其余模块一律经 `window.__JDS__.JDSPlatform` 取能力，环境差异只此一处
- `build.js` 重写，支持 `--target=userscript|extension|all`（默认 userscript）：
  - 油猴：生成 `// ==UserScript==` 元数据头（`@match *://1paipai.jd.com/*`、`@run-at document-start`、`@noframes`、`@grant none`、`@updateURL`/`@downloadURL` 指向 `main` 分支）→ 按 `manifest.content_scripts[0].js` 顺序拼接 → IIFE 包裹 → `releases/jd-auction-search.user.js`
  - 扩展：`releases/jd-auction-search-v<ver>.zip`
  - 构建时校验「src 下每个 js 都已登记 manifest」，漏登记直接失败
- `@grant none` 使脚本运行在页面主世界：可直接包裹页面自身的 `fetch` / `XMLHttpRequest`，捕获的模板即真实请求模板

### 修复
- **P0 隔离世界导致拦截失效**：MV3 content script 改写的只是自己的包装副本，页面请求不经过它，`_requestTemplate` 长期为空、跨页聚合形同虚设 → 新增 `src/platform/bridge.js`，在主世界（`world: "MAIN"` + `document_start`）旁路观测响应并 `postMessage` 回传 `{ url, template, data }`；content 侧 `_handleBridgeCapture` 再做 `_isAuctionUrl` / `_isListResponse` 二次校验。桥接只读，不改写页面响应
- **桥接时序竞态**：桥接与 content script 同在 `document_start`，执行先后无保证，首屏列表请求可能先被捕获而 content 还没挂监听 → 桥接缓存最近 3 条捕获，content 就绪后发 `request-snapshot` 触发补发（`JDSPlatform.requestBridgeSnapshot()`）；扩展第一个 content_scripts 的 `run_at` 由 `document_idle` 提前到 `document_start`
- **桥接消息被判丢**：`event.source !== window` 在隔离世界恒成立（跨 realm 代理不是同一引用），会丢弃全部桥接消息 → 两侧改为只校验 `event.origin` + `__jdsBridge` 标记，载荷另由 interceptor 按域名与响应结构二次校验
- **默认排序商品永不聚合**：`paginator-deep._collectSortAxes` 识别到 sort 参数时直接 `return axes.slice(...)`，丢掉默认维度（`null`）→ 改为 `[null].concat(axes.slice(0, MAX_SORT_AXES || 3))`，并把 `MAX_SORT_AXES` 从 6 收敛到 3
- **P1 请求无刹车**：重放请求改为串行 + 固定间隔 `REQUEST_INTERVAL_MS = 220`，单次搜索预算 `MAX_REQUESTS_PER_RUN = 300`，触顶即停并提示；全局页数上限 200→120（`deep-search.GLOBAL_MAX`）
- **`rawFetch` Illegal invocation**：脱离 window 上下文调用导致部分浏览器报错 → `rawFetch.bind(window)`
- **既有语法污染**：`src/ui/results/styles.js` 首行混入中文说明文字，整文件非法 JS（`Invalid or unexpected token`），结果面板样式从未生效 → 清理为标准文件头
- **命名空间**：38 个模块 IIFE footer 统一为 `(function (global) {...})(window.__JDS__ || (window.__JDS__ = {}))`，模块内裸引用改走 `global.X`，页面只暴露一个全局；`api` / `ui` / `dom` 等不再互相污染

### 变更
- 历史持久化由 `chrome.storage.local` 改为 `JDSPlatform.storage`（`localStorage`，key `jds_search_history`，JSON 字符串，同步读写）；回退内存存储
- i18n 去掉 `chrome.i18n` 优先逻辑，仅内置 zh-CN / en 字典，按 `navigator.language` 选择
- 样式注入改为内联 `<style>`（`JDSUtils.injectToastStyles()` / `JDSPlatform.injectCss`），删除 `src/styles.css`；删除空壳 `src/background.js`
- `manifest.json` 去掉 `permissions` / `host_permissions` / `web_accessible_resources` / `background`；新增第二个 content_scripts 挂 `platform/bridge.js`（`world: "MAIN"`、`document_start`）；`minimum_chrome_version: "111"`
- `content.js` 改为「document-start 先 `enhancer.hook()`，`DOMContentLoaded` 再 `init()`」，只暴露 `window.__JDS__.public`
- 恢复误删的 `_locales/en/messages.json`（仅商店展示用，运行时不再依赖）

### 工程与测试
- 测试夹具从 `vm.createContext` 改为 jsdom `runScripts: 'outside-only'` + `window.eval`（与油猴页面上下文一致，也修掉跨 context 导致的 `EventTarget` 报错）；断言 108→121，新增平台层 / 桥接链路 / 请求预算 / 排序轴 / localStorage 持久化
- 新增 `scripts/check-userscript.js` + `npm run check:userscript`：把构建出的 `.user.js` 当真脚本在 jsdom 里执行，断言 19 项（元数据、无 chrome.* 调用、单命名空间、平台识别、拦截挂钩、fetch 已包裹、工具栏挂载、中文文案、DOM 兜底）
- 新增 `npm run verify`（lint → test → build → check）与 `.github/workflows/ci.yml`（npm ci → lint → test → build → check → 产物上传）
- `package-lock.json` 入库（移除 `.gitignore` 忽略行），CI 用 `npm ci`
- 删除 `src/ui/toolbar/events.js` 文件头中被插入的版本号残片（`ev1.6.9ents.js`）

### 文档
- README / README_EN 改为双产物口径：油猴优先安装、扩展 111+、原理图区分两种运行形态、FAQ 增加预算上限与更新方式、贡献章节改为 `npm run verify`
- openspec 三文档同步：spec 目录树 / 数据流 / 功能表 / 技术约定 / 版本历史，tasks 补 v1.6.14 任务，check_list 重写为双产物验收
- 新增 `index.html` 项目介绍页（深/浅色主题、响应式，承接 README 内容），README 导航补「项目主页」
- 版本号全量同步至 v1.6.14（package / manifest / metadata / 41 个 src 文件头）

## v1.6.13 (chore: 完善工作区配置)
- 补充 `JD-Auction-Search.code-workspace`：`launch` 扩展调试配置（Chrome 加载已解压的 src/）、`files.associations` 将 `.code-workspace` 关联为 jsonc、`files.exclude` 增加 `smoke.out.txt`
- 版本号全量同步至 v1.6.13

## v1.6.12 (chore: 完善 VS Code 工作区配置)
- 完善 `JD-Auction-Search.code-workspace`：编辑器格式/ESLint 自动修复、搜索与文件排除（releases/zip/node_modules/测试输出）、manifest.json JSON Schema 校验
- 添加推荐扩展（ESLint / Live Server / Chrome 调试 / Zip 预览）与 npm 任务（build/test/lint/clean）
- 版本号全量同步至 v1.6.12

## v1.6.11 (style: 对齐 prototype 设计令牌系统)
- `src/ui/tokens.js` 补充 `--space-*` 间距标尺（4px base，对齐 prototype/index.html 设计系统）并同步字体栈（Hanken Grotesk / JetBrains Mono / Instrument Serif）
- `components.js`/`results/styles.js`/`styles.js` 工具栏、历史、结果网格、卡片、骨架、tag 等硬编码 px 间距统一改用 `--space-*` CSS 变量，间距由原型 4px 标尺驱动
- 视觉与交互细节对齐 prototype 扩展演示区块（`.ext-search`/`.ext-history`/`.product-grid` 等）
- 版本号全量同步至 v1.6.11，重建 releases v1.6.11.zip

## v1.6.10 (fix: 修复版本同步脚本与强化语义化 id)
- 修复 `scripts/bump-version.js` 正则缺陷：原 `/v\.?(\d+\.\d+\.\d+)?/` 会误匹配路径中含 v 的片段
  （如 native-list.js / observer.js），导致文件头路径被插入版本号损坏；改为仅匹配 `.js` 之后的文件头版本
- 修正被污染的 `src/dom/native-list.js`、`src/dom/observer.js` 文件头路径
- 工具栏 Shadow DOM 关键元素补充语义化 id：`#jds-search-input`、`#jds-search-btn`、`#jds-history`、`#jds-count`
- 结果卡片倒计时元素补充语义化 id：`#jds-countdown-N`（基于自增序列，避免重复 id）
- 版本号全量同步至 v1.6.10（package/manifest/metadata + 40 个 src 文件头 + 脚本），重建 releases v1.6.10.zip
- 同步 openspec 文档（spec 顶部 / check_list 锚点）与 README 徽章至 v1.6.10

## v1.6.9 (docs: 添加 Community Health Files)
- 新增 `.github/` 社区健康文件：
  - `CODE_OF_CONDUCT.md`：基于 Contributor Covenant 2.1 的中文行为准则
  - `CONTRIBUTING.md`：开发环境、分支策略、提交规范、版本号规则、PR 流程
  - `SECURITY.md`：漏洞报告流程与受支持版本
  - `PULL_REQUEST_TEMPLATE.md`：PR 描述与审查清单模板
  - `ISSUE_TEMPLATE/`：缺陷报告、功能建议模板 + `config.yml`（禁用空白 Issue）
  - `SUPPORT.md`：支持渠道与自助排查指南
- 清理冗余文件：删除过期日志（lint.log/build.log/smoke.log）、临时诊断（miss.txt/smoke.out.txt）与未引用 AI 中间图（docs/*histo*.png），修正 .gitignore 误忽略核心文件（build.js/.eslintrc.json）
- 版本号全量同步至 v1.6.9（package/manifest/metadata + 40 个 src 文件头），重建 releases v1.6.9.zip

## v1.6.8 (docs: 完善项目文档)
- 修正 `openspec/spec.md` 目录树：移除实际不存在的 `icons/` 目录、补充遗漏的 `src/ui/countdown.js` 条目、补全版本历史缺失的 v1.6.6/v1.6.7
- 修正 `openspec/check_list.md`：测试断言数（约 97→108）、构建产物版本（1.6.7→1.6.8）、补充「拍卖倒计时」功能验收项
- 修正 README/README_EN 贡献章节版本同步命令（`node scripts/bump-version.js <新版本>` → `npm run version:sync`，从 manifest.json 读取目标版本）
- 更新 `docs/README.md` 截图说明：`search.png`/`empty.png`/`history.png` 已为真实扩展运行截图
- 版本号全量同步至 v1.6.8

## v1.6.7 (refactor: 重构构建脚本 build.js)
- 拆分 build.js 为职责单一函数：syncHeaderVersion / copyDirWithVersion / verifyManifestScripts / assembleDist / buildZip(Promise 化) / previewBuild / run
- 主流程改为 `run().catch()` 异步控制，构建失败时设置 `process.exitCode=1`（CI 可感知）
- 清理临时 dist 目录移至主流程末尾统一处理；zip 打包回调改为 Promise 返回产物信息
- 版本号全量同步至 v1.6.7

## v1.6.6 (docs: 去除 PNG 图标说明)
- 删除 README/README_EN「准备图标（可选）」小节：manifest 未引用任何 `icons`，说明与实际不符
- 版本号全量同步至 v1.6.6（文件头 + openspec 三文档 + prototype + README 徽章）

## v1.6.5 (docs: 更新项目文档对齐当前功能与版本)
- 修正 README_EN 版本徽章（1.5.5→1.6.5）、测试断言数（~97→108），并补充「拍卖倒计时」核心功能说明
- README 与 README_EN 同步补充「🕒 拍卖倒计时」功能条目；README 测试断言数（97→108）
- 修正 CHANGELOG v1.6.4 断言数笔误（104→108）
- 版本号全量同步至 v1.6.5（文件头 + openspec 三文档 + prototype + README 徽章）

## v1.6.4 (fix: 拍卖倒计时原地不动)
- 根因：`.p-time` 直接展示京东原生「距结束 02:13:45」静态文本，无客户端计时器，故不跳动
- 新增 `src/ui/countdown.js`：解析剩余时间文案（HH:MM:SS / N天HH:MM:SS / MM:SS），单例 `setInterval` 每秒驱动所有结果面板内已注册的倒计时元素递减并刷新文案
- `price-render.js` 的 `_renderTimeSection` 改为渲染时注册到 `JDSUI.Countdown`；归零显示「已结束/已开拍」
- `products.js` 重渲染前、`results.js` 销毁时调用 `clearCountdowns()` 释放定时器与过期 DOM 引用，防内存泄漏
- `manifest.json` 注册 `src/ui/countdown.js`（置于 price-render 之前）
- 冒烟测试新增倒计时解析/格式化/渲染/递减断言（共 108 项全绿）

## v1.6.3 (chore: 规范与版本号统一对齐)
- 全量代码审查：ESLint 0 错、`scripts/smoke.js` 97/0 全绿、无超 200 行文件；安全（textContent/escapeHtml/SAFE_URL_RE + 接口白名单）与性能（缓存/节流/资源清理/幂等）均达规范，无需语法/安全/性能修复
- openspec 三文档（spec/tasks/check_list）版本号与 v1.6.3 对齐，补 v1.6.3 与 v1.6.2 小节
- prototype 设计系统版本号对齐至 v1.6.3
- `scripts/bump-version.js` 文件头版本对齐至 v1.6.3

## v1.6.2 (feat: 卡片显示拍卖时间并调整信息层级)
- 商品卡片新增 `.p-time` 拍卖时间展示：从京东原生卡片 `.p-time`（倒计时/结束时间）提取文本，接口数据回退 `timeText`/`endTime`，置于价格区顶部
- 卡片信息层级调整：价格区（现价/起拍价 + 划线原价 + 出价人数 + 拍卖时间）上移至商品名称上方，名称置于卡片底部
- 选择器集中维护：新增 `selectors.js` 的 `TIME`（含 `p-time`/`countdown`/`remain`/`deadline` 兜底匹配）
- 验证：ESLint 0 错；`scripts/smoke.js` 97/0 全绿

## v1.6.1 (style: 卡片价格与名称显示微调)
- 修复搜索结果卡片底部边距过高：`.jds-product-body` 加 `flex:1` 撑满卡片剩余高度，移除 `.note` 多余 `margin-top`，消除部分卡片底部空白不一致
- `.jds-price-yen`（¥符号）颜色改为 `var(--primary)`，与 `.jds-price-int` 现价整数同色
- `.jds-price-int` 字号 16→20px，现价数字更突出
- `.jds-product-name` 字号 14→12px，`min-height` 同步 38→35px，名称区更紧凑
- 验证：ESLint 0 错；`node build.js` 成功

## v1.6.0 (fix: 结果卡片价格渲染与兜底健壮性)
- 现价取数修复：京东现价实际位于 `div.p-price > i`，提取层（`extract.js`/`price-text.js`）改为优先取 `.p-price i` 文本，避免混入「起拍/封顶」等杂文导致价格解析错位；搜索/排序与展示一致
- 结果卡片价格 class 对齐京东原生语义：起拍价/现价 `.p-price`、原价 `.origin-price`、出价人数 `.note`（作用域隔离 `#jds-results-host`，不污染页面）
- 修复 `.p-price` 不显示：移除 `priceEqualsOrig` 对主价行的跳过（夺宝岛商品当前价常等于封顶价导致扩展卡片不渲染现价），`.p-price` 与 `.note` 始终显示
- 原价与现价同行：新增 `.jds-product-price-row` 横向 flex 容器，`.origin-price` 与 `.p-price` 基线对齐同行，`.note` 在下行
- 出价人数兜底：出价人数渲染移出 `priceEqualsOrig` 分支，与价格分支平级，避免「当前价=封顶价」时连坐吞掉
- 卡片下边距优化：`.jds-product-body` 底部内边距 14→12px，结果网格容器 `padding-bottom` 40→28px
- 验证：ESLint 0 错；`scripts/smoke.js` 97/0 全绿；`node build.js --no-preview` 成功

## v1.5.5 (fix: 代码审查修复)
- 全面审查 src 全部源文件（安全/错误处理/逻辑/资源泄漏/i18n）：安全与资源清理整体良好，本次修复以下问题：
  - `interceptor.js`：XHR 每次 `send()` 累加 `load` 监听器，同一对象重复 send 会重复触发 `handleResponse` → 改为先移除上次监听再绑定
  - `enhancer.js`：`init()` 增加依赖方法（`_applyFilterAndUpdate`/`_handleApiResponse`/`_autoLoadProducts`）运行时判空，缺失时告警并安全退出，避免加载顺序错误导致交互崩溃；移除重复的 `_allLoaded=false` 赋值
  - `paginator-deep.js`：`_collectSortAxes` 的 `decodeURIComponent` 对非法 `%` 编码会抛 URIError 中断排序轴收集 → 加 try/catch 保护
  - `observer.js`：观察容器兜底改为 `document.body || document.documentElement`，避免 body 未就绪时 `observe(null)` 抛异常
  - `products.js`/`results.js`：移除从未使用的死代码 `_renderAll`
  - `history.js`：`_showHistory` 的 rAF 保存 id 供 destroy 取消；`_buildHistoryItem` 抽至新文件 `src/ui/toolbar/history-item.js`（保持 ≤200 行规范，39 文件）
- 验证：ESLint 0 错；`scripts/smoke.js` 97/0 全绿；`node build.js --no-preview` 成功（38 文件、101.09KB）

## v1.5.5 (feat: 增强搜索深度，后台持续深搜更多页)
- 实现「边搜边显 + 深度后台搜索」：进入搜索态立即渲染当前已聚合结果，后台持续翻页聚合，每翻完一页通过 `onPage` 回调把新命中增量合并并即时刷新结果面板（当前结果持续显示、命中数量实时增长）
- 排序维度深搜（`src/api/paginator-deep.js`）：识别模板 URL/body 中的排序参数（sort/sortType/orderBy/rank 等），在翻完默认排序维度后，逐一尝试其它排序值重放，聚合「不同排序下暴露的不同商品」（如仅价格升序才会展示的尾页商品），进一步加深搜索深度；请求量由 `MAX_SORT_AXES`（默认 6）限制
- 模块拆分（保持 ≤200 行）：`paginator.js` 的排序维度深搜抽至 `src/api/paginator-deep.js`；`content/search.js` 的合并/自动加载抽至 `src/content/deep-search.js`（均已在 manifest 登记，38 文件）
- 分片续搜（突破单次 30 页上限）：`paginator.js` 的 `loadAllProducts`/`_replayTemplate` 支持 `fromPage` 起始页 + 返回 `finished` 元信息；`_autoLoadProducts` 每片搜 20 页（单片上限），若翻满未到末页则后台继续下一片续搜，直到真正到达末页或全局上限（200 页），实现「边显示当前结果、边后台持续搜索更多页商品」
- 修复：分页重放改用原始 fetch（`_origFetch`）发起请求，避免分页请求被自身拦截器二次捕获（覆盖模板/误把分页响应当首页缓存）
- 修复：`_replayTemplateDeep` 重复用共享 `seen` 二次去重，导致各排序维度商品被误判为重复而全部丢失
- 测试增强：`scripts/smoke.js` 新增候选模板回退、排序维度深搜聚合（跨维度去重）、`onPage` 边搜边显回调、分片续搜（fromPage/finished）断言；`ok` 改为真实校验尾部布尔/空值（此前断言恒真形同虚设）；[4] 段改为 async 确保深搜断言在进程退出前完成（97/0 全绿）

## v1.5.5 (fix: 清除搜索后商品列表不恢复)
- 根因：搜索态 `_applyFilterAndUpdate` 调用 `JDSDom.hideNativeProducts()` 把京东原生列表容器 `display:none`。京东为虚拟列表/懒加载，容器不可见期间会卸载卡片，恢复 `display:''` 后京东也常不自动重绘 → 清除搜索后原生列表空白、商品不恢复。
- 修复：搜索态**不再** `display:none` 隐藏原生列表，改由结果面板（fixed 白底覆盖层）遮挡原生列表；原生列表始终存活、京东持续维护，清除搜索后面板隐藏即天然恢复。同步移除清除分支冗余的 `showNativeProducts()`。
- 回归验证：`scripts/smoke.js` 新增断言（36 文件 / 91 项全过）：搜索态原生列表 display 保持空、结果面板可见；清除后退出搜索态、面板隐藏、原生列表仍可见。

## v1.5.5 (feat: 增强搜索召回，修复结果不完整)
- 放宽 API 拦截主机白名单（`_isAuctionUrl`）：由固定 5 个子域改为「所有京东域（*.jd.com）且路径含 auction/paimai/paipai」。原白名单漏捕获发往 `auction.jd.com`/`wq.jd.com`/`api.jd.com`/`search.jd.com` 等子域的真实列表请求 → `_requestTemplate` 永远为空 → 全量分页失败 → 搜索只剩当前页 DOM → 大量符合关键字的后续页商品搜不到
- 新增候选模板回退（`_candidateTemplates` + `_pushCandidateTemplate`）：拦截过程中按分数缓存若干「像列表接口」的请求，当最优模板无法分页重放时，遍历候选取聚合最多者，进一步提升全量召回
- 分页重放重构（`paginator.js`）：`loadAllProducts` 改为按候选模板顺序回退重放并选优锁定；纯辅助函数（`_absUrl`/`_findPageParam`/`_buildPageRequest`）抽至 `src/api/paginator-rules.js`（降低 paginator.js 行数至规范内）
- 全量加载进行中提示：搜索已即时渲染部分结果但全量未完时，工具栏计数后追加「（已聚合 N 条，继续加载中）」提示（`setLoadingHint`/`loadingMore` 文案），避免用户误以为已搜完
- 测试增强：`scripts/smoke.js` 新增候选模板回退聚合、主机白名单放宽命中（4 个子域）、`loadingMore` 文案与加载提示显隐断言；拆分为 36 文件，全部通过

## v1.5.5 (docs: 校正文档与脚本配置)
- 修正文档/配置不一致：`package.json` 的 `test`/`lint` 脚本原本引用不存在的 `scripts/smoke.js` 与 ESLint 配置
- 新增 `scripts/smoke.js`：轻量冒烟校验（版本一致性 + manifest 脚本完整性 + `node --check` 语法校验），识别 `content_scripts.js` 与 `background.service_worker` 全部 35 个脚本
- 新增 `.eslintrc.json`（`eslint:recommended` + 浏览器/MV3 全局），`npm run lint` 真实可用（35 文件 0 错误）
- README/README_EN「开发」章节修正测试说明为「轻量冒烟校验」；docs/README.md 标注截图仍为 AI 示意图
- `npm test` 与 `npm run lint` 验证通过，exitCode 0

## v1.5.5 (refactor: 调整 background.js 目录)
- 将 `background.js`（MV3 service worker 后台）从项目根目录移入 `src/background.js`，与业务代码统一收拢在 `src/` 目录树
- 同步更新：`manifest.json` 的 `background.service_worker` 路径、`build.js` 的 `ROOT_FILES`（移入 src 后由递归 copy 自动包含，不再单独列出）、`package.json` 的 `main` 字段、文件头注释路径；`openspec/spec.md` 目录树同步
- 构建验证通过：`node build.js --no-preview` 产物 zip 内含 `src/background.js` 且 manifest 脚本校验通过（34 文件）

## v1.5.5 (hotfix: 搜索结果显示不了)
- 修复搜索结果不显示（critical）：`_applyFilterAndUpdate` 在「全量分页未聚合完成」(`!_allLoaded`) 时无条件 `showLoading()` 并 `return`，阻塞渲染，必须等全量加载结束才显示结果；接口慢/失败时（如模板未就绪、分页重放超时）用户长时间看到骨架屏或空白，结果始终不渲染
- 改为先立即用「当前已聚合商品」渲染结果（`showResults(filtered)`），全量加载在后台单飞继续，完成后重新进入本函数刷新为完整命中；即便全量加载失败，首屏数据也已正常展示
- 回归验证：`npm test` 轻量冒烟校验通过（35 文件、版本 1.5.5）；端到端复现确认搜索输入后结果面板即时可见（修复前 grid 卡片数为 0，修复后即时为 1）

## v1.5.5
- 全面代码审计与规范对齐：修复语法错误、安全漏洞与性能问题，所有源文件头版本统一至 1.5.5（manifest/metadata/package 同步）
- 拆分全部超 200 行模块，提升可维护性（manifest content_scripts 同步登记新文件）：
  - `ui/toolbar.js` → 挂载外壳 + `ui/toolbar/history.js`（历史持久化/渲染）+ `ui/toolbar/events.js`（事件绑定/历史导航）
  - `ui/results/host.js` 样式抽至 `ui/results/styles.js`（`_getResultsCss`）
  - `utils/extract.js` 价格逻辑抽至 `utils/price.js`（`getProductPrice`/`OriginalPrice`/`BidCount`/`parsePrice`）
  - `dom/extract.js` 拆 `dom/price-text.js`（`getProductPriceText`）+ `dom/native-list.js`（`_toggleNativeProducts`）
  - `ui/products.js` 价格区块渲染抽至 `ui/price-render.js`（`_resolvePriceModel`/`_buildPriceRow`/`_renderPriceSection`）
  - `api/interceptor.js` 列表打分/模板抽至 `api/template.js`（`_listScore`/`_captureRequestTemplate`/`_captureFirstPage`/`_isAuctionUrl` 等）
- 国际化全覆盖：新增 13 个翻译键（countPrefix/countSuffix/priceStarting/bidCountSuffix/loadMore/loadMoreProgress 及各 ARIA 键），`getMessage` 支持 `$N` 占位符替换，`_locales` zh_CN/en 键完全一致；UI 渲染文件零硬编码中文字面量（smoke 校验排除 i18n 字典自身）
- 安全加固：移除 `javascript:void(0)` 回退——无详情链接的卡片改 `role="button"` + `tabIndex="0"`；图片/链接 URL 白名单，源码无 `javascript:` 伪协议、无 `innerHTML` 拼接用户数据
- 性能优化：结果面板 `scroll/resize` 定位改为 rAF 节流（`_cancelPositionRaf`）；批量插入 `DocumentFragment` 减少重排；XHR 解析前先按 URL 过滤
- 修复挂载 bug（critical）：`_mountWithRetry` 调用 `target.insertBefore(wrapper, rightEl)` 时，`rightEl` 为深层子孙（非直接子节点）会抛 `NotFoundError`；现向上回溯到直接子节点作为锚点
- 生命周期清理：`results.destroy()` 清除 `_mountTimer`/`_hideTimer`/`_clearDebounce`，移除 `focusout` 监听并置空引用，避免定时器/监听泄漏
- 测试与构建：`scripts/smoke.js` 提供轻量冒烟校验（版本一致性 + manifest 脚本完整性 + 语法校验）；`build.js` 多行化（符合规范文档）并新增 `verifyManifestScripts()` 校验 manifest 脚本完整性；`package.json` 新增 `test`/`version:sync` 脚本、`clean` 移除临时产物
- 文档同步：README/README_EN 版本徽标与打包文件名升至 1.5.5；openspec/spec.md 对齐目录树与功能清单

## v1.5.3
- 恢复国际化功能：getMessage 优先 `chrome.i18n`（_locales 多语言），缺失时回退内置双语字典
- 仅保留简体中文（zh_CN）与英文（en）两种语言，移除繁体中文（zh_TW）
- `_locales` 重建：zh_CN 补齐 historyTitle/historyClear/historyEmpty 三键；新增 en/messages.json
- manifest 增加 `default_locale`: "zh_CN"
- 测试对齐：func 测试 zh-TW 断言改为 en 兜底校验
- 搜索历史持久化（修复刷新后消失）：`manifest.json` 新增 `storage` 权限；`toolbar.js` 用 `chrome.storage.local`（`_STORAGE_KEY='jds_search_history'`）在增/删/清空时 `_persistHistory()`、渲染时 `_loadSearchHistory()` 回填，无 storage 环境（测试桩）自动回退纯内存
- 历史下拉关闭逻辑由 document pointerdown 改为 Shadow `focusout`：彻底规避 closed Shadow DOM 下 composedPath/retarget 不可靠导致的误关/吞点击，点击不可聚焦的历史项也不会令 input 失焦、下拉保持且 click 正常生效
- 文档与 SEO/GEO 优化：重写 README/README_EN，突出「三步上手」与表格化使用说明，新增关键词区块；`manifest.json`/`metadata.json` 的 description 扩充功能关键词（京东夺宝岛搜索、跨页聚合、分类筛选、接口兜底）以提升应用商店与生成式引擎检索命中
- GitHub 展示美化：README 顶部加 shields.io 徽章（版本/License/构建/Manifest v3/平台）；新增「效果预览」截图区与 `docs/screenshots/` 规范；新增 `docs/README.md` 说明社交预览图（social-preview.png，1280×640）与截图命名约定

## v1.5.2
- 修复搜索后清空原生列表空白：京东为虚拟列表/懒加载，仅隐藏卡片时其不再维护卡片可见性，导致清空搜索恢复 display 后原生列表仍空白；现 `hideNativeProducts` 优先隐藏整个列表容器（`getProductListContainer`），容器重见时京东自行重渲染，清空后原生列表稳定恢复
- DOM 提取商品性校验：`extractProductsFromDOM` 对无详情链接（`/auction-detail/`）且无主图的「分类导航/标签/文字项」直接跳过，不再混入结果导致误召回（价格非硬要求，避免误杀暂未显示价的起拍卡）
- 修复价格重复显示：当主价等于划线原价（主价由封顶价 `cappedPrice` 回退而来）时，仅保留划线原价行并去 `line-through` 作为唯一实际价格正常呈现，避免同一金额同时显示主价与划线原价；新增 `.jds-product-orig-only` 样式（`host.js`）
- 集成测试增强：`integration.test.js` 新增「非商品项过滤」「搜索态隐藏整个列表容器 / 清空后恢复可见」断言，覆盖 DOM 校验与隐藏容器策略

## v1.5.1
- 修复分页重放缺 Referer：京东拍拍列表接口常校验 Referer，缺失会 403/空导致翻页失败、搜索只命中首页；`_buildPageRequest` 在模板 headers 未含 Referer 时以当前页面地址兜底
- 修复样式重复注入：`injectStyles` 增加幂等（同路径只注入一次 `<link[jds-style]>`），并将调用移入 `enhancer.init` 的 `_inited` 守卫内，避免 SPA 重渲染/多次 init 重复注入全局 css 与令牌
- 详情页直达无全局数据时展示空态而非白屏：重试（1500ms）仍无数据则复位加载态并渲染空状态浮层
- 修复重复 init 加载状态未复位：`enhancer.init` 重置 `_allLoaded/_loadingAll/_loadAttempts/_detailRetry`，避免销毁后重新 init 因旧 `_allLoaded=true` 跳过分页聚合
- observer 回调增加 150ms 节流（合并京东列表 class/style 高频抖动），`stopObservation` 同步清理定时器，避免浏览态冗余重渲染卡顿
- 优化 `getProductPriceText` 性能：首次调用构建 name→priceText 缓存（O(1) 命中），原生列表变化时失效缓存，消除每张结果卡渲染全量遍历所有原生卡片的 O(N²) 开销
- 搜索匹配扩展字段：除名称/ID 外，新增分类名(categoryName/catName)、店铺名(shopName/storeName)、副标题(subTitle/skuName) 匹配，提升"数码""某店铺"类召回
- 收敛令牌重复定义：`styles.css` 与 `tokens.js _getTokensCss` 为同一套令牌的两份定义（Toast 走浅 DOM 需独立声明），补维护约定注释，改值须两处同改
- 测试增强：`.func.test.js` 新增分页请求 Referer 注入、`_listScore` 列表评分、`_findPageParam` URL/body JSON/body 表单三种分页参数识别断言
- 版本同步：manifest/metadata 升至 1.5.1，构建脚本统一同步全部 src 文件头版本号

## v1.5.0
- 工程化：新增 ESLint 配置(.eslintrc.json) 与 `npm run lint`，GitHub Actions CI（lint+test+build）接入 PR/推送校验
- 测试增强：新增 `integration.test.js`（jsdom 集成测试，覆盖 DOM 兜底提取字段映射、未命中显式告警、搜索 searchMode 编排、结果分页渲染），`npm test` 串联单元+集成共 47 断言
- 选择器集中化：新建 `src/dom/selectors.js` 统一维护挂载/列表/卡片/观察/价格等京东 DOM 选择器，toolbar/filter/observer/extract 改为引用，改版时一处调整
- DOM 提取健壮性：名称提取精确类优先（product-name/title 等）再回退模糊类（排除 username 等误匹配）；全部选择器未命中时显式 Toast 告警（不再静默空结果）
- 结果渲染分页：移除 200 条硬截断，改为首屏 60 条 + “加载更多”按需追加，超量结果可完整查看（新增 `.jds-load-more` 样式）
- 拦截器模板锁定：首次成功聚合后锁定列表模板，避免被相关推荐等其它接口误替；`_listScore` 对 `functionId=paipai.auction.list` 加权
- i18n 收敛单一来源：优先 `chrome.i18n`（_locales 多语言），移除占位符双格式死代码；新增 `toastDomExtractFailed` 键（zh-CN/zh-TW）
- 资源清理：`destroy()` 解绑 window scroll/resize 监听避免泄漏；骨架屏移除无意义的同步 `aria-busy`
- 细节打磨：挂载重试窗口延长至 ~4s 避免过早回退浮动条；非搜索态拦截响应不再冗余重渲染；结果网格去掉 maxWidth 以贴合面板对齐宽度
- 构建：build.js 新增文件头版本自动同步（从 manifest.version 注入 src 首行），避免多文件版本手动同步漏改
- UI 易用性：整体放大字号——搜索栏输入/按钮(13→15/12→14)、商品名/价格(12/18→14/22)、骨架屏与空状态字号同步放大、卡片图片高度(120→140)、加载更多按钮尺寸加大；工具栏内边距同步放宽
- UI 细节：Toast 日志窗口左缘对齐可见的左侧结果面板列（与左侧商品栏同宽对齐），无面板时回退居中；工具栏新增实时匹配计数（共 N 件）；原型 index.html 同步字号与版本至 v1.5.0
- 修复价格显示异常：仅 `cappedPrice` 有值时主价不再回退 ¥0（`getProductPrice` 兜底取封顶/参考价）；流拍 `currentPrice:0` 不再误判为未开拍标「起拍」（`products.js` 改用 `currentPrice != null` 判据）；区分「起拍/封顶/仅封顶」三种语义，避免同一数字重复显示；`formatPrice` 非有限值(NaN/Infinity/undefined)兜底为 0 杜绝「¥NaN」；`.func.test.js` 新增 9 条脏数据/异常回归断言
- 价格只显示现价（span.p-price）：搜索结果卡片仅渲染一个现价，移除封顶价/划线原价次价格行（`products.js`）；DOM 提取现价优先取京东精确现价元素 `.p-price`（`selectors.js` PRICE / `dom/extract.js`），确保兜底路径价格等于页面 `p-price` 实际显示值；未开拍仍保留「起拍」标签作为现价语义修饰
- 修复价格仍不准：渲染价格改为优先使用页面原生卡片 `span.p-price` 实际文本（新增 `JDSDom.getProductPriceText` 按名称回查，原生列表隐藏时 textContent 仍可读取），彻底不再依赖接口字段名/单位(分/元)猜测；DOM 提取同步存 `priceText` 原文；无对应原生卡片时回退 `formatPrice(currentPrice)`，避免单位误差导致的 ¥128,800 等错价
- 调试友好：为所有动态容器补充语义化 id——`#jds-search-wrapper`、`#jds-toolbar-root`、`#jds-results-host`、`#jds-results-panel`、`#jds-product-grid`、`#jds-empty-overlay`、`#jds-toast-stack`、`#jds-load-more`，商品卡片 `id="jds-card-{id|name}"`，便于 DevTools 直接定位
- 价格展示优化：重新渲染划线原价（原价/封顶价高于现价时显示 `.jds-product-subprice`，灰色 `line-through`、12px 较小字），与主价红色现价明显区分；出价人数 badge 缩至 11px 灰色（`jds-product-bid`），`.func.test.js` 同步更新划线次行断言
- 当前价优先：商品只要能显示当前价（`currentPrice` 或页面 `p-price` 文本任一存在）即用当前价展示，不再标注/使用起拍价；仅当两者皆无且存在 `startPrice` 时才显示「起拍」标签与起拍价
- UI 布局修复：结果网格由硬编码 `repeat(5, minmax(0,1fr))` 改为响应式 `repeat(auto-fill, minmax(200px,1fr))`（对齐原型），避免窄列表拥挤、宽列表留白；移除 `_createGrid` 与 CSS 类冲突的内联网格样式；结果面板内边距归零，消除与网格内边距叠加导致的上下过大留白
- 卡片优化：消除 body `gap` 与标题/价格 `margin-bottom` 叠加的双重间距；价格行改为 `flex` 基线对齐（¥ 与金额对齐，封顶标签居中）；新增键盘 `:focus-visible` 焦点环；图片悬停轻微放大（复刻原型）；卡片入场按页内序号错位延迟（封顶 0.4s），提升视觉层次

## 代码审查与健壮性改进
- 焦点令牌补全：`tokens.js` 新增 `--ring`（原型与卡片 `:focus-visible` 均引用），修复键盘焦点环因 `var(--ring)` 未定义而失效
- 幂等初始化与资源还原：`enhancer.init()` 增加 `_inited` 守卫，避免京东 SPA 局部刷新重复挂载 UI / 嵌套包裹 fetch；`destroy()` 复位标志、清理自动加载定时器并调用新增 `JDSApi.restoreApi()` 还原原生 fetch/XHR
- 详情链接回退基于 `location.origin` 拼接，修复硬编码 `1paipai.jd.com` 在 paipai/paimai 等子域下 404
- 价格单位归一：`getProductPrice` 对疑似「分」的大整数（>100000 整数）÷100 还原为元，规避接口 `price` 字段为分导致的 ¥128,800 类错价
- 卡片 id 稳定性：无商品 id 时改用自增序号 `jds-card-n{n}`，避免标题 `encodeURIComponent` 产生非法/重复 id
- 浏览态原生过滤精确化：`filter.js` 优先按 `filteredProducts` 的 id 集合 + 卡片链接 `auction-detail/{id}` 精确比对显隐，回退关键词全文匹配，修正商品名互含时的误显/漏显
- 价格行三容器拆分：`jds-product-price` 内「起拍」标签、¥ 货币符号、金额各自独立容器（`.jds-price-label` / `.jds-price-yen` / `.jds-price-amount`），便于分别样式化；原 `.jds-price-tag` 重命名为 `.jds-price-label`

## v1.4.0
- 拆分 `content.js`(218)、`results.js`(230) 等超 200 行模块，提升可维护性（manifest content_scripts 同步）
- 国际化：补齐 `toastNetworkError`/`toastRequestError` 翻译键，清除语言包死键（logoText/tabAll 等），扩展可翻译 Toast 键集合
- 构建：`build.js` 新增产物预览、zh-TW 本地化输出（`--tw`）、Firefox 字符串转义（`--firefox`），统一 `path` 跨平台路径
- 修复跨页搜索失效（`paginator.js` 末页判定基准改为首页实际 `pageSize`）
- 修复搜索结果价格显示错误：字段名对齐京东拍拍 `auction.list` 真实接口——现价 `currentPrice`（未开拍回退 `startPrice`）、原价 `cappedPrice`（页面 `origin-price`）、出价人数 `recordCount`、主图 `primaryPic` 拼 `m.360buyimg.com` CDN、详情链接 `1paipai.jd.com/auction-detail/{id}`；DOM 兜底同步匹配 `origin-price`
- 优化搜索结果价格布局：将「现价 + 原价」聚合在同一价格行（红色现价 + 灰色删除线原价），「出价人数」独立为 badge/pill，避免三者视觉混排
- 修复起拍价/封顶价混淆：未开拍商品(currentPrice 为 null)此前被当成「现价」显示，与封顶价(cappedPrice)并排造成误混。现未开拍时显式标注「起拍」前缀、封顶价标注「封顶」且不划线，有出价时仍显示现价 + 划线原价
- 起拍价/封顶价分开成行：将封顶价（未开拍）或原价（有出价）从价格行内移到独立 `.jds-product-subprice` 行，与原价划线样式解耦，避免与现价同行混排；`.func.test.js` 新增 4 条卡片布局断言（共 34 条通过）
- 修复卡片标题双重 HTML 转义：`products.js` 对标题先 `escapeHtml` 再赋 `textContent`，导致含 `& < >` 的标题被原样显示成 `&amp; &lt; &gt;`；`textContent` 本已防 XSS，移除多余的 `escapeHtml`
- 修复 DOM 兜底字段名不匹配：搜索降级路径（接口拦截失败/JSONP）`extractProductsFromDOM` 输出 `price/originalPrice/bidCount`，而统一渲染层只读 `currentPrice/cappedPrice/recordCount`，导致所有兜底卡片被误标「起拍」、原价被当「封顶」。现按出价情况映射：有出价→`currentPrice`、无出价→`startPrice`、`originalPrice`→`cappedPrice`、`bidCount`→`recordCount`，与接口路径语义一致
- 优化结果面板宽度对齐原生列表、详情页全局搜索一致性、`transform` 有界递归、`toolbar` 防抖、`products` 渲染上限、骨架屏接线、Toast `escapeHtml` 转义

## v1.3.5

### Fixes
- 修复“清空搜索按钮失效”：结果面板宿主 `#jds-results-host` 是 `position:fixed; inset:0; z-index:999990` 的全屏透明覆盖层，但未设 `pointer-events`，搜索激活时会盖住嵌入在 `auction_head` 中（页面级 z-index 低于本层）的工具栏，导致清空/搜索按钮点击被拦截；清空后宿主仍在 DOM 中，亦持续拦截整页点击。现给宿主加 `pointer-events:none`、结果面板与空状态加 `pointer-events:auto`，工具栏与页面恢复可交互，结果卡片仍可点击

## v1.3.4

### Fixes
- 彻底修复“搜索结果不显示”：经 jsdom 全链路复现确认，此前克隆的京东原生卡片在真实页面中表现为“`display:block` 且计算高度 > 0（实测可见）却整片空白”，原 `getComputedStyle`/`getBoundingClientRect` 兜底无法识别这种“尺寸正常却不可见”的状态，导致克隆卡片被保留而结果面板呈空白。现**彻底放弃克隆京东原生卡片**，统一使用扩展自带的内联样式卡片（图片+标题+价格，京东红主色，主图失败回退占位、新窗口打开、悬停阴影），完全脱离京东 DOM/CSS 依赖，保证跨页搜索结果在任意京东页面稳定可见

## v1.3.3

### Fixes
- 彻底修复“搜索结果不显示”：克隆京东原生卡片在真实页面中，除类级 `display:none` 外，京东虚拟列表/懒加载还会把克隆卡片的内容高度压为 0（整片不可见但 `display` 非 `none`），v1.3.2 的 `getComputedStyle` 兜底无法覆盖该场景。现统一使用扩展自带网格容器（内联样式，避免继承京东列表的 flex/`!important` 布局干扰），并对每张克隆卡片做**实测可见性校验**（`getComputedStyle` 的 `display` 为 `none` 或 `getBoundingClientRect().height === 0` 时），不可见即自动替换为扩展自带的内联样式卡片（图片+标题+价格，京东红主色），确保跨页搜索结果在任何页面都稳定可见
- 扩展自带卡片支持主图加载失败回退占位图标、新窗口打开商品详情、悬停阴影反馈，视觉对齐原型空状态/商品卡设计

## v1.3.2

### Fixes
- 修复“搜索后显示空白”问题：克隆京东原生卡片时，部分商品卡片/图片容器被京东页面 CSS 通过 class 设为 `display:none`（懒加载/隐藏态的其它变体），原逻辑仅清除了 `hideNativeProducts` 写入的**内联** `display:none`，类级隐藏未被覆盖，导致克隆卡片整片不可见、结果面板呈空白。现于卡片挂载到文档后，用 `getComputedStyle` 检测真实计算样式，仅在确为 `none` 时兜底为 `block`（网格项会被块化，不影响整体网格布局），其余情况保持与原页面一致的视觉
- 增强空状态可见性：浅色 DOM 浮层（Shadow 组件样式不作用于外部）补充背景/边框/内边距/阴影，无匹配关键词时也能清晰呈现

## v1.3.1

### Refactor
- 进一步拆分超 200 行模块：`styles.js`(285) → `tokens.js`(设计令牌) + `components.js`(组件样式) + `styles.js`(聚合)；`results.js`(360) → `results.js`(面板生命周期) + `products.js`(商品渲染) + `skeleton.js`(骨架屏)。`manifest.json` content_scripts 同步引入新模块，运行时行为不变

### Security
- 修复 MV3 CSP 兼容问题：移除 fallback 卡片 `innerHTML` 中的内联 `onerror` 事件处理器，改为 `img.onerror` 属性绑定，避免默认扩展 CSP 拦截内联脚本导致主图错误回退失效

### Fixes
- 国际化兜底补充 zh_TW 繁体中文翻译，确保 `chrome.i18n` 不可用时简繁中文文案仍全覆盖、多语言切换正常
- 清理扩展源码中全部调试 `console.log` / `console.warn`，符合项目规范（构建脚本日志保留）

### Docs
- README / README_EN 项目结构与打包文件名对齐拆分模块；prototype 版本徽标同步；openspec spec 目录树同步

## v1.3.0

### Refactor
- 源码模块化拆分：将 utils/api/ui/dom 四个超过 200 行的单体文件拆分为按职责划分子模块（共 17 个文件），保持 content_scripts 经典脚本顺序加载与 window 命名空间挂载，运行时行为不变
- 各模块以 `index.js` 引导命名空间，子模块自挂载到 `JDSUtils` / `JDSApi` / `JDSUI` / `JDSDom`，manifest 同步更新脚本清单

### Fixes
- 修复 `_getInlineStyles` 中 `:host(.jds-inline)` 规则被错误嵌套在 `:host {}` 声明块内部、导致内联定位样式失效的 CSS 语法错误（现为独立兄弟规则）
- 修复 `ui.renderSkeletons` 调用未定义的 `_ensureGrid` 导致的潜在 TypeError，补全该方法

### Cleanup
- 清理死代码：api.js 的 `API_BASE_URL` / `API_LIST_ENDPOINT` / `loadProductList`；utils.js 的 9 个废弃 i18n 键（logoText / tabAll / tabOngoing / tabUpcoming / resultCount / loading / enabled / disabled / enabledLocal）；background.js 的 `UPDATE_CACHE` / `GET_CACHE` 消息处理；content.js 无发送方的 `PRODUCTS_UPDATE` 监听；manifest 未使用的 `storage` / `activeTab` 权限
- 对齐文档与原型：README/README_EN 功能与结构说明同步当前模块结构；prototype 移除已废弃开关的死样式并同步版本徽标

## v1.2.14

### Fixes
- 修复商品名称提取脏数据（测试发现）：`dom.extractProductsFromDOM` 的标题选择器含 `a[title]`，而包裹整张卡片的 `<a>` 在文档顺序上早于内部 `.name`，querySelector 命中外层 `<a>` 并取走整卡文本（含价格/倒计时），导致搜索匹配与克隆卡片标题区重复显示价格/倒计时。改为优先取 class 化名称元素，仅当取不到时回退 `<a>` 的 `title` 属性（取属性而非整段文本）

## v1.2.13

### Fixes
- 修复搜索不显示结果（核心根因）：搜索态下 `hideNativeProducts` 将原生卡片设为 `display:none`，克隆模板的 `cloneNode(true)` 继承了该内联样式，而 `_fillNativeCard` 仅恢复 opacity/visibility 未清除 `display`，导致克隆卡片整片不可见。现于克隆后立即 `card.style.display = ''` 并在 `_fillNativeCard` 内统一清除，结果面板必定渲染可见卡片
- 精确化商品卡片选择器（审查高优 #1）：`dom._getProductContainers` 改用「列表容器内优先 + 排除导航/分页等非商品项」策略，避免 `[class*="item"]` 过宽误匹配 `nav-item`/`page-item` 导致取错模板或误伤原生元素
- 增强 DOM 提取兜底：`extractProductsFromDOM` 现从真实商品卡片提取完整字段（id/name/price/image/url），API 拦截失败时搜索兜底也能渲染真实主图/价格/链接，而非仅文本

## v1.2.12

### Fixes
- 修复搜索结果不显示：克隆京东原生列表容器时显式强制为可见 grid 布局，避免继承京东「未展开/懒加载」状态导致的整片 `display:none`
- 兜底增强：搜索时若尚未聚合到商品数据，先尝试从当前 DOM 提取当前页商品，确保有结果可搜、搜索结果面板必定渲染

## v1.2.11

### Fixes
- 修复「API加载失败」提示：不再硬编码猜测列表端点，改为拦截页面真实请求并作为模板做分页重放（仅替换 `page` 参数），彻底规避端点/参数不匹配导致的请求失败
- 放宽 API 拦截匹配（覆盖 `paimai.jd.com` / `api.m.jd.com` 等真实列表接口），并按“像不像列表接口”打分挑选最佳模板
- 优化降级逻辑：拦截器已捕获到首页数据时不再误弹错误 Toast，仅当无任何商品数据时才提示并回退 DOM 提取

## v1.2.10

### Fixes
- 搜索结果与原始页面一致：结果面板改为真实 DOM（非 Shadow），克隆京东原生商品卡片（含其 grid 容器）并填充主图/标题/价格/链接，外观与 `auction-list` 原始卡片完全一致

## v1.2.9

### Improvements
- 移除 `jds-tabs` 容器与「全部」按钮：分类筛选不再需要，搜索框独立工作

## v1.2.8

### Improvements
- 工具栏定位优化：嵌入页头时若检测到 `auction_head_right`，将 `jds-search-wrapper` 插入到其**左侧**（内联），而非占满整行

## v1.2.7

### Improvements
- 精简国际化：移除中文以外的全部语言包（仅保留 zh_CN / zh_TW），并清理 utils.js 中硬编码的英文回退翻译
- 去除工具栏边框（嵌入态与浮动态均移除 border），更贴合页头
- 分类选项精简：移除「正在夺宝」「即将开始」Tab，默认展示全部结果

### Fixes
- 修复搜索结果主图不显示问题：新增 `getProductImage` 多字段兼容提取真实商品图（含 URL 白名单防注入），改以 `<img>` 渲染，加载失败回退图标
- 修复搜索结果价格不准确：新增 `getProductPrice` 多字段归一化为数值（单位元），`formatPrice` 智能格式化（整数不带小数/小数两位），并对名称与价格做 HTML 转义

## v1.2.6

### Improvements
- 简化扩展工具栏 UI：移除「夺宝搜索」标题（Logo）、搜索结果数量统计（Count）与「已启用本地」开关（Toggle）
- 移除启用/禁用运行开关及其相关运行时代码（content/dom/api/background 的 isEnabled 守卫与消息处理），扩展默认常驻启用

## v1.2.5

### Features
- 支持多页面搜索：分页聚合 `1paipai.jd.com/auction-list/` 全部商品，搜索/筛选结果跨页生效

### Improvements
- 新增独立结果面板（Shadow DOM 宿主挂在 body，fixed 定位在嵌入工具栏下方），搜索态展示跨页结果、隐藏京东原生列表
- 浏览态（无筛选）恢复京东原生列表与 DOM 实时过滤，降级路径（API 失败时从 DOM 提取当前页）保留
- 观察器增加 searchMode 守卫，搜索态下跳过原生列表显示重建

## v1.2.4

### Fixes
- 修正挂载容器选择器：真实页头为 `div.auction_head`（class 带下划线），原 `[class*="auctionHead"]` 无法匹配导致回退浮动条；现以 `div.auction_head` 为首选匹配

## v1.2.3

### Features
- 扩展工具栏嵌入夺宝岛页面 `auction_head` 容器（优先挂载，缺失时回退为浮动条）

### Improvements
- 精简嵌入态样式：去除浮动偏移、底栏与重阴影，改为贴合页头的静态内联卡片
- 移除商品网格为浮动条让位的 `margin-top` 偏移 hack
- 空状态浮层改为居中显示，不再依赖浮动条高度

## v1.2.2

### Features
- 采用 shadcn 设计语言（浅色极简风，zinc 中性 + 京东红强调）
- 建立语义令牌体系（--background/--foreground/--primary 等）
- 创建高保真整合原型（设计系统+组件库+交互标准，prototype/index.html）
- 组件库三层架构（Atoms 8 / Molecules 4 / Organisms 3）
- 交互标准统一（反馈/加载/错误/空状态）
- 增强无障碍支持（ARIA 角色/状态、键盘导航、语义化 HTML）
- 支持 prefers-reduced-motion 动画优化

### Security
- 添加消息发送者验证（background.js）
- 添加 URL 白名单验证（api.js）
- 强制 HTTPS 协议
- API 参数白名单过滤
- 商品数据输入验证

### Improvements
- 重写 src/ui.js：样式内联至 Shadow DOM :host，修复样式注入问题
- 更新 src/styles.css：Toast 升级为 sonner 风格（图标+自动堆叠）
- 更新 src/utils.js：showToast 支持类型与图标
- 更新 src/content.js：toggle 同步工具栏视觉态
- 清理冗余原型文件（删除 interactive.html、design-tokens.css）
- 更新 OpenSpec 规范文档（新增设计系统章节）
- 同步 README.md 和 README_EN.md 文档

## v1.2.1

### Improvements
- 统一国际化支持：使用 chrome.i18n API 和 _locales 目录
- 移除重复代码：getMessage 函数统一在 utils.js 中
- 优化代码结构：消除硬编码字符串，使用翻译键
- 修复 content.js 中重复的选择器定义
- 更新 manifest.json 配置 default_locale
- 重命名 locales 目录为 _locales（符合 Chrome 扩展标准）

## v1.2.0

### Features
- 重构代码，实现模块化架构
- 新增 API 拦截和缓存功能
- 新增 DOM 提取数据功能（API失败时降级）
- 实现 Shadow DOM 样式隔离
- 新增一键启停功能
- 优化移动端响应式布局

### Improvements
- 增强错误处理机制
- 优化搜索性能
- 完善代码注释

### Fixes
- 修复样式冲突问题
- 修复空状态显示问题

## v1.1.0

### Features
- 新增 Tab 分类筛选功能（全部/正在夺宝/即将开始）
- 新增搜索结果计数显示
- 新增清空搜索按钮

### Improvements
- 优化搜索体验，支持实时搜索
- 新增空状态提示

## v1.0.0

### Features
- 初始版本发布
- 基础关键词搜索功能
- 基础 UI 界面