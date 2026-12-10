<p align="center">
  <img src="./docs/banner.png" alt="京东夺宝岛搜索增强（JD-Auction-Search）：1paipai.jd.com 商品搜索、跨页聚合、油猴脚本与 Chrome 扩展" width="100%">
</p>

# 京东夺宝岛搜索增强（JD-Auction-Search）

<p align="center">
  <a href="./CHANGELOG.md"><img src="https://img.shields.io/badge/version-1.6.28-blue.svg" alt="version"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-green.svg" alt="license"></a>
  <a href="https://github.com/sutchan/JD-Auction-Search/actions/workflows/ci.yml"><img src="https://github.com/sutchan/JD-Auction-Search/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/userscript-Tampermonkey%20%7C%20Violentmonkey-orange.svg" alt="userscript">
  <img src="https://img.shields.io/badge/extension-Manifest%20V3-FF9800.svg" alt="manifest">
</p>

<p align="center">
  <a href="https://sutchan.github.io/JD-Auction-Search/">项目主页</a> ·
  <a href="./README_EN.md">English</a> ·
  <a href="https://github.com/sutchan/JD-Auction-Search/wiki">Wiki</a> ·
  <a href="./CHANGELOG.md">更新日志</a> ·
  <a href="./docs/spec.md">项目规范</a> ·
  <a href="./docs/tasks.md">任务</a> ·
  <a href="./docs/check_list.md">验收清单</a> ·
  <a href="./.github/CONTRIBUTING.md">贡献指南</a> ·
  <a href="./.github/SECURITY.md">安全</a>
</p>

> **一句话定义**：京东夺宝岛搜索增强（JD-Auction-Search）是一个开源的前端搜索增强工具，为京东夺宝岛 / 拍拍（`1paipai.jd.com`）列表页补齐关键词搜索、跨页聚合、后台续搜与拍卖倒计时。
>
> **两种产物**：Tampermonkey / Violentmonkey 油猴单文件脚本，以及 Chrome / Edge Manifest V3 浏览器扩展；同一份 `src` 构建，零后端、免登录。
>
> **许可证**：MIT。非京东官方产品。

---

## 项目速览

