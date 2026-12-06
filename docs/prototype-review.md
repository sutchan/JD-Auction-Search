# 原型评审：`prototype/index.html`

- **评审基线**：v1.6.26（`package.json` / `manifest.json` / 原型 nav 三处版本一致）
- **评审对象**：`prototype/index.html`（重构前），1696 行 / 97.7 KB，单文件内联 CSS + HTML + JS，目录下无其它文件
- **现状**：已按本文修复并重构为 7 文件结构，见「修复状态」一节
- **对照实现**：`src/ui/*`、`src/ui/results/*`、`src/content/search.js`、`src/content/deep-search.js`、`src/utils/i18n.js`
- **评审日期**：2026-12-06

## 结论

这是一份**完成度不错的设计系统陈列页**：语义令牌齐全、明暗双主题成对、组件按 Atoms / Molecules / Organisms 三层分组，作为"视觉规范样本"是合格的。

但它同时承担"产品功能演示"的角色，而演示层已经与 v1.6.26 的真实能力脱节，并有 4 个会直接动摇评审可信度的硬伤：**搜索历史下拉定位错位**、**空状态是死路**、**结果区灰底与 v1.6.26 相反**、**Hero 与移动端指标与实现不符**。

| 维度 | 评分 | 一句话判断 |
|---|---|---|
| 信息架构 | 3 / 5 | 五段式骨架清楚，但缺"产品是什么 / 能做什么"的叙事层，窄屏导航直接消失 |
| 核心流程 | 2.5 / 5 | 搜索→过滤→分页能跑通，但召回模型、续搜聚合、错误降级三个核心场景缺失 |
| 交互一致性 | 2 / 5 | 历史下拉定位失效（P0），toast 滥用，多处文案与实现漂移 |
| 视觉与可用性 | 3.5 / 5 | 令牌与排版优秀，但 10–11px 小字、对比度不足、键盘焦点缺失 |
| 代码组织 | 2 / 5 | 单文件 1696 行、93 处内联样式、与实现双份维护且已出现反向漂移 |

> 评分是评审判断，用于排序取舍，不是量化评分工具。

---

## 修复状态（2026-12-06 重构后复核）

上文评审按"重构前"的单文件版本记录，保留作为问题依据；下表是重构后的落地情况。原型现为 `index.html` + `styles/{tokens,layout,components}.css` + `js/{spec,data,search,app}.js`，`npm run proto:check` 固化了下表可机器验证的部分。

| 维度 | 原评分 | 现状 | 关键落地 |
|---|---|---|---|
| 信息架构 | 3 / 5 | 4.5 / 5 | 新增 `#capabilities` 六卡能力矩阵；导航/eyebrow/正文改为"中文标题 + 英文编号"一套术语；Hero 指标改为可核验的 62 / 6 / 12 / 5；窄屏导航保留为横向 pill 组（≤900px 不再消失）；页脚补版本 / 规范 / 评审入口 |
| 核心流程 | 2.5 / 5 | 4.5 / 5 | 六字段召回 + `命中 · 品牌` 标注；独立聚合状态条（默认 `max-height: 0`，完成后自动收起，停止后保持"继续"）；空状态带回退按钮与推荐词；失败态可切换并展示 `页面提取` 降级；`DEMO_PAGE=12` 分批 + 结果区内滚动 |
| 交互一致性 | 2 / 5 | 4.5 / 5 | 历史下拉锚定 `.ext-search-wrap`（combobox + ↑↓/Enter/Esc + 删除按钮常显）；计数与状态条共用 `state.visible`，不再出现"62 件 / 48 条"打架；结果区改 `var(--background)`；toast 收敛到 7 处异常与跳转场景；主题同时监听系统与手动选择 |
| 视觉与可用性 | 3.5 / 5 | 4.5 / 5 | 全局 `:focus-visible`；badge 11px、`--muted-foreground` 提到约 7.5:1；`aria-live` 只留在计数节点，网格仅 `aria-busy`；`scroll-padding-top` 解决锚点遮挡；字体改本地栈（无 Google Fonts）；手机样机可实时过滤 |
| 代码组织 | 2 / 5 | 4.5 / 5 | 单文件拆为 7 个文件（最大 `index.html` 约 700 行）；静态 `style=` 归零；`js/spec.js` 集中常量与文案；新增 `scripts/check-prototype.js`（37 项断言）并接入 `npm run verify` 与 CI / Release 两个 workflow |

