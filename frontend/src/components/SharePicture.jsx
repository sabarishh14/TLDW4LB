import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { Check, Copy, Download, Instagram, Pencil, Share2 } from 'lucide-react';
import { SIZES } from './ShareCards.jsx';
import { onPhone } from './Start.jsx';
import { XLogo } from './ui.jsx';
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

/** Does something once the browser has a moment, after a wait. Gives what calls it off. */
function whenIdle(go, wait) {
  let idle = null;
  const timer = setTimeout(() => { if (window.requestIdleCallback) idle = requestIdleCallback(go, { timeout: 2000 }); else go(); }, wait);
  return () => { clearTimeout(timer); if (idle !== null) cancelIdleCallback(idle); };
}

const BETWEEN = 44;                                    // pixels: between two pages, so the next one's out of sight

/**
 * Pages side by side, the one at `index` shown: it slides to the next or the one before, or is swiped there.
 * {at (where it is now, in pages), still (no slide is on), near (the page it slides from), swipe (for their box)}.
 */
function usePages(box, { index, count, go }, stuck) {
  const at = useMotionValue(index), from = useRef(null), calm = useReducedMotion();
  const [settled, setSettled] = useState(index);
  const slide = useCallback((to) => animate(at, to, {
    type: 'tween', duration: calm ? 0 : 0.42, ease: [0.22, 1, 0.36, 1], onComplete: () => setSettled(to),
  }), [at, calm]);
  useEffect(() => {
    const going = slide(index);
    return () => going.stop();
  }, [index, slide]);

  // Where it's sliding from, at most two pages away: far jumps (an arrow key held down) skip what's between.
  const near = Math.max(index - 2, Math.min(index + 2, settled));

  const swipe = count > 1 && !stuck ? {
    onPan: (_, { offset }) => {
      // Where the finger took hold of it. (onPanStart only comes after the first of these.)
      if (from.current === null) { at.stop(); from.current = at.get(); }
      const to = from.current - offset.x / (box.current.clientWidth + BETWEEN);
      const low = Math.max(0, index - 1), high = Math.min(count - 1, index + 1);
      at.set(to < low ? low - (low - to) / 4 : to > high ? high + (to - high) / 4 : to);
    },
    onPanEnd: (_, { offset, velocity }) => {
      from.current = null;
      const far = Math.abs(offset.x) > box.current.clientWidth * 0.2 || Math.abs(velocity.x) > 400;
      const to = index + (far && Math.abs(offset.x) > Math.abs(offset.y) ? -Math.sign(offset.x) : 0);
      if (to !== index && to >= 0 && to < count) go(to);
      else slide(index);
    },
  } : {};
  return { at, still: settled === index, near, swipe };
}

/**
 * The picture, its sizes to pick from, and what to do with it.
 *   cards      [[size, ref => its card]], the one shown first first
 *   name       the file's, before its size
 *   text       what a post says with it
 *   facts      what the cards say: new ones, and they're drawn again
 *   onEdit     if there's something on it to change
 *   format, onFormat   the size shown, if it's kept outside
 *   pages      {index, count, go(index), cardsOf(index)}: when there are more like it to swipe to
 *   children   more buttons
 */
export default function SharePicture({ cards, name, text, facts, onEdit, format: kept, onFormat, pages, children }) {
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
  const { at, still, near, swipe } = usePages(box, pages || { index: 0, count: 1 }, Boolean(paste));
  const track = useTransform(at, (a) => `translateX(calc(${-a * 100}% - ${a * BETWEEN}px))`);
  const here = pages ? pages.index : 0;
  useEffect(() => { setNote(''); setPaste(null); }, [name]);

  // Only the card looked at is drawn at once. The others it's a tap or a swipe to (the months beside it,
  // its other size) come after, one at a time, while nothing else is going on: ready before they're asked for.
  const idOf = (i, f) => `${i} ${f}`;
  const [ready, setReady] = useState([]);
  const beside = pages ? [here + 1, here - 1].filter(i => i >= 0 && i < pages.count).map(i => idOf(i, format)) : [];
  const wanted = [idOf(here, format), ...beside, ...cards.map(([f]) => idOf(here, f))];
  const next = wanted.find(id => !ready.includes(id));
  useEffect(() => {
    if (!still || !next) return undefined;
    const add = () => setReady(list => [...list.filter(id => wanted.includes(id)), next]);
    if (next !== wanted[0]) return whenIdle(add, 250);
    add();                                             // it's shown already: only to be kept
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [still, next]);
  const hurry = () => { if (beside.some(id => !ready.includes(id))) setReady(list => [...new Set([...list, ...beside])]); };
  const passing = (i) => i >= Math.min(here, near) && i <= Math.max(here, near);
  const shown = (pages ? Array.from({ length: pages.count }, (_, i) => i) : [0])
    .map(i => [i, cards.map(([f]) => f).filter(f => ready.includes(idOf(i, f)) || (f === format && passing(i)))]).filter(([, sizes]) => sizes.length);
  // Drawn while it's looked at, so a tap shares at once: a phone only shares soon after the tap.
  const pictureOf = useCallback((f) => {
    const kept = pictures.current;
    kept[f] ||= drawnCard(refs[f].current, SIZES[f]).catch((e) => { delete kept[f]; throw e; });
    return kept[f];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { pictures.current = {}; }, [facts]);
  // Drawing holds everything up for a moment: with pages to swipe, only once one's been looked at for a
  // while, and only the size shown.
  const ahead = pages ? format : cards.map(([f]) => f).join();
  useEffect(() => {
    if (!still) return undefined;
    let gone = false;
    const stop = whenIdle(async () => {
      for (const f of ahead.split(',')) if (!gone) await pictureOf(f).catch(() => {});
    }, 1500);
    return () => { gone = true; stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pictureOf, facts, still, ahead]);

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
      <motion.div className={`sc-bar${pages ? ' sc-in' : ''}`} {...(pages ? {} : rise(0.1))}>
        <div className="sc-tabs" role="group" aria-label="Picture">
          {cards.map(([f]) => <button key={f} aria-pressed={format === f} onClick={() => pick(f)}>{f === 'post' ? <><XLogo /> Post</> : <><Instagram size={16} /> Story</>}</button>)}
        </div>
        {onEdit && <button className="sc-edit" onClick={() => { setPaste(null); setNote(''); onEdit(); }} aria-label="Edit your top 5"><Pencil size={15} /> Top 5</button>}
      </motion.div>
      <motion.div ref={box} className={`sc-box${pages ? ' pages sc-in' : ''}`} {...(pages ? { onPointerDown: hurry } : pop(0.15))} {...swipe}>
        <motion.div className="sc-track" style={{ transform: track }}>
          {shown.map(([i, sizes]) => (
            <div key={i} className="sc-page" style={{ left: `calc(${i * 100}% + ${i * BETWEEN}px)` }} aria-hidden={i !== here}>
              {(i === here ? cards : pages.cardsOf(i)).map(([f, card]) => sizes.includes(f) && (
                <div key={f} className={`sc-frame${f === format ? '' : ' away'}${paste ? ' blurred' : ''}`} style={place(f)} aria-hidden={f !== format || Boolean(paste)}>
                  {card(i === here ? refs[f] : null)}
                </div>
              ))}
            </div>
          ))}
        </motion.div>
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
      <motion.div className={`story-actions${pages ? ' sc-in' : ''}`} {...(pages ? {} : rise(0.5))}>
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
