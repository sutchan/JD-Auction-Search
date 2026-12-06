<p align="center">
  <img src="./docs/banner.png" alt="京东夺宝岛搜索增强" width="100%">
</p>

# 京东夺宝岛搜索增强（JD Auction Search）

<p align="center">
  <a href="./CHANGELOG.md"><img src="https://img.shields.io/badge/version-1.6.28-blue.svg" alt="version"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="license"></a>
  <a href="https://github.com/sutchan/JD-Auction-Search/actions/workflows/ci.yml"><img src="https://github.com/sutchan/JD-Auction-Search/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/userscript-Tampermonkey%20%7C%20Violentmonkey-orange.svg" alt="userscript">
  <img src="https://img.shields.io/badge/extension-Manifest%20V3-FF9800.svg" alt="manifest">
</p>

<p align="center">
  京东夺宝岛（拍拍）列表页商品搜索 · 关键词实时过滤 · 跨页聚合 · 自动兜底 · 油猴脚本 / 浏览器扩展双产物
</p>

<p align="center">
  <a href="./README_EN.md">English</a> · <a href="./index.html">项目主页</a> · <a href="./CHANGELOG.md">更新日志</a> · <a href="./docs/spec.md">项目规范</a> · <a href="./docs/tasks.md">任务</a> · <a href="./docs/check_list.md">验收清单</a> · <a href="./.github/CONTRIBUTING.md">贡献指南</a> · <a href="./.github/SECURITY.md">安全</a>
</p>

---

