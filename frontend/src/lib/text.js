/**
 * How text fits, worked out from its letters' widths. The page could tell too, but only by being laid out
 * again for every size tried: a month of 30 films took a phone two seconds.
 */
const LETTER = 0.56;                                   // a letter's width, for its size, where nothing can be measured (tests)
const fontOf = (weight) => `${weight} 100px Inter`;
const WEIGHTS = [700, 800];

/** Whether the font is here: before it is, widths are another font's. */
export const fontsIn = () => typeof document === 'undefined' || !document.fonts || WEIGHTS.every(w => document.fonts.check(fontOf(w)));
export const fontsReady = () => Promise.all(WEIGHTS.map(w => document.fonts.load(fontOf(w)))).catch(() => {});

let pen;
const known = new Map();
/** How wide text is, for its size. */
export function widthOf(text, weight = 700) {
  if (typeof document === 'undefined') return text.length * LETTER;
  const key = `${weight}${text}`;
  if (known.has(key)) return known.get(key);
  pen ||= document.createElement('canvas').getContext('2d');
  pen.font = `${fontOf(weight)}, system-ui, sans-serif`;
  const width = pen.measureText(text).width / 100;
  if (fontsIn()) known.set(key, width);
  return width;
}

// Where a line can break: at a space, after a hyphen, and around each Chinese, Japanese or Korean letter.
const PIECES = /\s+|[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u3000-\u9fff\uac00-\ud7af\uff00-\uffef-]*-+|[^\s\u3000-\u9fff\uac00-\ud7af\uff00-\uffef-]+/g;

/** How many lines text takes in a width (for its size), or Infinity if a word of it is wider than that. */
export function linesOf(text, width, weight = 700) {
  const most = width * 0.99;                           // a hair of room, so the page never breaks it sooner
  if (widthOf(text, weight) <= most) return 1;
  let lines = 1, at = 0, space = 0;
  for (const piece of String(text).match(PIECES) || []) {
    if (!piece.trim()) { space = widthOf(' ', weight); continue; }
    const wide = widthOf(piece, weight);
    if (wide > most) return Infinity;
    if (at && at + space + wide > most) { lines++; at = wide; } else at += space + wide;
    space = 0;
  }
  return lines;
}

/**
 * What to call something in a width, and how big: {text, size}. As big as fits in its lines, from max down to
 * min (then it's cut off). short: what it's called for short (BMW), if anything: used once the whole name
 * would be smaller than `reads`.
 */
export function sized(name, { width, max, min, lines = 1, weight = 700, short = null, reads = min }) {
  const fit = (text, least) => {
    for (let size = max; ; size = Math.max(least, size - 0.5)) {
      if (linesOf(text, width / size, weight) <= lines) return size;
      if (size <= least) return null;
    }
  };
  const whole = fit(name, short ? reads : min);
  if (whole) return { text: name, size: whole };
  return short ? { text: short, size: fit(short, min) || min } : { text: name, size: min };
}
