// The story's face-off. Films meet two at a time: the first round's matches in order, then their
// winners'. Everything follows from who won each match so far.

// The two best rated can only meet in the final.
const SEEDS = { 8: [0, 7, 3, 4, 1, 6, 2, 5], 4: [0, 3, 1, 2], 2: [0, 1] };

/** 2, 4 or 8 films, best first, in the order they meet. */
export const drawOf = (films) => SEEDS[films.length].map(i => films[i]);

/** The two in a match, once the ones before it are decided. */
export function pairIn(draw, winners, match) {
  const field = [...draw, ...winners];
  return [field[match * 2], field[match * 2 + 1]];
}

/** All of them in the order they came, once it's over. Out in the same round, whoever lost to the
 *  better-placed film comes first. */
export function placesOf(draw, winners) {
  const places = [winners[winners.length - 1]];
  for (let end = winners.length, size = 1; end > 0; end -= size, size *= 2) {
    const matches = Array.from({ length: size }, (_, i) => end - size + i);
    places.push(...places.map(film => pairIn(draw, winners, matches.find(m => winners[m] === film)).find(m => m !== film)));
  }
  return places;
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
