/** The looks to pick from (styles/theme.css has their colours). The first is the default. */
export const THEMES = [
  { id: 'lb', label: 'Letterboxd', bg: '#14181c', dots: ['#ff8000', '#00e054', '#40bcf4'] },
  { id: 'midnight', label: 'Midnight', bg: '#080b12', dots: ['#6366f1', '#06b6d4', '#8b5cf6'] },
  { id: 'matinee', label: 'Matinee', bg: '#eef2f6', dots: ['#6366f1', '#06b6d4', '#8b5cf6'] },
];

/** A saved theme, or the default when it isn't one of these (the old "dt" is saved in some browsers). */
export const themeOf = (id) => (THEMES.some(t => t.id === id) ? id : THEMES[0].id);

/** What's behind a story's slides, one after another. */
export const PALETTES = {
  midnight: ['linear-gradient(160deg,#312e81,#6366f1 45%,#06b6d4)', 'linear-gradient(165deg,#4c1d95,#7c3aed 50%,#db2777)',
       'linear-gradient(160deg,#0c4a6e,#0891b2 50%,#22d3ee)', 'linear-gradient(160deg,#7c2d12,#ea580c 50%,#f59e0b)',
       'linear-gradient(170deg,#064e3b,#059669 55%,#84cc16)', 'linear-gradient(160deg,#1e1b4b,#4338ca 50%,#a855f7)',
       'linear-gradient(160deg,#881337,#e11d48 50%,#fb923c)', 'linear-gradient(160deg,#0f172a,#1e40af 50%,#06b6d4)'],
  lb: ['linear-gradient(160deg,#14181c,#2c3440 40%,#ff8000)', 'linear-gradient(165deg,#14181c,#0c3b1f 45%,#00e054)',
       'linear-gradient(160deg,#14181c,#123a52 45%,#40bcf4)', 'linear-gradient(160deg,#1b2026,#5a2d00 50%,#ff8000)',
       'linear-gradient(170deg,#14181c,#00592a 50%,#00e054)', 'linear-gradient(160deg,#14181c,#0e4d6e 50%,#40bcf4)',
       'linear-gradient(160deg,#2c3440,#a34f00 55%,#f07800)', 'linear-gradient(160deg,#14181c,#2c3440 50%,#445566)'],
};
