# 京东夺宝岛搜索增强 — 验收清单（Check List）

> 用于版本发布前的功能与质量验收。✅ 为已满足，⚠️ 为需注意项。
> v1.6.15 起为**双产物**：油猴脚本（推荐）+ MV3 扩展。下列验收项按「油猴脚本为主、扩展对等」的口径执行。

## 功能验收

- [x] 油猴脚本（Tampermonkey / Violentmonkey）安装后，`1paipai.jd.com` 列表页自动注入红色搜索栏
- [x] 扩展（Chrome/Edge 111+）加载后同样注入搜索栏，行为与脚本一致
- [x] 输入关键词后结果实时过滤，覆盖商品名/ID/分类/店铺/副标题
- [x] 跨页聚合生效：翻页后全部分页商品均参与搜索（油猴路径通过页面主世界直接捕获真实请求模板）
- [x] 默认排序商品参与聚合（`_collectSortAxes` 保留 `null` 维度），并额外尝试最多 3 个排序轴
- [x] 接口失效时自动降级为页面 DOM 提取，搜索不中断
- [x] 搜索时结果面板覆盖层遮挡原生列表（原生始终存活），清空后自动恢复且无空白
- [x] 深度后台搜索生效：显示当前结果的同时后台持续搜更多页；一轮未达末页后台按间隔续翻后续页，命中数实时增长
- [x] 请求预算生效：串行 + 220ms 间隔，单次搜索达 300 次请求或 120 页即停并提示；后台续搜受跨轮 200 页硬刹车约束，不刷爆接口
- [x] 搜索历史持久化（`localStorage`，刷新保留），支持单条删除与一键清空；油猴/扩展共用同一 key
- [x] 聚焦空搜索框显示历史下拉，点击外部/失焦正常收起
- [x] 结果面板含骨架屏、空状态、加载更多
- [x] 多语言切换（zh-CN / en，内置字典 + `navigator.language`）正常
- [x] 拍卖倒计时生效：结果卡片显示剩余时间且每秒递减刷新（接口失效兜底时同生效）

## 质量验收

- [x] `npm run build:all` 成功输出 `releases/jd-auction-search.user.js` 与 `releases/jd-auction-search-v1.6.28.zip`
- [x] `npm run check:userscript` 19 项断言通过（元数据头 / 无 chrome.* 调用 / 单命名空间 / 平台识别 / 拦截挂钩 / fetch 已包裹 / 工具栏挂载 / 文案 / DOM 兜底）
- [x] 测试（`npm test` 即 `node scripts/smoke.js` jsdom 全链路冒烟，272 断言）全部通过
- [x] 结果卡片风格与原生一致：白底无框 / 1:1 主图 / 价格行右侧出价人数 / 标签行 / 两行标题 / 灰色时间 / 红底「立即出价」（回归断言覆盖）
- [x] 结果完整性：末页前短页不终止、无分页参数时可注入 `page` 翻页、首页模板不短路可分页候选（回归断言覆盖）
- [x] 重试耗尽且无数据时展示「接口失败」空态，而非一直骨架屏
- [x] ESLint（`npm run lint`）0 error 0 warning
- [x] 版本号一致：唯一源 `VERSION` → package/lock/manifest/metadata + 全部源码头 + 两个 HTML + README/README_EN + spec/check_list；`npm run version:check` 通过，`npm run version:sync` 自动同步全部派生物
- [x] 单文件规模：全部源码与脚本 ≤ 200 行（`npm test` 静态检查），构建/测试已按目录拆分
- [x] 工作流：`ci.yml` 只读权限 + 15 分钟超时 + actions v6；`release.yml` 由 `v*` 标签触发，校验标签版本并跑完整门禁后发布双产物
- [x] 构建可复现：扩展 zip 固定条目时间戳，连续两次 `build:all` 产物 SHA256 一致
- [x] 语义化 ID：运行代码 `jds-*`、原型 `proto-*`，内部查询 id 优先；重复节点用 `data-jds-role` / `data-proto-role`，无重复 id
- [x] 命名空间收敛：页面只暴露 `window.__JDS__`，无遗留 `JDSUtils` 等全局
- [x] 名称统一为「京东夺宝岛」（无「京东夺宝」旧称残留）
- [x] 样式隔离：工具栏 Shadow DOM、结果面板浅 DOM，无全局污染
- [x] 安全：HTML 转义、无内联事件；桥接消息二次校验 URL 与响应结构
- [x] 遥测默认关闭且零出站：`__JDS__.JDSTelemetry.ENDPOINT` 为空时不发任何请求（`sendNow()` 返回 0），未开启时 `emit()` 不入队；白名单裁剪 URL/关键词，单事件 ≤ 512B，队列封顶 100 条（40 项断言覆盖）
- [x] 依赖可复现：`package-lock.json` 入库，CI 使用 `npm ci`
- [x] CI（`.github/workflows/ci.yml`）覆盖 lint / test / build / check / 产物上传

## 文档验收

- [x] README 含三步上手、核心功能、使用说明、安装（油猴优先 + 扩展）、工作原理、常见问题、贡献
- [x] README_EN 与 README 口径一致（双产物、预算上限、272 断言）
- [x] README 顶部 badges 与效果预览截图展示正常（CI 徽章指向 workflows/ci.yml）
- [x] CHANGELOG 记录至 v1.6.28（含 openspec 合并到 docs 与 v1.6.21 任务单源）
- [x] `docs/spec.md`、`docs/check_list.md` 与 `docs/tasks.md` 任务唯一来源口径一致
- [x] 原型 `prototype/index.html` 版本号与 `manifest.json` 一致（1.6.28）
- [x] _locales 含 zh_CN 与 en（仅商店展示用），manifest 含 `default_locale`

## 发布前

> 发布前未完成任务已统一迁移到 [`docs/tasks.md`](./tasks.md)（T-RELEASE-*），本清单不再维护任务状态。
