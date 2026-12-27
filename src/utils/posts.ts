import { getCollection } from 'astro:content';
import { SITE } from '@/config';

export type PostCollection = 'cases' | 'articles';

export interface PublishedPost {
  collection: PostCollection;
  id: string;
  url: string;
  absoluteUrl: string;
  title: string;
  description: string;
  summary?: string;
  tags: string[];
  publishDate: Date;
  updatedDate?: Date;
  cover?: string;
  body: string;
}

export const COLLECTION_LABEL: Record<PostCollection, string> = { cases: '案例分享', articles: '健康知識' };

/** YYYY-MM-DD（frontmatter 日期以 UTC 解析，直接取 ISO 日期） */
export const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** 全部已發布文章（cases + articles，排除 draft），新到舊排序 */
export async function getPublishedPosts(): Promise<PublishedPost[]> {
  const [cases, articles] = await Promise.all([
    getCollection('cases', ({ data }) => !data.draft),
    getCollection('articles', ({ data }) => !data.draft),
  ]);
  const map = (collection: PostCollection) => (p: (typeof cases)[number] | (typeof articles)[number]): PublishedPost => ({
    collection,
    id: p.id,
    url: `/${collection}/${p.id}/`,
    absoluteUrl: `${SITE.url}/${collection}/${p.id}/`,
    title: p.data.title,
    description: p.data.description,
    summary: p.data.summary,
    tags: p.data.tags,
    publishDate: p.data.publishDate,
    updatedDate: p.data.updatedDate,
    cover: p.data.cover || undefined,
    body: p.body ?? '',
  });
  return [...cases.map(map('cases')), ...articles.map(map('articles'))].sort(
    (a, b) => b.publishDate.getTime() - a.publishDate.getTime() || a.url.localeCompare(b.url),
  );
}
