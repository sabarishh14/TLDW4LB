import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Search, X } from 'lucide-react';
import { listYear, looksTheatre } from '../lib/diary.js';
import { plural } from '../lib/format.js';
import { lockScroll } from '../lib/scrollLock.js';

/**
 * After an import: is one of the export's lists the films seen in theatres? The ones ticked go on
 * to the theatre sheet (TheatreAsk), their watches picked there, to check before anything's saved.
 *
 *   lists          as listsToAsk gives them: {name, films, inDiary}, the likeliest first
 *   chosen         the names picked last time
 *   onPick(names)  the lists ticked
 *   onNone()       none of them
 */
export default function ListAsk({ lists, chosen = [], onPick, onNone }) {
  const [ticked, setTicked] = useState(() => new Set(lists.filter(l => (chosen.length ? chosen.includes(l.name) : looksTheatre(l.name))).map(l => l.name)));
  const [q, setQ] = useState('');
  const dialog = useRef(null), none = useRef(onNone);
  none.current = onNone;
  const want = q.trim().toLowerCase();
  const shown = want ? lists.filter(l => l.name.toLowerCase().includes(want)) : lists;

  useEffect(() => {
    dialog.current.focus({ preventScroll: true });
    const key = (e) => { if (e.key === 'Escape') none.current(); };
    window.addEventListener('keydown', key);
    const unlock = lockScroll();
    return () => { window.removeEventListener('keydown', key); unlock(); };
  }, []);

  const tick = (name) => setTicked(old => { const next = new Set(old); if (!next.delete(name)) next.add(name); return next; });
  return (
    <motion.div className="modal-backdrop ask-backdrop" onClick={onNone} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div ref={dialog} tabIndex={-1} className="modal ask" role="dialog" aria-modal="true" aria-labelledby="lists-title" onClick={e => e.stopPropagation()}
        initial={{ y: 120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 120, opacity: 0 }} transition={{ type: 'spring', stiffness: 280, damping: 30 }}>
        <div className="ask-head">
          <div>
            <h2 id="lists-title">Is one of these your theatre list?</h2>
            <p>{plural(lists.length, 'list', 'lists')} in your export {lists.length === 1 ? 'has' : 'have'} films from your diary. Tick the ones with the films you saw in a theatre: you'll see which watches they mark before anything's saved.</p>
          </div>
          <button className="icon-btn" onClick={onNone} aria-label="Close"><X size={18} /></button>
        </div>
        {lists.length > 8 && (
          <label className="field ask-search">
            <Search size={16} style={{ color: 'var(--text2)' }} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a list" aria-label="Find a list" />
            {q && <button className="field-clear" onClick={() => setQ('')} aria-label="Clear search"><X size={15} /></button>}
          </label>
        )}
        <div className="ask-list list-rows">
          {!shown.length && <p className="ask-none">No list called “{q.trim()}”.</p>}
          {shown.map(l => {
            const on = ticked.has(l.name), year = listYear(l.name);
            return (
              <button key={l.name} className={`list-row ${on ? 'on' : ''}`} role="checkbox" aria-checked={on} onClick={() => tick(l.name)}>
                <span className="tag-tick">{on && <Check size={14} strokeWidth={3} />}</span>
                <span className="list-name">
                  <b>{l.name}</b>
                  <small>
                    {plural(l.films.length, 'film', 'films')}{l.inDiary < l.films.length ? `, ${l.inDiary} in your diary` : ''}
                    {year ? ` · its ${year} watches` : ''}
                  </small>
                </span>
                {looksTheatre(l.name) && <span className="list-hint">Sounds like it</span>}
              </button>
            );
          })}
        </div>
        <div className="ask-foot">
          <button className="btn btn-ghost" onClick={onNone}>None of these</button>
          <button className="btn btn-primary" disabled={!ticked.size} onClick={() => onPick([...ticked])}>
            {ticked.size ? 'Next' : 'Tick a list'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
