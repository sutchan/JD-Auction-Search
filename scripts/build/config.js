// JD-Auction-Search/scripts/build/config.js v1.6.26
// 构建共享配置：路径常量、manifest/metadata、版本号、用户脚本发布地址、CLI 参数解析
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT, 'dist');
const RELEASES_DIR = path.join(ROOT, 'releases');

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const metadata = JSON.parse(fs.readFileSync(path.join(ROOT, 'metadata.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
// 构建期版本一律以根目录 VERSION 为唯一源，避免从任一派生物读取造成口径分叉
const VERSION = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();

/** 构建前版本一致性硬校验：所有派生物必须与 VERSION 对齐 */
function assertVersions() {
  const versions = { VERSION, package: pkg.version, manifest: manifest.version, metadata: metadata.version };
  for (const [name, v] of Object.entries(versions)) {
    if (v !== VERSION) {
      throw new Error(`版本不一致：${name}=${v}，VERSION=${VERSION}；请先运行 npm run version:sync`);
    }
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
