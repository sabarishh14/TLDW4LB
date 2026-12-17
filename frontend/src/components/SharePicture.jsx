import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Download, Instagram, Pencil, Share2 } from 'lucide-react';
import { SIZES } from './ShareCards.jsx';
import { onPhone } from './Start.jsx';
import { XLogo } from './ui.jsx';
import { QUOTE_POST, canCopy, copy, download, drawn, share, xPost } from '../lib/share.js';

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

/**
 * The picture, its sizes to pick from, and what to do with it.
 *   cards      [[size, ref => its card]], the one shown first first
 *   name       the file's, before its size
 *   text       what a post says with it
 *   facts      what the cards say: new ones, and they're drawn again
 *   onEdit     if there's something on it to change
 *   format, onFormat   the size shown, if it's kept outside (to stay when the picture is another's)
 *   children   more buttons
 */
export default function SharePicture({ cards, name, text, facts, onEdit, format: kept, onFormat, children }) {
  const [own, setOwn] = useState(cards[0][0]);
  const format = kept || own, setFormat = onFormat || setOwn;
  const [note, setNote] = useState('');
  const refs = { post: useRef(null), story: useRef(null) };
  const pictures = useRef({});
  const box = useRef(null);
  const place = useFit(box, SIZES);
  const phone = useMemo(sharesFiles, []);
  const file = `${name}-${format}.png`;
  // Drawn while it's looked at, so a tap shares at once: a phone only shares soon after the tap.
  const pictureOf = useCallback((f) => {
    const kept = pictures.current;
    kept[f] ||= drawn(refs[f].current, SIZES[f]).catch((e) => { delete kept[f]; throw e; });
    return kept[f];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    let gone = false;
    pictures.current = {};
    const later = setTimeout(async () => {
      for (const [f] of cards) if (!gone) await pictureOf(f).catch(() => {});
    }, 1200);
    return () => { gone = true; clearTimeout(later); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pictureOf, facts]);

  const site = location.origin;
  // X can't be handed a picture: it's copied (or saved), and says so over the picture before X opens,
  // so the paste isn't missed. The post quotes the launch post, if there is one.
  const [paste, setPaste] = useState(null);          // 'copied' | 'saved'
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
      <motion.div className="sc-bar" {...rise(0.1)}>
        <div className="sc-tabs" role="group" aria-label="Picture">
          {cards.map(([f]) => <button key={f} aria-pressed={format === f} onClick={() => pick(f)}>{f === 'post' ? <><XLogo /> Post</> : <><Instagram size={16} /> Story</>}</button>)}
        </div>
        {onEdit && <button className="sc-edit" onClick={() => { setPaste(null); setNote(''); onEdit(); }} aria-label="Edit your top 5"><Pencil size={15} /> Top 5</button>}
      </motion.div>
      <motion.div ref={box} className="sc-box" {...pop(0.15)}>
        {cards.map(([f, card]) => (
          <div key={f} className={`sc-frame${f === format ? '' : ' away'}${paste ? ' blurred' : ''}`} style={place(f)} aria-hidden={f !== format || Boolean(paste)}>
            {card(refs[f])}
          </div>
        ))}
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
      <motion.div className="story-actions" {...rise(0.5)}>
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
