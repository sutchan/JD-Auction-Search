// JD-Auction-Search/scripts/bump-version.js v1.6.28
// 版本 CLI：唯一可编辑源为根目录 VERSION（纯 x.y.z 文本）
//   node scripts/bump-version.js            读取 VERSION 并同步全部派生物
//   node scripts/bump-version.js --check    只读校验全部派生物与 VERSION 一致
//   node scripts/bump-version.js 1.6.28     写入 VERSION（格式/单调校验）后全量同步
const fs = require('fs');
const V = require('./version');

const arg = process.argv[2];

if (arg === '--check') {
  const { version, mismatches } = V.check();
  if (mismatches.length) {
    for (const m of mismatches) console.error(`❌ ${m}`);
    console.error(`❌ 版本一致性校验失败: ${mismatches.length} 处与 VERSION=${version} 不一致`);
    process.exit(1);
  }
  console.log(`✅ 版本一致性校验通过: ${version}（VERSION 为唯一源，全部派生物一致）`);
  process.exit(0);
}

if (arg) {
  if (!V.SEMVER.test(arg)) {
    console.error(`❌ 非法版本号 "${arg}"：要求 x.y.z（纯数字与点）`);
    process.exit(1);
  }
  const current = V.readVersion();
  if (V.compare(arg, current) < 0) {
    console.error(`❌ 禁止降级：${current} → ${arg}`);
    process.exit(1);
  }
  if (V.compare(arg, current) === 0) {
    console.log(`ℹ️ VERSION 已是 ${arg}，无需变更`);
    process.exit(0);
  }
  fs.writeFileSync(V.VERSION_FILE, arg + '\n', 'utf8');
}

const version = V.sync();
const { mismatches } = V.check();
if (mismatches.length) {
  for (const m of mismatches) console.error(`❌ ${m}`);
  console.error('❌ 同步后复核失败，请检查派生物清单');
  process.exit(1);
}
console.log(`✅ 已从 VERSION 同步全部派生物至 ${version}（JSON/文件头/HTML/README/spec/check_list）`);
