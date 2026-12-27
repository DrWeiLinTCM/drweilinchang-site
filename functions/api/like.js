// Cloudflare Pages Function — 愛心計數 API
// 需要在 Cloudflare 後台綁定一個 KV namespace，變數名稱：LIKES

const JSON_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };

// 只接受 LikeButton 送出的格式：cases/<slug> 或 articles/<slug>（小寫英數字與連字號，總長不超過 120）
const SLUG_RE = /^(?:cases|articles)\/[a-z0-9]+(?:-[a-z0-9]+)*$/;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function isValidSlug(slug) {
  return typeof slug === 'string' && slug.length <= 120 && SLUG_RE.test(slug);
}

// POST 必須來自本站：有 Origin 就比對 Origin，否則比對 Referer；兩者都沒有就拒絕
function isSameOrigin(request, url) {
  const origin = request.headers.get('Origin');
  if (origin !== null) return origin === url.origin;
  const referer = request.headers.get('Referer');
  if (!referer) return false;
  try {
    return new URL(referer).origin === url.origin;
  } catch {
    return false;
  }
}

export async function onRequestPost(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  if (!isSameOrigin(request, url)) {
    return json({ ok: false }, 403);
  }
  const slug = url.searchParams.get('slug');
  if (!isValidSlug(slug)) {
    return json({ ok: false }, 400);
  }
  if (!env.LIKES) {
    return json({ ok: false }, 400);
  }
  const key = `likes:${slug}`;
  const current = parseInt((await env.LIKES.get(key)) || '0', 10);
  await env.LIKES.put(key, String(current + 1));
  return json({ ok: true });
}

export async function onRequestGet(context) {
  const { env, request } = context;
  const url = new URL(request.url);
  if (!env.LIKES) {
    return json({ error: 'KV 尚未綁定，請到 Cloudflare 後台設定 LIKES binding' }, 500);
  }
  const slug = url.searchParams.get('slug');
  if (!isValidSlug(slug)) {
    return json({ ok: false }, 400);
  }
  const count = parseInt((await env.LIKES.get(`likes:${slug}`)) || '0', 10);
  return json({ slug, count });
}
