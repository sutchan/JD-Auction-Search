// JD-Auction-Search/scripts/check-prototype.js v1.6.26
/**
 * 原型静态校验：把 docs/prototype-review.md 里可机器验证的约束固化成门禁，
 * 防止后续改动把已经修掉的问题（内联样式、错位下拉、误标指标等）带回来。
 * 仅做文本级断言，渲染验证由 headless 截图流程人工复核。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PROTO = path.join(ROOT, 'prototype');
const failures = [];

function read(rel) {
  const abs = path.join(PROTO, rel);
  if (!fs.existsSync(abs)) {
    failures.push('缺少文件：prototype/' + rel);
    return '';
  }
  return fs.readFileSync(abs, 'utf8');
}

function expect(cond, message) {
  if (!cond) failures.push(message);
}

const html = read('index.html');
const tokens = read('styles/tokens.css');
const layout = read('styles/layout.css');
const comps = read('styles/components.css');
const spec = read('js/spec.js');
const app = read('js/app.js');

const requiredFiles = ['styles/layout.css', 'styles/components.css', 'js/data.js', 'js/search.js'];
requiredFiles.forEach((f) => expect(fs.existsSync(path.join(PROTO, f)), '缺少文件：prototype/' + f));

/* 1. 结构：脚本按依赖顺序加载 */
['js/spec.js', 'js/data.js', 'js/search.js', 'js/app.js'].forEach((src) => {
  expect(html.includes('<script src="' + src + '"></script>'), 'index.html 未按顺序引入 ' + src);
});

/* 2. 禁止静态内联样式（动态设置 animation-delay 属于运行时，不在此列） */
expect(!html.includes('style="'), 'index.html 仍存在内联 style 属性');

/* 3. 离线可用：不得引用在线字体 */
checkOfflineFonts();

function checkOfflineFonts() {
  expect(!/fonts\.googleapis|fonts\.gstatic/i.test(html + tokens + layout + comps), '原型仍引用 Google Fonts 在线字体');
  expect(!/@import\s+url\(/i.test(tokens + layout + comps), '样式表仍存在远程 @import');
}

/* 4. 必需 DOM 契约 */
const ids = [
  'proto-search-input', 'proto-search-clear', 'proto-search-submit',
  'proto-history-panel', 'proto-history-list', 'proto-history-clear', 'proto-history-empty',
  'proto-count-wrap', 'proto-count', 'proto-status', 'proto-status-text', 'proto-status-action',
  'proto-alert', 'proto-degrade', 'proto-product-grid', 'proto-mode-group',
  'proto-phone-input', 'proto-phone-submit', 'proto-phone-count', 'proto-phone-list',
  'proto-theme-toggle', 'proto-toast-stack', 'proto-footer-version'
];
ids.forEach((id) => expect(html.includes('id="' + id + '"'), 'index.html 缺少必需 id：' + id));

/* 5. 无障碍：aria-live 不得挂在结果网格上 */
const gridTag = (html.match(/<div[^>]*id="proto-product-grid"[^>]*>/) || [''])[0];
expect(!!gridTag, '未找到结果网格容器');
expect(!/aria-live/.test(gridTag), '结果网格不应设置 aria-live（应由计数节点播报）');
expect(/id="proto-count-wrap"[^>]*aria-live="polite"/.test(html), '计数节点缺少 aria-live="polite"');

/* 6. 令牌完整性 */
expect((tokens.match(/--destructive-subtle:/g) || []).length >= 2, '--destructive-subtle 未同时定义浅色与深色');
expect(tokens.includes('[hidden]'), '缺少 [hidden] 强制隐藏规则（会被 badge/flex 的 display 覆盖）');
expect(tokens.includes(':focus-visible'), '缺少全局 :focus-visible 焦点样式');

/* 7. 历史下拉定位锚点 */
const wrapBlock = (comps.match(/\.ext-search-wrap\s*\{[^}]*\}/) || [''])[0];
expect(/position:\s*relative/.test(wrapBlock), '.ext-search-wrap 不是定位锚点，历史下拉会跑位');

/* 8. 结果区不得回退为灰底 */
const gridBlock = (comps.match(/\.product-grid\s*\{[^}]*\}/) || [''])[0];
expect(/background:\s*var\(--background\)/.test(gridBlock), '.product-grid 背景应为 var(--background)，不得回到 --muted');
expect(!/background:\s*var\(--muted\)/.test(gridBlock), '.product-grid 仍是灰底');

/* 9. 聚合状态条：默认不占高度、独立成条 */
const statusBlock = (comps.match(/\.ext-status\s*\{[^}]*\}/) || [''])[0];
expect(/max-height:\s*0/.test(statusBlock), '.ext-status 默认应收起（max-height: 0）');
expect(html.includes('class="ext-status"'), '缺少聚合状态条容器');
expect(html.indexOf('class="ext-status"') > html.indexOf('id="proto-toolbar"'), '状态条应位于工具栏之后，而非同一行');

/* 10. 指标口径：不得出现未经验证的旧数值 */
['26.82', '≤120', '66 件', '66 个'].forEach((bad) => {
  expect(!html.includes(bad), 'index.html 仍残留未经验证的指标：' + bad);
  expect(!comps.includes(bad), '样式文件仍残留未经验证的指标：' + bad);
});

/* 11. 分页常量与实现口径一致 */
expect(/PAGE_SIZE\s*[:=]\s*60/.test(spec), 'spec.js 的 PAGE_SIZE 应为 60（对齐 src/api/index.js）');
expect(/DEMO_PAGE\s*[:=]\s*12/.test(spec), 'spec.js 缺少 DEMO_PAGE=12 的分批演示参数');

/* 12. 版本字面量：导航与 package.json 同步 */
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
expect(html.includes('v' + pkg.version), 'index.html 的版本与 package.json 不一致（应为 v' + pkg.version + '）');

/* 13. 数据不臆造：示例商品必须有 62 条 */
const data = read('js/data.js');
const items = (data.match(/\n\s*\['/g) || []).length;
expect(items === 62, '示例商品应为 62 条，实际 ' + items + ' 条');

/* 14. 交互实现不得使用阻塞式弹窗 */
['alert(', 'confirm(', 'prompt('].forEach((fn) => {
  expect(!app.includes(fn), 'app.js 使用了阻塞式 ' + fn + '，应改用 toast/内联提示');
});

if (failures.length) {
  console.error('原型校验失败：');
  failures.forEach((f) => console.error('  - ' + f));
  process.exit(1);
}
console.log('原型校验通过：结构、契约、令牌、口径共 ' + (ids.length + 14) + ' 项检查');
