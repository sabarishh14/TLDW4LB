import { ImageResponse } from '@vercel/og';
import { readShare } from '../src/lib/shareLink.js';

// The year's picture, wide, for X to show under a post: drawn from what the link says (shareLink.js),
// in the look of the app's own (ShareCards.jsx). X shows a link's picture 1200 by 630, cut to that.

export const WIDTH = 1200, HEIGHT = 630;
const BG = '#0f1317', GOLD = '#fde68a';

/** An element, as the drawing takes them. */
const h = (type, style, ...children) => {
  const kids = children.flat().filter(c => c != null && c !== false && c !== '');
  return { type, props: { style, children: kids.length === 1 && typeof kids[0] === 'string' ? kids[0] : kids } };   // words alone: as words
};
const img = (src, style) => ({ type: 'img', props: { src, width: style.width, height: style.height, style } });
const svg = (body, view = 24) => `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${view} ${view}">${body}</svg>`)}`;
const poster = (path, size) => `https://image.tmdb.org/t/p/${size}${path}`;

// The numbers' icons (lucide's, as on the app's picture), by what they count.
const ICONS = {
  film: '<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  hour: '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
  theatre: '<path d="M18 8a2 2 0 0 0 0-4 2 2 0 0 0-4 0 2 2 0 0 0-4 0 2 2 0 0 0-4 0 2 2 0 0 0 0 4"/><path d="M10 22 9 8"/><path d="m14 22 1-14"/><path d="M20 8c.5 0 .9.4.8 1l-2.6 12c-.1.5-.7 1-1.2 1H7c-.6 0-1.1-.4-1.2-1L3.2 9c-.1-.6.3-1 .8-1Z"/>',
  FDFS: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
  avg: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  day: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  days: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M8 14h.01"/><path d="M12 14h.01"/><path d="M16 14h.01"/><path d="M8 18h.01"/><path d="M12 18h.01"/><path d="M16 18h.01"/>',
};
// [icon, its colour, filled]
const KINDS = {
  film: ['film', '#00e054'], films: ['film', '#00e054'], hour: ['hour', '#40bcf4'], hours: ['hour', '#40bcf4'],
  'theatre trip': ['theatre', '#ff8000'], 'theatre trips': ['theatre', '#ff8000'], FDFS: ['FDFS', '#ff8000'],
  'avg rating': ['avg', GOLD, true], 'day streak': ['day', '#ff8000', true], 'day with a film': ['days', '#40bcf4'], 'days with a film': ['days', '#40bcf4'],
};
const icon = (label, size) => {
  const [name, color, filled] = KINDS[label];
  return img(svg(`<g fill="${filled ? color : 'none'}" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</g>`), { width: size, height: size });
};

// Letterboxd's way: a star for each, and half of one.
const STAR = 'M12 1.8l3.1 6.6 7.1.9-5.2 4.9 1.3 7.1L12 17.8l-6.3 3.5 1.3-7.1L1.8 9.3l7.1-.9z';
const stars = (rating, size) => {
  if (!rating) return null;
  const whole = img(svg(`<path d="${STAR}" fill="${GOLD}"/>`), { width: size, height: size });
  const half = img(svg(`<defs><clipPath id="h"><rect width="12" height="24"/></clipPath></defs><path d="${STAR}" fill="${GOLD}" clip-path="url(#h)"/>`), { width: size, height: size });
  return h('div', { display: 'flex', gap: Math.round(size * 0.12) }, ...Array.from({ length: Math.floor(rating) }, () => whole), rating % 1 ? half : null);
};

/** The app's mark, in the picture's colours (ui.jsx's Logo). */
const logo = ([accent, accent2, accent3, mix], size) => {
  const lines = [[12.5, accent3], [24, accent], [35.5, accent2]];
  const body = `<defs><linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${accent}"/><stop offset="1" stop-color="${accent2}"/></linearGradient>`
    + lines.map(([, c], i) => `<linearGradient id="l${i}" gradientUnits="userSpaceOnUse" x1="8" y1="0" x2="40" y2="0"><stop offset="0" stop-color="${c}"/><stop offset="0.206" stop-color="${c}"/><stop offset="0.688" stop-color="${mix}"/><stop offset="1" stop-color="#fff"/></linearGradient>`).join('')
    + '</defs><rect width="48" height="48" rx="13" fill="#14181c"/><rect x="1.25" y="1.25" width="45.5" height="45.5" rx="11.75" fill="none" stroke="url(#r)" stroke-width="2.5"/>'
    + lines.map(([y], i) => `<path d="M8 ${y}H11.5C22.97 ${y} 18.53 24 30 24H40" fill="none" stroke="url(#l${i})" stroke-width="3.2" stroke-linecap="round"/>`).join('');
  return img(svg(body, 48), { width: size, height: size });
};

