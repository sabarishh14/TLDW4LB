import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { lockScroll } from '../lib/scrollLock.js';

/** What saving the new watches means, in the question and in Settings alike. */
export const WHAT_IS_SAVED = 'Saved on our server under your username: each film, the day, your stars, heart and rewatch, all from your public feed. Not your reviews, tags or export.';

/**
 * Asked once for a username: may the server save its new watches between visits? Closing it is a no;
 * Settings can turn it on any time.
 */
export default function KeepAsk({ username, onYes, onNo }) {
  const dialog = useRef(null), no = useRef(onNo);
  no.current = onNo;
  useEffect(() => {
    dialog.current.focus({ preventScroll: true });
    const key = (e) => { if (e.key === 'Escape') no.current(); };
    window.addEventListener('keydown', key);
    const unlock = lockScroll();
    return () => { window.removeEventListener('keydown', key); unlock(); };
  }, []);
  return (
    <motion.div className="modal-backdrop ask-backdrop" onClick={onNo} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div ref={dialog} tabIndex={-1} className="modal ask keep-ask" role="dialog" aria-modal="true" aria-labelledby="keep-title" onClick={e => e.stopPropagation()}
        initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 120, opacity: 0 }} transition={{ type: 'spring', stiffness: 280, damping: 30 }}>
        <div className="ask-head">
          <h2 id="keep-title">Keep your diary up to date daily?</h2>
          <button className="icon-btn" onClick={onNo} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="keep-body">
          <p>Letterboxd only shows us your <b>last 10 films</b>. Log more than that between visits and some go missing from your month.</p>
          <p>Say yes, and we check <b>@{username}</b> twice a day and save the new ones for you.</p>
          <p className="muted small">{WHAT_IS_SAVED} Delete it any time in Settings. It goes by itself after 60 days without a visit.</p>
        </div>
        <div className="ask-foot">
          <button className="btn btn-ghost" onClick={onNo}>No thanks</button>
          <button className="btn btn-primary" onClick={onYes}>Yes, keep it up to date</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
