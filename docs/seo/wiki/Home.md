# 京东夺宝岛搜索增强（JD-Auction-Search）

> 为京东夺宝岛 / 拍拍（`1paipai.jd.com`）列表页补齐关键词搜索、跨页聚合、后台续搜与拍卖倒计时的开源浏览器工具。

## 这是什么

京东夺宝岛（拍拍）原生列表页没有关键词搜索，只能逐页翻找。本项目在列表页注入搜索栏，输入关键词后自动重放列表接口、跨页汇总商品，并按名称、编号、分类、店铺、副标题、品牌、标签七个字段实时过滤。

同一份源码产出两种形态：

- **油猴脚本**：Tampermonkey / Violentmonkey，单文件、支持自动更新；
- **MV3 扩展**：Chrome / Edge 111+，可离线加载。

零后端、免登录、不读写 Cookie、不上传搜索词。

## 快速导航

- [安装指南](Installation)
- [常见问题](FAQ)
- [工作原理](How-It-Works)
- [搜索范围与限制](Limits)
- [参与贡献](Contributing)

## 官方入口

- 仓库：<https://github.com/sutchan/JD-Auction-Search>
- 主页：<https://sutchan.github.io/JD-Auction-Search/>
- 下载：<https://github.com/sutchan/JD-Auction-Search/releases>
- 许可证：MIT（非京东官方产品）
