/**
 * The link a post on X carries. What the year's picture shows goes in the link itself, and the
 * server draws a wide picture from it (api/og.js) for X to show under the post, from the page the
 * link opens (api/s.js). Nothing is kept anywhere: the link is all there is.
 *
 * Everything read back from a link is checked, as anyone can write one: a name and the films' names
 * are the only words in it, and the posters can only be TMDB's.
 */

// What each of the four numbers is: its label on the picture, and its icon there.
export const LABELS = ['film', 'films', 'hour', 'hours', 'theatre trip', 'theatre trips', 'FDFS', 'avg rating', 'day streak', 'day with a film', 'days with a film'];
const COLORS = ['#00e054', '#40bcf4', '#ff8000', '#e8f7ee'];       // the Letterboxd theme's, when a link has none

const base64url = (text) => {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unbase64url = (s) => {
  const binary = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(binary, c => c.charCodeAt(0)));
};

/**
 * The link's part after /s/, from the picture's facts (ShareCards' factsOf).
 *   colors   the theme's [accent, accent2, accent3, logo-mix], as the picture has them
 */
export function shareCode(f, colors) {
  const ranked = f.top.length > 0;
  const films = (ranked ? f.top : f.reel).slice(0, 5);
  return base64url(JSON.stringify({
    v: 1,
    y: f.all ? 'all' : String(f.year),
    u: f.user || '',
    r: ranked ? 1 : 0,
    w: ranked && /\bof \d{4}$/.test(f.topTitle) ? 1 : 0,     // the top of the year's own films
    g: f.picked ? 1 : 0,
    t: films.map(m => [m.name, m.poster_path || '', ranked ? m.rating || 0 : 0]),
    n: f.numbers.map(([value, label]) => [typeof value === 'number' ? value.toLocaleString('en-IN') : String(value), label]),
    c: colors,
  }));
}

/** What a link's part after /s/ says, checked; null if it isn't one of these. */
export function readShare(code) {
  let d;
  try {
    if (typeof code !== 'string' || code.length > 4000 || !/^[A-Za-z0-9_-]+$/.test(code)) return null;
    d = JSON.parse(unbase64url(code));
  } catch {
    return null;
  }
  if (!d || d.v !== 1 || !(d.y === 'all' || /^\d{4}$/.test(d.y))) return null;
  const text = (s, most) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, most) : '');
  const films = (Array.isArray(d.t) ? d.t : []).slice(0, 5).map(m => Array.isArray(m) && {
    name: text(m[0], 120),
    poster: typeof m[1] === 'string' && /^\/[A-Za-z0-9_-]{4,64}\.(jpg|jpeg|png)$/.test(m[1]) ? m[1] : '',
    rating: Number.isFinite(m[2]) && m[2] >= 0.5 && m[2] <= 5 ? Math.round(m[2] * 2) / 2 : 0,
  }).filter(m => m && m.name);
  const numbers = (Array.isArray(d.n) ? d.n : []).slice(0, 4).map(x => Array.isArray(x) && typeof x[0] === 'string'
    && /^[\d.,]{1,12}$/.test(x[0]) && LABELS.includes(x[1]) && { value: x[0], label: x[1] }).filter(Boolean);
  if (!films.length && !numbers.length) return null;
  const colors = Array.isArray(d.c) && d.c.length === 4 && d.c.every(c => /^#[0-9a-f]{6}$/i.test(c)) ? d.c : COLORS;
  const all = d.y === 'all', ranked = d.r === 1 && films.length > 0;
  return {
    year: d.y, all, ranked, colors, films, numbers,
    user: typeof d.u === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(d.u) ? d.u : '',
    picked: d.g === 1,
    // The same words as on the picture in the app (factsOf).
    kicker: !ranked ? 'What I watched' : d.w === 1 && !all ? `My top ${films.length} of ${d.y}` : `My top ${films.length}`,
    badge: !ranked ? '' : all ? 'My favourite' : d.g === 1 ? `Film of ${d.y}` : `My #1 of ${d.y}`,
  };
}

/** The post's words for a link: the numbers, and the first film. */
export function shareWords(s) {
  const n = (label) => s.numbers.find(x => x.label.startsWith(label))?.value;
  const [films, hours, trips] = [n('film'), n('hour'), n('theatre trip')];
  const said = [films && `${films} films`, hours && `${hours} hours`, trips && `${trips} theatre trips`].filter(Boolean).join(', ');
  return `${said ? `${said}.` : ''}${s.ranked ? ` ${s.all ? 'Favourite' : 'Film of the year'}: ${s.films[0].name}.` : ''}`.trim();
}
