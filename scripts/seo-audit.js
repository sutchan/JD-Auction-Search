#!/usr/bin/env node
// JD-Auction-Search/scripts/seo-audit.js v1.6.28
/**
 * SEO / GEO 静态审计（v1.6.28）
 * 校验仓库页元信息、README 结构、社区文件、落地页元信息与 AI 可读资源。
 * 用法：node scripts/seo-audit.js [--json] [--advisory]
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { auditPages } = require('./seo-page-audit');

const ROOT = process.cwd();
const read = (p) => (fs.existsSync(path.join(ROOT, p)) ? fs.readFileSync(path.join(ROOT, p), 'utf8') : '');
const has = (p) => fs.existsSync(path.join(ROOT, p));
const checks = [];
const add = (id, weight, pass, detail) => checks.push({ id, weight, pass: Boolean(pass), detail });

const version = read('VERSION').trim();
const readme = read('README.md');
const readmeEn = read('README_EN.md');
const landing = read('index.html');
const meta = read('docs/seo/repo-meta.json');

// 1. About 描述与 Topics（以仓库内单一事实源校验，--remote 可再比对线上）
let repoMeta = null;
try { repoMeta = JSON.parse(meta); } catch (e) { repoMeta = null; }
const desc = (repoMeta && repoMeta.description) || '';
const topics = (repoMeta && Array.isArray(repoMeta.topics)) ? repoMeta.topics : [];
const coreTopics = ['jd-auction', 'userscript', 'browser-extension', 'chrome-extension', 'cross-page-aggregation'];
add('meta:file', 2, Boolean(repoMeta), 'docs/seo/repo-meta.json 可解析');
add('meta:description', 5, desc.length >= 40 && desc.length <= 350, `描述 ${desc.length} 字符（要求 40–350）`);
add('meta:keywords', 5, ['夺宝岛', '搜索', '油猴', '扩展'].every((k) => desc.includes(k)), '描述覆盖核心检索词');
add('meta:topics', 5, topics.length >= 12 && topics.length <= 20, `Topics ${topics.length} 个（要求 12–20）`);
add('meta:core-topics', 3, coreTopics.every((t) => topics.includes(t)), '核心 Topics 齐全');

// 2. README 结构与 GEO 要素
const h2 = (readme.match(/^## .+$/gm) || []).map((s) => s.replace(/^## /, '').trim());
const requiredH2 = ['项目速览', '项目简介', '核心功能', '安装', '使用说明', '示例', '工作原理', '常见问题', '相关链接', '贡献', '许可证'];
add('readme:sections', 8, requiredH2.every((h) => h2.includes(h)), `H2 段落 ${h2.length} 个`);
add('readme:definition', 5, /京东夺宝岛[^。]{0,80}(搜索|聚合)/.test(readme.slice(0, 600)), '首屏含一句话定义');
const faqCount = (readme.match(/^### .+[？?]\s*$/gm) || []).length;
add('readme:faq', 6, faqCount >= 9, `问答式 FAQ ${faqCount} 条（要求 ≥9）`);
const readmeLinks = ['./LICENSE', './.github/CONTRIBUTING.md', './.github/CODE_OF_CONDUCT.md', './CHANGELOG.md', './index.html', 'releases/jd-auction-search.user.js'];
add('readme:links', 4, readmeLinks.every((l) => readme.includes(l)), '许可证/贡献/行为准则/日志/主页/产物链接齐全');
const factVersion = (readme.match(/\| 当前版本 \| v?([0-9.]+) \|/) || [])[1];
add('readme:version', 3, factVersion === version, `速览版本 ${factVersion || '缺失'} / VERSION ${version}`);
const keywordTerms = ['京东夺宝岛', '跨页聚合', '油猴', 'Tampermonkey', '浏览器扩展', 'Chrome', 'MV3', '实时过滤', '接口', 'DOM', '搜索历史', '拍卖'];
const hitTerms = keywordTerms.filter((k) => readme.includes(k));
add('readme:keywords', 4, hitTerms.length >= 10, `关键词覆盖 ${hitTerms.length}/12`);
const banned = ['全网最强', '最好用', '100% 准确', '秒杀一切', '绝对第一'];
add('readme:no-hype', 3, !banned.some((w) => readme.includes(w)), '无不可验证营销词');

// 3. 英文 README 对齐
const h2en = (readmeEn.match(/^## .+$/gm) || []).map((s) => s.replace(/^## /, '').trim());
const requiredEn = ['Overview', 'Core Features', 'Installation', 'Usage', 'Examples', 'How It Works', 'FAQ', 'Links', 'Contributing', 'License'];
add('readme-en:sections', 5, requiredEn.every((h) => h2en.includes(h)), `英文 H2 段落 ${h2en.length} 个`);
add('readme-en:faq', 3, (readmeEn.match(/^### .+[？?]\s*$/gm) || []).length >= 9, '英文 FAQ ≥9 条');

// 4. 社区健康文件
add('community:license', 4, /MIT License/.test(read('LICENSE')), 'MIT 许可证文件');
add('community:contributing', 3, has('.github/CONTRIBUTING.md') && !/176 断言|manifest\.json 的 version/.test(read('.github/CONTRIBUTING.md')), '贡献指南且无过期口径');
add('community:coc', 3, has('.github/CODE_OF_CONDUCT.md'), '行为准则');
add('community:security', 2, /私密|Security Advisory|security\/advisories/i.test(read('.github/SECURITY.md')), '安全报告路径可执行');
add('community:templates', 2, has('.github/ISSUE_TEMPLATE/bug_report.md') && has('.github/PULL_REQUEST_TEMPLATE.md'), 'Issue/PR 模板');

// 5. 落地页元信息
const title = (landing.match(/<title>([^<]+)<\/title>/) || [])[1] || '';
const htmlDesc = (landing.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
add('landing:title', 4, title.length >= 20 && title.length <= 60, `标题 ${title.length} 字符`);
add('landing:description', 3, htmlDesc.length >= 60 && htmlDesc.length <= 160, `描述 ${htmlDesc.length} 字符`);
add('landing:canonical', 2, /rel="canonical"/.test(landing), 'canonical');
add('landing:og', 4, ['og:title', 'og:description', 'og:image', 'og:url', 'og:type'].every((p) => landing.includes(`property="${p}"`)), 'Open Graph 完整');
add('landing:twitter', 2, /name="twitter:card"/.test(landing), 'Twitter Card');
add('landing:h1', 2, (landing.match(/<h1[\s>]/g) || []).length === 1, '唯一 H1');
let ldTypes = [];
const ldBlocks = [...landing.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
for (const b of ldBlocks) { try { const j = JSON.parse(b[1]); ldTypes = ldTypes.concat([].concat(j['@graph'] || j).map((x) => x && x['@type'])); } catch (e) { ldTypes = []; } }
add('landing:jsonld', 4, ['SoftwareApplication', 'FAQPage'].every((t) => ldTypes.includes(t)), `JSON-LD 类型 ${ldTypes.join('/') || '无'}`);

// 6. 生成式引擎可读资源
const llms = read('llms.txt');
add('geo:llms', 4, /^# .+\n\n> /m.test(llms) && ['## 项目', '## 安装', '## 常见问题', '## 链接'].every((s) => llms.includes(s)), 'llms.txt 结构完整');
add('geo:robots', 2, /Sitemap:/i.test(read('robots.txt')) && /GPTBot/i.test(read('robots.txt')), 'robots.txt 声明 Sitemap 与 AI 爬虫');
const sitemap = read('sitemap.xml');
add('geo:sitemap', 2, (sitemap.match(/<loc>/g) || []).length >= 4, 'sitemap ≥4 条 URL');
add('geo:citation', 2, /cff-version/.test(read('CITATION.cff')), 'CITATION.cff');
const wikiFiles = has('docs/seo/wiki') ? fs.readdirSync(path.join(ROOT, 'docs/seo/wiki')).filter((f) => f.endsWith('.md')) : [];
add('geo:wiki', 3, wikiFiles.length >= 7, `Wiki 源文件 ${wikiFiles.length} 篇（要求 ≥7）`);
const releaseNotes = read(`docs/releases/v${version}.md`);
add('geo:release-notes', 2, releaseNotes.length > 1500 && ['## 安装', '## 相关链接'].every((s) => releaseNotes.includes(s)), '结构化 Release 说明（含安装与链接）');

// 7. 社交预览图（1280×640，JPEG <1MB）
let social = null;
try {
  const buf = fs.readFileSync(path.join(ROOT, 'docs/social-preview-1280x640.jpg'));
  let dim = null;
  for (let i = 2; i < buf.length - 8; ) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xC0 && marker <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marker)) {
      dim = { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
      break;
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  social = dim ? { w: dim.w, h: dim.h, bytes: buf.length } : null;
} catch (e) { social = null; }
add('social:image', 3, social && social.w === 1280 && social.h === 640 && social.bytes < 1048576, social ? `${social.w}×${social.h}, ${(social.bytes / 1024).toFixed(0)} KB` : '缺失');

// 8. 变更日志版本一致
const topVersion = (read('CHANGELOG.md').match(/^## v([0-9.]+)/m) || [])[1];
add('changelog:version', 2, topVersion === version, `CHANGELOG 顶部 ${topVersion || '缺失'} / VERSION ${version}`);

// 9. 全站页面：逐页元信息、结构与抓取一致性（实现见 scripts/seo-page-audit.js）
checks.push(...auditPages(ROOT));

const total = checks.reduce((s, c) => s + c.weight, 0);
const passed = checks.filter((c) => c.pass).reduce((s, c) => s + c.weight, 0);
const score = Math.round((passed / total) * 100);
const jsonMode = process.argv.includes('--json');
const advisory = process.argv.includes('--advisory');

if (jsonMode) {
  console.log(JSON.stringify({ score, version, checks }, null, 2));
} else {
  console.log('SEO / GEO 审计 · v' + version);
  for (const c of checks) console.log(`${c.pass ? '✅' : '❌'} ${c.id.padEnd(22)} ${c.detail}`);
  console.log('----------------------------------------');
  console.log(`得分 ${score} / 100（权重 ${passed}/${total}）`);
}
if (!advisory && score < 100) process.exitCode = 1;
