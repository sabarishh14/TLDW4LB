/**
 * A top five, the year's or a month's: ours to begin with (by rating, and as the face-off left it), and
 * theirs once they've changed it by hand (TopEdit.jsx).
 *   tops    what they made of them: {'2026': [film keys, the first first], '2026-12': […], all: […]}
 *   fresh   they'd rather leave out the films they had seen before
 */
import { inOrder, keptFor, withPicks } from './knockout.js';
import { topFive } from './stats.js';

/** Whether there's a choice to leave the rewatches out: some, and a new film to show instead. */
export const mixed = (pool) => pool.some(m => m.again) && pool.some(m => !m.again && m.rating);

/** The films a top can have: without the rewatches, if that's what they like and there's a choice. */
export const allowed = (pool, fresh) => (fresh && mixed(pool) ? pool.filter(m => !m.again) : pool);

/**
 * What a top shows, out of pool (every film it could have, the best first): their own films in their
 * order, or the first `most` rated. One of theirs that's gone, or left out for being a rewatch, gives
 * its place to the next best.
 */
export function topOf(pool, { own, fresh, most = 5 }) {
  const may = allowed(pool, fresh);
  const theirs = (own || []).map(key => may.find(m => m.film_key === key)).filter(Boolean);
  const next = may.filter(m => m.rating && !theirs.includes(m));
  return [...theirs, ...next.slice(0, (own ? own.length : most) - theirs.length)];
}

/** How the year's order was left, the winner first: by hand, or in the face-off. None if the winner
 *  isn't one of its films any more. */
export function placesIn(w, year, { favourites, tops }) {
  const places = keptFor(favourites, year, tops).map(key => w.reel.find(m => m.film_key === key && (!m.kind || m.kind === 'new')));
  return places[0] ? places.filter(Boolean) : [];
}

/**
 * The year's top five: {films, also (level with the fifth, with no room), pool (as for topOf), own}. Of
 * its own films, or of everything watched in it when it has none of those (and for all time).
 */
export function yearTop(w, year, { favourites, tops, fresh }) {
  const ofYear = w.top_released.films.length > 0, own = tops?.[year] || null;
  const places = placesIn(w, year, { favourites });
  const all = w.ranked.filter(m => !ofYear || m.kind === 'new').map(m => ({ ...m, again: m.kind === 'again' })), pool = inOrder(all, places);
  if (own) return { films: topOf(pool, { own, fresh }), also: [], pool, own };
  return { ...withPicks(topFive(allowed(all, fresh).filter(m => m.rating)), places), pool, own };
}
