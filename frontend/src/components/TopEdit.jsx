import { useEffect, useRef, useState } from 'react';
import { Reorder, motion } from 'framer-motion';
import { GripVertical, Repeat2, RotateCcw, X } from 'lucide-react';
import { Stars } from './ui.jsx';
import { poster } from '../lib/format.js';
import { allowed, mixed } from '../lib/top.js';

// The top five of a picture, to change by hand: drag them into order, take one out, tap another in, or
// leave out the rewatches. Over the story, like its other sheets.

const MOST = 5, AT_FIRST = 60;                         // films: in a top, and to choose from before asking for the rest

const Art = ({ film }) => (film.poster_path ? <img src={poster(film.poster_path, 'w185')} alt="" loading="lazy" draggable={false} /> : <span className="ph">{film.name}</span>);

function Row({ film, at, crown, alone, onMove, onOut }) {
  return (
    <Reorder.Item value={film.film_key} className={`te-row${at ? '' : ' first'}`} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}
      whileDrag={{ scale: 1.03, boxShadow: '0 14px 34px rgba(0, 0, 0, 0.55)', cursor: 'grabbing' }} transition={{ type: 'spring', stiffness: 520, damping: 40 }}>
      <button className="te-grip" aria-label={`Move ${film.name}, now number ${at + 1}, with the up and down arrow keys`}
        onKeyDown={(e) => { const step = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (step) { e.preventDefault(); onMove(step); } }}><GripVertical size={18} /></button>
      <span className="te-n">{at + 1}</span>
      <Art film={film} />
      <span className="te-name"><b>{film.name}</b><small><Stars rating={film.rating} className="stars-white" />{film.again && <Repeat2 aria-label="Rewatch" />}{!at && <i>{crown}</i>}</small></span>
      {!alone && <button className="te-out" onPointerDown={e => e.stopPropagation()} onClick={onOut} aria-label={`Take out ${film.name}`}><X size={16} /></button>}
    </Reorder.Item>
  );
}

/**
 *   pool      every film it could have, the best first (lib/top.js)
 *   topFor    (own, fresh) => the films it shows
 *   own       the order they gave it (film keys), if they have; fresh: no rewatches
 *   crown     what the first of them is called: 'Film of the month'
 *   onDone    ({own, fresh}), however it's closed; own is null when it's ours again
 */
export default function TopEdit({ pool, topFor, own: before, fresh: without, crown, onDone }) {
  const [own, setOwn] = useState(before || null);
  const [fresh, setFresh] = useState(Boolean(without));
  const [all, setAll] = useState(false);
  const top = topFor(own, fresh), keys = top.map(m => m.film_key);
  const others = allowed(pool, fresh).filter(m => !keys.includes(m.film_key));
  const usual = (list) => { const ours = topFor(null, fresh); return ours.length === list.length && ours.every((m, i) => m.film_key === list[i]); };
  const done = () => onDone({ own: own && !usual(keys) ? own : null, fresh });

  const move = (at, step) => {
    const to = at + step, next = [...keys];
    if (to < 0 || to >= keys.length) return;
    [next[at], next[to]] = [next[to], next[at]];
    setOwn(next);
  };
  const add = (key) => setOwn([...keys.slice(0, MOST - 1), key]);

  const button = useRef(null);
  useEffect(() => button.current.focus({ preventScroll: true }), []);
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') done(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  return (
    <motion.div className="more-backdrop" onClick={done} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="more-sheet te" role="dialog" aria-modal="true" aria-label="Edit your top 5" onClick={e => e.stopPropagation()}
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}>
        <div className="te-head">
          <b>Your top 5</b>
          {own && !usual(keys) && <button className="te-reset" onClick={() => setOwn(null)}><RotateCcw size={14} /> Reset</button>}
          <button ref={button} className="te-done" onClick={done}>Done</button>
        </div>
        {mixed(pool) && (
          <button className="te-fresh" role="switch" aria-checked={fresh} onClick={() => setFresh(!fresh)}>
            <span><Repeat2 size={16} /> Leave out rewatches</span><i className={`switch${fresh ? ' on' : ''}`} />
          </button>
        )}
        <Reorder.Group axis="y" values={keys} onReorder={setOwn} className="te-top">
          {top.map((m, i) => <Row key={m.film_key} film={m} at={i} crown={crown} alone={top.length === 1} onMove={step => move(i, step)} onOut={() => setOwn(keys.filter(k => k !== m.film_key))} />)}
        </Reorder.Group>
        <p className="te-hint">
          {top.length > 1 && 'Drag to reorder. '}{others.length > 0 && (top.length < MOST ? 'Tap a film to add it.' : `Tap a film to swap it with #${MOST}.`)}
        </p>
        {others.length > 0 && (
          <div className="more-films te-others">
            {(all ? others : others.slice(0, AT_FIRST)).map(m => (
              <button key={m.film_key} onClick={() => add(m.film_key)} aria-label={`Put in ${m.name}`}>
                <Art film={m} />{m.again && <Repeat2 className="te-again" aria-label="Rewatch" />}
                <b>{m.name}</b><Stars rating={m.rating} className="stars-white" />
              </button>
            ))}
            {!all && others.length > AT_FIRST && <button className="te-all" onClick={() => setAll(true)}>Show all {others.length}</button>}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
