// JD-Auction-Search/scripts/build/config.js v1.6.17
// 构建共享配置：路径常量、manifest/metadata、版本号、用户脚本发布地址、CLI 参数解析
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const DIST_DIR = path.join(ROOT, 'dist');
const RELEASES_DIR = path.join(ROOT, 'releases');

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const metadata = JSON.parse(fs.readFileSync(path.join(ROOT, 'metadata.json'), 'utf8'));
const VERSION = manifest.version;

const REPO_URL = 'https://github.com/sutchan/JD-Auction-Search';
const USERSCRIPT_FILE = path.join(RELEASES_DIR, 'jd-auction-search.user.js');
const USERSCRIPT_URL = `${REPO_URL.replace('github.com', 'raw.githubusercontent.com')}/main/releases/jd-auction-search.user.js`;

// 根目录随扩展包发布文件
const ROOT_FILES = ['manifest.json', 'metadata.json', 'README.md', 'README_EN.md', 'LICENSE', 'CHANGELOG.md'];
const ROOT_DIRS = ['icons'];

const TARGETS = ['userscript', 'extension', 'all'];

function parseArgs(argv) {
  const target = (argv.find((a) => a.startsWith('--target=')) || '').split('=')[1] || 'userscript';
  const preview = !argv.includes('--no-preview');
  if (!TARGETS.includes(target)) {
    throw new Error(`未知 --target=${target}（可选 userscript / extension / all）`);
  }
  return { target, preview };
}

module.exports = {
  ROOT, DIST_DIR, RELEASES_DIR, manifest, metadata, VERSION, REPO_URL,
  USERSCRIPT_FILE, USERSCRIPT_URL, ROOT_FILES, ROOT_DIRS, parseArgs
};
