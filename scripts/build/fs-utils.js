// JD-Auction-Search/scripts/build/fs-utils.js v1.6.19
// 文件系统工具：文件头版本同步、目录递归复制、文件清单、产物预览
const fs = require('fs');
const path = require('path');

// 文件头版本同步：src 各文件首行形如 `// path vX.Y.Z`
const HEADER_RE = /^(\/\/ [^\n]*?\bv)(\d+\.\d+\.\d+)/;

function makeHeaderSync(version) {
  return (raw) => raw.replace(HEADER_RE, (m, prefix) => prefix + version);
}

function copyDirWithVersion(srcDir, destDir, filter, syncHeaderVersion) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      if (filter && !filter(entry.name)) continue;
      copyDirWithVersion(srcPath, destPath, filter, syncHeaderVersion);
    } else if (entry.name.endsWith('.js')) {
      fs.writeFileSync(destPath, syncHeaderVersion(fs.readFileSync(srcPath, 'utf8')));
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function listFiles(dir, base) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = path.join(base, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(path.join(dir, entry.name), rel));
    else out.push(rel.split(path.sep).join('/'));
  }
  return out;
}

function previewBuild(dir) {
  const entries = listFiles(dir, '').sort();
  console.log(`\n构建产物预览（${entries.length} 项）:`);
  for (const rel of entries) console.log(`   ${rel}`);
}

module.exports = { HEADER_RE, makeHeaderSync, copyDirWithVersion, listFiles, previewBuild };