仍未闭环（非阻塞）：`T-RELEASE-03`（真实运行截图替换演示图）与 `VU-3` 的对比度最终取值仍建议在真机截图后复核；附录行号对应重构前文件，已不可直接定位。

---

## 一、信息架构

**做对的部分**：`<nav>` / `<header>` / 5 个 `<section>` / `<footer>` 语义标签齐备；锚点顺序（Live Demo → Tokens → Components → Patterns → Mobile）与章节编号 01–05 完全对齐；每个组件带 `comp-meta`（名称/描述/属性）+ `comp-preview`（实例）+ `comp-spec`（规格）三栏，这是很好的"文档化组件"结构。

### IA-1 缺"产品能力"叙事层（P1）

现状：页面直接从 Hero 跳到"浏览器窗口 + 商品网格"，没有任何一处说明这个插件真正的差异化能力——跨页聚合、后台续搜、分页重放 + 排序维度深搜、单轮 300 次请求预算、接口失败降级 DOM 提取、油猴脚本 + MV3 扩展双产物。这些恰好是本项目全部技术含量所在。

建议：在 Demo 之前插一段"能力矩阵"（4–6 个短卡片：一屏看全 / 自动翻页 / 边搜边显 / 失败兜底 / 双形态分发），或在 Demo 右侧加一个常驻"当前状态"侧栏，把抽象能力落到可见状态。

预期效果：新成员 30 秒内能说清"这插件解决什么问题"，评审时不必靠口头补充。

### IA-2 术语三套皮（P2）

现状：导航是英文（Tokens / Components / Patterns），章节 eyebrow 是英文全称（Design System / Component Library / Interaction Standards），正文标题是中文（"设计系统"）。同一页出现 3 套命名，且 `footer` 又是英文。

建议：定一套主语言（建议中文标题 + 英文 eyebrow 作为副标），导航文案与 eyebrow 用同一词根，例如 `令牌 Tokens` / `组件 Components`。

预期效果：扫读路径不中断，锚点名称与内容一一对应。

### IA-3 缺"怎么用 / 改了什么"入口（P2）

现状：nav 只有版本标签 `v1.6.26`，没有安装入口，也没有 changelog 链接。版本号在这里是装饰，不是信息。

建议：把 `nav-version` 做成可点链接，指向 `docs/spec.md` 的版本历史段；或在 footer 增加"安装 / 更新日志 / 反馈"三个链接。

预期效果：版本号从"贴纸"变成可追溯的入口，符合项目"版本单一事实来源"的口径。

### IA-4 Hero 指标是营销数字，与实现不符（P0，涉及数据不臆造红线）

| 位置 | 原型写法 | 实际 | 结论 |
|---|---|---|---|
| 第 826 行 | `Catalog Items 66` | 种子数据 62 条（1277–1340 行） | 数字对不上，且 `renderProducts` 会把同一元素改写成 62，首屏与稳定态自相矛盾 |
| 第 830 行 | `≤120ms Search Latency` | 真实实现有 220ms 请求间隔 + 网络 RTT，无此指标来源 | 无依据的性能承诺 |
| 第 1191 行 | `26.82 KB · 零依赖` | `releases/jd-auction-search.user.js` 实测 **222.02 KB** | 差 8 倍，属事实性错误 |

建议：要么删掉这三个指标，换成可核验的事实（"62 条示例数据 · 2 语言 · 3 层组件"），要么明确标注「示意值，非实测」。涉及体积/延迟的断言，直接引 CI 或脚本实测输出。

预期效果：原型不再出现可被一眼证伪的数字，符合 AGENTS.md「数据不臆造」约定。

### IA-5 移动端信息架构在窄屏崩塌（P1）

现状：`@media (max-width: 900px) { .nav-links { display: none } }`（第 747–748 行），没有任何替代入口（无汉堡菜单、无横向滚动 Tab）。900px 以下的用户失去全部章节跳转能力，而 `#mobile` 章节恰恰在讲"移动端同样克制"。

