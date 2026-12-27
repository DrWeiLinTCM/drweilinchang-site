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
