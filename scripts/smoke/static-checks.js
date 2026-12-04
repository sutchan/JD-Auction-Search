// JD-Auction-Search/scripts/smoke/static-checks.js v1.6.22
// 静态门禁：版本一致性、manifest 脚本完整性、全量 node --check
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const H = require('./harness');

const { ROOT, VERSION, srcFiles, scriptFiles, bridgeScripts, pageScripts, ok, bad } = H;
const codeFiles = srcFiles.concat(scriptFiles);

function checkVersions() {
  console.log('[1/3] 版本一致性');
  const versionFiles = ['package.json', 'manifest.json', 'metadata.json'];
  for (const f of versionFiles) {
    const p = path.join(ROOT, f);
    const txt = fs.readFileSync(p, 'utf8');
    JSON.parse(txt);
    if (!txt.includes(`"version": "${VERSION}"`)) bad(`${f} 版本未同步为 ${VERSION}`);
    else ok(`${f} 版本 = ${VERSION}`);
  }
  let headerMismatch = 0;
  for (const f of codeFiles) {
    const first = fs.readFileSync(f, 'utf8').split('\n')[0];
    if (!first.includes(`v${VERSION}`)) headerMismatch++;
  }
  if (headerMismatch === 0) ok(`全部 ${codeFiles.length} 个源码/脚本文件头版本 = ${VERSION}`);
  else bad(`${headerMismatch} 个 src 文件头版本未同步为 ${VERSION}`);

  // 规范：无超过 200 行的源文件
  const oversized = [];
  for (const f of codeFiles) {
    const lines = fs.readFileSync(f, 'utf8').split('\n').length;
    if (lines > 200) oversized.push(`${path.relative(ROOT, f)} (${lines})`);
  }
  if (oversized.length === 0) ok('无超过 200 行的源码/脚本文件');
  else bad('存在超过 200 行的源文件: ' + oversized.join(', '));
}

function checkManifest() {
  console.log('\n[2/3] manifest 脚本完整性');
  const declared = [...pageScripts, ...bridgeScripts];
  let missing = 0;
  for (const rel of declared) {
    if (!fs.existsSync(path.join(ROOT, rel))) { bad(`manifest 声明但缺失: ${rel}`); missing++; }
  }
  if (missing === 0) ok(`manifest 声明 ${declared.length} 个脚本均存在`);
  const injectedSet = new Set(declared);
  for (const f of srcFiles) {
    const rel = path.relative(ROOT, f).replace(/\\/g, '/');
    if (!injectedSet.has(rel)) bad(`src 文件未登记到 manifest: ${rel}`);
  }
}

function checkSyntax() {
  console.log('\n[3/3] 基础语法校验');
  let syntaxErrors = 0;
  for (const f of codeFiles) {
    try { execSync(`node --check "${f}"`, { stdio: 'pipe' }); }
    catch (e) { bad(`语法错误: ${path.relative(ROOT, f)}`); syntaxErrors++; }
  }
  if (syntaxErrors === 0) ok(`全部 ${codeFiles.length} 个文件语法通过 node --check`);
}

module.exports = function runStaticChecks() {
  checkVersions();
  checkManifest();
  checkSyntax();
};
