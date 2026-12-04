// JD-Auction-Search/scripts/bump-version.js v1.6.21
// 同步项目各文件头版本号（package.json / manifest.json / metadata.json / src / scripts / build.js / 两个 HTML 入口）
// 用法: node scripts/bump-version.js [newVersion]
//   - 不传参：仅校验当前版本一致性
//   - 传参：将全部文件同步为新版本
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function readJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }
function writeJson(p, obj) { fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n', 'utf8'); }
function walkJs(dir, acc) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkJs(full, acc);
    else if (e.name.endsWith('.js')) acc.push(full);
  }
}

/** 所有带 `// ... vX.Y.Z` 文件头的源码（src + scripts + build.js） */
function headerFiles() {
  const files = [];
  walkJs(path.join(ROOT, 'src'), files);
  walkJs(path.join(ROOT, 'scripts'), files);
  files.push(path.join(ROOT, 'build.js'));
  return files;
}

// 首行形如 `// path ... v1.6.7`：只改「.js 之后空白 + v版本号」，避免误伤路径中的 v 片段
const HEADER_RE = /(\.js\s+v)(\d+\.\d+\.\d+)/;

const pkg = readJson(path.join(ROOT, 'package.json'));
const manifest = readJson(path.join(ROOT, 'manifest.json'));
const metadata = readJson(path.join(ROOT, 'metadata.json'));
const current = pkg.version;

const target = process.argv[2];

if (!target) {
  const files = headerFiles();
  let bad = 0;
  if (manifest.version !== current) { console.error(`❌ manifest ${manifest.version} != ${current}`); bad++; }
  if (metadata.version !== current) { console.error(`❌ metadata ${metadata.version} != ${current}`); bad++; }
  const lockPath = path.join(ROOT, 'package-lock.json');
  if (fs.existsSync(lockPath)) {
    const lock = readJson(lockPath);
    if (lock.version !== current) { console.error(`❌ package-lock ${lock.version} != ${current}`); bad++; }
  }
  for (const f of files) {
    const first = fs.readFileSync(f, 'utf8').split('\n')[0];
    if (!first.includes(`v${current}`)) { console.error(`❌ 文件头未同步: ${path.relative(ROOT, f)}`); bad++; }
  }
  for (const rel of ['prototype/index.html', 'index.html']) {
    const p = path.join(ROOT, rel);
    if (fs.existsSync(p) && !fs.readFileSync(p, 'utf8').includes(`v${current}`)) {
      console.error(`❌ 页面版本未同步: ${rel}`); bad++;
    }
  }
  if (bad === 0) { console.log(`✅ 版本一致性校验通过: ${current}`); process.exit(0); }
  process.exit(1);
}

// 传入版本时先做格式与单调递增校验（避免把非法/回退版本写进 manifest 与更新通道）
if (target) {
  if (!/^\d+\.\d+\.\d+$/.test(target)) {
    console.error(`❌ 非法版本号 "${target}"：要求形如 1.2.3（仅数字与点）`);
    process.exit(1);
  }
  const cmp = (a, b) => {
    const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
    return 0;
  };
  const delta = cmp(target, current);
  if (delta === 0) {
    console.log(`ℹ️ 版本已是 ${target}，无需 bump`);
    process.exit(0);
  }
  if (delta < 0) {
    console.error(`❌ 禁止降级：${current} → ${target}`);
    process.exit(1);
  }
}

// 写入新版本
pkg.version = target;
manifest.version = target;
metadata.version = target;
writeJson(path.join(ROOT, 'package.json'), pkg);
writeJson(path.join(ROOT, 'manifest.json'), manifest);
writeJson(path.join(ROOT, 'metadata.json'), metadata);

// 锁文件根版本同步，避免 npm ci 在校验根包版本时报不一致
const lockPath = path.join(ROOT, 'package-lock.json');
if (fs.existsSync(lockPath)) {
  const lock = readJson(lockPath);
  lock.version = target;
  if (lock.packages && lock.packages['']) lock.packages[''].version = target;
  writeJson(lockPath, lock);
}

const files = headerFiles();
for (const f of files) {
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines[0] = lines[0].replace(HEADER_RE, (m, prefix) => prefix + target);
  fs.writeFileSync(f, lines.join('\n'), 'utf8');
}

// 页面里对外的版本口径（页脚 / 设计系统徽标）
for (const rel of ['prototype/index.html', 'index.html']) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) continue;
  const txt = fs.readFileSync(p, 'utf8').replace(new RegExp(`v${current.replace(/\./g, '\\.')}`, 'g'), `v${target}`);
  fs.writeFileSync(p, txt, 'utf8');
}
console.log(`✅ 版本已同步为 ${target}（package/manifest/metadata + ${files.length} 个源码文件头 + 页面）`);
