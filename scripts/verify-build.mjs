import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const read = (file) => readFile(path.join(dist, file), 'utf8');
const index = JSON.parse(await read('search-index.json'));
assert(Array.isArray(index) && index.length > 0, 'Search must publish a JSON index.');
const urls = new Set();
for (const item of index) {
  assert(['案例', '知識'].includes(item.type));
  assert.equal(typeof item.title, 'string');
  assert.equal(typeof item.description, 'string');
  assert(Array.isArray(item.tags) && item.tags.every((tag) => typeof tag === 'string'));
  assert.match(item.url, /^\/(cases|articles)\/[^?#]+\/$/);
  assert(!urls.has(item.url), `Duplicate search result: ${item.url}`);
  urls.add(item.url);
  const html = await read(`${item.url.slice(1)}index.html`);
  assert.match(html, /rel="author"/, `Missing visible author: ${item.url}`);
  const references = html.match(/<section[^>]*aria-labelledby="references-heading"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert(references, `Missing reference section: ${item.url}`);
  assert.match(references, /href="https:\/\//, `Missing source link: ${item.url}`);
  if (item.type === '案例') assert(html.includes('如何閱讀這篇醫案'), `Missing case context: ${item.url}`);
  const articleData = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((match) => JSON.parse(match[1])['@graph'] || [])
    .find((node) => node['@type'] === 'Article');
  assert(articleData && articleData.dateModified >= articleData.datePublished, `Invalid article dates: ${item.url}`);
}
for (const collection of ['cases', 'articles']) {
  const entries = await readdir(path.join(dist, collection), { withFileTypes: true });
  for (const entry of entries.filter((entry) => entry.isDirectory() && entry.name !== 'tag')) {
    assert(urls.has(`/${collection}/${entry.name}/`), `Published page missing from search: ${entry.name}`);
  }
}
const about = await read('about/index.html');
assert(!about.includes('[object Object]'), 'Specialties must show readable labels.');
assert(!about.includes('請填寫'), 'The public profile must not show unfinished fields.');
assert(about.includes('腸躁症') && about.includes('膏肓痛'));
const home = await read('index.html');
assert.match(home, /aria-label="搜尋醫案與健康知識"/);
assert(home.includes('看診') && home.includes('無門診'));
assert(home.includes('13:00-16:30') && home.includes('午診：週一、週二、週三 13:00–16:30'), 'Home must show updated clinic hours.');
assert(!home.includes('自 11/9 起') && !home.includes('11/9') && !home.includes('＊週一午診'), 'Home must not show the removed Monday start-date note.');
assert(!home.includes('13:30'), 'Home must not show obsolete clinic hours.');
const homeGraph = [...home.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .flatMap((match) => JSON.parse(match[1])['@graph'] || []);
const clinic = homeGraph.find((node) => node['@type'] === 'MedicalClinic');
assert(clinic, 'Home JSON-LD must contain a MedicalClinic.');
assert.deepEqual(clinic.openingHoursSpecification, [
  { '@type': 'OpeningHoursSpecification', dayOfWeek: ['https://schema.org/Monday', 'https://schema.org/Tuesday', 'https://schema.org/Wednesday'], opens: '13:00', closes: '16:30' },
  { '@type': 'OpeningHoursSpecification', dayOfWeek: ['https://schema.org/Tuesday', 'https://schema.org/Wednesday', 'https://schema.org/Thursday', 'https://schema.org/Friday'], opens: '17:00', closes: '20:30' },
], 'Clinic structured hours must match the confirmed schedule.');
const notFound = await read('404.html');
assert(notFound.includes('找不到這個頁面'));
assert.match(notFound, /name="robots" content="noindex, follow"/);
assert(!(await read('sitemap.xml')).includes('/404'));

async function checkAssets(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) await checkAssets(filename);
    else if (entry.name.endsWith('.html')) {
      const html = await readFile(filename, 'utf8');
      for (const [, src] of html.matchAll(/<img\b[^>]*\bsrc="(\/[^"]+)"/g)) {
        await access(path.join(dist, decodeURIComponent(src.split(/[?#]/)[0])));
      }
      for (const [, src] of html.matchAll(/url\(['"]?(\/[^'"\)]+)['"]?\)/g)) {
        await access(path.join(dist, decodeURIComponent(src.split(/[?#]/)[0])));
      }
    }
  }
}
await checkAssets(dist);
// Security and copyright hardening (2026-12-27)
const headersFile = await read('_headers');
assert(!/Content-Security-Policy-Report-Only/i.test(headersFile), '_headers must not keep the report-only CSP.');
const enforcedCsp = headersFile.match(/^\s+Content-Security-Policy:\s*(.+)$/m)?.[1] ?? '';
for (const directive of ["default-src 'self'", "script-src 'self' 'unsafe-inline'", 'https://fonts.googleapis.com', 'https://fonts.gstatic.com', "connect-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"]) {
  assert(enforcedCsp.includes(directive), 'Enforced CSP missing: ' + directive);
}
assert.match(headersFile, /^\s+X-Frame-Options:\s*DENY\s*$/m, '_headers must send X-Frame-Options: DENY.');
assert(!/X-Frame-Options:\s*SAMEORIGIN/i.test(headersFile), '_headers must not allow SAMEORIGIN framing.');
assert.match(headersFile, /^\s+Cross-Origin-Opener-Policy:\s*same-origin\s*$/m, '_headers must send COOP same-origin.');
assert.match(headersFile, /^\s+Strict-Transport-Security:\s*max-age=31536000/m, '_headers must keep HSTS.');
assert.match(headersFile, /^\s+X-Content-Type-Options:\s*nosniff\s*$/m);
assert.match(headersFile, /^\s+Referrer-Policy:\s*strict-origin-when-cross-origin\s*$/m);
assert.match(headersFile, /^\s+Permissions-Policy:\s*camera=\(\)/m);
const imagesRule = headersFile.match(/^\/images\/\*\s*\n((?:\s+\S.*\n?)+)/m)?.[1] ?? '';
assert.match(imagesRule, /Cross-Origin-Resource-Policy:\s*same-site/, '/images/* must send Cross-Origin-Resource-Policy: same-site.');
const footerNotice = '保留所有權利，未經授權禁止轉載，引用請附出處連結';
const articleNotice = '本文內容保留所有權利，未經授權禁止轉載，引用請註明出處並附原文連結。';
const copyrightNotice = '© 2026 張瑋麟中醫師（drweilin.com），保留所有權利，未經授權禁止轉載，引用請附出處連結。';
const graphOf = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1])['@graph'] || []);
const assertCopyright = (node, where) => {
  assert(node, 'Missing JSON-LD node: ' + where);
  assert.equal(node.copyrightHolder?.['@id'], 'https://drweilin.com/#person', 'copyrightHolder: ' + where);
  assert.equal(node.copyrightYear, 2026, 'copyrightYear: ' + where);
  assert.equal(node.copyrightNotice, copyrightNotice, 'copyrightNotice: ' + where);
};
for (const item of index) {
  const html = await read(item.url.slice(1) + 'index.html');
  assert(html.includes(articleNotice), 'Missing article copyright notice: ' + item.url);
  const footer = html.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? '';
  assert(footer.includes(footerNotice), 'Missing footer copyright notice: ' + item.url);
  const graph = graphOf(html);
  assertCopyright(graph.find((n) => n['@type'] === 'Article'), 'Article ' + item.url);
  assertCopyright(graph.find((n) => n['@type'] === 'WebSite'), 'WebSite ' + item.url);
}
for (const page of ['index.html', 'about/index.html', 'cases/index.html', 'articles/index.html']) {
  const html = await read(page);
  assert((html.match(/<footer[\s\S]*?<\/footer>/)?.[0] ?? '').includes(footerNotice), 'Missing footer copyright notice: ' + page);
  assertCopyright(graphOf(html).find((n) => n['@type'] === 'WebSite'), 'WebSite ' + page);
}
assert.equal(index.length, 39, 'Search index must list all 39 posts.');

console.log(`Verified ${index.length} searchable posts, source links, case context, article dates, author links, local images, profile, custom 404, security headers, and copyright notices.`);

// SEO / AIEO upgrade (2026-12-28)
{
  const SITE_URL = 'https://drweilin.com';
  const postUrls = index.map((item) => item.url);
  assert.equal(postUrls.length, 39, 'Expected 39 published posts.');

  // llms.txt / llms-full.txt
  const llms = await read('llms.txt');
  const llmsFull = await read('llms-full.txt');
  assert(llms.trim().length > 0 && llmsFull.trim().length > 0, 'llms files must be non-empty.');
  for (const u of postUrls) {
    assert(llms.includes(`(${SITE_URL}${u})`), `llms.txt missing ${u}`);
    assert(llmsFull.includes(`網址：${SITE_URL}${u}`), `llms-full.txt missing ${u}`);
  }
  assert.equal((llms.match(/\]\(https:\/\/drweilin\.com\/(cases|articles)\/[^)]+\)/g) || []).length, 39, 'llms.txt must list exactly 39 posts.');
  assert(llms.includes(`${SITE_URL}/llms-full.txt`), 'llms.txt must link to llms-full.txt.');
  for (const h of ['午診：週一、週二、週三 13:00–16:30', '晚診：週二至週五 17:00–20:30']) assert(llms.includes(h), 'llms.txt missing hours: ' + h);
  assert(llmsFull.length > llms.length * 3, 'llms-full.txt should contain full article bodies.');
  assert((llmsFull.match(/^### 全文$/gm) || []).length === 39, 'llms-full.txt must include 39 full-text sections.');
  // body content check: a distinctive sentence from the newest case body must appear
  const { readFile: rf } = await import('node:fs/promises');
  const srcRoot = fileURLToPath(new URL('../src/content/', import.meta.url));
  for (const [dir, id] of [['cases', 'occipital-neuralgia-acupotomy'], ['articles', 'neiguan-acupoint-stomach'], ['cases', 'dong-acupuncture-gaohuang-elbow-pain']]) {
    const md = await rf(path.join(srcRoot, dir, id + '.md'), 'utf8');
    const body = md.replace(/^---[\s\S]*?\n---\n/, '');
    const line = body.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !l.startsWith('!')).sort((a, b) => b.length - a.length)[0];
    assert(line && line.length >= 10, 'No body line found in source: ' + id);
    assert(line && llmsFull.includes(line), `llms-full.txt missing body text of ${id}`);
  }

  // robots.txt
  const robots = await read('robots.txt');
  for (const bot of ['Claude-SearchBot', 'Perplexity-User', 'OAI-SearchBot', 'PerplexityBot', 'GPTBot', 'ClaudeBot', 'Google-Extended']) {
    assert(new RegExp(`User-agent: ${bot}\\s*\\nAllow: /`).test(robots), `robots.txt must allow ${bot}`);
  }
  assert(!/^\s*Disallow:\s*\/\s*$/m.test(robots), 'robots.txt must not disallow /.');
  assert(!/^\s*Disallow:/m.test(robots), 'robots.txt must not contain any Disallow.');
  assert(robots.includes('Sitemap: https://drweilin.com/sitemap.xml'), 'robots.txt must keep the sitemap.');

  // default OG image
  await access(path.join(dist, 'images/og-default.png'));
  const png = await readFile(path.join(dist, 'images/og-default.png'));
  assert.equal(png.readUInt32BE(16), 1200, 'og-default.png width must be 1200');
  assert.equal(png.readUInt32BE(20), 630, 'og-default.png height must be 630');

  const meta = (html, attr, key) => html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`))?.[1];
  const checkSocial = (html, where) => {
    const og = meta(html, 'property', 'og:image');
    assert(og && og.startsWith(SITE_URL + '/'), `og:image missing or not absolute: ${where}`);
    assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image', 'twitter:card: ' + where);
    const tw = meta(html, 'name', 'twitter:image');
    assert(tw && tw.startsWith(SITE_URL + '/'), `twitter:image missing: ${where}`);
    assert(meta(html, 'property', 'og:image:alt'), 'og:image:alt missing: ' + where);
    assert.equal(meta(html, 'property', 'og:locale'), 'zh_TW', 'og:locale: ' + where);
    return og;
  };
  for (const page of ['index.html', 'about/index.html', 'cases/index.html', 'articles/index.html']) {
    const og = checkSocial(await read(page), page);
    assert.equal(og, SITE_URL + '/images/og-default.png', 'Non-post page should use default OG image: ' + page);
  }
  const homeGraph2 = graphOf(home);
  const person = homeGraph2.find((n) => Array.isArray(n['@type']) && n['@type'].includes('Physician'));
  assert(person && person['@type'].includes('Person') && person['@id'] === SITE_URL + '/#person', 'Author entity must be Person + Physician.');

  const pageExists = async (u) => { try { await access(path.join(dist, u.slice(1), 'index.html')); return true; } catch { return false; } };
  for (const u of postUrls) {
    const html = await read(u.slice(1) + 'index.html');
    const og = checkSocial(html, u);
    const graph = graphOf(html);
    const author = graph.find((n) => n['@id'] === SITE_URL + '/#person');
    assert(author && [].concat(author['@type']).includes('Physician'), 'Physician missing: ' + u);
    const art = graph.find((n) => n['@type'] === 'Article');
    assert(art, 'Article missing: ' + u);
    assert.equal(art.image, og, 'Article image must match og:image: ' + u);
    assert(art.image.startsWith(SITE_URL + '/'), 'Article image not absolute: ' + u);
    await access(path.join(dist, art.image.slice(SITE_URL.length + 1)));
    assert.equal(art.publisher?.['@id'], SITE_URL + '/#person', 'publisher: ' + u);
    assert.equal(art.mainEntityOfPage?.['@id'], SITE_URL + u, 'mainEntityOfPage: ' + u);
    assert.equal(art.isPartOf?.['@id'], SITE_URL + '/#website', 'isPartOf: ' + u);
    assert(typeof art.keywords === 'string' && art.keywords.length > 0, 'keywords: ' + u);
    assert(art.copyrightNotice === copyrightNotice, 'Article copyrightNotice: ' + u);
    const wp = graph.find((n) => n['@type'] === 'MedicalWebPage');
    assert(wp && wp['@id'] === SITE_URL + u + '#webpage' && wp.mainEntity?.['@id'] === art['@id'], 'MedicalWebPage: ' + u);
    const bc = graph.find((n) => n['@type'] === 'BreadcrumbList');
    const isCase = u.startsWith('/cases/');
    assert(bc && bc.itemListElement.length === 3, 'BreadcrumbList: ' + u);
    assert.equal(bc.itemListElement[0].item, SITE_URL + '/', 'breadcrumb home: ' + u);
    assert.equal(bc.itemListElement[1].item, SITE_URL + (isCase ? '/cases/' : '/articles/'), 'breadcrumb section: ' + u);
    assert.equal(bc.itemListElement[1].name, isCase ? '最新案例' : '健康知識', 'breadcrumb section name: ' + u);
    assert.equal(bc.itemListElement[2].item, SITE_URL + u, 'breadcrumb self: ' + u);
    assert(!JSON.stringify(graph).includes('FAQPage'), 'FAQPage must not be added: ' + u);

    const rel = html.match(/<section[^>]*class="related-posts"[\s\S]*?<\/section>/)?.[0];
    assert(rel && rel.includes('相關醫案／延伸閱讀'), 'Related posts section missing: ' + u);
    const links = [...rel.matchAll(/<a class="related-posts__link" href="([^"]+)"/g)].map((m) => m[1]);
    assert(links.length >= 3 && links.length <= 4, `Related posts must be 3-4, got ${links.length}: ${u}`);
    assert.equal(new Set(links).size, links.length, 'Duplicate related links: ' + u);
    for (const l of links) {
      assert(l !== u, 'Related posts must not link to itself: ' + u);
      assert(/^\/(cases|articles)\/[^/]+\/$/.test(l), 'Bad related link ' + l);
      assert(await pageExists(l), `Broken related link ${l} on ${u}`);
      if (!u.endsWith('/sample-article/')) assert(!l.endsWith('/sample-article/'), 'sample-article should not be recommended: ' + u);
    }
  }
  console.log('Verified SEO/AIEO: llms.txt, llms-full.txt, robots.txt AI crawlers, default OG image, social tags, Physician/MedicalWebPage/BreadcrumbList JSON-LD, related posts.');
}

// --- Plan A UI Redesign verification ---
{
  const forbiddenEmojis = ['🫁', '🧠', '🦴', '💆', '💪', '📍', '🕐', '🕒', '📋', '📖', '🩹'];
  for (const page of ['index.html', 'cases/index.html', 'articles/index.html', 'about/index.html']) {
    const html = await read(page);
    for (const em of forbiddenEmojis) {
      assert(!html.includes(em), `Forbidden system emoji ${em} found in ${page}`);
    }
  }
  const initialCardMatches = home.match(/data-initial="true"/g) || [];
  assert.equal(initialCardMatches.length, 6, `Home must show 6 initial latest case cards, got ${initialCardMatches.length}`);
  assert((home.match(/class="filter-pill/g) || []).length >= 4, 'Home must have category filter buttons.');
  assert((home.match(/class="hero-chip"/g) || []).length >= 5, 'Home must have popular symptom chips.');

  const casesListHtml = await read('cases/index.html');
  const articlesListHtml = await read('articles/index.html');
  assert(!casesListHtml.includes('post-card__media--typo'), 'All cases now have cover images; no typographic fallback expected on /cases/.');
  assert(!articlesListHtml.includes('post-card__media--typo'), 'All articles now have cover images; no typographic fallback expected on /articles/.');
  for (const item of index) {
    assert(typeof item.cover === 'string' && item.cover.startsWith('/images/posts/'), 'Missing cover in search-index for ' + item.url);
  }

  for (const item of index) {
    const html = await read(`${item.url.slice(1)}index.html`);
    assert(html.includes('aria-label="麵包屑導覽"'), `Missing breadcrumb nav on ${item.url}`);
  }
  console.log('Verified Plan A UI redesign: 0 system emojis, 6 initial home cards, category filters, symptom chips, editorial covers, breadcrumbs on all 39 posts.');
}

// --- UI Polish & Positioning verification (feat/ui-polish-20261228) ---
{
  const expectedHeroDesc = '台北樂活中醫診所｜急慢性疼痛・小針刀・乾針';
  const expectedBio = '我是瑋麟醫師，專注於肌肉、肌筋膜與神經相關的急慢性疼痛治療。臨床上我喜歡以結合現代解剖的小針刀與乾針處理軟組織問題，並搭配董氏奇穴從體質改善疼痛。';
  const expectedFilters = ['全部案例', '針刀・乾針', '董氏針灸', '經方內科'];

  assert(home.includes(expectedHeroDesc), 'Home missing exact Hero subtitle.');
  const aboutHtml = await read('about/index.html');
  assert(aboutHtml.includes(expectedBio), '/about missing exact verbatim doctor bio.');

  // Zero AMCT / 怕針 / 無痛中醫 on /about and on Home site chrome/sections (excluding untouched case cards in #homeCasesGrid)
  const homeWithoutCaseCards = home.replace(/<div class="post-grid" id="homeCasesGrid">[\s\S]*?<\/div>\s*<div style="text-align:center;">/, '');
  for (const [label, html] of [['index.html (site chrome & sections)', homeWithoutCaseCards], ['about/index.html', aboutHtml]]) {
    assert(!/AMCT|怕針|無痛中醫/i.test(html), `Forbidden term (AMCT/怕針/無痛中醫) found in ${label}`);
  }

  // Approved clinic hours preserved on /about
  assert(aboutHtml.includes('13:00') && aboutHtml.includes('16:30') && aboutHtml.includes('17:00') && aboutHtml.includes('20:30'), '/about missing approved clinic hours.');

  // llms.txt & llms-full.txt header/profile checks
  const llmsTxt = await read('llms.txt');
  const llmsFullTxt = await read('llms-full.txt');
  const llmsHeader = llmsTxt.split('## 文章列表')[0];
  const llmsFullHeader = llmsFullTxt.split('## 全文索引')[0];
  for (const [name, headerText] of [['llms.txt header', llmsHeader], ['llms-full.txt header', llmsFullHeader]]) {
    assert(headerText.includes(expectedHeroDesc), `${name} missing exact Hero subtitle.`);
    assert(headerText.includes(expectedBio), `${name} missing exact verbatim doctor bio.`);
    assert(!/AMCT|怕針|無痛中醫/i.test(headerText), `${name} must not contain AMCT/怕針/無痛中醫.`);
  }

  // Home specialty order: 頸 -> 腰 -> 全身 -> 腸胃 -> 自律神經
  const specOrder = ['疼痛治療（頸）', '疼痛治療（腰）', '疼痛治療（全身）', '腸胃疾患', '自律神經失調'];
  let prevIdx = -1;
  for (const title of specOrder) {
    const pos = home.indexOf(`<h3 class="spec-card__title">${title}</h3>`);
    assert(pos > prevIdx, `Home specialty card out of order or missing: ${title}`);
    prevIdx = pos;
  }

  // Unified category filter order on both Home and /cases/
  const casesListHtml = await read('cases/index.html');
  assert(casesListHtml.includes('id="casesFilterCount"'), '/cases/ missing dynamic count #casesFilterCount.');
  for (const [label, html] of [['index.html', home], ['cases/index.html', casesListHtml]]) {
    const pills = [...html.matchAll(/<button[^>]*class="filter-pill[^"]*"[^>]*>\s*([^<]+?)\s*<\/button>/g)].map((m) => m[1].trim());
    assert.deepEqual(pills, expectedFilters, `Filter order mismatch on ${label}: got ${JSON.stringify(pills)}`);
  }

  // All 39 post pages have reading time and reading progress bar
  for (const item of index) {
    const html = await read(`${item.url.slice(1)}index.html`);
    assert(/約 \d+ 分鐘閱讀/.test(html), `Missing reading time on ${item.url}`);
    assert(html.includes('id="readingProgress"') && html.includes('id="readingProgressBar"'), `Missing reading progress bar on ${item.url}`);
  }

  console.log('Verified UI polish & positioning: exact copy, 0 AMCT/怕針 on Home/about/llms header, 3+2 specialty order, unified 4-category filters, reading time & progress bar on all 39 posts.');
}

// --- Home Search Button Plan A verification ---
{
  const casesListHtml = await read('cases/index.html');
  assert(casesListHtml.includes('id="casesSearchBar"'), '/cases/ missing #casesSearchBar.');
  assert(casesListHtml.includes('id="casesSearchClear"'), '/cases/ missing #casesSearchClear.');
  assert(casesListHtml.includes('id="casesSearchGrid"'), '/cases/ missing #casesSearchGrid.');
  assert(casesListHtml.includes('id="casesSearchEmpty"'), '/cases/ missing #casesSearchEmpty.');
  console.log('Verified Home Search Button Plan A markup on /cases/.');
}
