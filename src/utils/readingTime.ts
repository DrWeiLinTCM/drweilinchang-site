const CJK_CHARS_PER_MINUTE = 380;
const LATIN_WORDS_PER_MINUTE = 200;

export function stripMarkdownForReading(markdown: string): string {
  if (!markdown) return '';
  return markdown
    // Remove fenced code blocks
    .replace(/```[\s\S]*?```/g, ' ')
    // Remove markdown images ![alt](url)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    // Keep link text [text](url) -> text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Remove inline code backticks but keep inner text
    .replace(/`([^`]+)`/g, '$1')
    // Remove HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Remove bare URLs
    .replace(/https?:\/\/\S+/g, ' ')
    // Remove markdown syntax symbols (headings, blockquotes, lists, emphasis, tables)
    .replace(/[#>*_~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function estimateReadingMinutes(markdown: string): number {
  const plain = stripMarkdownForReading(markdown);
  if (!plain) return 1;

  const cjkMatches = plain.match(/[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;

  const nonCjk = plain.replace(/[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/g, ' ');
  const latinMatches = nonCjk.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
  const latinWords = latinMatches ? latinMatches.length : 0;

  const rawMinutes = cjkCount / CJK_CHARS_PER_MINUTE + latinWords / LATIN_WORDS_PER_MINUTE;
  return Math.max(1, Math.round(rawMinutes));
}

export function formatReadingTime(markdown: string): string {
  return `約 ${estimateReadingMinutes(markdown)} 分鐘閱讀`;
}
