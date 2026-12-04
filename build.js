// JD-Auction-Search/build.js v1.6.22
// 构建入口：单一源码 → 两种产物
//   node build.js                    默认构建油猴单文件（releases/jd-auction-search.user.js）
//   node build.js --target=extension 构建浏览器扩展 zip（releases/jd-auction-search-v<ver>.zip）
//   node build.js --target=all       两种都构建
//   --no-preview 跳过产物预览
// 实现拆分见 scripts/build/{config,fs-utils,userscript,extension}.js
const path = require('path');
const C = require('./scripts/build/config');
const { verifyManifestScripts, buildUserScript } = require('./scripts/build/userscript');
const { buildExtension } = require('./scripts/build/extension');

async function run() {
  const { target, preview } = C.parseArgs(process.argv.slice(2));
  C.assertVersions();
  console.log(`🔨 正在构建（target=${target}，版本 ${C.VERSION}）...`);
  verifyManifestScripts();

  if (target === 'userscript' || target === 'all') {
    const out = buildUserScript();
    console.log(`\n✅ 油猴脚本: ${path.relative(C.ROOT, out.file)}（${out.sizeKB} KB）`);
  }

  if (target === 'extension' || target === 'all') {
    const zip = await buildExtension(preview);
    console.log(`✅ 扩展包: ${path.relative(C.ROOT, zip.file)}（${zip.sizeKB} KB）`);
  }

  console.log('\n🎉 构建完成');
}

run().catch((err) => {
  console.error('\n❌ 构建失败:', err.message);
  process.exitCode = 1;
});