建议：二选一——保留横向可滚动的 pill 导航，或加一个汉堡抽屉（含当前章节高亮）。

预期效果：窄屏仍可跳转 5 个章节，与"响应式"叙事自洽。

---

## 二、核心流程完整性

### FL-1 搜索召回模型被简化成"只匹配名称"（P1）

现状：`state.filtered = PRODUCTS.filter(p => p.name.toLowerCase().includes(kw))`（第 1496 行）。真实实现匹配 **名称 / ID / 分类名 / 店铺名 / 副标题 / 品牌 / 关键词标签** 七个字段（`src/content/search.js:153`）。

建议：种子数据补 `category` / `shop` / `brand` 字段，过滤改为多字段命中；命中字段用 `product-tag` 标出（正好呼应 backlog 的 T-FEAT-03 关键词高亮）。

预期效果：原型能验证"多字段召回"这一核心卖点，也为 T-FEAT-03 提供视觉预演。

### FL-2 空状态是死路，且文案指向不存在的功能（P0）

现状：空状态只有图标 + 标题 + 描述（第 1507–1514 行），没有出口；描述写"试试其他关键词，或**切换筛选条件**"——页面里根本没有筛选器。真实实现的空状态带 `emptyAction: 清除搜索`（`src/utils/i18n.js:16`），标题是"没有找到相关商品"，原型却写"未找到匹配商品"。

建议：补齐"清除搜索"主按钮（点击 → 清空关键词 + 聚焦输入框 + 重渲染），文案与 `i18n.js` 完全对齐；删掉"切换筛选条件"。

预期效果：空状态从"告知失败"变成"一键恢复"，用户不会卡在 0 结果页面；文案与线上一致，避免评审时被当成两套产品。

### FL-3 完全没有"持续聚合 / 续搜"状态机（P1）

现状：只有 `骨架屏 1.1s → 一次性渲染 60 张卡`（第 1690–1693 行）。v1.6.19 的后台续搜、v1.6.25 的"按 `isLoading` / `_allLoaded` / 聚合条数驱动、停止或失败自动隐藏"这套状态机，在原型里没有任何体现。这正是当前版本最核心的体验差异点。

建议：引入显式状态条 `idle → 首屏加载 → 聚合中(n) → 完成 → 已停止 / 失败`，用一行内联状态（三点呼吸 + 文案 `正在继续加载 · 已聚合 N 条`），**不占独立行**，与计数同区右对齐；停止/完成态整行淡出隐藏。数据侧用定时器模拟每 1.5s +8 条。

预期效果：原型能演示"结果会自己长出来"的爽感，也把 v1.6.25 的隐藏规则可视化；后续改这块时有对照物。

### FL-4 错误与降级流程只有静态图（P1）

现状：`alert-destructive` 只在组件陈列里静态摆着（第 1152–1157 行），交互层没有任何"接口失败 → DOM 提取"的切换。

建议：给 Demo 加一个隐藏开关（或 `?state=error` 查询参数），触发后：顶部出现 destructive alert、计数旁出现"已降级为页面提取"、商品仍可展示。

预期效果：评审能验证"失败不阻塞核心功能"这条准则，而不是只读一句文案。

### FL-5 分页演示规模失真（P1）

现状：62 条数据 + `PAGE_SIZE = 60`（第 1351 行），分页只有"60 + 2"两页；同时 60 张卡把演示区撑到约 4500 px（宽屏 5 列）到 10000 px（窄屏 2 列），`demo-frame` 的"浏览器窗口"心智被彻底破坏，`#tokens` 等后续章节被推到很远。

建议：演示专用 `DEMO_PAGE_SIZE = 12`（注释标明"线上为 60，此处为演示压缩"），保留 5 页可点；或给网格加 `max-height: 520px; overflow-y: auto` 模拟真实面板滚动。加载按钮文案改为 `继续加载 · 已显示 24 / 62`。

预期效果：分页流程可见可测，页面高度回到可控范围，锚点跳转不再"跳进一片卡片海"。

### FL-6 搜索历史只支持鼠标（P1）

现状：历史条目是 `<span>`（第 1587 行），不可聚焦；无 `ArrowUp/Down` 选择、无 `Enter` 应用、无 `Esc` 关闭；`ul` 无 `role="listbox"`，输入框无 `aria-expanded` / `aria-controls` / `aria-autocomplete`；删除按钮默认 `opacity: 0`（第 478 行），键盘用户既看不到也点不到。

