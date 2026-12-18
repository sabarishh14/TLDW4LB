import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { MONTHS_LONG, MONTHS_SHORT, plural } from '../lib/format.js';

/**
 * The months to go to, dropped from the name of the one shown: the years, and the twelve months of one.
 *   counts     a Map of each month there's something in ('2026-12') to how many films
 *   month      the one shown
 */
export default function MonthPick({ counts, month, onPick, onClose }) {
  const years = [...new Set([...counts.keys()].map(m => m.slice(0, 4)))].sort().reverse();
  const [year, setYear] = useState(month.slice(0, 4));
  const row = useRef(null), here = useRef(null);
  // Which ends of the years have more past them: they fade there.
  const ends = () => {
    const { scrollLeft: x, clientWidth: w, scrollWidth: all } = row.current;
    row.current.style.setProperty('--before', x > 4 ? '32px' : '0px');
    row.current.style.setProperty('--after', x + w < all - 4 ? '32px' : '0px');
  };
  useLayoutEffect(() => {
    const picked = row.current?.querySelector('[aria-pressed="true"]');
    if (picked) { row.current.scrollLeft = picked.offsetLeft - (row.current.clientWidth - picked.offsetWidth) / 2; ends(); }
    here.current.focus({ preventScroll: true });
  }, []);
  // Gone at once when it closes: fading, it'd be see-through over what's under it.
  return (
    <motion.div className="mp-back" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
      <motion.div className="mp" role="dialog" aria-label="Go to a month" onClick={e => e.stopPropagation()}
        initial={{ y: -10, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}>
        {years.length > 1 && (
          <div ref={row} className="mp-years" onScroll={ends} role="group" aria-label="Year">
            {years.map(y => <button key={y} aria-pressed={y === year} onClick={() => setYear(y)}>{y}</button>)}
          </div>
        )}
        <div className="mp-months">
          {MONTHS_SHORT.map((name, i) => {
            const key = `${year}-${String(i + 1).padStart(2, '0')}`, n = counts.get(key), shown = key === month;
            return (
              <button key={name} ref={shown ? here : null} disabled={!n} aria-current={shown || undefined} onClick={() => onPick(key)}
                aria-label={`${MONTHS_LONG[i]} ${year}, ${n ? plural(n, 'film', 'films') : 'nothing'}`}>{name}<small>{n || '–'}</small></button>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}
