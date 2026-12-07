# 参与贡献

## 开发环境

```bash
npm ci
npm run verify   # 版本一致性 → lint → 原型校验 → 冒烟 → 构建 → 脚本校验
```

要求 Node.js 18+；仓库使用 npm，`package-lock.json` 必须入库。

## 分支与提交

- 长期分支只有 `main`；
- 从 `main` 切出 `feat/*`、`fix/*`、`docs/*`、`chore/*` 短期分支；
- 提交信息使用 Conventional Commits（`feat:` / `fix:` / `docs:` / `refactor:` 等）。

## 版本规则

根目录 [`VERSION`](https://github.com/sutchan/JD-Auction-Search/blob/main/VERSION) 是唯一可编辑版本源；`package.json`、`manifest.json`、`metadata.json`、README 徽章等均为派生物，由 `npm run version:sync` 同步，禁止手改。

## 提交 PR

1. 说明变更内容、动机与影响面；
2. 附测试方式与验证结果；
3. 确认 `npm run verify` 通过；
4. 遵守 [行为准则](https://github.com/sutchan/JD-Auction-Search/blob/main/.github/CODE_OF_CONDUCT.md)。

安全问题请按 [SECURITY.md](https://github.com/sutchan/JD-Auction-Search/blob/main/.github/SECURITY.md) 私下报告，不要公开开 Issue。
