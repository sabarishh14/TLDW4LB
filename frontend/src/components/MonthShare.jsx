import { forwardRef, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Clapperboard, Heart, Hourglass, Popcorn, Repeat2, X } from 'lucide-react';
import { Foot, Glow, Head, Numbers, Pic } from './ShareCards.jsx';
import SharePicture from './SharePicture.jsx';
import TopEdit from './TopEdit.jsx';
import { Fit, Stars } from './ui.jsx';
import { ending, plural } from '../lib/format.js';
import { READS, diaryFit, fits, monthStats, monthsIn, shared } from '../lib/month.js';
import { lockScroll } from '../lib/scrollLock.js';
import { PALETTES } from '../lib/themes.js';
import { topOf } from '../lib/top.js';

// A month on one picture, for the end of it: the film of the month, and the diary, every watch of it by
// the day. What's only worth saying of a year stays in the year's story.

/** The film of the month, and the rest of the top five, if any, beside it. */
function Best({ f, width }) {
  const [one, ...next] = f.top, row = Math.min(130, (width * 1.5 - 12 * (next.length - 1)) / next.length), title = Math.min(25, row * 0.4);
  const words = (936 - width - 56) * 11 / 21 - 54 - row * 2 / 3;                           // the width left for a name beside its poster
  return (
    <div className={`sc-best${next.length ? '' : ' alone'}`} style={{ '--w': `${width}px`, '--row': `${row}px`, '--title': `${title}px` }}>
      <Pic film={one} size="w500" />
      <div className="sc-first">
        <span className="sc-badge gold">Film of the month</span>
        <Fit max={next.length ? 46 : 64} lines={3}>{one.name}</Fit>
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
                <div className={lines === 1 ? 'one-line' : ''} style={{ '--title': `${size}px` }}><Fit max={size} min={size * 0.75} lines={lines} short={m.short} reads={Math.min(READS, size * 0.95)}>{m.name}</Fit><Stars rating={m.rating} className="sc-stars" /></div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Every watch: its day, the film, its stars, and whether it was in a theatre, on its first day, or again. */
function Diary({ watches, fit: { across, row, gap, between, pad, lines, title, day, stars } }) {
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
            <Fit max={title} min={title * 0.75} lines={lines} short={w.short} reads={Math.min(READS, title * 0.95)}>{w.name}</Fit>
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

const MonthCard = memo(forwardRef(function MonthCard({ f, format }, ref) {
  return (
    <div ref={ref} className={`sc sc-${format} sc-month`}>
      <Glow f={f} />
      <Head f={f} title={f.name} what={[f.user && `@${f.user}`, f.year].filter(Boolean).join(' · ')} />
      <Numbers f={f} />
      <Films f={f} />
      <Foot f={f} />
    </div>
  );
}));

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
 * The month's picture over the page, with the months before and after it a swipe or a tap away.
 *   tops, fresh    as in lib/top.js; onTop(month, {own, fresh}) keeps what they changed
 */
export default function MonthShare({ start, entries, films, country, favourites, tops, fresh, onTop, username, theme, onClose }) {
  const months = useMemo(() => monthsIn(entries), [entries]);
  const [month, setMonth] = useState(start);
  const at = months.indexOf(month);
  // Each month's worked out once, when it's near: the ones beside it are ready to swipe to.
  const factsFor = useMemo(() => {
    const known = new Map();
    return (m) => {
      if (!known.has(m)) known.set(m, factsOf(monthStats(entries, films, m, { favourites, tops, fresh, country }), username));
      return known.get(m);
    };
  }, [entries, films, favourites, tops, fresh, country, username]);
  const facts = factsFor(month);
  const cardsOf = (m) => ['story', 'post'].map(size => [size, ref => <MonthCard ref={ref} f={factsFor(m)} format={size} />]);
  const [editing, setEditing] = useState(false);
  const [format, setFormat] = useState('story');         // the month changes; Story or Post, as picked, stays
  const close = useRef(null);
  const go = (step) => months[at + step] && setMonth(months[at + step]);
  useEffect(() => lockScroll(), []);
  useEffect(() => close.current.focus({ preventScroll: true }), []);
  useEffect(() => {
    const key = (e) => {
      if (editing) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const palette = PALETTES[theme === 'lb' ? 'lb' : 'midnight'];
  const behind = palette[Number(month.slice(5)) % palette.length];
  const one = facts.top[0];
  const text = `My ${facts.name} in film: ${plural(facts.films, 'film', 'films')}${facts.hours ? `, ${plural(facts.hours, 'hour', 'hours')}` : ''}${facts.trips ? `, ${plural(facts.trips, 'theatre trip', 'theatre trips')}` : ''}.${one ? ` Film of the month: ${one.name}.` : ''}`;
  return (
    <motion.div className="wrapped" role="dialog" aria-modal="true" aria-label="Share a month" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="story" initial={{ scale: 0.9, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 24 }}>
        <AnimatePresence initial={false}>
          <motion.div key={behind} className="story-bg" style={{ background: behind }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0.99 }} transition={{ duration: 0.45 }} />
        </AnimatePresence>
        <div className="story-top month-top">
          <span className="month-pick">
            <button onClick={() => go(-1)} disabled={at <= 0} aria-label="The month before"><ChevronLeft size={18} /></button>
            <b aria-live="polite">{facts.name} {facts.year}</b>
            <button onClick={() => go(1)} disabled={at >= months.length - 1} aria-label="The month after"><ChevronRight size={18} /></button>
          </span>
          <button ref={close} onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="slide month-slide">
          <SharePicture name={`tldw-${month}`} text={text} facts={facts} format={format} onFormat={setFormat} onEdit={facts.pool.length > 1 ? () => setEditing(true) : null} cards={cardsOf(month)}
            pages={{ index: at, count: months.length, go: (i) => setMonth(months[i]), cardsOf: (i) => cardsOf(months[i]) }} />
        </div>
        <AnimatePresence>
          {editing && <TopEdit key="edit" pool={facts.pool} topFor={(own, without) => topOf(facts.pool, { own, fresh: without, most: facts.most })} own={facts.own} fresh={fresh}
            crown="Film of the month" onDone={(made) => { setEditing(false); onTop(month, made); }} />}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
