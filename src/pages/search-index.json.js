import { getCollection } from 'astro:content';

const fmtDate = (d) =>
  d.toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' });

export async function GET() {
  const cases = await getCollection('cases', ({ data }) => !data.draft);
  const articles = await getCollection('articles', ({ data }) => !data.draft);
  const combined = [
    ...cases.map((p) => ({
      sortTime: p.data.publishDate.getTime(),
      type: '案例',
      title: p.data.title,
      description: p.data.description,
      tags: p.data.tags,
      url: `/cases/${p.id}/`,
      date: fmtDate(p.data.publishDate),
      cover: p.data.cover || '',
      coverAlt: p.data.coverAlt || '',
    })),
    ...articles.map((p) => ({
      sortTime: p.data.publishDate.getTime(),
      type: '知識',
      title: p.data.title,
      description: p.data.description,
      tags: p.data.tags,
      url: `/articles/${p.id}/`,
      date: fmtDate(p.data.publishDate),
      cover: p.data.cover || '',
      coverAlt: p.data.coverAlt || '',
    })),
  ]
    .sort((a, b) => b.sortTime - a.sortTime)
    .map(({ sortTime: _sortTime, ...item }) => item);

  return new Response(JSON.stringify(combined), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