建议：按 WAI-ARIA combobox 模式补齐——`role="combobox" aria-expanded aria-controls aria-activedescendant`，条目改 `role="option"` + `tabindex="-1"`，支持 ↑↓ 循环高亮、Enter 应用、Esc 关闭；删除按钮在 `:focus-within` 时也显示。

预期效果：键盘全流程可用（Tab 进输入框 → ↓ 选历史 → Enter 搜索 → Esc 收起），与真实 toolbar 的语义口径一致。

### FL-7 "立即出价"是伪按钮（P2）

现状：`<span class="proto-bid-btn">` 嵌在 `<a>` 里（第 1486 行），不可聚焦，点击冒泡后与点卡片同义（都弹"查看"toast）。

建议：改成 `<button type="button">`，点击 `stopPropagation` 并演示"跳转详情 / 打开出价"的分支；或在原型阶段明确标注"整卡可点，出价为示意"。

预期效果：消除"看起来能点、实际同义"的误导，交互模型与真实卡片一致。

---

## 三、交互逻辑一致性

### IX-1 搜索历史下拉定位错位（P0，功能性 Bug）

根因链：`.ext-history` 是 `position: absolute` + `top: calc(100% + 4px)`（第 465–470 行），但它的父级 `.ext-toolbar`（第 415 行）**没有设 `position`**；最近的定位祖先是 `.section { position: relative }`（第 201 行）。于是 `100%` 解析的是**整个 `#demo` 章节的高度**，下拉被放到章节底部、商品网格下方，而不是搜索框下方 4px。

这也解释了为什么真实实现里工具栏是 `position: relative` 锚点，而原型漏了这一句。

建议：`.ext-toolbar { position: relative; }`；更稳的做法是把搜索框包进 `.ext-search-wrap { position: relative }`，下拉左右边界对齐输入框宽度，`top: calc(100% + 4px)`。同时给 `.demo-frame` 保留 `overflow: hidden`（此时下拉已在其内部，不会被裁）。

预期效果：聚焦输入框即在下拉正下方展开，间距 4px、宽度与搜索框一致；`#demo` 章节高度不再影响下拉位置。

### IX-2 Toast 被当成"事件广播"（P1）

现状：全文 15 处 `showToast`，包括"已清除搜索""已切换深色模式""搜索 iPhone · 找到 62 件"等常规操作。真实产品的 toast 主要承载失败/降级/异常，正常操作靠界面自身状态表达。

建议：常规操作改为就地反馈（计数跳动、空态切换、按钮态变化），toast 只留三类：失败、降级、需要用户注意的结果（0 结果）。

预期效果：toast 从"每点必响"变成"出事才响"，重要提示的可信度回升；也符合 `patterns` 章节自己写的"反馈不超过 100ms"的就地原则。

### IX-3 令牌引用断裂（P1）

现状：`.ext-history-del:hover { background: var(--destructive-subtle) }`（第 480 行）引用的令牌**在 `:root` 与 `[data-theme="dark"]` 中均未定义**，hover 背景实际为透明。

建议：补 `--destructive-subtle`（浅色约 `#fee2e2`，暗色约 `#3b1212`），或改用已有的 `--destructive` + `color-mix`。

预期效果：删除按钮 hover 有明确危险色反馈；令牌表与使用处一一闭合，可加一条"未定义令牌"静态检查。

### IX-4 计数三处口径打架（P0，与 IA-4 同源）

现状：静态标签 66（826 行）、`#proto-result-count` = 过滤后条数（1502 行）、hero 计数每次渲染被改写成 62（1504 行）、移动端 mock 写死 `共 66 件`（1215 行）。

建议：全部收敛到 `PRODUCTS.length`，移动端 mock 同步；文案统一为 `共 N 件`。

预期效果：任一时刻页面只有一个数字口径，不会出现"66 / 62 / 共 66 件"三种说法。

### IX-5 结果区背景与最新实现相反（P0，版本漂移）

