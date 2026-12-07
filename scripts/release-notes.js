#!/usr/bin/env node
// JD-Auction-Search/scripts/release-notes.js v1.6.28
/**
 * Release 说明维护工具（v1.6.28）
 * 默认校验 docs/releases/v<版本>.md 是否包含变更、安装、校验与链接四段；
 * 传 --write 且文件不存在时，从 CHANGELOG 当前版本段落生成草稿。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const version = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();
const target = path.join(ROOT, 'docs', 'releases', `v${version}.md`);
const required = [['## 变更', '## 亮点'], ['## 安装'], ['## 校验', '## 验证'], ['## 链接', '## 相关链接']];

if (fs.existsSync(target)) {
  const text = fs.readFileSync(target, 'utf8');
  const missing = required.filter((group) => !group.some((s) => text.includes(s)));
  if (missing.length) {
    console.error(`Release 说明缺少段落: ${missing.map((g) => g[0]).join(' / ')}`);
    process.exit(1);
  }
  console.log(`Release 说明结构完整: docs/releases/v${version}.md`);
} else if (process.argv.includes('--write')) {
  const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  const lines = changelog.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## v${version}`));
  if (start === -1) throw new Error(`CHANGELOG 缺少 v${version} 段落`);
  const body = [];
  for (let i = start + 1; i < lines.length && !/^## v/.test(lines[i]); i++) body.push(lines[i]);
  const draft = [
    `# JD-Auction-Search v${version}`,
    '',
    '京东夺宝岛（拍拍）列表页搜索增强：跨页聚合、七字段实时过滤、后台续搜与接口兜底；同一份源码产出油猴脚本与 MV3 扩展。',
    '',
    '## 变更',
    '',
    body.join('\n').trim(),
    '',
    '## 安装',
    '',
    '- 油猴：安装 Tampermonkey / Violentmonkey 后打开 releases/jd-auction-search.user.js。',
    '- 扩展：解压 releases 中的 zip，在 chrome://extensions/ 加载已解压的扩展程序。',
    '',
    '## 校验',
    '',
    '`npm run verify`（版本一致性 → lint → 原型校验 → 冒烟 → 构建 → 脚本校验）。',
    '',
    '## 链接',
    '',
    '- 仓库：https://github.com/sutchan/JD-Auction-Search',
    '- 主页：https://sutchan.github.io/JD-Auction-Search/',
    '- 许可证：MIT',
    ''
  ].join('\n');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, draft, 'utf8');
  console.log(`已生成 docs/releases/v${version}.md`);
} else {
  console.error(`缺少 docs/releases/v${version}.md，可运行 node scripts/release-notes.js --write 生成草稿`);
  process.exit(1);
}
