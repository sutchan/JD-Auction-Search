// JD-Auction-Search/scripts/build/config.js v1.6.22
// 构建共享配置：路径常量、manifest/metadata、版本号、用户脚本发布地址、CLI 参数解析
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT, 'dist');
const RELEASES_DIR = path.join(ROOT, 'releases');

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const metadata = JSON.parse(fs.readFileSync(path.join(ROOT, 'metadata.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const VERSION = manifest.version;

/** 构建前版本一致性硬校验：manifest 为扩展/脚本产物版本权威源，必须与 package 对齐 */
function assertVersions() {
  if (manifest.version !== pkg.version) {
    throw new Error(`版本不一致：manifest=${manifest.version}，package=${pkg.version}；请先运行 node scripts/bump-version.js <ver>`);
  }
}

const REPO_URL = 'https://github.com/sutchan/JD-Auction-Search';
const USERSCRIPT_FILE = path.join(RELEASES_DIR, 'jd-auction-search.user.js');
const USERSCRIPT_URL = `${REPO_URL.replace('github.com', 'raw.githubusercontent.com')}/main/releases/jd-auction-search.user.js`;

// 根目录随扩展包发布文件
const ROOT_FILES = ['manifest.json', 'metadata.json', 'README.md', 'README_EN.md', 'LICENSE', 'CHANGELOG.md'];
const ROOT_DIRS = ['icons'];

const TARGETS = ['userscript', 'extension', 'all'];

function parseArgs(argv) {
  let target = 'userscript';
  let preview = true;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-preview') { preview = false; continue; }
    if (a === '--target' || a.startsWith('--target=')) {
      const v = a === '--target' ? argv[++i] : a.slice('--target='.length);
      if (!v) throw new Error('--target 缺少取值（可选 userscript / extension / all）');
      target = v;
      continue;
    }
    throw new Error(`未知参数 ${a}（可用：--target=userscript|extension|all、--no-preview）`);
  }
  if (!TARGETS.includes(target)) {
    throw new Error(`未知 --target=${target}（可选 userscript / extension / all）`);
  }
  return { target, preview };
}

module.exports = {
  ROOT, DIST_DIR, RELEASES_DIR, manifest, metadata, VERSION, REPO_URL,
  USERSCRIPT_FILE, USERSCRIPT_URL, ROOT_FILES, ROOT_DIRS, parseArgs, assertVersions
};
