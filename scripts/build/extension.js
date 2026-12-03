// JD-Auction-Search/scripts/build/extension.js v1.6.18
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

function buildZip() {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(C.RELEASES_DIR, { recursive: true });
    const outputZip = path.join(C.RELEASES_DIR, `jd-auction-search-v${C.VERSION}.zip`);
    const output = fs.createWriteStream(outputZip);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', () => resolve({ file: outputZip, sizeKB: (archive.pointer() / 1024).toFixed(2) }));
    archive.on('warning', (e) => { if (e.code === 'ENOENT') console.warn('警告:', e); else reject(e); });
    archive.on('error', reject);

    archive.pipe(output);
    archive.directory(C.DIST_DIR, false);
    archive.finalize();
  });
}

/** 组装并打包扩展，完成后清理 dist 暂存目录 */
async function buildExtension(preview) {
  assembleDist();
  const zip = await buildZip();
  if (preview) previewBuild(C.DIST_DIR);
  fs.rmSync(C.DIST_DIR, { recursive: true, force: true });
  return zip;
}

module.exports = { assembleDist, buildZip, buildExtension };
