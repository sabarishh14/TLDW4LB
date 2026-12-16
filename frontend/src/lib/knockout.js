// The story's face-off: two of the top five at a time, until their whole order is known. Films rated
// the same meet first. Then the best of the lower rated takes on the ones above, and climbs as long as
// it wins, to the very top if that's where it belongs. Losing costs a place, never the top five, and
// nothing already said (or that follows from it) is asked again. All of it follows from the answers.

const UPSET = 0.3;       // how likely a film half a star lower is the better one, next to the other way round

const orders = (films) => (films.length ? films.flatMap((f, i) => orders(films.filter((_, j) => j !== i)).map(rest => [f, ...rest])) : [[]]);

/**
 * Every order the films could still be in. films: two to five, best rated first.
 *   answers   [[the one loved more, the other]]
 */
export const ordersLeft = (films, answers) => orders(films).filter(o => answers.every(([won, lost]) => o.indexOf(won) < o.indexOf(lost)));

/** The two to ask about next, the better rated first; null once there's one order left. */
export function nextPair(films, left) {
  // How likely an order is: less for every film above one it's rated under.
  const odds = left.map(o => o.reduce((all, f, i) => o.slice(i + 1).reduce((x, g) => (g.rating > f.rating ? x * UPSET ** ((g.rating - f.rating) * 2) : x), all), 1));
  const sum = odds.reduce((a, b) => a + b, 0), open = [];
  films.forEach((a, i) => films.slice(i + 1).forEach((b) => {
    const first = left.map(o => o.indexOf(a) < o.indexOf(b));
    if (first.every(Boolean) || !first.some(Boolean)) return;
    open.push({ pair: [a, b], even: a.rating === b.rating, off: Math.abs(odds.reduce((n, x, k) => n + (first[k] ? x : 0), 0) / sum - 0.5) });
  }));
  // Equals first, the lowest rated of them; and then whichever answer settles the most.
  open.sort((x, y) => y.even - x.even || (x.even ? x.pair[0].rating - y.pair[0].rating : 0) || (Math.abs(x.off - y.off) > 1e-9 ? x.off - y.off : films.indexOf(y.pair[0]) - films.indexOf(x.pair[0])));
  return open[0]?.pair || null;
}

/** Whether a match is for the top: nobody else can still be first. */
export const forTheTop = (left, pair) => left.every(o => pair.includes(o[0]));

/** A film's place, 1 to 5, if it's settled. */
export const placeOf = (left, film) => (left.every(o => o.indexOf(film) === left[0].indexOf(film)) ? left[0].indexOf(film) + 1 : null);

/** Films, best first, with the ones the face-off put in order (places, the winner first) as it left them,
 *  and any other where its rating puts it. */
export function inOrder(films, places) {
  const all = new Map([...places, ...films].map(m => [m.film_key, m]));     // a film in both has its details from the list
  const pool = places.map(m => all.get(m.film_key));
  for (const m of all.values()) {
    if (pool.includes(m)) continue;
    // Under its equals and the better rated, and never above the winner.
    const under = pool.reduce((at, x, i) => ((x.rating || 0) >= (m.rating || 0) ? i : at), places.length ? 0 : -1);
    pool.splice(under + 1, 0, m);
  }
  return pool;
}

/**
 * A top five as the face-off left it.
 *   list      {films, also}: the top five by rating, and the ones level with the fifth
 *   places    the face-off's films in order, the winner first (none if it wasn't played)
 * also: the films rated as the fifth that don't fit.
 */
export function withPicks(list, places) {
  const pool = inOrder([...list.films, ...list.also], places);
  const films = pool.slice(0, 5), fifth = films[films.length - 1]?.rating;
  return { films, also: films.length === 5 ? pool.slice(5).filter(m => m.rating && m.rating === fifth) : [] };
}

/** The films a year's face-off put in order, the winner first (their keys), or the order they gave its top
 *  five by hand since (tops). Only the winner of one from
 *  before it kept to the top five: early ones kept just that, and in the later ones of eight, films met
 *  others rated higher, so the rest of their order says little. */
export function keptFor(favourites, year, tops) {
  const kept = [].concat(tops?.[year] || favourites?.[year] || []);
  return kept.length > 5 ? kept.slice(0, 1) : kept;
}

/**
 * Who's in on rating alone, and who's level for the places left: the films in, and the ones rated the
 * same as the last of them that there's no room for.
 */
export function entryOf(films, out) {
  const sure = films.filter(m => m.rating > films[films.length - 1].rating);
  return { sure, level: [...films.slice(sure.length), ...out], places: films.length - sure.length };
}

/**
 * A tap on one of the level films. picks: [{film, own}], own if tapped in rather than put there. In, it
 * comes out; out, it goes in, in place of the last one put there if it's full. Full of taps: unchanged.
 */
export function tapped(picks, film, places) {
  if (picks.some(p => p.film === film)) return picks.filter(p => p.film !== film);
  const added = { film, own: true };
  if (picks.length < places) return [...picks, added];
  const give = picks.map(p => p.own).lastIndexOf(false);
  return give < 0 ? picks : [...picks.filter((_, i) => i !== give), added];
}
