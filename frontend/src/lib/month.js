/**
 * One month, as people post it: the film of the month, and the diary, every watch of it. Not the year's
 * stats cut down: a month is too short for a top actor, decades or streaks to say much.
 */
import { MONTHS_LONG } from './format.js';
import { firstWatches, isFirstDay, isTheatre } from './diary.js';
import { inOrder, keptFor } from './knockout.js';
import { computeStats } from './stats.js';
import { topOf } from './top.js';

/** The months with a film in them, the oldest first: ['2026-11', '2026-12']. */
export const monthsIn = (entries) => [...new Set(entries.map(e => e.date.slice(0, 7)))].sort();

/** 'December' for '2026-12'. */
export const monthName = (month) => MONTHS_LONG[Number(month.slice(5, 7)) - 1];

/** The month to open on: the latest of the year shown. In a month's first week, the one just over,
 *  which is the one people post then. */
export function monthToShow(months, year, today = new Date()) {
  const of = year === 'all' ? months : months.filter(m => m.startsWith(String(year)));
  const last = of[of.length - 1];
  const now = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const before = months[months.indexOf(last) - 1];
  return last === now && today.getDate() <= 7 && before ? before : last || null;
}

const BESIDE = 8;                                      // films: with fewer, the rest of a top five would be most of the diary

/**
 * What a month's card says: {month, name, year, top, own, pool, most, diary, films, hours, trips, again}.
 * favourites: the face-offs, so the month never disagrees with the order they gave; tops, fresh: as in top.js.
 *   top     the film of the month, and the rest of the top five if there were enough to choose from or
 *           they put them there (own)
 *   pool    every film of the month, the best first; most: how many of them are the top, left to us
 *   diary   every watch, the first first: {id, day, name, short (what it's called for short, if anything), poster_path, rating (that day's), liked,
 *           theatre, again (seen before), opening (the day it came out)}
 */
export function monthStats(entries, films, month, { favourites, tops, fresh, country = null, today = new Date() } = {}) {
  const d = computeStats(entries, films, month, today, country);
  const logs = entries.filter(e => e.date.startsWith(month));
  const year = month.slice(0, 4), given = {};
  for (const e of logs) if (e.rating > 0) given[e.filmKey] = Math.max(given[e.filmKey] || 0, e.rating);
  const first = firstWatches(entries), again = (e) => !!e.rewatch || first[e.filmKey] !== e;
  // The stars given this month, as the diary has them; one not rated this time keeps its best from before.
  const reel = d.wrapped.reel.map(m => ({ ...m, rating: given[m.film_key] || m.rating, short: films[m.film_key]?.short || null, again: again(logs.find(e => e.filmKey === m.film_key)) }));
  const byKey = new Map(reel.map(m => [m.film_key, m]));
  const trips = new Set(logs.filter(isTheatre).map(e => e.filmKey));

  // By rating; level on that, as the year's face-off had them, then rated this month, a heart, seen in a theatre.
  const kept = keptFor(favourites, year, tops), at = (m) => (kept.includes(m.film_key) ? kept.indexOf(m.film_key) : kept.length);
  const ranked = [...reel].sort((a, b) => (b.rating || 0) - (a.rating || 0) || at(a) - at(b) || Boolean(given[b.film_key]) - Boolean(given[a.film_key])
    || b.liked - a.liked || trips.has(b.film_key) - trips.has(a.film_key));
  // The film of the year was seen this month: then it's the film of the month, whatever its stars.
  const picked = byKey.has(kept[0]) ? kept.map(key => byKey.get(key)).filter(Boolean) : [];
  const pool = inOrder(ranked, picked), most = d.films_logged >= BESIDE ? 5 : 1, own = tops?.[month] || null;

  const diary = logs.map(e => ({
    id: e.id, day: Number(e.date.slice(8)), name: e.title, short: films[e.filmKey]?.short || null, poster_path: films[e.filmKey]?.poster_path || null,
    rating: e.rating || null, liked: !!e.liked, theatre: isTheatre(e), again: again(e),
    opening: isFirstDay(e, films[e.filmKey], country),
  }));

  return {
    month, name: monthName(month), year, top: topOf(pool, { own, fresh, most }), own, pool, most, diary,
    films: d.films_logged, hours: Math.round(d.total_hours), trips: d.theatre_stats.total_visits,
    again: diary.filter(w => w.again).length,
  };
}

