import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronLeft, ChevronRight, Clapperboard, Heart, Hourglass, Popcorn, Repeat2, X } from 'lucide-react';
import { Foot, Glow, Head, Numbers, Pic } from './ShareCards.jsx';
import MonthPick from './MonthPick.jsx';
import SharePicture from './SharePicture.jsx';
import TopEdit from './TopEdit.jsx';
import { Stars } from './ui.jsx';
import { ending, plural } from '../lib/format.js';
import { READS, WIDE, diaryFit, fits, monthName, monthStats, monthsIn, shared } from '../lib/month.js';
import { lockScroll } from '../lib/scrollLock.js';
import { fontsIn, fontsReady, linesOf, sized } from '../lib/text.js';
import { PALETTES } from '../lib/themes.js';
import { topOf } from '../lib/top.js';

// A month on one picture, for the end of it: the film of the month, and the diary, every watch of it by
// the day. What's only worth saying of a year stays in the year's story.

/** A film's name, as big as fits: sized() in lib/text.js has what it takes. */
function Name({ film, ...room }) {
  const { text, size } = sized(film.name, room);
  return <b className="fit" style={{ fontSize: size }}>{text}</b>;
}

/** The film of the month, and the rest of the top five, if any, beside it. */
function Best({ f, width }) {
  const [one, ...next] = f.top, first = next.length ? (WIDE - width - 56) * 10 / 21 : WIDE - width - 36, biggest = next.length ? 46 : 64;
  const row = Math.min(130, (width * 1.5 - 12 * (next.length - 1)) / next.length), title = Math.min(25, row * 0.4);
  const words = (WIDE - width - 56) * 11 / 21 - 54 - row * 2 / 3;                          // the width left for a name beside its poster
  return (
    <div className={`sc-best${next.length ? '' : ' alone'}`} style={{ '--w': `${width}px`, '--row': `${row}px`, '--title': `${title}px` }}>
      <Pic film={one} size="w500" />
      <div className="sc-first">
        <span className="sc-badge gold">Film of the month</span>
        {/* Two lines if it doesn't have to be much smaller for that. */}
        <Name film={one} width={first} max={biggest} min={11} lines={linesOf(one.name, first / (biggest * 0.8), 800) <= 2 ? 2 : 3} weight={800} />
        <Stars rating={one.rating} className="sc-stars" />
      </div>
      {next.length > 0 && (
        <div className="sc-next">
          {next.map((m, i) => {
            // On one line if it fits there at about this size, else on two smaller ones.
            const lines = row < 52 || (row < 88 && fits(m.name, words, title * 0.8, 1)) ? 1 : 2, size = lines === 1 ? title : Math.min(title, (row - 4) / 3.2);
            return (
              <div key={m.film_key}>
                <span className="sc-n">{i + 2}</span>
                <Pic film={m} />
                <div className={lines === 1 ? 'one-line' : ''} style={{ '--title': `${size}px` }}><Name film={m} width={words} max={size} min={size * 0.75} lines={lines} short={m.short} reads={Math.min(READS, size * 0.95)} /><Stars rating={m.rating} className="sc-stars" /></div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Every watch: its day, the film, its stars, and whether it was in a theatre, on its first day, or again. */
function Diary({ watches, fit: { across, row, gap, between, pad, words, lines, title, day, stars } }) {
  // Down each column, then the next; the first ones a film longer when they can't all be even.
  const each = Math.floor(watches.length / across), longer = watches.length % across, upTo = longer * (each + 1);
  const spot = (i) => (i < upTo ? [i % (each + 1), Math.floor(i / (each + 1))] : [(i - upTo) % each, longer + Math.floor((i - upTo) / each)]);
  return (
    <div className="sc-diary" style={{ gridTemplateColumns: `repeat(${across}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${Math.ceil(watches.length / across)}, ${row}px)`, gap: `${gap}px ${between}px`,
      '--row': `${row}px`, '--pad': `${pad}px`, '--title': `${title}px`, '--day': `${day}px`, '--stars': `${stars}px` }}>
      {watches.map((w, i) => (
        <div key={w.id} className="sc-watch" style={{ gridArea: spot(i).map(at => at + 1).join(' / ') }}>
          <span className={`sc-day${watches[i - 1]?.day === w.day ? ' same' : ''}`}>{w.day}<small>{ending(w.day)}</small></span>
          <Pic film={w} />
          <div className={lines === 1 ? 'one-line' : ''}>
            <Name film={w} width={words} max={title} min={title * 0.75} lines={lines} short={w.short} reads={Math.min(READS, title * 0.95)} />
            <small>
              <Stars rating={w.rating} className="sc-stars" />
              {w.liked && <Heart className="liked" aria-label="Liked" />}
              {w.again && <Repeat2 className="again" aria-label="Rewatch" />}
              {w.opening ? <i>FDFS</i> : w.theatre && <Popcorn className="theatre" aria-label="In a theatre" />}
            </small>
          </div>
        </div>
      ))}
    </div>
  );
}

const TITLE = 56, GAP = 28;                            // pixels: the diary's title, and between the two parts

/** The film of the month and the diary, sharing the space there is. */
function Films({ f }) {
  const box = useRef(null);
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setRoom(box.current.clientHeight);
    measure();
    const watch = new ResizeObserver(measure);           // what's around it settles once the fonts are in
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  const n = f.diary.length;
  const sizes = f.top.length > 1 ? [300, 270, 240, 210, 180, 150] : [460, 400, 340, 280, 220, 180];
  const fit = room > 0 && (!f.top.length ? { diary: diaryFit(f.diary, room - TITLE) }
    : n === 1 ? { best: Math.min(sizes[0], room / 1.5) } : shared(f.diary, room, sizes, TITLE + GAP));
  return (
    <div ref={box} className="sc-body">
      {fit && f.top.length > 0 && <Best f={f} width={fit.best} />}
      {fit?.diary && <div className="sc-all"><div className="sc-kicker">{f.name}, day by day</div><Diary watches={f.diary} fit={fit.diary} /></div>}
    </div>
  );
}

const MonthCard = memo(function MonthCard({ f, format }) {
  // Names are sized by their letters: again once the font's in, if it wasn't.
  const [inked, setInked] = useState(fontsIn);
  useEffect(() => { if (!inked) fontsReady().then(() => setInked(true)); }, [inked]);
  return (
    <div className={`sc sc-${format} sc-month`}>
      <Glow f={f} format={format} />
      <Head f={f} title={f.name} what={[f.user && `@${f.user}`, f.year].filter(Boolean).join(' · ')} />
      <Numbers f={f} />
      <Films f={f} />
      <Foot f={f} />
    </div>
  );
});

/** What the cards say. Its numbers are only the plain ones: an average of a few films says little. */
function factsOf(m, user) {
  const numbers = [
    [m.films, m.films === 1 ? 'film' : 'films', Clapperboard, 'green'],
    m.hours > 0 && [m.hours, m.hours === 1 ? 'hour' : 'hours', Hourglass, 'blue'],
    m.trips > 0 && [m.trips, m.trips === 1 ? 'theatre trip' : 'theatre trips', Popcorn, 'orange'],
    m.again > 0 && [m.again, m.again === 1 ? 'rewatch' : 'rewatches', Repeat2, 'green'],
  ].filter(Boolean);
  return { ...m, user, numbers, reel: m.diary, host: location.host };
}

/**
 * The month's picture over the page, with the months before and after it a swipe or a tap away, and all the
 * others under its name.
 *   tops, fresh    as in lib/top.js; onTop(month, {own, fresh}) keeps what they changed
 *   open           false: it's only made ahead, out of sight, for the tap to show it at once
 */
export default function MonthShare({ open, start, entries, films, country, favourites, tops, fresh, onTop, username, theme, onClose }) {
  const months = useMemo(() => monthsIn(entries), [entries]);
  const [month, setMonth] = useState(start);
  const at = months.indexOf(month);
  const counts = useMemo(() => {
    const films = new Map(months.map(m => [m, new Set()]));
    for (const e of entries) films.get(e.date.slice(0, 7)).add(e.filmKey);
    return new Map([...films].map(([m, its]) => [m, its.size]));
  }, [entries, months]);
  // Each month's worked out once, when it's near: the ones beside it are ready to swipe to.
  const factsFor = useMemo(() => {
    const known = new Map();
    return (m) => {
      if (!known.has(m)) known.set(m, factsOf(monthStats(entries, films, m, { favourites, tops, fresh, country }), username));
      return known.get(m);
    };
  }, [entries, films, favourites, tops, fresh, country, username]);
  // Not made ahead: the page first, then what's on it, so a tap is answered at once, however full the month.
  // Not while the page fades in, or a phone gets stuck halfway, with the stats showing through.
  const [opened, setOpened] = useState(!open);
  useEffect(() => { const soon = setTimeout(() => setOpened(true), 160); return () => clearTimeout(soon); }, []);
  const facts = opened ? factsFor(month) : null;
  const cardsOf = (m) => ['story', 'post'].map(size => [size, () => <MonthCard f={factsFor(m)} format={size} />]);
  const [editing, setEditing] = useState(false);
  const [format, setFormat] = useState('story');         // the month changes; Story or Post, as picked, stays
  const [picking, setPicking] = useState(false);         // another month, from them all
  const close = useRef(null), name = useRef(null);
  const picked = () => { setPicking(false); name.current.focus({ preventScroll: true }); };
  const go = (step) => months[at + step] && setMonth(months[at + step]);
  useEffect(() => (open ? lockScroll() : undefined), [open]);
  useEffect(() => { if (open) close.current.focus({ preventScroll: true }); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const key = (e) => {
      if (editing) return;
      if (picking) { if (e.key === 'Escape') picked(); return; }
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  // One colour for as long as it's open: the whole screen changing with every month is a flicker.
  const palette = PALETTES[theme === 'lb' ? 'lb' : 'midnight'];
  const behind = palette[Number(start.slice(5)) % palette.length];
  const one = facts?.top[0];
  const text = facts && `My ${facts.name} in film: ${plural(facts.films, 'film', 'films')}${facts.hours ? `, ${plural(facts.hours, 'hour', 'hours')}` : ''}${facts.trips ? `, ${plural(facts.trips, 'theatre trip', 'theatre trips')}` : ''}.${one ? ` Film of the month: ${one.name}.` : ''}`;
  return (
    <motion.div className={`wrapped month-share${open ? '' : ' waiting'}`} role="dialog" aria-modal="true" aria-label="Share a month" initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="story">
        <div className="story-bg" style={{ background: behind }} />
        <div className="story-top month-top">
          <span className="month-pick">
            <button onClick={() => go(-1)} disabled={at <= 0} aria-label="The month before"><ChevronLeft size={18} /></button>
            <button ref={name} className="month-now" onClick={() => (picking ? picked() : setPicking(true))} disabled={months.length < 2} aria-haspopup="dialog" aria-expanded={picking}>
              <b aria-live="polite">{monthName(month)} {month.slice(0, 4)}</b>{months.length > 1 && <ChevronDown size={16} aria-hidden="true" />}
            </button>
            <button onClick={() => go(1)} disabled={at >= months.length - 1} aria-label="The month after"><ChevronRight size={18} /></button>
          </span>
          <button ref={close} onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className={`slide month-slide${facts ? ' in' : ''}`}>
          {facts && <SharePicture waiting={!open} name={`tldw-${month}`} text={text} facts={facts} format={format} onFormat={setFormat} onEdit={facts.pool.length > 1 ? () => setEditing(true) : null} cards={cardsOf(month)}
            pages={{ index: at, count: months.length, go: (i) => setMonth(months[i]), cardsOf: (i) => cardsOf(months[i]) }} />}
        </div>
        <AnimatePresence>
          {picking && <MonthPick key="pick" counts={counts} month={month} onPick={(m) => { picked(); setMonth(m); }} onClose={picked} />}
        </AnimatePresence>
        <AnimatePresence>
          {editing && <TopEdit key="edit" pool={facts.pool} topFor={(own, without) => topOf(facts.pool, { own, fresh: without, most: facts.most })} own={facts.own} fresh={fresh}
            crown="Film of the month" onDone={(made) => { setEditing(false); onTop(month, made); }} />}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
