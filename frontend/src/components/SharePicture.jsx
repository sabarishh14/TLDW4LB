import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Copy, Download, Instagram, Pencil, Share2 } from 'lucide-react';
import { SIZES } from './ShareCards.jsx';
import { onPhone } from './Start.jsx';
import { XLogo } from './ui.jsx';
import { whenIdle } from '../lib/idle.js';
import { QUOTE_POST, canCopy, copy, download, drawnCard, share, xPost } from '../lib/share.js';

// A picture to share, as a post or a story: the year's (Wrapped.jsx) and the month's (MonthShare.jsx).

export const rise = (delay = 0) => ({ initial: { opacity: 0, y: 30 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.6, ease: [0.22, 1, 0.36, 1] } });
export const pop = (delay = 0) => ({ initial: { opacity: 0, scale: 0.6 }, animate: { opacity: 1, scale: 1 }, transition: { delay, type: 'spring', stiffness: 220, damping: 16 } });

export const PASTE = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform) ? '⌘V' : 'Ctrl+V';
export const SORRY = 'Couldn’t make the picture in this browser. A screenshot works too!';

/** Where a phone can share a picture to an app. */
export const sharesFiles = () => {
  try {
    return onPhone && Boolean(navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }));
  } catch {
    return false;
  }
};

