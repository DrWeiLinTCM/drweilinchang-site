// 執行：node --experimental-strip-types --test tests/related-posts.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { selectRelatedPosts, sharedTagCount } from '../src/utils/relatedPosts.ts';

const d = (s) => new Date(s + 'T00:00:00Z');
const posts = [
  { collection: 'cases', id: 'current', title: 'current', tags: ['針刀治療', '頸椎病', '疼痛治療'], publishDate: d('2026-01-01') },
  { collection: 'cases', id: 'three-shared-old', title: 'a', tags: ['針刀治療', '頸椎病', '疼痛治療'], publishDate: d('2025-01-01') },
  { collection: 'articles', id: 'two-shared-new', title: 'b', tags: ['頸椎病', '疼痛治療', '衛教'], publishDate: d('2026-12-01') },
  { collection: 'cases', id: 'two-shared-same-coll', title: 'c', tags: ['針刀治療', '頸椎病'], publishDate: d('2025-06-01') },
  { collection: 'cases', id: 'one-shared-newest', title: 'd', tags: ['疼痛治療'], publishDate: d('2026-12-20') },
  { collection: 'articles', id: 'one-shared-older', title: 'e', tags: ['針刀治療'], publishDate: d('2026-03-01') },
  { collection: 'cases', id: 'zero-shared', title: 'f', tags: ['失眠'], publishDate: d('2026-12-25') },
  { collection: 'articles', id: 'sample-article', title: 'sample', tags: ['針刀治療', '頸椎病', '疼痛治療'], publishDate: d('2026-12-26') },
  { collection: 'cases', id: 'draft-post', title: 'draft', tags: ['針刀治療', '頸椎病', '疼痛治療'], publishDate: d('2026-12-27'), draft: true },
];
const current = { collection: 'cases', id: 'current', tags: ['針刀治療', '頸椎病', '疼痛治療'] };
const ids = (list) => list.map((p) => p.id);

test('sharedTagCount counts distinct shared tags', () => {
  assert.equal(sharedTagCount(['a', 'b'], ['b', 'b', 'c']), 1);
  assert.equal(sharedTagCount([], ['a']), 0);
});

test('excludes itself, drafts, and sample-article', () => {
  const r = ids(selectRelatedPosts(current, posts, 10));
  assert(!r.includes('current'));
  assert(!r.includes('draft-post'));
  assert(!r.includes('sample-article'));
});

test('sample-article is allowed only when it is the current post', () => {
  const r = ids(selectRelatedPosts({ collection: 'articles', id: 'sample-article', tags: ['針刀治療'] }, posts, 10));
  assert(r.includes('sample-article') === false, 'still excludes itself');
  const fromSample = selectRelatedPosts({ collection: 'articles', id: 'sample-article', tags: ['針刀治療'] }, posts, 10);
  assert.equal(fromSample.length, 7);
});

test('shared tags first, then same collection, then newest date', () => {
  const r = ids(selectRelatedPosts(current, posts, 10));
  assert.deepEqual(r, ['three-shared-old', 'two-shared-same-coll', 'two-shared-new', 'one-shared-newest', 'one-shared-older', 'zero-shared']);
});

test('returns at most 4 items', () => {
  const r = selectRelatedPosts(current, posts);
  assert.equal(r.length, 4);
  assert.deepEqual(ids(r), ['three-shared-old', 'two-shared-same-coll', 'two-shared-new', 'one-shared-newest']);
});

test('deterministic regardless of input order, ties broken by URL', () => {
  const tie = [
    { collection: 'cases', id: 'zeta', title: 'z', tags: ['x'], publishDate: d('2026-01-01') },
    { collection: 'cases', id: 'alpha', title: 'a', tags: ['x'], publishDate: d('2026-01-01') },
    { collection: 'articles', id: 'beta', title: 'b', tags: ['x'], publishDate: d('2026-01-01') },
  ];
  const cur = { collection: 'cases', id: 'cur', tags: ['x'] };
  const a = ids(selectRelatedPosts(cur, tie));
  const b = ids(selectRelatedPosts(cur, [...tie].reverse()));
  assert.deepEqual(a, b);
  assert.deepEqual(a, ['alpha', 'zeta', 'beta']);
});
