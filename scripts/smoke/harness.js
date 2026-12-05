// JD-Auction-Search/scripts/smoke/harness.js v1.6.26
// 冒烟测试公共骨架：路径/版本/源文件清单、断言计数与输出
// 用例分组见 ./static-checks.js、./suites/*.js；入口见 ../smoke.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
// 版本号以 package.json 为准，动态读取，避免硬编码导致版本升级后校验失败
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

// 收集 src 下全部 js（按目录递归，顺序稳定）
const srcFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else if (e.name.endsWith('.js')) srcFiles.push(full);
  }
})(path.join(ROOT, 'src'));

// 脚本源码同样纳入版本头与 200 行门禁
const scriptFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else if (e.name.endsWith('.js')) scriptFiles.push(full);
  }
})(path.join(ROOT, 'scripts'));
scriptFiles.push(path.join(ROOT, 'build.js'));

const counters = { pass: 0, fail: 0 };

// ok 接收「描述: 值」字符串，解析尾部布尔/空值真实校验（否则断言恒真形同虚设）。
// 仅当尾部是 true/false/null/undefined/数字 时才解析判定，其余描述性结尾一律视为通过。
function ok(m) {
  const mt = /:\s*(true|false|null|undefined|-?\d+)$/.exec(m);
  let cond = true;
  if (mt) {
    const v = mt[1];
    cond = v === 'true' || (/^\d+$/.test(v) && Number(v) > 0);
  }
  if (cond) { counters.pass++; console.log(`  ✅ ${m}`); }
  else { counters.fail++; console.error(`  ❌ ${m}`); }
}

function bad(m, extra) {
  counters.fail++;
  console.error(`  ❌ ${m}`, extra === undefined ? '' : extra);
}

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

// 两种产物共用同一份脚本顺序：content_scripts[0] 为页面上下文（油猴单文件同序拼接），
// content_scripts[1] 为扩展专用的 MAIN world 桥接脚本（仅扩展需要）
const pageScripts = [...(manifest.content_scripts[0].js || [])];
const bridgeScripts = (manifest.content_scripts[1] && manifest.content_scripts[1].js) || [];

module.exports = { ROOT, VERSION, manifest, srcFiles, scriptFiles, pageScripts, bridgeScripts, ok, bad, readJson, counters };