现状：`.product-grid { background: var(--muted) }`（第 485 行）。而 v1.6.26 的提交 `a8adfbf style: 结果面板去除灰色背景` 明确把 `.jds-results-panel` 的 `#f4f4f4` 改成白底，并加了 UI 断言锁死。

建议：`.product-grid { background: var(--background) }`，空状态同样白底；与 `docs/spec.md` 的 v1.6.26 条目对齐。

预期效果：原型不再"回退"已发布的设计决策；评审时不会被误认为又改回灰底。

### IX-6 主题"系统感知"不完整（P2）

现状：初始脚本读 `localStorage` + `prefers-color-scheme`（head），但页面运行期间无 `matchMedia('(prefers-color-scheme: dark)').addEventListener`；用户手动切换后也不写回系统态。文案宣称 system-aware，实际是"启动时嗅一次"。

建议：加 `matchMedia` 监听（仅在用户未手动覆盖时跟随），并把"是否手动覆盖"存进 localStorage（如 `jd-theme-source: 'user' | 'system'`）。

预期效果："系统感知"名副其实；评审可演示三种路径：跟随系统 / 手动覆盖 / 恢复跟随。

---

## 四、视觉与可用性

**做对的部分**：8 组设计令牌（语义色 / 状态色 / 字体 / 间距 4px 标尺 / 圆角 / 阴影 / 动效曲线 / 时长）成体系；`[data-theme="dark"]` 完整对应；`prefers-reduced-motion` 有全局降级；卡片有 `focus-visible` 描边；`product-grid` 用容器查询（`@container demo`）做自身宽度自适应，而不是只靠视口断点——这一点比很多原型扎实。

### VU-1 键盘焦点大面积缺失（P0）

现状：仅 `.product-card`（494 行）与 `.load-more`（531 行）有 `:focus-visible`。`.btn`（294–317 行）、`.theme-toggle`（278–289 行）、`.nav-links a`（263–268 行）、`.ext-clear`（442–449 行）、`.ext-history-clear`、`.ext-history-item`、`input` 均无可见焦点样式。

建议：抽一条全局规则 `:where(button, a, input, [tabindex]):focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }`，再按需覆盖。

预期效果：Tab 走完全站时每一步都有可见落点；`btn` 陈列区的 7 个按钮不再"按了不知道在哪"。

### VU-2 小字号过量（P1）

现状：`badge` 10px mono（第 536 行）、hero 指标标签 11px（381 行）、`demo-badge` 10px（409 行）、大量 11–12px 说明。中文在 10px 等宽字体下辨识度很差。

建议：正文与说明最低 12px，badge 提到 11px 并改用 `--font-sans`；mono 只用于数字与代码，不用于中文标签。

预期效果：信息可读，尤其投影演示时。

### VU-3 说明文字对比度不足（P1）

现状：`--subtle-foreground: #a1a1aa` 用于 placeholder 与 11px 标签，白底对比度约 **2.6:1**，低于 WCAG AA 的 4.5:1。`--muted-foreground`（#71717a）约 4.8:1，刚过线。

建议：小字说明统一用 `--muted-foreground`；`--subtle-foreground` 只留给装饰性分隔与禁用态；暗色主题同步校准。

预期效果：说明文字达 AA，投影/低亮度屏幕下不再"糊成一片"。

### VU-4 `aria-live` 挂在 60 卡容器上（P0）

现状：`<div id="proto-product-grid" aria-live="polite">`（第 889 行）。每次搜索都会整体替换 60 张卡，读屏会尝试播报海量内容。

建议：`aria-live` 移到计数元素（`#proto-result-count`，播报"共 62 件"），网格只保留 `aria-busy`；搜索完成后用一条短 live 消息播报结果数。

预期效果：读屏用户听到"共 62 件"而不是几十个商品名；符合"最小播报"原则。

### VU-5 锚点跳转被固定导航遮挡（P1）

现状：`.nav` 是 `position: fixed`（236 行，高约 60px），全文 `scroll-margin` 出现 0 次。点"Design System"后章节标题被压在导航下面。

建议：`.section, .hero { scroll-margin-top: 84px }`，或用 `scroll-padding-top` 挂在 `html` 上。

预期效果：跳转后标题完整可见，章节切换有明确落点。

### VU-6 外部字体依赖（P2）