**京东夺宝岛怎么搜索商品？** 京东夺宝岛（[1paipai.jd.com](https://1paipai.jd.com)）原生列表页不支持关键词搜索，只能手动翻页找商品。本项目为夺宝岛列表页注入一个搜索栏，输入关键词即可**跨页聚合、实时过滤**所有夺宝商品——手机、华为、数码、显卡……一搜即得，无需逐页翻找。

同一份源码产出两种形态：**油猴单文件脚本**（推荐，装完即用、自动更新）与 **MV3 浏览器扩展**（离线可用、可上商店）。

---

## 📑 目录

- [效果预览](#效果预览)
- [三步上手](#三步上手30-秒)
- [核心功能](#核心功能)
- [使用说明](#使用说明)
- [安装](#安装)
- [工作原理](#工作原理)
- [常见问题](#常见问题)
- [贡献](#贡献)
- [许可证](#许可证)

---

## 效果预览

| 搜索过滤 | 搜索历史 | 空状态 |
|----------|----------|--------|
| ![搜索](./docs/screenshots/search.png) | ![历史](./docs/screenshots/history.png) | ![空状态](./docs/screenshots/empty.png) |

<details>
<summary>📐 界面结构示意（文本版）</summary>

**搜索过滤**

```
搜索栏: [ 手机___________ ] ✕  搜索   共 128 件
网格:   [卡片][卡片][卡片][卡片][卡片]   ← 每行 5 个，红色价格 + 灰色出价 badge
        [卡片][卡片][卡片][卡片][卡片]
        加载更多（已显示 60 / 128）
```

**搜索历史**

```
搜索栏: [ __________ ] ✕  搜索
下拉:   搜索历史                  清空
        • 手机
        • 华为
        • 显卡                ×
        • 数码                ×
```

**空状态**

```
        🔍
    没有找到相关商品
  换个关键词试试，或清除当前搜索查看全部
        [ 清除搜索 ]
```

</details>

---

## 三步上手（30 秒）

1. **装**：浏览器装好 Tampermonkey（或 Violentmonkey），打开 [`releases/jd-auction-search.user.js`](./releases/jd-auction-search.user.js) 由脚本管理器接管安装（详见[安装](#安装)）。
2. **开**：打开任意京东夺宝岛列表页，页面顶部自动出现**搜索栏**。
3. **搜**：在搜索框输入关键词（如 `手机`、`华为`），结果**实时**刷新并覆盖展示；点 **×** 清空恢复原生列表。

就是这么简单，无需刷新页面、无需登录。

---

## 核心功能

本项目补齐京东夺宝岛（拍拍）列表页「搜索」这一原生缺失的能力，让海量夺宝商品一键可查：

- **🎯 关键词实时搜索**：按商品名称、ID、分类名、店铺名、副标题即时过滤，输入即出结果。
- **📚 跨页聚合**：自动翻页汇总多页夺宝商品，搜索结果覆盖**全部分页**，彻底告别手动逐页翻找。
- **🔍 深度后台搜索**：边显示当前结果、边后台持续搜更多页——每翻完一页即时增量刷新面板，命中数实时增长；单片 20 页，一轮未达末页后按间隔在后台续翻后续页面，直到末页（跨轮硬刹车 200 页）。
- **🧭 排序维度深搜**：自动识别列表排序参数，翻完**默认排序**后逐一重放其它排序值（最多 3 个），聚合不同排序下才暴露的不同商品。
- **🛡 接口兜底**：夺宝接口不可用时自动降级为页面 DOM 数据提取，搜索体验不中断。
- **🚦 请求预算**：串行请求固定间隔 220ms，每轮聚合最多 300 次请求（后台续搜每轮重置预算），并受单片 20 页 / 全局 120 页 / 跨轮 200 页硬刹车约束，触顶即停并如实提示。
- **🕘 搜索历史**：本地持久化最近 10 条关键词，刷新不丢失；支持单条删除与一键清空。
- **➕ 加载进度提示**：结果面板顶部吸顶状态条，仅在真实加载中显示「正在继续加载 · 已聚合 N 条」；停止或完成后自动隐藏。
- **🌐 多语言**：简体中文 / 英文界面，跟随浏览器语言自动切换。
- **🕒 拍卖倒计时**：卡片顶部展示拍卖时间，客户端单例计时器每秒递减刷新，结束/开拍倒计时分别以红/黄高亮，归零显示「已结束/已开拍」。
- **🔒 样式隔离**：搜索栏使用 Shadow DOM，结果面板用设计令牌，不被京东页面 CSS 干扰。

---

## 使用说明

打开京东夺宝岛列表页后，搜索栏会自动接管搜索体验，无需任何配置：

| 步骤 | 操作 | 效果 |
|------|------|------|
| ① 出现搜索栏 | 进入夺宝岛列表页，等待约 1~2 秒 | 页面顶部自动注入搜索栏 |
| ② 输入关键词 | 在搜索框键入商品名 / ID / 分类 / 店铺 | 结果**实时**过滤，已跨页汇总全部匹配商品 |
| ③ 查看结果 | 结果面板覆盖原生列表展示 | 后台持续搜更多页（命中实时增长）、点击卡片**新标签页**打开详情 |
| ④ 搜索历史 | 聚焦空搜索框 | 显示**历史记录下拉**（单条删除 / 一键清空），刷新后保留 |
| ⑤ 清空搜索 | 点搜索框右侧 **×** | 原生夺宝列表自动恢复，无需刷新 |
| ⑥ 无结果时 | 未匹配到商品 | 面板显示「未找到匹配商品」空状态提示 |

> 搜索时由结果面板覆盖层遮挡原生列表（原生列表始终存活），清空后立即恢复；整个过程**无需刷新页面、无需登录**。
> 关键词支持商品名、ID、分类、店铺等多字段匹配，越具体命中越精准。

---

## 安装

### 方式一：油猴脚本（推荐）

1. 浏览器安装脚本管理器：[Tampermonkey](https://www.tampermonkey.net/)（Chrome / Edge / Firefox / Safari）或 Violentmonkey。
2. 打开仓库里的 [`releases/jd-auction-search.user.js`](./releases/jd-auction-search.user.js)（或 Release 里下载同名文件），管理器会弹出安装页，点「安装」。
3. 打开 `https://1paipai.jd.com/` 任意列表页即可使用。

脚本头部已写好 `@updateURL` / `@downloadURL`，指向本仓库 `main` 分支的同一文件——脚本管理器可自动检查更新；也可随时手动覆盖安装。

> 脚本以 `@grant none` 直接运行在页面上下文，因此能看见页面自身的真实接口请求（这是跨页聚合能生效的前提），无需任何额外权限声明。

### 方式二：浏览器扩展

- **Chrome / Edge（111+）**：打开 `chrome://extensions/` → 开启「开发者模式」→「加载已解压的扩展程序」→ 选择本项目文件夹（或解压 `releases/jd-auction-search-v1.6.28.zip`）。
- **Firefox**：建议直接用上面的油猴脚本；扩展形态依赖 `world: "MAIN"` 声明，仅在支持该字段的浏览器上完整生效。

> 扩展不再申请 `permissions` / `host_permissions`：接口捕获由页面主世界的桥接脚本旁路观测后回传，不注入远程代码、不读写站点 Cookie。

---

## 工作原理

```mermaid
graph LR
  A[京东夺宝岛列表页] --> B[注入搜索栏]
  B --> C[旁路观测列表接口]
  C --> D[捕获请求模板 + 分页重放]
  D --> E[跨页聚合全量商品]
  E --> F[关键词实时过滤]
  F --> G[结果面板渲染卡片]
  C -. 接口失败 .-> H[DOM 提取兜底]
  H --> F
```

- **零后端**：纯前端，无服务器，数据全部来自当前页面。
- **两种运行形态，一套拦截逻辑**：
  - 油猴脚本：`@grant none` 运行在页面主世界，直接包裹页面自身的 `fetch` / `XMLHttpRequest`，捕获真实列表请求作模板；
  - MV3 扩展：content script 处于隔离世界，改不到页面的 `fetch`，因此由 `src/platform/bridge.js` 在主世界旁路观测（只读响应、不改写），再用 `postMessage` 把「请求 URL + 模板 + 响应体」回传，content 侧二次校验 URL 与响应结构后才采用。
- **限流与预算**：所有重放请求串行、固定 220ms 间隔；单片 20 页、全局 120 页、每轮最多 300 次请求（后台续搜每轮重置），跨轮硬刹车 200 页，达到任一上限即停止并提示，避免打爆接口或被风控。
- **优雅降级**：接口失效时自动回退到页面 DOM 提取，搜索体验不中断。
- **样式隔离**：搜索栏使用 closed Shadow DOM，结果面板用浅 DOM + 设计令牌，避免被京东页面 CSS 干扰。

---

## 常见问题

| 情况 | 处理 |
|------|------|
| 页面加载后没出现搜索栏 | 确认脚本已启用（管理器图标有数字角标）、地址是 `1paipai.jd.com`；刷新页面再等 1~2 秒 |
| 搜索无结果 / 接口失败 | 会自动降级为页面数据提取模式，只覆盖当前页已加载的商品 |
| 只聚合到一部分商品 | 触到了预算或页数上限（每轮 300 次 / 120 页 / 跨轮 200 页），属预期保护；换个更精确的关键词可提高命中率 |
| 想更新到新版本 | 油猴：管理器里「检查更新」或重新打开 `releases/*.user.js` 覆盖；扩展：重新加载目录 |
| 和同类插件冲突 | 两个都会包裹 `fetch`，建议只留一个；本项目的脚本可先禁用再排查 |

---

## 贡献

欢迎提交 Issue 与 PR。开发约定：

- 代码风格遵循 ESLint（`.eslintrc.json`），提交前运行 `npm run lint`（0 error 0 warning）。
- 测试：`npm test`（`node scripts/smoke.js`，jsdom 全链路冒烟，212 项断言，覆盖平台层/拦截/桥接/请求预算/i18n/价格/安全/DOM/深搜/倒计时/持久化）。
- 交付物校验：`npm run build:all && npm run check:userscript`（把构建出的 `.user.js` 当真脚本在 jsdom 里执行，断言元数据、命名空间、拦截挂钩与 UI 挂载）。
- 一键全链路：`npm run verify`（lint → test → build → check）。CI 走同一套命令。
- 目录结构：`src/platform/` 是唯一的环境差异层（`adapter.js` 适配存储/样式注入/桥接监听，`bridge.js` 仅扩展使用），其余模块只依赖 `window.__JDS__`；新增模块必须登记到 `manifest.json` 的 `content_scripts`，`build.js` 会校验遗漏。

---

## 许可证

[MIT License](./LICENSE)

---

### 关键词

京东夺宝岛搜索 · 拍拍搜索插件 · 夺宝岛商品筛选 · 京东拍卖关键词搜索 · 油猴脚本 · Tampermonkey 脚本 · 浏览器扩展 · Chrome 扩展 · Edge 插件 · Firefox 插件 · 跨页聚合搜索 · 实时过滤
