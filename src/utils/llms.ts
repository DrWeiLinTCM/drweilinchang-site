import { SITE } from '@/config';
import { COLLECTION_LABEL, getPublishedPosts, ymd, type PublishedPost } from '@/utils/posts';

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** 醫師與診所簡介（只使用 src/config.ts 與原 public/llms.txt 已有的資料） */
function header(): string {
  const lines: string[] = [];
  lines.push(`# ${SITE.doctor.fullName}`, '');
  lines.push('> 台北樂活中醫診所醫師。主治腸胃疾患、自律神經失調、腰部疼痛、頸部疼痛、全身關節疼痛。內科擅長以《傷寒論》經方治療，疼痛以現代解剖的乾針、針刀為主，輔以董氏奇穴與 AMCT 整脊。怕針族群亦可處理。', '');
  lines.push('## 醫師與診所', '');
  lines.push(`- 醫師：${SITE.doctor.fullName}（${SITE.doctor.nameEn}），${SITE.doctor.jobTitle}`);
  lines.push(`- 診所：${SITE.clinic.fullName}`);
  lines.push(`- 地址：${SITE.clinic.address}`);
  lines.push(`- 電話：${SITE.clinic.phone}`);
  lines.push(`- 簡介：${SITE.doctor.bio}`, '');
  lines.push('## 門診時間', '');
  for (const h of SITE.clinic.hoursSummary) lines.push(`- ${h}`);
  lines.push('- 週六、週日無門診', '');
  lines.push('## 主治項目', '');
  for (const g of SITE.specialties) {
    lines.push(`### ${g.group.replace('（腰）', '（腰部）').replace('（頸）', '（頸部）')}`);
    lines.push(g.items.map((i) => (i.label === '閃到腰' ? '急性腰挫傷（閃到腰）' : i.label)).join('、'), '');
  }
  lines.push('## 治療方式');
  lines.push(SITE.treatments.map((t) => (t.name === '小針刀' ? '針刀' : t.name)).join('、'), '');
  lines.push('## 重要連結', '');
  lines.push(`- [首頁](${SITE.url}/)`);
  lines.push(`- [關於醫師](${SITE.url}/about/)`);
  lines.push(`- [最新案例](${SITE.url}/cases/)`);
  lines.push(`- [健康知識](${SITE.url}/articles/)`);
  lines.push(`- [全文索引 llms-full.txt](${SITE.url}/llms-full.txt)`);
  lines.push(`- [網站地圖 sitemap.xml](${SITE.url}/sitemap.xml)`, '');
  lines.push('## 社群與其他平台', '');
  for (const u of SITE.doctor.sameAs) lines.push(`- ${u}`);
  lines.push('');
  return lines.join('\n');
}

const COPYRIGHT = '本站內容保留所有權利，引用請註明出處並附連結，其他使用請先取得授權。作者：張瑋麟中醫師（drweilin.com）。';

export async function buildLlmsTxt(): Promise<string> {
  const posts = await getPublishedPosts();
  const out: string[] = [header()];
  out.push(`## 文章列表（共 ${posts.length} 篇，新到舊）`, '');
  for (const p of posts) {
    out.push(`- [${oneLine(p.title)}](${p.absoluteUrl})（${ymd(p.publishDate)}｜${COLLECTION_LABEL[p.collection]}）：${oneLine(p.description)}${p.tags.length ? `｜標籤：${p.tags.join('、')}` : ''}`);
  }
  out.push('', COPYRIGHT, '');
  return out.join('\n');
}

function fullEntry(p: PublishedPost, n: number): string {
  const lines: string[] = [];
  lines.push('--------------------------------------------------------------------------------', '');
  lines.push(`## ${n}. ${oneLine(p.title)}`, '');
  lines.push(`- 網址：${p.absoluteUrl}`);
  lines.push(`- 分類：${COLLECTION_LABEL[p.collection]}（/${p.collection}/）`);
  lines.push(`- 發布日期：${ymd(p.publishDate)}`);
  if (p.updatedDate) lines.push(`- 更新日期：${ymd(p.updatedDate)}`);
  if (p.tags.length) lines.push(`- 標籤：${p.tags.join('、')}`);
  lines.push(`- 作者：${SITE.doctor.fullName}`);
  lines.push(`- 描述：${oneLine(p.description)}`);
  if (p.summary) lines.push(`- 摘要：${oneLine(p.summary)}`);
  lines.push('', '### 全文', '', p.body.trim(), '');
  return lines.join('\n');
}

export async function buildLlmsFullTxt(): Promise<string> {
  const posts = await getPublishedPosts();
  const out: string[] = [header()];
  out.push(`## 全文索引（共 ${posts.length} 篇，新到舊）`, '');
  posts.forEach((p, i) => out.push(fullEntry(p, i + 1)));
  out.push('--------------------------------------------------------------------------------', '', COPYRIGHT, '');
  return out.join('\n');
}
