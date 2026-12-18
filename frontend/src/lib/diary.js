/**
 * The diary, as kept in the browser: one entry per watch, from the export and
 * the RSS feed alike.
 *
 *   entry: {id, filmKey, title, year, date, rating, rewatch, liked, review,
 *           tags, link, tmdbId, tmdbTv, source, theatre, theatreAsked, own, log, logged}
 *
 * tmdbTv is set when the feed says the "film" is a series (Letterboxd lists some
 * miniseries): series are kept, but left out of the stats.
 *
 * A watch is a film on a day (id = filmKey@date; a second watch of it that day
 * filmKey@date#2), so importing again, or the feed repeating what the export had,
 * never logs it twice: each only fills in what the entry lacks. `theatre` is the visitor's own say (true / false), or
 * null to go by the tags. `source` is 'export' once an export has the watch (its tags are known then),
 * 'rss' until then; theatreAsked is set once the visitor has been asked about one of those. `own` is
 * set on a film's watches once the visitor puts it back: from then on it's matched as TMDB has it,
 * never as other people fixed it. `log` and `logged` are the feed's: the log's own id on Letterboxd
 * and when it was logged, so a log whose date or film is changed there moves here too (what was
 * said about it here going with it), and one deleted there goes here too (see dropGone).
 */
import { parseDay } from './format.js';
import { isTheatreTag } from './letterboxdExport.js';

/** One film, however Letterboxd names it: its title and year, case aside. */
export const filmKeyOf = (title, year) => `${String(title || '').trim().toLowerCase()}|${String(year || '').trim()}`;

export const entryIdOf = (filmKey, date, nth = 1) => `${filmKey}@${date}${nth > 1 ? `#${nth}` : ''}`;