现状：Instrument Serif / Hanken Grotesk / Noto Sans SC / JetBrains Mono 全部来自 `fonts.googleapis.com`。内网、离线或网络受限时只剩系统回退，"精致衬线大标题"这一核心视觉特征直接丢失。

建议：设计文档类原型改为系统字体栈（`ui-serif` / `ui-sans-serif`）或本地字体子集；若保留外链，至少加 `<link rel="preconnect">` 与 `font-display: swap`，并在文档注明"需联网"。

预期效果：离线打开仍保持版式稳定，评审不因网络环境失真。

### VU-7 手机样机是静态贴图（P2）

现状：`#mobile` 的手机框（1200–1226 行）完全静态，商品图用 emoji，与真实截图风格差异大；文案称"响应式断点 + 容器查询自动适配"，但样机内不能交互。

建议：要么标注"静态示意"，要么复用 Demo 的同一套渲染函数把真实卡片塞进手机框（宽度 320px，触发容器查询降列），做成真正可交互的窄屏预览。

预期效果：移动端章节从"看图"变成"可验证"，也顺便验证 `@container` 规则。

---

## 五、代码组织

### CO-1 单文件 1696 行，四类内容混居（P1）

现状：`<style>` 约 1–770 行、HTML 772–1248 行、JS 1250–1694 行，令牌、组件样式、页面结构、种子数据、渲染逻辑、事件绑定全部堆在一个文件。项目规范是"单文件 ≤200 行"，原型未纳入门禁，也没有豁免说明。

建议：拆为 `prototype/index.html`（结构）+ `prototype/prototype.css`（令牌与组件）+ `prototype/prototype.js`（数据/渲染/交互）+ `prototype/data.js`（种子数据）。若必须单文件交付，至少在文件内用清晰的 `/* ===== SECTION ===== */` 分区并加目录注释。

预期效果：改一处样式不再需要全文搜索； diff 可读；也为"原型是否纳入 lint"提供讨论基础。

### CO-2 93 处内联 `style=`（P1）

现状：`style="margin-top: var(--space-4);"` 在多个 `<h2 class="h2 display">` 上重复（846 / 899 / 978 / 1128 / 1182 行等），组件预览区大量硬编码尺寸。

建议：把重复模式抽成工具类（`.mt-4` / `.mt-6` / `.stack-4`），或直接写进 `.section-head` 的默认样式；预览区的固定尺寸改由 `comp-preview` 的局部样式承担。

预期效果：主题切换与间距标尺调整一处生效；内联样式降到个位数，视觉一致性可被静态检查。

### CO-3 与实现双份维护，已发生反向漂移（P1）

实例：`.ext-toolbar` / `.product-card` / `.product-price-row` 复制自 `src/ui`；`PAGE_SIZE = 60`、`STATUS_LABELS`、空状态文案、加载提示文案各自维护一份。当前已漂移 4 处：结果区灰底（IX-5）、空状态文案与出口（FL-2）、加载提示（FL-3）、体积数字（IA-4）。

建议：原型顶部加"本文件是 v1.6.26 的静态映射，字段与文案以 `src/` 为准"的声明；把可复制的常量（PAGE_SIZE、状态标签、文案键）集中到一个 `SPEC` 对象并注释来源行号，减少手抄漂移。

预期效果：下次版本迭代时，只需改 `SPEC` 一处就能保持原型与实现同步。

### CO-4 安全姿态双口径（P2）

现状：`buildCard` 用 `innerHTML` 直接拼 `p.name` / `p.icon`（1476–1487 行，数据为静态种子，"当前"安全）；而历史记录处特意用 `textContent` 并写注释"必须防注入"（1408–1412、1588 行）。同一文件两种态度。

建议：卡片也改为 `textContent` 赋值（或模板 + 转义函数），与历史记录一致；并在注释里统一说明"原型数据虽可信，但渲染函数按不可信输入实现"。

预期效果：渲染函数可直接被复用到真实场景，不会把不安全写法带进实现。

### CO-5 原型无自动化校验（P2）

现状：真实实现有 `scripts/smoke/suites/*`（含 v1.6.25 的 hint 套件），原型只有肉眼检查。上面这些 P0（下拉定位、计数口径、灰底）本可由一个轻量断言拦住。