/** The size a picture is shown at to fit its box, and where. */
function useFit(box, sizes) {
  const [room, setRoom] = useState(null);
  useLayoutEffect(() => {
    const measure = () => setRoom({ w: box.current.clientWidth, h: box.current.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [box]);
  return (format) => {
    if (!room) return { opacity: 0 };
    const { width, height } = sizes[format], scale = Math.min(room.w / width, room.h / height);
    return { width, height, left: (room.w - width * scale) / 2, top: (room.h - height * scale) / 2, transform: `scale(${scale})`, borderRadius: 10 / scale };
  };
}

const BETWEEN = 44;                                    // pixels: between two pages, so the next one's out of sight
const TAPPED = { duration: 420, easing: 'cubic-bezier(0.3, 0.25, 0.1, 1)' };
const LET_GO = { duration: 340, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' };      // it's moving already

/**
 * Pages side by side, the one at `index` shown: it slides to the next or the one before, or is swiped there.
 * The slide is the browser's own animation, of nothing but where the pages are: a phone's graphics do that
 * by themselves, so it stays smooth while the next page is being made.
 * {track (ref for what holds them), still (no slide is on), near (the page it slides from), way (the last
 * change: -1 back, 1 on), leap (the page it's leaving for one far off: that's put beside the new one for the
 * slide, or it'd go past all those between, which aren't there), swipe (for their box)}.
 */
function usePages(box, { index, count, go }, stuck) {
  const track = useRef(null), slide = useRef(null), from = useRef(null), swiped = useRef(false), calm = useReducedMotion();
  const [settled, setSettled] = useState(index);
  const [last, setLast] = useState({ index, way: -1, from: index });     // it opens on the latest, with only earlier ones to go to
  if (last.index !== index) setLast({ index, way: Math.sign(index - last.index), from: last.index });
  const leapt = Math.abs(index - last.from) > 2;

  // Its exact width: a phone's is seldom a whole number, and what's rounded off adds up over years of months,
  // so a slide would end beside where the page rests, and jump there.
  const step = () => box.current.getBoundingClientRect().width + BETWEEN;
  const now = () => -new DOMMatrixReadOnly(getComputedStyle(track.current).transform).m41 / step();      // in pages
  const hold = useCallback((at) => {
    slide.current?.cancel();
    slide.current = null;
    track.current.style.transform = `translateX(calc(${-at * 100}% - ${at * BETWEEN}px))`;
  }, []);
  const slideTo = useCallback((to, how, by = 0) => {
    const at = now() + by;
    hold(to);
    if (calm || Math.abs(at - to) < 0.002) { setSettled(to); return; }
    // In pixels: a share of the width isn't something the graphics can work out by themselves.
    slide.current = track.current.animate([at, to].map(a => ({ transform: `translateX(${-a * step()}px)` })), how);
    slide.current.onfinish = () => { slide.current = null; setSettled(to); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hold, calm]);
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (placed.current) slideTo(index, swiped.current ? LET_GO : TAPPED, leapt ? index - last.way - last.from : 0);
    else hold(index);
    placed.current = true;
    swiped.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, hold, slideTo]);
  useEffect(() => () => slide.current?.cancel(), []);

  // Where it's sliding from, at most two pages away: far jumps (an arrow key held down) skip what's between.
  const near = Math.max(index - 2, Math.min(index + 2, settled));

  const swipe = count > 1 && !stuck ? {
    onPan: (_, { offset }) => {
      // Where the finger took hold of it. (onPanStart only comes after the first of these.)
      if (from.current === null) from.current = now();
      const to = from.current - offset.x / step();
      const low = Math.max(0, index - 1), high = Math.min(count - 1, index + 1);
      hold(to < low ? low - (low - to) / 4 : to > high ? high + (to - high) / 4 : to);
    },
    onPanEnd: (_, { offset, velocity }) => {
      from.current = null;
      const far = Math.abs(offset.x) > box.current.clientWidth * 0.2 || Math.abs(velocity.x) > 400;
      const to = index + (far && Math.abs(offset.x) > Math.abs(offset.y) ? -Math.sign(offset.x) : 0);
      if (to !== index && to >= 0 && to < count) { swiped.current = true; go(to); } else slideTo(index, LET_GO);
    },
  } : {};
  const still = settled === index;
  return { track, still, near, way: last.way, leap: leapt && !still ? last.from : null, swipe };
}

/**
 * The picture, its sizes to pick from, and what to do with it.
 *   cards      [[size, () => its card]], the one shown first first
 *   name       the file's, before its size
 *   text       what a post says with it
 *   facts      what the cards say: new ones, and they're drawn again
 *   onEdit     if there's something on it to change
 *   format, onFormat   the size shown, if it's kept outside
 *   pages      {index, count, go(index), cardsOf(index)}: when there are more like it to swipe to
 *   waiting    it's only made ahead, out of sight: nothing more than the card is done yet
 *   children   more buttons
 */
export default function SharePicture({ cards, name, text, facts, onEdit, format: kept, onFormat, pages, waiting = false, children }) {
  const [own, setOwn] = useState(cards[0][0]);
  const format = kept || own, setFormat = onFormat || setOwn;
  const [note, setNote] = useState('');
  const refs = { post: useRef(null), story: useRef(null) };
  const pictures = useRef({});
  const box = useRef(null);
  const place = useFit(box, SIZES);
  const phone = useMemo(sharesFiles, []);
  const file = `${name}-${format}.png`;
  const [paste, setPaste] = useState(null);          // 'copied' | 'saved'
  const { track, still, near, way, leap, swipe } = usePages(box, pages || { index: 0, count: 1 }, Boolean(paste));
  const here = pages ? pages.index : 0;
  useEffect(() => { setNote(''); setPaste(null); }, [name]);

  // Only the card looked at is drawn at once. The others it's a tap or a swipe to come after, one at a time,
  // while nothing else is going on: the next two the way it's going, so quick taps find them there, the one
  // it came from, and its other size.
  const idOf = (i, f) => `${i} ${f}`;
  const [ready, setReady] = useState([]);
  const beside = pages ? [here + way, here - way, here + 2 * way].filter(i => i >= 0 && i < pages.count).map(i => idOf(i, format)) : [];
  const wanted = [idOf(here, format), ...beside, ...cards.map(([f]) => idOf(here, f))];
  const next = wanted.find(id => !ready.includes(id));
  useEffect(() => {
    if (!next || waiting || leap !== null) return undefined;
    const add = () => setReady(list => [...list.filter(id => id !== next && Math.abs(parseInt(id, 10) - here) <= 2), next]);
    if (next !== wanted[0]) return whenIdle(add, ready.length > 1 ? 60 : 350);         // the first once it's open
    add();                                             // it's shown already: only to be kept
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, waiting, leap]);
  const hurry = () => { const missing = beside.slice(0, 2).filter(id => !ready.includes(id)); if (missing.length) setReady(list => [...list, ...missing]); };
  const passing = (i) => (leap !== null ? i === here || i === leap : i >= Math.min(here, near) && i <= Math.max(here, near));
  const shown = (pages ? Array.from({ length: pages.count }, (_, i) => i) : [0])
    .filter(i => (leap !== null ? passing(i) : Math.abs(i - here) <= 2))
    .map(i => [i, cards.map(([f]) => f).filter(f => ready.includes(idOf(i, f)) || (f === format && passing(i)))]).filter(([, sizes]) => sizes.length);
  // Drawn while it's looked at, so a tap shares at once: a phone only shares soon after the tap.
  const pictureOf = useCallback((f) => {
    const kept = pictures.current;
    kept[f] ||= drawnCard(refs[f].current?.firstElementChild, SIZES[f]).catch((e) => { delete kept[f]; throw e; });
    return kept[f];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { pictures.current = {}; }, [facts]);
  // Drawing holds everything up for a moment: with pages to swipe, only once one's been looked at for a
  // while, and only the size shown.
  const ahead = pages ? format : cards.map(([f]) => f).join();
  useEffect(() => {
    if (!still || waiting) return undefined;
    let gone = false;
    const stop = whenIdle(async () => {
      for (const f of ahead.split(',')) if (!gone) await pictureOf(f).catch(() => {});
    }, 1500);
    return () => { gone = true; stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pictureOf, facts, still, ahead, waiting]);

  const site = location.origin;
  // X can't be handed a picture: it's copied (or saved), and says so over the picture before X opens,
  // so the paste isn't missed. The post quotes the launch post, if there is one.
  const openX = () => {
    const tab = window.open(xPost(text, QUOTE_POST || site), '_blank');
    if (tab) tab.opener = null;
  };

  const act = (how) => async () => {
    setNote('');
    try {
      const picture = await pictureOf(format);
      if (how === 'share') await share(picture, file, format === 'post' ? `${text} ${site}` : undefined);
      else if (how === 'save') download(picture, file);
      else if (how === 'copy') setNote(await copy(picture) ? `Copied. Paste it with ${PASTE}.` : SORRY);
      else if (how === 'x') {
        const copied = await copy(picture);
        if (!copied) download(picture, file);
        setPaste(copied ? 'copied' : 'saved');
      }
    } catch {
      setNote(SORRY);
    }
  };
  const pick = (f) => { setFormat(f); setNote(''); setPaste(null); };

  return (
    <>
      <motion.div className="sc-bar" {...(pages ? {} : rise(0.1))}>
        <div className="sc-tabs" role="group" aria-label="Picture">
          {cards.map(([f]) => <button key={f} aria-pressed={format === f} onClick={() => pick(f)}>{f === 'post' ? <><XLogo /> Post</> : <><Instagram size={16} /> Story</>}</button>)}
        </div>
        {onEdit && <button className="sc-edit" onClick={() => { setPaste(null); setNote(''); onEdit(); }} aria-label="Edit your top 5"><Pencil size={15} /> Top 5</button>}
      </motion.div>
      <motion.div ref={box} className={`sc-box${pages ? ' pages' : ''}`} {...(pages ? { onPointerDown: hurry } : pop(0.15))} {...swipe}>
        <div ref={track} className="sc-track">
          {shown.map(([i, sizes]) => [i, sizes, i === leap ? here - way : i]).map(([i, sizes, spot]) => (
            <div key={i} className="sc-page" style={{ left: `calc(${spot * 100}% + ${spot * BETWEEN}px)` }} aria-hidden={i !== here}>
              {(i === here ? cards : pages.cardsOf(i)).map(([f, card]) => sizes.includes(f) && (
                <div key={f} ref={i === here ? refs[f] : null} className={`sc-frame${f === format ? '' : ' away'}${paste ? ' blurred' : ''}`} style={place(f)} aria-hidden={f !== format || Boolean(paste)}>
                  {card()}
                </div>
              ))}
            </div>
          ))}
        </div>
        <AnimatePresence>
          {paste && (
            <motion.div className="sc-paste" role="status" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}>
              <span className="sc-paste-tick"><Check size={26} strokeWidth={3} /></span>
              <b>{paste === 'copied' ? 'Picture copied' : 'Picture saved'}</b>
              <p>{paste === 'copied' ? <>Open X and just paste it into your post: <kbd>{PASTE}</kbd></> : 'Open X and add it to your post from your downloads.'}</p>
              <button className="btn" onClick={openX}><XLogo /> Open X</button>
              <button className="sc-paste-back" onClick={() => setPaste(null)}>Back to the picture</button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
      <p className="sc-note" aria-live="polite">{note}</p>
      <motion.div className="story-actions" {...(pages ? {} : rise(0.5))}>
        {phone ? (
          <>
            <button className="btn" onClick={act('share')}><Share2 size={16} /> Share</button>
            <button className="btn ghost" onClick={act('save')}><Download size={16} /> Save</button>
          </>
        ) : format === 'post' ? (
          <>
            <button className="btn" onClick={act('x')}><XLogo /> Post on X</button>
            <button className="btn ghost" onClick={act('save')}><Download size={16} /> Save image</button>
          </>
        ) : (
          <>
            <button className="btn" onClick={act('save')}><Download size={16} /> Save image</button>
            {canCopy() && <button className="btn ghost" onClick={act('copy')}><Copy size={16} /> Copy</button>}
          </>
        )}
        {children}
      </motion.div>
    </>
  );
}