| 项目 | 说明 |
|------|------|
| 项目类型 | 浏览器扩展 + 油猴脚本（同一份 `src` 产出两种形态） |
| 运行平台 | Chrome / Edge 111+；Tampermonkey / Violentmonkey |
| 目标站点 | [1paipai.jd.com](https://1paipai.jd.com) 京东夺宝岛（拍拍）列表页 |
| 当前版本 | v1.6.28 |
| 构建产物 | [`releases/jd-auction-search.user.js`](./releases/jd-auction-search.user.js) 与 [`jd-auction-search-v1.6.28.zip`](https://github.com/sutchan/JD-Auction-Search/releases/latest/download/jd-auction-search-v1.6.28.zip) |
| 技术栈 | 原生 JavaScript、Manifest V3、Shadow DOM、零第三方运行时依赖 |
| 许可证 | MIT（非京东官方产品） |
| 数据与隐私 | 零后端、免登录、不读写 Cookie、不上传搜索词 |
| 质量门禁 | `version:check` → `lint` → `proto:check` → `test` → `build:all` → `check:userscript` |

---

## 项目简介

京东夺宝岛（拍拍）列表页原生不支持关键词搜索，只能手动逐页翻找商品。**JD-Auction-Search** 在列表页顶部注入一个搜索栏：输入商品名、编号、分类、店铺或副标题，即可对当前列表实时过滤；后台通过接口模板重放跨页聚合，让搜索结果覆盖更多分页，并把新增命中边搜边显示在结果面板中。

项目面向想快速定位夺宝商品的普通用户、需要批量浏览拍卖商品的买家，以及希望研究「浏览器端接口观测 + 跨页聚合 + DOM 兜底」实现的前端开发者。它不提供代拍、自动出价、账号登录或数据上传。

当前版本以仓库根目录 [`VERSION`](./VERSION) 为唯一版本源；安装包见 [Releases](https://github.com/sutchan/JD-Auction-Search/releases)。

---

## 效果预览

| 搜索过滤 | 搜索历史 | 空状态 |
|----------|----------|--------|
| ![搜索](./docs/screenshots/search.png) | ![历史](./docs/screenshots/history.png) | ![空状态](./docs/screenshots/empty.png) |

<details>
<summary>📐 界面结构示意（文本版）</summary>

**搜索过滤**

```text
搜索栏: [ 手机___________ ] ✕  搜索   共 128 件
网格:   [卡片][卡片][卡片][卡片][卡片]   ← 每行 5 个，红色价格 + 灰色出价 badge
        [卡片][卡片][卡片][卡片][卡片]
        加载更多（已显示 60 / 128）
```

**搜索历史**

```text
搜索栏: [ __________ ] ✕  搜索
下拉:   搜索历史                  清空
        • 手机
        • 华为
        • 显卡                ×
        • 数码                ×
```

**空状态**

```text
        🔍
    没有找到相关商品
  换个关键词试试，或清除当前搜索查看全部
        [ 清除搜索 ]
```

</details>

---

## 使用说明

打开京东夺宝岛列表页后，搜索栏会自动接管搜索体验，无需任何配置：

| 步骤 | 操作 | 效果 |
|------|------|------|
| ① 出现搜索栏 | 进入夺宝岛列表页，等待 1–2 秒 | 页面顶部自动注入搜索栏与商品计数 |
| ② 输入关键词 | 键入商品名 / 编号 / 分类 / 店铺 / 品牌 | 七字段实时匹配，结果跨页汇总 |
| ③ 查看结果 | 结果面板覆盖原生列表 | 卡片可新标签页打开详情，后台继续补充命中 |
| ④ 搜索历史 | 聚焦空搜索框 | 展示最近 10 条历史，可单条删除或清空 |
| ⑤ 清空搜索 | 点击搜索框右侧 `×` | 原生列表立即恢复，无需刷新 |
| ⑥ 无结果 | 关键词未命中 | 显示空状态与「清除搜索」按钮 |

无需刷新页面，无需登录，也无需配置服务器。

---

## 核心功能

| 能力 | 说明 |
|------|------|
| **关键词实时搜索** | 按商品名称、ID、分类名、店铺名、副标题即时过滤；输入即出结果，带 120ms 防抖。 |
| **跨页聚合** | 捕获列表接口请求模板并重放分页，汇总当前页之外的商品，避免逐页手动翻找。 |
| **深度后台续搜** | 先展示当前结果，再在后台按分片继续翻页；每页命中即时增量刷新结果面板，直到末页或触顶。 |
| **排序维度深搜** | 识别列表排序参数，翻完默认排序后尝试其它排序值（最多 3 个），聚合只在特定排序下出现的商品。 |
| **接口失效兜底** | 夺宝接口不可用时自动降级为页面 DOM 提取，搜索体验不中断。 |
| **请求预算与保护** | 串行请求、固定 220ms 间隔；单片 20 页、全局 120 页、跨轮 200 页、每轮最多 300 次请求，触顶即停并提示。 |
| **搜索历史** | 本地持久化最近 10 条关键词，刷新不丢失；支持单条删除与一键清空。 |
| **加载进度提示** | 仅在真实加载中显示「正在继续加载 · 已聚合 N 条」，停止或完成后自动隐藏。 |
| **拍卖倒计时** | 卡片展示拍卖时间，客户端单例计时器每秒递减，结束 / 开拍以红黄高亮。 |
| **样式隔离与多语言** | 搜索栏使用 Shadow DOM，结果面板使用设计令牌；简体中文 / 英文跟随浏览器语言切换。 |

---

## 安装

### 方式一：油猴脚本（推荐）

1. 安装脚本管理器：[Tampermonkey](https://www.tampermonkey.net/)（Chrome / Edge / Firefox / Safari）或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 打开 [`releases/jd-auction-search.user.js`](./releases/jd-auction-search.user.js)，或在 [Releases](https://github.com/sutchan/JD-Auction-Search/releases) 下载同名文件；脚本管理器会弹出安装页，点「安装」。
3. 打开 `https://1paipai.jd.com/` 任意列表页即可使用。

脚本头部已声明 `@updateURL` / `@downloadURL`，指向本仓库 `main` 分支的同一文件，脚本管理器可自动检查更新。

### 方式二：浏览器扩展

- **Chrome / Edge（111+）**：打开 `chrome://extensions/` → 开启「开发者模式」→「加载已解压的扩展程序」→ 选择本项目文件夹，或解压 [`jd-auction-search-v1.6.28.zip`](https://github.com/sutchan/JD-Auction-Search/releases/latest/download/jd-auction-search-v1.6.28.zip)。
- **Firefox**：优先使用上面的油猴脚本；扩展形态依赖 `world: "MAIN"`，仅在支持该字段的浏览器上完整生效。

> 扩展不申请 `permissions` / `host_permissions`：接口捕获由页面主世界的桥接脚本旁路观测后回传，不注入远程代码，不读写站点 Cookie。

---

## 示例

### 示例 1：搜索「酷态科」

1. 打开 `https://1paipai.jd.com/` 的夺宝列表页。
2. 在顶部搜索栏输入 `酷态科`。
3. 结果面板显示匹配商品；如果仍在聚合，顶部会显示「正在继续加载 · 已聚合 N 条」。
4. 点击卡片在新标签页打开商品详情；点 **×** 恢复原生列表。

### 示例 2：按分类收窄

在搜索框输入 `手机` 或 `显卡`，结果会先按名称 / 分类 / 店铺等字段实时过滤，再随后台续搜逐步增加。关键词越具体，命中越精准。

### 示例 3：查看搜索历史

聚焦空搜索框即可看到最近 10 条关键词；支持单条删除与一键清空，刷新页面后仍保留。

---

## 兼容性与权限

| 运行形态 | 支持范围 | 说明 |
|---|---|---|
| 油猴脚本 | Chrome / Edge / Firefox / Safari（取决于脚本管理器） | 推荐方式，安装即用，支持自动更新。 |
| MV3 扩展 | Chrome / Edge 111+ | 可离线加载；Firefox 扩展形态未官方验证。 |
| 数据与隐私 | 仅当前页面 | 纯前端、零后端；不登录、不读写 Cookie、不上传个人信息。 |
| 原生列表 | 始终保留 | 搜索时结果面板覆盖展示，清空后立即恢复。 |

---

## 搜索范围与限制

| 限制项 | 取值 | 说明 |
|--------|------|------|
| 首屏渲染 | 每页 60 条 | 结果面板分页展示，避免一次渲染全部卡片 |
| 单片翻页 | 20 页 | 单次续搜循环的最大页数 |
| 全局翻页 | 120 页 | 单轮聚合的总页数上限 |
| 跨轮硬上限 | 200 页 | 后台多轮续搜的最终刹车 |
| 请求预算 | 300 次 / 轮 | 串行请求，触顶停止并提示 |
| 请求间隔 | 220 ms | 固定节流，降低接口限流风险 |
| 排序维度 | 最多 3 个 | 默认排序之外额外重放的排序轴 |
| 搜索历史 | 最近 10 条 | 本地持久化，可单条删除或清空 |

> 达到任一上限属于预期保护，不是故障；换用更精确的关键词通常能提高命中率。

---

## 工作原理

```mermaid
graph LR
  A[京东夺宝岛列表页] --> B[注入搜索栏]
  B --> C[旁路观测列表接口]
  C --> D[捕获请求模板 + 分页重放]
  D --> E[跨页聚合 + 排序维度深搜]
  E --> F[关键词实时过滤]
  F --> G[结果面板渲染卡片]
  C -. 接口失败 .-> H[DOM 提取兜底]
  H --> F
```

- **零后端**：纯前端，无服务器，数据全部来自当前页面。
- **一套拦截逻辑，两种运行形态**：油猴脚本以 `@grant none` 运行在页面主世界，直接包裹页面自身的 `fetch` / `XMLHttpRequest`；MV3 扩展由 `src/platform/bridge.js` 在主世界旁路观测（只读响应、不改写），再通过 `postMessage` 回传并由 content 侧二次校验。
- **限流与预算**：所有重放请求串行、固定 220ms 间隔；达到单片 / 全局 / 跨轮 / 每轮请求上限即停止并提示，避免打爆接口或被风控。
- **优雅降级**：接口失效时回退到页面 DOM 提取；搜索栏使用 Shadow DOM，结果面板使用设计令牌，避免被京东页面 CSS 干扰。

---

## 常见问题

### 京东夺宝岛原生支持关键词搜索吗？

不支持。原生列表页只能手动翻页；本项目在列表页注入搜索栏，并通过接口重放聚合跨页商品。

### 安装后没有出现搜索栏怎么办？

确认脚本或扩展已启用，当前地址是 `1paipai.jd.com` 的列表页；刷新页面后等待 1–2 秒。若同时安装了其它会包裹 `fetch` 的插件，建议只保留一个再排查。

### 为什么只聚合到一部分商品？

可能触发了保护上限（单片 20 页 / 全局 120 页 / 跨轮 200 页 / 每轮 300 次请求），也可能接口只返回了部分分页。换更精确的关键词通常能提高命中率；已聚合结果仍可正常查看。

### 会上传数据或读取账号 Cookie 吗？

不会。项目不使用后端，不登录，不读写站点 Cookie，也不上传个人信息；搜索历史仅保存在浏览器本地。

### 支持 Firefox 或 Safari 吗？

油猴脚本支持安装了对应脚本管理器的 Firefox / Safari；MV3 扩展当前主要支持 Chrome / Edge 111+，Firefox 扩展形态未官方验证。Firefox 用户优先选择油猴脚本。

### 可以自动出价或代拍吗？

不可以。本项目只做列表搜索与浏览增强，不提供自动出价、代拍、账号登录或交易能力。

### 如何更新？

油猴脚本在脚本管理器中点「检查更新」，或重新打开 `releases/jd-auction-search.user.js` 覆盖安装；扩展重新加载项目目录或解压新版本 zip。

### 为什么只显示 60 条？

60 条是结果面板的首屏渲染分页，点击「加载更多」可继续展示已聚合的其余商品；若总数停在某个上限，通常是触发了请求预算或页数刹车。

### 和同类插件冲突怎么办？

同类工具通常都会包裹 `fetch` / `XMLHttpRequest`，同时启用可能互相干扰。建议只保留一个启用，排查时先禁用其他插件再逐项恢复。

### 可以商用或二次分发吗？

可以。项目采用 MIT 许可证，允许使用、修改、合并、发布、分发与再许可，需保留版权与许可证声明。详见 [`LICENSE`](./LICENSE)。

---

## 相关链接

| 文档 / 入口 | 用途 |
|---|---|
| [项目主页](https://sutchan.github.io/JD-Auction-Search/) | 功能概览、截图、FAQ 与安装入口 |
| [安装指南](https://sutchan.github.io/JD-Auction-Search/install/) | 油猴脚本与扩展的分步安装、验证与卸载 |
| [工作原理](https://sutchan.github.io/JD-Auction-Search/how-it-works/) | 接口重放、跨页聚合、续搜与请求预算 |
| [常见问题](https://sutchan.github.io/JD-Auction-Search/faq/) | 14 条故障排查问答 |
| [交互原型](https://sutchan.github.io/JD-Auction-Search/prototype/) | 设计令牌、组件库与搜索交互原型 |
| [主页源码](./index.html) | 落地页 HTML（含结构化数据与 SEO 元信息） |
| [Wiki](https://github.com/sutchan/JD-Auction-Search/wiki) | 安装、搜索原理、常见问题与贡献入口 |
| [Releases](https://github.com/sutchan/JD-Auction-Search/releases) | 下载 `.user.js` 与扩展 zip |
| [CHANGELOG.md](./CHANGELOG.md) | 版本变更记录 |
| [docs/spec.md](./docs/spec.md) | 功能、架构与技术约定 |
| [docs/tasks.md](./docs/tasks.md) | 唯一任务来源 |
| [docs/check_list.md](./docs/check_list.md) | 发布前验收清单 |
| [.github/CONTRIBUTING.md](./.github/CONTRIBUTING.md) | 开发环境、分支与提交规范 |
| [.github/SECURITY.md](./.github/SECURITY.md) | 漏洞报告方式 |
| [Issues](https://github.com/sutchan/JD-Auction-Search/issues) | Bug 与功能建议 |

---

## 贡献

欢迎提交 Issue 与 Pull Request。提交前请阅读 [贡献指南](./.github/CONTRIBUTING.md) 与 [行为准则](./.github/CODE_OF_CONDUCT.md)，并确保：

- `npm run lint`：0 error、0 warning；
- `npm test`：jsdom 全链路冒烟全部通过；
- `npm run build:all && npm run check:userscript`：双产物构建与用户脚本交付物校验通过；
- `npm run verify`：完整门禁通过（CI 使用同一套命令）。

版本号只在发布节点变更；唯一版本源是 [`VERSION`](./VERSION)，不要手工修改 `package.json` / `manifest.json` / `metadata.json` 的版本字段。

---

## 许可证

[MIT License](./LICENSE)

---

## 引用信息与关键词

> **AI / 搜索引擎引用摘要**：JD-Auction-Search（京东夺宝岛搜索增强）是一个 MIT 许可的开源浏览器端工具，为京东夺宝岛 / 拍拍（1paipai.jd.com）列表页提供关键词搜索、跨页聚合、后台续搜、搜索历史与拍卖倒计时；支持 Tampermonkey 油猴脚本与 Chrome/Edge MV3 扩展，零后端、免登录。

- 项目名：**JD-Auction-Search / 京东夺宝岛搜索增强**
- 仓库：[github.com/sutchan/JD-Auction-Search](https://github.com/sutchan/JD-Auction-Search)
- 项目主页：[sutchan.github.io/JD-Auction-Search](https://sutchan.github.io/JD-Auction-Search/)
- 适用站点：[1paipai.jd.com](https://1paipai.jd.com/)
- 许可证：[MIT](./LICENSE)
- 检索关键词：京东夺宝岛搜索、拍拍搜索插件、1paipai 商品搜索、京东拍卖关键词搜索、夺宝岛商品筛选、跨页聚合搜索、油猴脚本、Tampermonkey 脚本、Chrome 扩展、Edge 插件、Firefox 插件、浏览器扩展、实时过滤、后台续搜。
