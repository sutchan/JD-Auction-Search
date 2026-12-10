#!/usr/bin/env node
// JD-Auction-Search/scripts/seo-page-audit.js v1.6.28
/**
 * 全站页面 SEO / GEO 审计（被 scripts/seo-audit.js 调用）
 * 逐页校验元信息、标题层级、结构化数据、可访问性地标、内链与抓取配置一致性。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const SITE = 'https://sutchan.github.io/JD-Auction-Search';
const PAGES = [
  { file: 'index.html', url: `${SITE}/`, ld: ['SoftwareApplication', 'FAQPage', 'WebSite'], geo: false },
  { file: 'install/index.html', url: `${SITE}/install/`, ld: ['HowTo', 'BreadcrumbList'], geo: true },
  { file: 'how-it-works/index.html', url: `${SITE}/how-it-works/`, ld: ['TechArticle', 'BreadcrumbList'], geo: true },
  { file: 'faq/index.html', url: `${SITE}/faq/`, ld: ['FAQPage', 'BreadcrumbList'], geo: true },
  { file: 'prototype/index.html', url: `${SITE}/prototype/`, ld: ['CollectionPage', 'BreadcrumbList'], geo: false },
];

const grab = (html, re) => ((html.match(re) || [])[1] || '').trim();

const ldTypesOf = (html) => {
  const out = [];
  for (const b of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const j = JSON.parse(b[1]);
      out.push(...[].concat(j['@graph'] || j).map((x) => (x && x['@type']) || '').flat());
    } catch (e) { out.push('INVALID_JSON'); }
  }
  return out;
};

const resolveHref = (pageFile, href) => {
  const clean = href.split('#')[0].split('?')[0];
  if (!clean || clean.startsWith('#') || /^[a-z]+:/i.test(clean) || clean.startsWith('//')) return null;
  const target = clean.startsWith('/')
    ? clean.slice(1)
    : path.posix.normalize(path.posix.join(path.posix.dirname(pageFile), clean));
  return target.endsWith('/') ? `${target}index.html` : target;
};

function auditPages(root) {
  const read = (p) => (fs.existsSync(path.join(root, p)) ? fs.readFileSync(path.join(root, p), 'utf8') : '');
  const has = (p) => fs.existsSync(path.join(root, p));
  const checks = [];
  const add = (id, weight, pass, detail) => checks.push({ id, weight, pass: Boolean(pass), detail });

  const reports = PAGES.map((p) => {
    const html = read(p.file);
    const problems = [];
    if (!html) return { file: p.file, html, problems: ['文件缺失'] };
    const t = grab(html, /<title>([^<]+)<\/title>/);
    if (t.length < 20 || t.length > 62) problems.push(`title ${t.length} 字符`);
    const d = grab(html, /<meta name="description" content="([^"]*)"/);
    if (d.length < 60 || d.length > 165) problems.push(`description ${d.length} 字符`);
    if (grab(html, /<html[^>]*\blang="([^"]+)"/) !== 'zh-CN') problems.push('lang 非 zh-CN');
    if (!/name="viewport" content="width=device-width/.test(html)) problems.push('缺 viewport');
    const canonical = grab(html, /<link rel="canonical" href="([^"]+)"/);
    if (canonical !== p.url) problems.push(`canonical ${canonical || '缺失'} ≠ ${p.url}`);
    const h1 = (html.match(/<h1[\s>]/g) || []).length;
    if (h1 !== 1) problems.push(`H1 数量 ${h1}`);
    const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
    if (levels[0] !== 1) problems.push('首个标题非 H1');
    const skips = levels.filter((lv, i) => i > 0 && lv - levels[i - 1] > 1);
    if (skips.length) problems.push(`标题跳级 ${skips.length} 处`);
    const types = ldTypesOf(html);
    if (!p.ld.every((x) => types.includes(x))) {
      problems.push(`JSON-LD 缺 ${p.ld.filter((x) => !types.includes(x)).join('/')}`);
    }
    if (!/class="skip-link"/.test(html)) problems.push('缺 skip-link');
    if (!/<main id="main"/.test(html)) problems.push('缺 main 地标');
    if (!/<link rel="stylesheet" href="[^"]*\.css"/.test(html)) problems.push('未外链 CSS');
    const bareImgs = [...html.matchAll(/<img\b[^>]*>/g)]
      .filter((m) => !/\bwidth="/.test(m[0]) || !/\bheight="/.test(m[0]));
    if (bareImgs.length) problems.push(`图片缺尺寸 ${bareImgs.length} 张`);
    const dead = [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)]
      .map((m) => resolveHref(p.file, m[1])).filter((x) => x && !has(x));
    if (dead.length) problems.push(`内链失效 ${[...new Set(dead)].join(',')}`);
    if (p.geo && (!/class="answer"/.test(html) || !/最后更新：20\d\d-\d\d-\d\d/.test(html))) {
      problems.push('缺 GEO 摘要块或更新日期');
    }
    return { file: p.file, title: t, description: d, problems };
  });

  for (const r of reports) {
    const id = `page:${r.file.replace(/\/index\.html$/, '').replace(/\.html$/, '') || 'root'}`;
    add(id, 10, r.problems.length === 0, r.problems.length ? r.problems.join('；') : '元信息/结构/内链全部通过');
  }

  const titles = reports.map((r) => r.title);
  const descs = reports.map((r) => r.description);
  add('site:unique-title', 3, new Set(titles).size === titles.length, `唯一标题 ${new Set(titles).size}/${titles.length}`);
  add('site:unique-description', 3, new Set(descs).size === descs.length, `唯一描述 ${new Set(descs).size}/${descs.length}`);

  const sitemap = read('sitemap.xml');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  const sitemapOk = locs.every((l) => l.endsWith('/'))
    && locs.length === PAGES.length
    && PAGES.every((p) => locs.includes(p.url));
  add('site:sitemap-html-only', 3, sitemapOk, `sitemap ${locs.length} 条，仅 HTML 页面且与清单一致`);

  const robots = read('robots.txt');
  add('site:robots-internal', 2, ['/docs/tasks.md', '/docs/check_list.md', '/tmp/'].every((x) => robots.includes(`Disallow: ${x}`)), 'robots 屏蔽内部任务与临时目录');
  const llms = read('llms.txt');
  add('site:llms-pages', 2, PAGES.every((p) => llms.includes(p.url)), 'llms.txt 覆盖全部页面');
  add('site:404-noindex', 3, /name="robots" content="noindex/.test(read('404.html')) && !locs.some((l) => l.endsWith('404.html')), '404 页面 noindex 且不入 sitemap');

  const webpFiles = ['docs/banner.webp', 'docs/screenshots/search.webp', 'docs/screenshots/empty.webp', 'docs/screenshots/history.webp'];
  const sizes = webpFiles.map((f) => (has(f) ? fs.statSync(path.join(root, f)).size : -1));
  const totalKb = sizes.reduce((s, n) => s + (n > 0 ? n : 0), 0);
  add('site:webp-budget', 3, sizes.every((n) => n > 0 && n < 204800) && totalKb < 614400, `WebP 合计 ${(totalKb / 1024).toFixed(0)} KB（4 张，单张 <200 KB）`);

  const landing = read('index.html');
  add('site:picture-fallback', 2, (landing.match(/type="image\/webp"/g) || []).length >= 4 && /<picture>/.test(landing), '首页 4 处 <picture> WebP 优先 + PNG 回退');

  return checks;
}

module.exports = { auditPages, PAGES, SITE };