/** "#2" for the second watch of a film on its day, "" for the first. */
const nthOf = (e) => /@\d{4}-\d{2}-\d{2}(#\d+)$/.exec(e.id || '')?.[1] || '';

/** Whether a watch was in a theatre: the visitor's say first, then its tags. */
export function isTheatre(entry) {
  if (entry.theatre === true || entry.theatre === false) return entry.theatre;
  return (entry.tags || []).some(isTheatreTag);
}

/** The watches to ask about: the feed has no tags, so any of them could have been in a theatre. */
export const theatreUnknown = (entries) => entries.filter(e => e.source === 'rss' && !e.theatreAsked && typeof e.theatre !== 'boolean' && !isTheatre(e));

/** The tags of a watch that aren't the theatre ones (IMAX, a cinema's name, who with). */
export const otherTags = (entry) => (entry.tags || []).filter(t => !isTheatreTag(t));

/** Two lists of tags as one, each once whatever its case (one added here, then on Letterboxd
 *  and imported, isn't kept twice): the first spelling stays. */
export function unionTags(a = [], b = []) {
  const out = [], seen = new Set();
  for (const tag of [...a, ...b]) {
    const key = String(tag || '').toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

/** By day; a film seen twice that day, the first watch first: not the rewatch, else as they were logged. */
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.filmKey < b.filmKey ? -1 : a.filmKey > b.filmKey ? 1
  : !!a.rewatch - !!b.rewatch || (a.logged && b.logged && a.logged !== b.logged ? (a.logged < b.logged ? -1 : 1) : a.id < b.id ? -1 : 1));

/** How well a watch kept here fits one coming in, of the same film on the same day: the same stars, the same
 *  rewatch. Only for telling two watches of one day apart. */
const fits = (e, w) => 1 + ((e.rating || null) === (w.rating || null) ? 2 : 0) + (!!e.rewatch === !!w.rewatch ? 1 : 0);

/**
 * `incoming` watches ({title, year, date, rating, rewatch, liked, review, tags, link, tmdb_id, and
 * from the feed log, logged}) merged into `existing` entries. Returns {entries (oldest first),
 * added, updated, moved (the new ids of logs whose date or film was changed on Letterboxd)}.
 */
export function mergeWatches(existing, incoming, source) {
  const byId = new Map(existing.map(e => [e.id, { ...e }]));
  const byLog = new Map(existing.filter(e => e.log).map(e => [e.log, e.id]));
  let added = 0, updated = 0;
  const moved = [];
  const valid = incoming.filter(w => w && w.title && /^\d{4}-\d{2}-\d{2}$/.test(w.date || ''));
  const keyOf = (w) => filmKeyOf(w.title, w.year);
  const mine = (w) => w.log && byId.get(byLog.get(w.log));                  // this very log, as kept here
  const here = (w) => { const e = mine(w); return e && e.filmKey === keyOf(w) && e.date === w.date ? e : null; };
  const free = (filmKey, date) => { let n = 1; while (byId.has(entryIdOf(filmKey, date, n))) n++; return entryIdOf(filmKey, date, n); };

  // Which watch already kept each one coming in is. Its own log says, if it's known on that day; else one of
  // the film's watches that day, not another log's, the best fitting first: a film seen twice in a day is
  // two watches, in the export and the feed alike, and each is paired once.
  const plan = new Map(), taken = new Set(valid.map(here).filter(Boolean).map(e => e.id));
  const days = new Map();
  for (const e of byId.values()) {
    const day = entryIdOf(e.filmKey, e.date);
    days.set(day, [...(days.get(day) || []), e]);
  }
  const pairs = [];
  valid.forEach((w, i) => {
    if (here(w)) return;
    for (const e of days.get(entryIdOf(keyOf(w), w.date)) || []) {
      if (!taken.has(e.id) && !(w.log && e.log)) pairs.push([fits(e, w), i, e]);
    }
  });
  pairs.sort((x, y) => y[0] - x[0] || x[1] - y[1] || (x[2].id < y[2].id ? -1 : 1));
  for (const [, i, e] of pairs) if (!plan.has(i) && !taken.has(e.id)) { plan.set(i, e); taken.add(e.id); }

  valid.forEach((w, i) => {
    const filmKey = keyOf(w);
    const same = here(w), was = !same && mine(w);
    let old = same || plan.get(i);
    // The same log on another day or film: changed on Letterboxd. It moves, with what was said
    // about it here (a theatre visit, tags); onto the watch already there, if that one has no log.
    if (was && !old) {
      byId.delete(was.id);
      const id = free(filmKey, w.date);
      const sameFilm = was.filmKey === filmKey;
      byId.set(id, {
        ...was, id, filmKey, title: String(w.title).trim(), year: String(w.year || '').trim(), date: w.date,
        rating: w.rating || null, rewatch: !!w.rewatch, liked: !!w.liked, review: w.review || was.review || null,
        link: w.link || was.link, tmdbId: w.tmdb_id || (sameFilm ? was.tmdbId : null), tmdbTv: w.tmdb_tv || (sameFilm ? was.tmdbTv : null),
        own: sameFilm ? was.own : undefined, tags: unionTags(was.tags, w.tags), logged: w.logged || was.logged,
      });
      byLog.set(w.log, id);
      moved.push(id);
      return;
    }
    if (!old) {
      const id = free(filmKey, w.date);
      byId.set(id, {
        id, filmKey, title: String(w.title).trim(), year: String(w.year || '').trim(), date: w.date,
        rating: w.rating || null, rewatch: !!w.rewatch, liked: !!w.liked, review: w.review || null,
        tags: unionTags(w.tags), link: w.link || null, tmdbId: w.tmdb_id || null, tmdbTv: w.tmdb_tv || null,
        source, theatre: null, ...(w.log ? { log: w.log, logged: w.logged || null } : {}),
      });
      if (w.log) byLog.set(w.log, id);
      added++;
      return;
    }
    // Moved onto a day that already has this watch of the film (the export's, with no log): the two are one now.
    if (was) {
      byId.delete(was.id);
      Object.assign(old, { tags: unionTags(old.tags, was.tags), theatre: old.theatre ?? was.theatre, theatreAsked: old.theatreAsked || was.theatreAsked });
      moved.push(old.id);
    }
    // The feed's id for a watch the export brought, or one from before it was kept: quietly, not news.
    if (w.log && !old.log) {
      old.log = w.log; old.logged = w.logged || null;
      byLog.set(w.log, old.id);
    }
    if (source === 'export') old.source = source;
    let changed = false;
    // Its own log, as Letterboxd has it now: the stars, the heart and whether it was a rewatch are as it says.
    if (same) {
      const now = { rating: w.rating || null, liked: !!w.liked, rewatch: !!w.rewatch };
      for (const field of Object.keys(now)) {
        if ((field === 'rating' ? old.rating || null : !!old[field]) !== now[field]) { old[field] = now[field]; changed = true; }
      }
    }
    for (const [field, value] of [['rating', w.rating], ['review', w.review], ['link', w.link], ['tmdbId', w.tmdb_id], ['tmdbTv', w.tmdb_tv]]) {
      if (value && !old[field]) { old[field] = value; changed = true; }
    }
    if (w.liked && !old.liked) { old.liked = true; changed = true; }
    if (w.rewatch && !old.rewatch) { old.rewatch = true; changed = true; }
    const tags = unionTags(old.tags, w.tags);
    if (tags.length !== (old.tags || []).length) { old.tags = tags; changed = true; }
    if (changed) updated++;
  });
  return { entries: [...byId.values()].sort(byDate), added, updated, moved };
}

/**
 * The watches deleted on Letterboxd, gone from `entries` too: {entries, removed (their ids)}.
 * The feed is the latest logs, so a watch from it (it has a `log`) logged after the oldest of them
 * that isn't there now was deleted. Anything older is out of the feed's sight and stays; and a
 * feed that doesn't say when its logs were made (an older server), or has none, removes nothing.
 */
export function dropGone(entries, feed) {
  const items = (feed || []).filter(w => w && w.title);
  if (!items.length || items.some(w => !w.logged)) return { entries, removed: [] };
  const since = items.reduce((oldest, w) => (w.logged < oldest ? w.logged : oldest), items[0].logged);
  const logs = new Set(items.map(w => w.log).filter(Boolean)), kept = new Set(entries.map(e => e.log));
  // A watch in the feed whose log isn't kept here (it came in before logs were): it keeps one of the
  // film's watches that day.
  const left = new Map();
  for (const w of items) {
    if (w.log && kept.has(w.log)) continue;
    const day = entryIdOf(filmKeyOf(w.title, w.year), w.date);
    left.set(day, (left.get(day) || 0) + 1);
  }
  const stays = (e) => {
    const day = entryIdOf(e.filmKey, e.date), n = left.get(day);
    if (n) left.set(day, n - 1);
    return !!n;
  };
  const removed = entries.filter(e => e.log && e.logged && e.logged > since && !logs.has(e.log) && !stays(e)).map(e => e.id);
  if (!removed.length) return { entries, removed };
  const gone = new Set(removed);
  return { entries: entries.filter(e => !gone.has(e.id)), removed };
}

const FEED_HOLDS = 10;             // films: all Letterboxd keeps in a feed

/** Whether watches may be missing between the diary and what's coming in: there's as much of it as a feed
 *  holds, and not one of them is here already, so more may have been logged in between. Gives when the
 *  oldest of them was logged (which names the gap), or null. */
export function gapBefore(entries, incoming) {
  const items = (incoming || []).filter(w => w && w.title);
  if (!entries.length || items.length < FEED_HOLDS || items.some(w => !w.logged)) return null;
  const logs = new Set(entries.map(e => e.log).filter(Boolean)), days = new Set(entries.map(e => entryIdOf(e.filmKey, e.date)));
  if (items.some(w => logs.has(w.log) || days.has(entryIdOf(filmKeyOf(w.title, w.year), w.date)))) return null;
  return items.map(w => w.logged).sort()[0];
}

/** The gap to tell of after a sync, or null. had: the diary before it; saved, feed: what came in; since: the
 *  last gap the server saw. {gap, gapDone}: the one told of already, and the last one filled or dismissed. */
export function gapNow({ gap = null, gapDone = '' }, had, saved, feed, since) {
  // What the server saved can reach back past a gap seen without it: looked at again, as if what came
  // after it weren't here yet.
  const again = Boolean(gap && saved.length);
  const found = gapBefore(again ? had.filter(e => !(e.logged >= gap)) : had, [...saved, ...feed]);
  return [found, since, again ? null : gap].filter(at => at && at > (gapDone || '')).sort().at(-1) || null;
}

/** Whether watches may have been missed on visits from before gaps were looked for: as many as a feed holds
 *  came from the feed alone since the last export, so one of those visits may not have reached back far
 *  enough. Gives when the oldest of them was logged, or null. Can't be told for sure, so it's asked once. */
export function gapEarlier(entries) {
  const told = entries.filter(e => e.logged), exported = told.filter(e => e.source === 'export').map(e => e.logged).sort().at(-1) || '';
  const since = told.filter(e => e.source === 'rss' && e.logged > exported).map(e => e.logged).sort();
  return since.length >= FEED_HOLDS ? since[0] : null;
}

/** Whether an export fills a gap: it has a watch logged after it, so it was made since. */
export const fillsGap = (entries, gap) => entries.some(e => e.source === 'export' && e.logged >= gap);

/** Each film the diary names, to look up: [{key, title, year, tmdb_id?, media?, own?}]. The feed
 *  gives the TMDB id, the export doesn't, so one watch from the feed settles it for all of them. */
function filmsNamed(entries) {
  const named = new Map();
  for (const e of entries) {
    const film = named.get(e.filmKey) || { key: e.filmKey, title: e.title, year: e.year };
    if (e.tmdbTv) Object.assign(film, { tmdb_id: e.tmdbTv, media: 'tv' });
    else if (e.tmdbId && !film.media) film.tmdb_id = e.tmdbId;
    if (e.own) film.own = true;
    named.set(e.filmKey, film);
  }
  return [...named.values()];
}

/** Whether a film's matched by its title alone (the feed never gave its TMDB id): then a fix made by
 *  hand is worth sharing, as the next person with that title gets the same match. */
export const byTitle = (entries, filmKey) => {
  const watches = entries.filter(e => e.filmKey === filmKey);
  return watches.length > 0 && !watches.some(e => e.tmdbId || e.tmdbTv);
};

/** What a film was looked up by, kept with it as `asked` so the same id isn't asked for twice. */
export const askedBy = (want) => (want.tmdb_id ? `${want.media || 'movie'}:${want.tmdb_id}` : undefined);

/** The films that haven't been matched yet, or were matched by title to something other than what
 *  the feed now says they are. */
export function unmatchedFilms(entries, films) {
  return filmsNamed(entries).filter(want => {
    if (!(want.key in films)) return true;
    const film = films[want.key];
    if (film?.manual || !want.tmdb_id) return false;                  // the visitor's own pick stands
    if (!film) return true;                                           // missed by title: now there's an id
    return film.asked !== askedBy(want) && (film.tmdb_id !== want.tmdb_id || (film.media || 'movie') !== (want.media || 'movie'));
  });
}

/** Films matched by their title alone (no TMDB id from the feed, not picked by hand), to look up
 *  again when matching gets better. */
export const titleMatched = (entries, films) => filmsNamed(entries)
  .filter(want => !want.tmdb_id && want.key in films && !films[want.key]?.manual);

/** Films looked up before the server kept as much about them (the cast, the music, release dates), to
 *  ask about once more: by their ids, so what they were matched to never changes. */
export const outdatedFilms = (entries, films, facts) => filmsNamed(entries)
  .filter(({ key }) => films[key]?.tmdb_id && !isSeries(films[key]) && (films[key].facts || 1) < facts)
  .map(({ key }) => ({ key, title: '', tmdb_id: films[key].tmdb_id }));

const plainTitle = (title) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Letterboxd sometimes renames a film (F1, then F1: The Movie) or changes its year, so the export and
 *  the feed can name one film two ways. Those count as one film here, and a watch both have as one
 *  watch. Only for names that go together: two others on one TMDB film are a wrong match, to be fixed. */
export function oneFilmEach(entries, films) {
  const byId = new Map(), keys = new Map();
  for (const { filmKey, title } of entries) {
    const id = films[filmKey]?.tmdb_id, name = plainTitle(title);
    if (!id || isSeries(films[filmKey]) || keys.has(filmKey)) continue;
    const same = (byId.get(id) || []).find(f => f.name === name || f.name.startsWith(`${name} `) || name.startsWith(`${f.name} `));
    keys.set(filmKey, same ? same.filmKey : filmKey);
    if (!same) byId.set(id, [...(byId.get(id) || []), { filmKey, name }]);
  }
  const out = [], seen = new Map();
  for (const e of entries) {
    const filmKey = keys.get(e.filmKey) || e.filmKey;
    const watch = entryIdOf(filmKey, e.date) + nthOf(e);
    if (seen.has(watch)) {
      const kept = out[seen.get(watch)];
      out[seen.get(watch)] = { ...kept, rating: kept.rating || e.rating, review: kept.review || e.review, liked: kept.liked || e.liked,
        rewatch: kept.rewatch || e.rewatch, theatre: kept.theatre ?? e.theatre, tags: unionTags(kept.tags, e.tags) };
    } else {
      seen.set(watch, out.length);
      out.push(filmKey === e.filmKey ? e : { ...e, filmKey });
    }
  }
  return out;
}

const LEADS = 3;         // the cast is in billing order: the first few are who the film is about

/** Who did a job on a film ('directors', 'composers', 'cast', or its 'leads' and 'support'): [{name, photo}]. */
export const peopleOn = (film, job) => (job === 'leads' ? film?.cast?.slice(0, LEADS) : job === 'support' ? film?.cast?.slice(LEADS) : film?.[job]) || (job === 'directors' && film?.director ? [{ name: film.director }] : []);

/** How many days after a film came out a watch was, or null if that's not known. It came out when it
 *  did where the visitor is, or else in its own country, or else on its main date. */
export function daysLate(entry, film, country) {
  const out = film?.releases?.[country] || film?.releases?.[film.countries?.[0]] || film?.release_date;
  return /^\d{4}-\d{2}-\d{2}$/.test(out || '') ? Math.round((parseDay(entry.date) - parseDay(out)) / 86400000) : null;
}

/** Seen the day it came out, the day before (a preview), the day of a premiere before that, or the
 *  opening day of its main release (or the day before) when paid previews came first: where the
 *  visitor is, or in the film's own country. */
export function isFirstDay(entry, film, country) {
  const late = daysLate(entry, film, country);
  if (late === 0 || late === -1) return true;
  const main = film?.theatrical?.[country] || film?.theatrical?.[film?.countries?.[0]] || [];
  if (main.some(day => [0, -1].includes(Math.round((parseDay(entry.date) - parseDay(day)) / 86400000)))) return true;
  return !(late > 0) && [country, film?.countries?.[0]].some(place => film?.premieres?.[place]?.includes(entry.date));
}

const THEATRE_RUN = 56;  // days a film is in theatres, give or take

/** Whether a film was probably in theatres when it was watched: out (or about to be), and not online yet. */
export function wasShowing(entry, film, country) {
  const late = daysLate(entry, film, country), online = film?.online?.[country] || film?.online?.[film.countries?.[0]];
  return late !== null && late >= -1 && late <= THEATRE_RUN && !(online <= entry.date);
}

/** {film: its first watch in the diary}. */
export function firstWatches(entries) {
  const first = {};
  for (const e of entries) {
    const was = first[e.filmKey];                       // seen twice on its first day: the one that isn't the rewatch
    if (!was || e.date < was.date || (e.date === was.date && was.rewatch && !e.rewatch)) first[e.filmKey] = e;
  }
  return first;
}

/** Whether a film is one of that year's: not seen before it, and out that year (or still to come out),
 *  or out the year before but online that year (where the visitor is, or else in its own country, or
 *  else anywhere). `first` is its first watch in the whole diary. */
export function isNewIn(year, film, first, country) {
  if (Number(first.date.slice(0, 4)) < year) return false;
  const out = film?.release_year || Number(first.year);
  if (out >= year) return true;
  if (out !== year - 1 || first.rewatch || !film?.online) return false;
  const { online } = film;
  return (online[country] || online[film.countries?.[0]] || Object.values(online).sort()[0] || '').startsWith(`${year}-`);
}

/** A year's films come in three kinds: 'new', 'old' (an older film, seen for the first time) and
 *  'again' (one already seen before that year, or logged as a rewatch from the start). */
export const kindIn = (year, film, first, country) => (isNewIn(year, film, first, country) ? 'new'
  : first.rewatch || Number(first.date.slice(0, 4)) < year ? 'again' : 'old');

/** Series aren't films: kept, but left out of everything counted. */
export const isSeries = (film) => film?.media === 'tv';

// A list's name that sounds like the films seen in theatres: "Theatre 2025", "Big screen", "IMAX".
const THEATRE_LIST = /theat|cinema|big ?screen|imax|fdfs|first day|pvr|multiplex/i;
export const looksTheatre = (name) => THEATRE_LIST.test(String(name || ''));

/** The one year a list's name is about ("Theatre 2025"), or null. */
export function listYear(name) {
  const years = [...new Set(String(name || '').match(/\b(?:19|20)\d{2}\b/g) || [])];
  return years.length === 1 ? years[0] : null;
}

/**
 * The export's lists worth asking about after an import, the likeliest first: the ones with films
 * in the diary, as {name, films, inDiary}. None when the visitor said none of them before and
 * there's no new one since (settings.listsSeen, settings.theatreLists).
 */
export function listsToAsk(lists, entries, settings = {}) {
  const keys = new Set(entries.flatMap(e => [e.filmKey, filmKeyOf(e.title, e.year)]));
  const useful = (lists || []).map(l => ({ ...l, inDiary: l.films.filter(f => keys.has(filmKeyOf(f.title, f.year))).length }))
    .filter(l => l.inDiary > 0);
  const seen = new Set(settings.listsSeen || []), chose = settings.theatreLists || [];
  if (!useful.length || (!chose.length && useful.every(l => seen.has(l.name)))) return null;
  const rank = (l) => (chose.includes(l.name) ? 2 : looksTheatre(l.name) ? 1 : 0);
  return useful.sort((a, b) => rank(b) - rank(a) || b.inDiary - a.inDiary || a.name.localeCompare(b.name));
}

/**
 * The watches the lists picked as theatre lists point to: {list (to show, oldest first), suggest
 * (the ids to start picked)}. A list with a year in its name is that year's watches only. Of a
 * film watched more than once, the watches made while it was in theatres are the likely ones,
 * else its first.
 */
export function theatreFromLists(lists, entries, films, country) {
  const byFilm = new Map();
  for (const e of entries) {
    for (const key of new Set([e.filmKey, filmKeyOf(e.title, e.year)])) byFilm.set(key, [...(byFilm.get(key) || []), e]);
  }
  const shown = new Map(), suggest = new Set();
  for (const l of lists) {
    const year = listYear(l.name);
    for (const f of l.films) {
      const watches = (byFilm.get(filmKeyOf(f.title, f.year)) || []).filter(e => !year || e.date.startsWith(year)).sort(byDate);
      if (!watches.length) continue;
      watches.forEach(e => shown.set(e.id, e));
      const showing = watches.filter(e => wasShowing(e, films[e.filmKey], country));
      (showing.length ? showing : watches.slice(0, 1)).forEach(e => suggest.add(e.id));
    }
  }
  return { list: [...shown.values()].sort(byDate), suggest: [...suggest] };
}
