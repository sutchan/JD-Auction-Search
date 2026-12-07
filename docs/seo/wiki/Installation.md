# 安装指南

## 方式一：油猴脚本（推荐）

1. 浏览器安装脚本管理器：[Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)。
2. 打开仓库中的 [`releases/jd-auction-search.user.js`](https://github.com/sutchan/JD-Auction-Search/blob/main/releases/jd-auction-search.user.js)，或在 [Releases](https://github.com/sutchan/JD-Auction-Search/releases) 下载同名文件。
3. 脚本管理器弹出安装页后点击“安装”。
4. 打开 `https://1paipai.jd.com/` 任意列表页，顶部出现搜索栏即成功。

脚本头部声明了 `@updateURL` / `@downloadURL`，指向 `main` 分支同一文件，可在管理器中检查更新。

## 方式二：Chrome / Edge 扩展

1. 下载 [Releases](https://github.com/sutchan/JD-Auction-Search/releases) 中的 `jd-auction-search-v*.zip` 并解压。
2. 打开 `chrome://extensions/`，开启“开发者模式”。
3. 点击“加载已解压的扩展程序”，选择解压后的目录。
4. 打开夺宝岛列表页验证搜索栏。

扩展不申请 `permissions` / `host_permissions`，接口捕获由主世界桥接脚本只读观测后回传。

## 验证安装

- 列表页顶部出现搜索栏与“共 N 件”计数；
- 输入 `手机` 或 `显卡`，结果面板实时刷新；
- 点击搜索框右侧 `×`，原生列表恢复。

## 常见安装问题

- **没有搜索栏**：确认脚本/扩展已启用、地址属于 `1paipai.jd.com`，刷新后等待 1–2 秒。
- **Firefox**：优先使用油猴脚本；扩展形态依赖 `world: "MAIN"`，未在 Firefox 官方验证。
- **与其他插件冲突**：同类工具也会包裹 `fetch`，建议只保留一个启用。

更多问题见 [FAQ](FAQ)。