const WIDE = 936;                                      // the picture, between its margins
const ROOMY = 64, TALLEST = 112;                       // a diary row's height
export const READS = 19;                               // a title smaller than this is hard to read on a phone
const SHRINK = 0.85;                                   // how much smaller a long name gets before it's cut, or its short one is used
const LETTER = 0.56;                                   // how wide a letter is, for its size

/** Whether a name fits in this many lines of a width, its letters this size. */
export function fits(name, width, size, lines) {
  const most = width / (size * LETTER);
  let used = 1, at = 0;
  for (const word of String(name).split(/\s+/)) {
    if (word.length > most) return false;
    if (at && at + 1 + word.length > most) { used++; at = word.length; } else at += (at ? 1 : 0) + word.length;
  }
  return used <= lines;
}

/** How wide a watch's stars and marks are, for their size. */
const marksWidth = (w) => 0.95 * Math.ceil(w.rating || 0) + 1.4 * (w.liked + w.again) + (w.opening ? 3.2 : w.theatre ? 1.4 : 0);

/**
 * The diary in a space this high: {across (columns), row (their height), gap (between rows), between (columns),
 * pad (inside one), day, title, stars (their sizes), lines (a title's), score (how well it reads)}. The columns
 * and lines that read best: big enough, the whole name of each film, and its marks inside its column.
 */
export function diaryFit(watches, height) {
  const n = watches.length, tries = [];
  for (const across of n <= 4 ? [1] : [2, 3, 4]) {
    const rows = Math.ceil(n / across), gap = rows > 10 ? 6 : 10, tight = across > 2;
    const row = Math.floor(Math.min(TALLEST, (height - (rows - 1) * gap) / rows));
    const between = tight ? 20 : 24, pad = tight ? 10 : 14, big = tight ? 1.1 : 1.25;       // big: the day's size, for the title's
    const room = (WIDE - between * (across - 1)) / across - 2 * pad - row * 2 / 3;         // for the day and the words
    tries.push(...[2, 1].map(lines => {
      const title = Math.min(28, row / (lines === 2 ? 3.3 : 2.3), room / (big * 2.1 + (lines === 2 ? 8.5 : 10)));
      const words = room - title * big * 2.1;
      const cut = watches.filter(w => ![w.name, w.short].some(name => name && fits(name, words, title * SHRINK, lines))).length;
      return { across, row, gap, between, pad, lines, title, day: title * big, stars: Math.min(title * 0.8, words / Math.max(...watches.map(marksWidth), 1)),
        score: Math.min(1, title / READS) * (1 - cut / n / 2) };
    }).sort((a, b) => b.title - a.title));
  }
  return tries.find(t => t.score === 1 && t.row >= ROOMY) || tries.reduce((best, t) => (t.score > best.score ? t : best));
}

/** The film of the month over the diary: {best (its poster's width), diary (as diaryFit)}. The biggest
 *  of the sizes that leaves the diary roomy, in two columns if it can be, or else the one it reads
 *  best with. taken: what's neither of them. */
export function shared(watches, height, sizes, taken) {
  const tries = sizes.map(best => ({ best, diary: diaryFit(watches, height - best * 1.5 - taken) }));
  const roomy = tries.filter(t => t.diary.score === 1 && t.diary.row >= ROOMY);
  return roomy.find(t => t.diary.across <= 2 && t.best >= 200) || roomy[0]
    || tries.reduce((best, t) => (t.diary.score > best.diary.score ? t : best));
}
