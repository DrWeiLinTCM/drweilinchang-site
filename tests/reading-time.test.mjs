import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stripMarkdownForReading,
  estimateReadingMinutes,
  formatReadingTime,
} from '../src/utils/readingTime.ts';

test('returns minimum 1 minute for empty or very short text', () => {
  assert.equal(estimateReadingMinutes(''), 1);
  assert.equal(estimateReadingMinutes('短文測試'), 1);
  assert.equal(formatReadingTime('短文測試'), '約 1 分鐘閱讀');
});

test('strips markdown syntax, images, links, and URLs before counting', () => {
  const md = '# 標題\n\n![封面](/images/a.jpg)\n請參考[這篇說明](https://drweilin.com/cases/test/)與 https://example.com/long/url/path 。';
  const plain = stripMarkdownForReading(md);
  assert(!plain.includes('https://'));
  assert(!plain.includes('/images/a.jpg'));
  assert(plain.includes('標題'));
  assert(plain.includes('這篇說明'));
});

test('estimates multi-minute CJK articles accurately (~380 chars/min)', () => {
  const chars1140 = '中'.repeat(1140);
  assert.equal(estimateReadingMinutes(chars1140), 3);
  assert.equal(formatReadingTime(chars1140), '約 3 分鐘閱讀');
});

test('counts mixed CJK and English medical terms', () => {
  const mixed = '針刀治療 '.repeat(95) + 'AMCT '.repeat(200);
  // 380 CJK chars (1 min) + 200 Latin words (1 min) = 2 min
  assert.equal(estimateReadingMinutes(mixed), 2);
});