建议：加一个 `scripts/smoke/suites/prototype.js`（或独立 `scripts/check-prototype.mjs`），断言：必需 ID 存在、`--destructive-subtle` 已定义、`PAGE_SIZE` 与实现一致、无 `66` 硬编码、`.ext-toolbar` 有 `position: relative`。

预期效果：原型漂移在 CI 阶段暴露，而不是评审会上被发现。

### CO-6 定时器与生命周期（P2）

现状：`setInterval` 每秒遍历倒计时（1674–1683 行），页面隐藏时不暂停；`debounceTimer` 无卸载；`IntersectionObserver` 未 `disconnect`（页面级可接受）。

建议：`document.visibilitychange` 时暂停/恢复倒计时；`beforeunload` 清理定时器（原型可省，但作为示例代码应正确）。

预期效果：后台标签页不空转；示例代码可被直接借鉴。

### CO-7 版本号两处硬编码（P2）

现状：`nav-version`（789 行）与 footer `Design System v1.6.26`（1239 行）各写一次，靠人工同步。

建议：用一个 `<meta name="proto-version" content="1.6.26">` 或 `const PROTO_VERSION`，渲染时注入两处。

预期效果：改版本只改一处，与"版本单一事实来源"约定一致。

---

## 六、优先级与执行顺序

排序原则：先修"会被一眼看穿 / 挡住主流程"的，再补"产品叙事"，最后做"结构治理"。

### P0（建议本周内，合计约 1 天）

| 编号 | 问题 | 动作 | 预期效果 | 验收 |
|---|---|---|---|---|
| IX-1 | 历史下拉错位到章节底部 | `.ext-toolbar` 加 `position: relative`（或包 `.ext-search-wrap`） | 下拉贴搜索框下方 4px | 聚焦输入框截图比对 |
| FL-2 | 空状态无出口、文案指向不存在筛选 | 补"清除搜索"按钮 + 对齐 `i18n.js` 文案 | 0 结果可一键恢复 | 输入 `zzz` 后点按钮回到全量 |
| IX-5 | 结果区仍是灰底，与 v1.6.26 相反 | `background: var(--background)` | 与已发布设计一致 | 与 v1.6.26 截图对照 |
| IA-4 / IX-4 | 66 / 62 / 26.82 KB / ≤120ms 口径打架 | 收敛到 `PRODUCTS.length`，删除或标注示意值 | 无自相矛盾数字 | 全文搜 `66`、`26.82` 为零 |
| VU-4 | `aria-live` 挂在 60 卡容器 | live 移到计数，网格只留 `aria-busy` | 读屏只播报结果数 | 读屏或 DOM 检查 |
| VU-1 | 按钮/输入/导航无焦点样式 | 全局 `:focus-visible` 规则 | Tab 全程可见 | Tab 走一遍全站 |

### P1（建议 1–2 个迭代，合计约 3–5 天）

| 编号 | 问题 | 动作 | 预期效果 |
|---|---|---|---|
| FL-3 | 无续搜/聚合状态机 | 五态状态条（不占行、三点呼吸、停止即隐藏） | 可演示"结果持续长出来" |
| FL-1 | 召回只看名称 | 补 category/shop/brand 字段，多字段命中 | 验证核心搜索能力 |
| FL-4 | 无失败降级流程 | `?state=error` 开关 + destructive alert + 降级标记 | 可验证"失败不阻塞" |
| FL-5 | 分页只有 2 页、演示区过高 | `DEMO_PAGE_SIZE=12` 或网格内滚动 | 分页可测、页面高度可控 |
| FL-6 | 历史仅鼠标可用 | combobox 语义 + ↑↓/Enter/Esc + 删除按钮可见 | 键盘全流程可用 |
| IA-5 | ≤900px 导航消失 | 横向 pill 导航或汉堡抽屉 | 窄屏可跳转 |
| IX-2 | toast 滥用（15 处） | 常规操作改就地反馈 | 提示可信度回升 |
| VU-5 | 锚点被 fixed nav 遮挡 | `scroll-margin-top: 84px` | 跳转落点正确 |
| VU-2 / VU-3 | 10–11px 小字、2.6:1 对比度 | 最小 12px、说明文字换 `--muted-foreground` | 达 AA、投影可读 |

