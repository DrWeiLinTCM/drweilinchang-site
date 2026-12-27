// 相關醫案／延伸閱讀：依共同標籤自動挑選
export type PostCollection = 'cases' | 'articles';

export interface RelatedCandidate {
  collection: PostCollection;
  id: string;
  title: string;
  tags: string[];
  publishDate: Date;
  draft?: boolean;
}

export interface RelatedCurrent {
  collection: PostCollection;
  id: string;
  tags: string[];
}

const SAMPLE_ID = 'sample-article';

export function sharedTagCount(a: string[], b: string[]): number {
  const set = new Set(a);
  return new Set(b.filter((t) => set.has(t))).size;
}

/**
 * 排序：共同標籤數（多→少）→ 同一分類優先 → 發布日期（新→舊）→ 網址（字典序，確保結果固定）。
 * 排除自己、草稿；除非目前文章就是 sample-article，否則排除 sample-article。
 */
export function selectRelatedPosts<T extends RelatedCandidate>(current: RelatedCurrent, candidates: T[], limit = 4): T[] {
  const pool = candidates.filter((c) => {
    if (c.draft) return false;
    if (c.collection === current.collection && c.id === current.id) return false;
    if (c.id === SAMPLE_ID && current.id !== SAMPLE_ID) return false;
    return true;
  });
  const key = (c: RelatedCandidate) => `/${c.collection}/${c.id}/`;
  return pool
    .map((c) => ({ c, shared: sharedTagCount(current.tags, c.tags), same: c.collection === current.collection ? 1 : 0 }))
    .sort((a, b) =>
      b.shared - a.shared ||
      b.same - a.same ||
      b.c.publishDate.getTime() - a.c.publishDate.getTime() ||
      key(a.c).localeCompare(key(b.c)),
    )
    .slice(0, Math.max(0, limit))
    .map((x) => x.c);
}
