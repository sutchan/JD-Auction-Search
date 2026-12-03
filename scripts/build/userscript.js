// JD-Auction-Search/scripts/build/userscript.js v1.6.19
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
function contentScriptOrder() {
  const page = (C.manifest.content_scripts || []).find((cs) => cs.world !== 'MAIN');
  return page ? [...page.js] : [];
}

/**
 * 校验：manifest 声明的文件存在；src 下每个 js 都登记到 manifest（不漏打包）
 */
function verifyManifestScripts() {
  const declared = [];
  for (const cs of C.manifest.content_scripts || []) declared.push(...(cs.js || []));
  const missing = declared.filter((rel) => !fs.existsSync(path.join(C.ROOT, rel)));
  if (missing.length) throw new Error('manifest.content_scripts 引用了不存在的文件:\n  ' + missing.join('\n  '));

  const tracked = new Set(declared);
  const untracked = listFiles(path.join(C.ROOT, 'src'), '')
    .map((rel) => `src/${rel}`)
    .filter((rel) => rel.endsWith('.js') && !tracked.has(rel));
  if (untracked.length) throw new Error('src 下存在未登记到 manifest 的脚本:\n  ' + untracked.join('\n  '));
  console.log(`✔ manifest 脚本校验通过（${declared.length} 个文件，无遗漏）`);
}

/** 生成油猴元数据头 */
function userScriptHeader() {
  return `// ==UserScript==
// @name         京东夺宝岛搜索增强
// @name:en      JD Auction Search
// @namespace    ${C.REPO_URL}
// @version      ${C.VERSION}
// @description  ${C.manifest.description}
// @description:en Search enhancement for JD auction (paipai) list pages: keyword filter, cross-page aggregation and API fallback.
// @author       ${C.metadata.author || 'Developer'}
// @license      ${C.metadata.license || 'MIT'}
// @match        *://1paipai.jd.com/*
// @run-at       document-start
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
