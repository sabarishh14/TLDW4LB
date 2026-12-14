import { readShare, shareWords } from '../src/lib/shareLink.js';

// The page a shared link opens (/s/…, vercel.json). X reads its tags for the picture under the post
// (api/og.js); a person opening it goes on to the app, to make their own.

const escape = (s) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function page(s, code, origin) {
  const whose = s.user ? `@${s.user}'s` : 'My';
  const title = escape(`${whose} ${s.all ? 'life' : s.year} in film · TLDW for Letterboxd`);
  const words = escape(shareWords(s) || 'Your Letterboxd diary as stats, theatre trips and your year in film.');
  const picture = `${origin}/api/og?d=${code}`, here = `${origin}/s/${code}`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${title}</title>
<meta name="description" content="${words}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="TLDW for Letterboxd" />
<meta property="og:url" content="${here}" />
<meta property="og:title" content="${title}" />
<meta property="og:description" content="${words}" />
<meta property="og:image" content="${picture}" />
<meta property="og:image:type" content="image/png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${title}" />
<meta name="twitter:description" content="${words}" />
<meta name="twitter:image" content="${picture}" />
<meta name="twitter:image:alt" content="${title}: ${words}" />
<meta name="robots" content="noindex" />
<script>location.replace('/');</script>
</head>
<body style="background:#0f1317;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:3rem 1rem">
<p><a href="/" style="color:#00e054">Make your own year in film on TLDW for Letterboxd</a></p>
</body>
</html>`;
}

export function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('d') || '';
  const s = readShare(code);
  if (!s) return new Response(null, { status: 302, headers: { location: `${url.origin}/`, 'cache-control': 'public, s-maxage=86400' } });
  // A link's page never changes: Vercel's CDN keeps it, and the function runs once a link.
  return new Response(page(s, code, url.origin), {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600, s-maxage=31536000' },
  });
}
