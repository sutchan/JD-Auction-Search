// JD-Auction-Search/scripts/build/userscript.js v1.6.28
// 油猴单文件构建：manifest 脚本顺序校验 + 元数据头 + IIFE 拼接
const fs = require('fs');
const path = require('path');
const C = require('./config');
const { listFiles, makeHeaderSync } = require('./fs-utils');

const syncHeaderVersion = makeHeaderSync(C.VERSION);

/**
 * 收集扩展 content script 的脚本顺序（页面上下文部分），作为两种产物的单一来源
 * manifest 第二个 content_scripts 是 MAIN world 桥接脚本，只随扩展发布
 */
function pageContentScript() {
  return (C.manifest.content_scripts || []).find((cs) => cs.world !== 'MAIN');
}

function bridgeScripts() {
  const mains = (C.manifest.content_scripts || []).filter((cs) => cs.world === 'MAIN');
  return mains.reduce((acc, cs) => acc.concat(cs.js || []), []);
}

function contentScriptOrder() {
  const page = pageContentScript();
  return page ? [...page.js] : [];
}

/**
 * 校验：manifest 声明的文件存在；src 下每个 js 都登记到 manifest（不漏打包）；
 * 且 MAIN world 桥接脚本不得混进页面脚本序列（否则油猴单文件里会执行仅扩展可用的桥接）
 */
function verifyManifestScripts() {
  const declared = [];
  for (const cs of C.manifest.content_scripts || []) declared.push(...(cs.js || []));
  const dup = declared.filter((rel, i) => declared.indexOf(rel) !== i);
  if (dup.length) throw new Error('manifest.content_scripts 存在重复脚本:\n  ' + [...new Set(dup)].join('\n  '));

  const missing = declared.filter((rel) => !fs.existsSync(path.join(C.ROOT, rel)));
  if (missing.length) throw new Error('manifest.content_scripts 引用了不存在的文件:\n  ' + missing.join('\n  '));

  const page = pageContentScript();
  const bridges = new Set(bridgeScripts());
  if (!page) throw new Error('manifest 缺少页面 content_scripts（world!=MAIN），无法构建油猴脚本');
  const mixed = contentScriptOrder().filter((rel) => bridges.has(rel));
  if (mixed.length) throw new Error('MAIN world 桥接脚本混入页面脚本序列（油猴产物会执行扩展专用逻辑）:\n  ' + mixed.join('\n  '));

  const tracked = new Set(declared);
  const untracked = listFiles(path.join(C.ROOT, 'src'), '')
    .map((rel) => `src/${rel}`)
    .filter((rel) => rel.endsWith('.js') && !tracked.has(rel));
  if (untracked.length) throw new Error('src 下存在未登记到 manifest 的脚本:\n  ' + untracked.join('\n  '));
  console.log(`✔ manifest 脚本校验通过（${declared.length} 个文件，无遗漏/无重复/桥接隔离）`);
}

/** 生成油猴元数据头（@match 取自 manifest 页面脚本，避免两处域名漂移） */
function userScriptHeader() {
  const matches = (pageContentScript() && pageContentScript().matches) || ['*://1paipai.jd.com/*'];
  const matchLines = matches.map((m) => `// @match        ${m}`).join('\n');
  const excludes = (pageContentScript() && pageContentScript().exclude_matches) || [];
  const excludeLines = excludes.length ? excludes.map((m) => `// @exclude      ${m}`).join('\n') + '\n' : '';
  return `// ==UserScript==
// @name         京东夺宝岛搜索增强
// @name:en      JD Auction Search
// @namespace    ${C.REPO_URL}
// @version      ${C.VERSION}
// @description  ${C.manifest.description}
// @description:en Search enhancement for JD auction (paipai) list pages: keyword filter, cross-page aggregation and API fallback.
// @author       ${C.metadata.author || 'Developer'}
// @license      ${C.metadata.license || 'MIT'}
${matchLines}
${excludeLines}// @run-at       document-start
// @noframes
// @grant        none
// @homepageURL  ${C.REPO_URL}
// @supportURL   ${C.REPO_URL}/issues
// @updateURL    ${C.USERSCRIPT_URL}
// @downloadURL  ${C.USERSCRIPT_URL}
// ==/UserScript==
`;
}

/** 构建油猴单文件：按 manifest 顺序拼接（adapter 在最前、content.js 在最后） */
function buildUserScript() {
  const order = contentScriptOrder();
  const parts = [
    userScriptHeader(),
    '/* eslint-disable */',
    '(function () {',
    "'use strict';",
    '// 单一命名空间，避免在页面上下文散落多个全局变量',
    'var __JDS__ = window.__JDS__ = window.__JDS__ || {};',
    ''
  ];
  order.forEach((rel, i) => {
    const code = syncHeaderVersion(fs.readFileSync(path.join(C.ROOT, rel), 'utf8'));
    parts.push(`// ---- ${i + 1}/${order.length} ${rel} ----`);
    parts.push(code.trimEnd());
    parts.push('');
  });
  parts.push('})();');
  fs.mkdirSync(C.RELEASES_DIR, { recursive: true });
  fs.writeFileSync(C.USERSCRIPT_FILE, parts.join('\n'), 'utf8');
  return { file: C.USERSCRIPT_FILE, sizeKB: (fs.statSync(C.USERSCRIPT_FILE).size / 1024).toFixed(2) };
}

module.exports = { contentScriptOrder, verifyManifestScripts, userScriptHeader, buildUserScript };
