// JD-Auction-Search/scripts/version.js v1.6.28
// 版本单一来源内核：唯一可编辑源为根目录 VERSION（纯 x.y.z 文本）
// 所有其余位置均为派生物，由 sync() 统一写入、check() 统一校验；本模块只声明清单与规则
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const VERSION_FILE = path.join(ROOT, 'VERSION');
const SEMVER = /^\d+\.\d+\.\d+$/;

/** 读取唯一权威版本；格式非法直接报错，禁止静默降级或空版本 */
function readVersion() {
  const raw = fs.readFileSync(VERSION_FILE, 'utf8').trim();
  if (!SEMVER.test(raw)) throw new Error(`VERSION 格式非法: "${raw}"（要求 x.y.z）`);
  return raw;
}

/** 语义化版本比较：a>b 正数 / 相等 0 / a<b 负数 */
function compare(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

/** 递归收集带 `// path ... vX.Y.Z` 文件头的源码/脚本，动态发现避免清单漂移 */
function codeFiles() {
  const out = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (e.name.endsWith('.js')) out.push(rel);
    }
  })('src');
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (e.name.endsWith('.js')) out.push(rel);
    }
  })('scripts');
  out.push('build.js');
  return out;
}

// JSON 字段派生物：[相对路径, 键路径]（根级 version 与 lockfile 的 packages[""].version）
const JSON_SLOTS = [
  ['package.json', 'version'],
  ['package-lock.json', 'version'],
  ['package-lock.json', 'packages..version'],
  ['manifest.json', 'version'],
  ['metadata.json', 'version']
];

// 文本派生物：正则只锁定「展示位」，历史版本段落用负向断言排除
const TEXT_SLOTS = [
  ['index.html', /(?:^|\s)v(\d+\.\d+\.\d+)(?=\s*·\s*MIT License)/gm],
  ['prototype/index.html', /id="proto-version"[^>]*>v(\d+\.\d+\.\d+)</g],
  ['prototype/index.html', /静态原型 · v(\d+\.\d+\.\d+) 快照/g],
  ['prototype/index.html', /id="proto-footer-version">Design System v(\d+\.\d+\.\d+)</g],
  ['README.md', /version-(\d+\.\d+\.\d+)-blue\.svg/g],
  ['README.md', /jd-auction-search-v(\d+\.\d+\.\d+)\.zip/g],
  ['README.md', /\| 当前版本 \| v(\d+\.\d+\.\d+) \|/g],
  ['README_EN.md', /version-(\d+\.\d+\.\d+)-blue\.svg/g],
  ['README_EN.md', /jd-auction-search-v(\d+\.\d+\.\d+)\.zip/g],
  ['README_EN.md', /\| Current version \| v(\d+\.\d+\.\d+) \|/g],
  ['llms.txt', /当前版本：(\d+\.\d+\.\d+)/g],
  ['CITATION.cff', /\nversion: (\d+\.\d+\.\d+)/g],
  ['docs/spec.md', /\*\*版本\*\*: (\d+\.\d+\.\d+)/g],
  ['docs/check_list.md', /jd-auction-search-v(\d+\.\d+\.\d+)\.zip/g],
  ['docs/check_list.md', /一致（(\d+\.\d+\.\d+)）/g],
  ['docs/check_list.md', /至 v(\d+\.\d+\.\d+)（含 openspec/g],
  ['src/telemetry/index.js', /T\.VERSION = '(\d+\.\d+\.\d+)'/g]
];

// 文件头派生物：仅匹配 `.js vX.Y.Z`，避免误伤路径中的 v 片段
const HEADER_RE = /(\.js\s+v)(\d+\.\d+\.\d+)/;

function readJson(rel) { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); }
function writeJson(rel, obj) { fs.writeFileSync(path.join(ROOT, rel), JSON.stringify(obj, null, 2) + '\n', 'utf8'); }
function readText(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }

/** 按派生物清单只读核对；返回全部不一致项 */
function check() {
  const version = readVersion();
  const mismatches = [];
  for (const [rel, keyPath] of JSON_SLOTS) {
    let node = readJson(rel);
    for (const key of keyPath.split('.')) node = node && node[key];
    if (node !== version) mismatches.push(`${rel} ${keyPath}: ${node} ≠ ${version}`);
  }
  for (const [rel, re] of TEXT_SLOTS) {
    const txt = readText(rel);
    const matches = txt.match(new RegExp(re.source, 'g')) || [];
    if (!matches.length) { mismatches.push(`${rel}: 展示位缺失 (${re.source})`); continue; }
    for (const m of matches) {
      const v = new RegExp(re.source).exec(m);
      if (v && v[1] !== version) mismatches.push(`${rel}: ${m} ≠ ${version}`);
    }
  }
  for (const rel of codeFiles()) {
    const lines = readText(rel).split('\n');
    let found = false;
    for (const line of lines.slice(0, 5)) {
      const m = HEADER_RE.exec(line);
      if (!m) continue;
      found = true;
      if (m[2] !== version) mismatches.push(`${rel}: 文件头版本 ≠ ${version}`);
      break;
    }
    if (!found) mismatches.push(`${rel}: 文件头版本 ≠ ${version}`);
  }
  return { version, mismatches };
}

/** 从 VERSION 读取版本并同步全部派生物；返回写入的版本 */
function sync() {
  const version = readVersion();
  for (const [rel, keyPath] of JSON_SLOTS) {
    const obj = readJson(rel);
    const keys = keyPath.split('.');
    let node = obj;
    for (const key of keys.slice(0, -1)) node = node[key];
    node[keys[keys.length - 1]] = version;
    writeJson(rel, obj);
  }
  for (const [rel, re] of TEXT_SLOTS) {
    const txt = readText(rel);
    const next = txt.replace(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'),
      (full, v) => full.replace(v, version));
    fs.writeFileSync(path.join(ROOT, rel), next, 'utf8');
  }
  for (const rel of codeFiles()) {
    const lines = readText(rel).split('\n');
    for (let i = 0; i < Math.min(5, lines.length); i++) {
      if (!HEADER_RE.test(lines[i])) continue;
      lines[i] = lines[i].replace(HEADER_RE, (full, prefix) => prefix + version);
      break;
    }
    fs.writeFileSync(path.join(ROOT, rel), lines.join('\n'), 'utf8');
  }
  return version;
}

module.exports = { ROOT, VERSION_FILE, SEMVER, readVersion, compare, codeFiles, check, sync };