### P2（结构治理，随下次原型改版一并做）

| 编号 | 问题 | 动作 | 预期效果 |
|---|---|---|---|
| CO-1 | 1696 行单文件 | 拆 html/css/js/data 四文件 | 可维护、diff 可读 |
| CO-2 | 93 处内联样式 | 抽工具类 | 令牌一处生效 |
| CO-3 | 与实现双份维护 | 顶部声明基线 + `SPEC` 常量集中 | 减少手抄漂移 |
| CO-5 | 无自动化校验 | `check-prototype.mjs` 六条断言 | 漂移在 CI 暴露 |
| CO-4 / CO-6 / CO-7 | innerHTML 口径、定时器、版本硬编码 | 分别统一 | 示例代码可复用 |
| IA-1 / IA-2 / IA-3 | 缺能力叙事、术语三套皮、版本无入口 | 能力矩阵 + 统一命名 + 版本链接 | 30 秒读懂产品 |
| VU-6 / VU-7 | 外链字体、静态手机样机 | 系统字体栈 / 可交互窄屏预览 | 离线稳定、移动端可验证 |

---

## 七、修复条目（已写入 `docs/tasks.md` 并完成）

按项目"任务唯一来源"约定，条目状态只在 `docs/tasks.md` 维护；以下为已完成条目，与归档小节一一对应：

```
### 原型迭代（来源：docs/prototype-review.md）
- [x] T-PROTO-01 修复搜索历史下拉定位（锚点改为 `.ext-search-wrap`），并补 P0 断言
- [x] T-PROTO-02 空状态补「清除搜索」出口，文案对齐 i18n.js 的 emptyTitle / emptyAction
- [x] T-PROTO-03 原型对齐 v1.6.26 白底结果区，去除 `.product-grid` 灰底
- [x] T-PROTO-04 收敛计数与体积/延迟指标：删除 66 / 26.82 KB / ≤120ms，改用可核验数字
- [x] T-PROTO-05 引入聚合/续搜状态条（首屏/聚合中/完成/停止/失败），默认不占行
- [x] T-PROTO-06 搜索召回扩展为六字段并标注命中字段（衔接 T-FEAT-03 的原型侧）
- [x] T-PROTO-07 历史记录补 combobox 键盘交互与删除按钮可见性
- [x] T-PROTO-08 补全局 `:focus-visible`、`aria-live` 迁移到计数、滚动锚点内边距
- [x] T-PROTO-09 拆分 prototype 为 html/css/js，去内联样式，补 `npm run proto:check`
```

---

## 附录：证据索引

> 行号均指**重构前**的 `prototype/index.html`，仅作历史证据；重构后请按选择器/类名在 `styles/`、`js/` 中检索。

| 位置 | 内容 |
|---|---|
| 201 行 | `.section { position: relative }`（下拉错位根因） |
| 415–420 行 | `.ext-toolbar` 无 `position` |
| 465–470 行 | `.ext-history` 绝对定位 + `top: calc(100% + 4px)` |
| 480 行 | 引用未定义令牌 `--destructive-subtle` |
| 485 行 | `.product-grid { background: var(--muted) }` |
| 826 / 830 / 1191 / 1215 行 | 66 / ≤120ms / 26.82 KB / 共 66 件 |
| 889 行 | 网格 `aria-live="polite"` |
| 1277–1340 行 | 62 条种子数据 |
| 1351 行 | `PAGE_SIZE = 60` |
| 1476–1487 行 | `buildCard` 用 `innerHTML` 拼商品名 |
| 1496 行 | 过滤仅 `p.name` |
| 1507–1514 行 | 空状态无动作按钮 |
| 1550–1556 行 | 120ms 防抖 |
| 1638–1653 行 | 历史聚焦/Enter 流程 |
| 1674–1683 行 | 1s 倒计时定时器 |
| 1690–1693 行 | 1.1s 骨架 → 全量渲染 |
| `src/content/search.js:153` | 真实多字段匹配口径 |
| `src/utils/i18n.js:16 / 22` | 真实空状态动作与续搜提示文案 |
| `releases/jd-auction-search.user.js` | 222.02 KB（对比 26.82 KB） |