/** A poster (fetched already, withPosters), or the film's name on a card when there's none. */
const pic = (film, size, width, height, radius) => (film.src || film.poster
  ? img(film.src || poster(film.poster, size), { width, height, borderRadius: radius, objectFit: 'cover', boxShadow: '0 14px 40px rgba(0,0,0,0.5)' })
  : h('div', { display: 'flex', alignItems: 'flex-end', width, height, padding: 12, borderRadius: radius, background: 'rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.85)', fontSize: Math.max(14, Math.round(width / 9)), fontWeight: 700, lineHeight: 1.2, overflow: 'hidden' }, film.name));

/** The picture: the first film big on the left; the name, the rest of the films and the numbers beside it. */
export function card(s) {
  const [accent, accent2, accent3] = s.colors;
  const [one, ...rest] = s.films;
  const left = 356, height = HEIGHT - 2 * 48;
  return h('div', { display: 'flex', width: WIDTH, height: HEIGHT, padding: '48px 56px', gap: 48, position: 'relative', background: BG, color: '#fff', fontFamily: 'Inter' },
    // The theme's colours, faint, behind it all.
    h('div', { position: 'absolute', left: 0, top: 0, width: WIDTH, height: HEIGHT, display: 'flex',
      backgroundImage: `radial-gradient(circle at 92% 0%, ${accent2}26, transparent 45%), radial-gradient(circle at 55% 110%, ${accent}1f, transparent 50%)` }),

    one && h('div', { display: 'flex', position: 'relative', width: left, height, flexShrink: 0 },
      pic(one, 'w500', left, height, 22),
      s.badge && h('div', { position: 'absolute', left: 16, top: 16, display: 'flex', padding: '8px 16px', borderRadius: 999, background: s.picked ? '#f7d56b' : 'rgba(15,19,23,0.72)', color: s.picked ? '#1a1405' : '#fff', fontSize: 18, fontWeight: 800, letterSpacing: 1.6, textTransform: 'uppercase' }, s.badge)),

    h('div', { display: 'flex', flexDirection: 'column', flexGrow: 1, minWidth: 0, height, justifyContent: 'space-between' },
      // Whose, and the name.
      h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20 },
        h('div', { display: 'flex', alignItems: 'center', gap: 16 },
          logo(s.colors, 60),
          h('div', { display: 'flex', flexDirection: 'column', gap: 6 },
            h('div', { display: 'flex', fontSize: 46, fontWeight: 800, lineHeight: 0.9, letterSpacing: -1.4 },
              ...['T', 'L', 'D', 'W'].map((c, i) => h('span', { color: [accent, mix(accent, accent2), accent2, accent3][i] }, c))),
            h('div', { display: 'flex', color: 'rgba(255,255,255,0.72)', fontSize: 12, fontWeight: 700, letterSpacing: 3.6, textTransform: 'uppercase' }, 'for Letterboxd'))),
        h('div', { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', minWidth: 0 },
          s.user && h('div', { display: 'flex', fontSize: 26, fontWeight: 800 }, `@${s.user}`),
          h('div', { display: 'flex', color: 'rgba(255,255,255,0.75)', fontSize: 20, fontWeight: 600 }, s.all ? 'My life in film' : `${s.year} in film`))),

      // The first film's name, and the rest of them.
      h('div', { display: 'flex', flexDirection: 'column', gap: 10 },
        h('div', { display: 'flex', color: accent, fontSize: 17, fontWeight: 800, letterSpacing: 2.8, textTransform: 'uppercase' }, s.kicker),
        one && h('div', { display: 'flex', alignItems: 'center', gap: 16 },
          h('div', { display: 'block', fontSize: fitSize(one.name), fontWeight: 800, lineHeight: 1.1, letterSpacing: -0.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 560 }, one.name),
          stars(one.rating, 26))),
      rest.length > 0 && h('div', { display: 'flex', gap: 14 },
        ...rest.map((m, i) => h('div', { display: 'flex', position: 'relative' },
          pic(m, 'w185', 92, 138, 10),
          s.ranked && h('div', { position: 'absolute', left: 6, top: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: 16, background: 'rgba(0,0,0,0.65)', fontSize: 17, fontWeight: 800 }, String(i + 2))))),

      // The numbers.
      h('div', { display: 'flex', gap: 12 },
        ...s.numbers.map(({ value, label }) => {
          const big = value.length >= 6 ? 30 : value.length === 5 ? 35 : 44;
          return h('div', { display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0, padding: '16px 16px 14px', borderRadius: 18, border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.08)' },
            h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
              h('div', { display: 'flex', fontSize: big, fontWeight: 800, lineHeight: 1, letterSpacing: -1, color: label === 'avg rating' ? GOLD : '#fff' }, value),
              icon(label, 24)),
            h('div', { display: 'flex', color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase', whiteSpace: 'nowrap' }, label));
        }))));
}

// A long name a size down, then cut.
const fitSize = (name) => (name.length > 26 ? 32 : name.length > 18 ? 38 : 44);
const mix = (a, b) => `#${[1, 3, 5].map(i => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('')}`;

// A link always draws the same picture, so it's drawn once: Vercel's CDN keeps it (s-maxage), and so
// does X. A picture missing a poster (TMDB slow) is kept a short while, to be drawn again with it.
const FOREVER = 'public, max-age=31536000, s-maxage=31536000, immutable';
const AWHILE = 'public, max-age=600, s-maxage=600';

const get = (url, ms) => fetch(url, { signal: AbortSignal.timeout(ms) });

/** Inter: the site's own copies (public/fonts), else Google's. Fetched once an instance. */
const GOOGLE = { 600: 'UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuGKYMZg', 700: 'UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuFuYMZg', 800: 'UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuDyYMZg' };
let fonts;
const fontsFrom = (origin) => (fonts ||= Promise.all([600, 700, 800].map(async (weight) => {
  for (const url of [`${origin}/fonts/inter-${weight}.ttf`, `https://fonts.gstatic.com/s/inter/v21/${GOOGLE[weight]}.ttf`]) {
    try {
      const res = await get(url, 5000);
      if (res.ok) return { name: 'Inter', data: await res.arrayBuffer(), weight, style: 'normal' };
    } catch { /* the next one */ }
  }
  throw new Error(`No Inter ${weight}`);
})).catch((e) => { fonts = null; throw e; }));

/** The posters, fetched first, 4 seconds each: one that's slow or gone is drawn as the film's name. */
export async function withPosters(s) {
  let whole = true;
  const films = await Promise.all(s.films.map(async (m, i) => {
    if (!m.poster) return m;
    try {
      const res = await get(poster(m.poster, i === 0 ? 'w500' : 'w185'), 4000);
      const type = res.headers.get('content-type') || '';
      if (res.ok && /^image\/(jpeg|png|webp)$/.test(type)) return { ...m, src: `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}` };
      if (res.status !== 404) whole = false;
    } catch {
      whole = false;
    }
    return { ...m, poster: '' };
  }));
  return { s: { ...s, films }, whole };
}

/** The picture, as a PNG: drawn in full first, so a failure is caught here and not halfway through. */
export async function draw(s, loaded, cache = FOREVER) {
  const png = await new ImageResponse(card(s), { width: WIDTH, height: HEIGHT, fonts: loaded }).arrayBuffer();
  return new Response(png, { headers: { 'content-type': 'image/png', 'cache-control': cache } });
}

export async function GET(request) {
  const url = new URL(request.url);
  const s = readShare(url.searchParams.get('d'));
  if (!s) return new Response('Not a TLDW picture', { status: 404, headers: { 'cache-control': 'public, s-maxage=86400' } });
  try {
    const [{ s: full, whole }, loaded] = await Promise.all([withPosters(s), fontsFrom(url.origin)]);
    return await draw(full, loaded, whole ? FOREVER : AWHILE);
  } catch (e) {
    // Never no picture: the site's own, till this one can be drawn.
    console.error('og:', e);
    return new Response(null, { status: 302, headers: { location: `${url.origin}/share.jpg`, 'cache-control': 'no-store' } });
  }
}
