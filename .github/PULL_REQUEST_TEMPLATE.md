<!-- PR 标题请遵循 Conventional Commits：<type>: <description> -->

## 变更总结

<!-- 简述本次 PR 做了什么，以及影响哪些用户路径 -->

## 动机

<!-- 为什么需要这次变更？关联 Issue（如 Closes #123） -->

## 测试说明

<!-- 必含 npm run verify 的结果与验证场景 -->

- [ ] `npm run verify` 全部通过（version:check / lint / proto:check / test / build:all / check:userscript）
- [ ] 双产物均可安装：`.user.js` 与 MV3 zip
- [ ] 无 `console.log` / `debugger` 遗留
- [ ] 设计类变更已同步 `docs/spec.md`、`docs/check_list.md` 与 `docs/tasks.md`
- [ ] UI 变更已说明对 Shadow DOM、设计令牌和移动端宽度的影响
- [ ] 未手工修改 `package.json` / `manifest.json` / `metadata.json` 的版本字段

## 发布相关

- [ ] 本 PR 不涉及版本变更（日常 PR 默认不 bump）
- [ ] 若为发布 PR：已更新 `CHANGELOG.md` 与 `docs/releases/vX.Y.Z.md`，并运行 `node scripts/bump-version.js X.Y.Z`

## 检查清单

- [ ] 提交信息符合规范
- [ ] 代码通过 lint / build / test
- [ ] 自测已覆盖主要场景
