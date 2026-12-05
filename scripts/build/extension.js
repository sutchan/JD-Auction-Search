// JD-Auction-Search/scripts/build/extension.js v1.6.25
// 浏览器扩展构建：暂存 dist（含版本同步的 src/_locales）→ 打包 zip → 预览 → 清理
const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const C = require('./config');
const { copyDirWithVersion, previewBuild, makeHeaderSync } = require('./fs-utils');

const syncHeaderVersion = makeHeaderSync(C.VERSION);

function assembleDist() {
  if (fs.existsSync(C.DIST_DIR)) fs.rmSync(C.DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(C.DIST_DIR, { recursive: true });

  for (const f of C.ROOT_FILES) {
    const src = path.join(C.ROOT, f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(C.DIST_DIR, f));
  }
  for (const d of C.ROOT_DIRS) {
    const srcDir = path.join(C.ROOT, d);
    if (fs.existsSync(srcDir)) copyDirWithVersion(srcDir, path.join(C.DIST_DIR, d), null, syncHeaderVersion);
  }
  // 复制 src（排除 node_modules）与 _locales（manifest 声明 default_locale，缺则 Chrome 拒绝加载）
  copyDirWithVersion(path.join(C.ROOT, 'src'), path.join(C.DIST_DIR, 'src'), (name) => name !== 'node_modules', syncHeaderVersion);
  copyDirWithVersion(path.join(C.ROOT, '_locales'), path.join(C.DIST_DIR, '_locales'), null, syncHeaderVersion);
}

/**
 * 打包前校验 dist 完整性：manifest、manifest 声明的全部脚本/图标、默认语言包。
 * 防止「manifest 引用的文件没进包」导致 Chrome 加载即报错却仍产出 zip。
 */
function verifyDist() {
  const manifest = JSON.parse(fs.readFileSync(path.join(C.DIST_DIR, 'manifest.json'), 'utf8'));
  const required = [...C.ROOT_FILES.filter((f) => f !== 'manifest.json' && fs.existsSync(path.join(C.ROOT, f)))];
  for (const cs of manifest.content_scripts || []) required.push(...(cs.js || []));
  for (const icon of Object.values(manifest.icons || {})) required.push(icon);
  const locale = manifest.default_locale;
  if (locale) required.push(`_locales/${locale}/messages.json`);

  const missing = required.filter((rel) => !fs.existsSync(path.join(C.DIST_DIR, rel)));
  if (missing.length) throw new Error('扩展包缺少 manifest 声明/必需文件:\n  ' + missing.join('\n  '));

  // 扩展包里出现 node_modules 说明复制过滤器失效（体积与隐私风险）
  const bad = fs.existsSync(path.join(C.DIST_DIR, 'src', 'node_modules'));
  if (bad) throw new Error('dist/src 出现 node_modules，复制过滤器失效');
}

function buildZip() {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(C.RELEASES_DIR, { recursive: true });
    const outputZip = path.join(C.RELEASES_DIR, `jd-auction-search-v${C.VERSION}.zip`);
    const output = fs.createWriteStream(outputZip);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', () => resolve({ file: outputZip, sizeKB: (archive.pointer() / 1024).toFixed(2) }));
    output.on('error', reject);
    archive.on('warning', (e) => { if (e.code === 'ENOENT') console.warn('警告:', e); else reject(e); });
    archive.on('error', reject);

    archive.pipe(output);
    // 固定条目时间戳：避免每次构建 zip 因 mtime 不同而产生二进制漂移（Release 资产不可复现）
    archive.directory(C.DIST_DIR, false, { date: new Date('1980-01-01T00:00:00Z') });
    archive.finalize().catch(reject);
  });
}

/** 组装并打包扩展，完成后清理 dist 暂存目录（失败也清理，避免半成品残留） */
async function buildExtension(preview) {
  try {
    assembleDist();
    verifyDist();
    if (preview) previewBuild(C.DIST_DIR);
    return await buildZip();
  } finally {
    fs.rmSync(C.DIST_DIR, { recursive: true, force: true });
  }
}

module.exports = { assembleDist, verifyDist, buildZip, buildExtension };
