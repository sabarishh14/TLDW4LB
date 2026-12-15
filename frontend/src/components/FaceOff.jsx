import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, RotateCcw } from 'lucide-react';
import { poster } from '../lib/format.js';
import { entryOf, forTheTop, nextPair, ordersLeft, placeOf, tapped } from '../lib/knockout.js';
import { Stars } from './ui.jsx';

// The story's knockout: two of the top five at a time, tap the one you loved more, until their order is
// known (lib/knockout.js says who meets whom). The first of them is the film of the year.

const REVEAL_MS = 7000;
const CONFETTI = ['#f7d56b', '#ff8000', '#00e054', '#40bcf4', '#ff5d7a', '#ffffff'];

function Film({ film, size = 'w342' }) {
  return film.poster_path ? <img src={poster(film.poster_path, size)} alt="" draggable={false} /> : <span className="no-poster">{film.name}</span>;
}

/** One of the two. It flies in from its side; picked, it comes forward; not picked, it drops away. */
function Contender({ film, side, state, onPick }) {
  const from = side === 'left' ? -1 : 1;
  const look = {
    waiting: { x: 0, y: 0, rotate: from * 3.5, rotateY: 0, scale: 1, opacity: 1, transition: { type: 'spring', stiffness: 170, damping: 15, mass: 0.9, delay: side === 'left' ? 0.05 : 0.13 } },
    picked: { x: `${from * -54}%`, y: 4, rotate: 0, rotateY: 0, scale: 1.15, opacity: 1, transition: { type: 'spring', stiffness: 210, damping: 17 } },
    dropped: { x: `${from * 45}%`, y: 520, rotate: from * 48, rotateY: from * 50, scale: 0.75, opacity: 0, transition: { duration: 0.62, ease: [0.5, 0, 0.85, 0.45], opacity: { delay: 0.34, duration: 0.28 } } },
  };
  return (
    <motion.button className={`contender ${state}`} style={{ zIndex: state === 'picked' ? 3 : 1 }} onClick={onPick} disabled={state !== 'waiting'} aria-label={`${film.name}, loved more`}
      initial={{ x: `${from * 190}%`, y: 60, rotate: from * 34, rotateY: from * -60, scale: 0.8, opacity: 0 }} animate={look[state]}
      exit={{ opacity: 0, scale: 1.45, y: -40, transition: { duration: 0.24, ease: 'easeIn' } }} whileTap={{ scale: 0.94 }}>
      <span className="contender-art"><Film film={film} /><i /></span>
      <b>{film.name}</b>
    </motion.button>
  );
}

/** The field, small, along the foot: who's up, the places already settled, and the ones still free. */
const Bracket = ({ films, up = [], place }) => (
  <motion.div className="bracket" aria-hidden="true" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.5 }}>
    {films.map((m, i) => <span key={m?.film_key || i} className={!m ? 'free' : up.includes(m) ? 'up' : ''}>{m?.poster_path && <img src={poster(m.poster_path, 'w92')} alt="" />}{m && place?.(m) && <b>{place(m)}</b>}</span>)}
  </motion.div>
);

/**
 * Who plays: the ones level for the last places, to say which get in, and (asked for) the ones rated
 * a little lower, for when the year's best is one of those.
 */
function Entry({ title, entry: { sure, level, places }, below, start, onStart, onNext }) {
  const [picks, setPicks] = useState(() => start.map(film => ({ film, own: false })));
  const [full, setFull] = useState(false);           // a tap with no room left for it
  const tie = level.length > places;
  const [lower, setLower] = useState(() => !tie || start.some(m => below.includes(m)));
  const inIt = new Set(picks.map(p => p.film)), missing = places - picks.length;
  const field = [...sure, ...level, ...below].filter(m => sure.includes(m) || inIt.has(m));
  const shown = [level, ...(lower ? [...new Set(below.map(m => m.rating))].map(r => below.filter(m => m.rating === r)) : [])];
  const tap = (film) => {
    const next = tapped(picks, film, places);
    setFull(next === picks);
    setPicks(next);
  };
  return (
    <motion.div className="choose entry" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.22 } }}>
      <div className="kicker gold">{title}</div>
      <h2>Who makes your top {sure.length + places}?</h2>
      <p aria-live="polite">
        {full ? <>That's all {places}. Tap one to take it out first.</>
          : missing ? <>Pick {missing} more.</>
            : tie ? <>{level.length} films at <Stars rating={level[0].rating} className="stars-white" />, room for {places}. Tap to swap.</> : <>Tap any film to swap it in.</>}
      </p>
      <div className="entry-films">
        {shown.map((films, i) => (
          <Fragment key={films[0].rating}>
            {i > 0 && <div className="entry-rating"><Stars rating={films[0].rating} className="stars-white" /></div>}
            {films.map(m => (
              <button key={m.film_key} className={`entry-film ${inIt.has(m) ? 'in' : ''}`} aria-pressed={inIt.has(m)} aria-label={m.name} onClick={() => tap(m)}>
                {m.poster_path ? <img src={poster(m.poster_path, 'w185')} alt="" loading="lazy" draggable={false} /> : <span className="no-poster">{m.name}</span>}
                <i>{inIt.has(m) && <Check size={13} strokeWidth={3.5} />}</i>
              </button>
            ))}
          </Fragment>
        ))}
        {!lower && below.length > 0 && <button className="entry-lower" onClick={() => setLower(true)}>My best is rated lower</button>}
      </div>
      <Bracket films={Array.from({ length: sure.length + places }, (_, k) => field[k])} />
      <button className="btn entry-go" disabled={missing > 0} onClick={() => onStart(field)}>Start</button>
      <div className="skip"><button onClick={onNext}>Skip</button></div>
    </motion.div>
  );
}

function Confetti() {
  const bits = useMemo(() => Array.from({ length: 46 }, (_, i) => {
    const angle = (i / 46) * Math.PI * 2 + Math.random(), far = 90 + Math.random() * 190;
    return { x: Math.cos(angle) * far, y: Math.sin(angle) * far * 0.9 - 130, turn: (Math.random() - 0.5) * 1100, ms: 1.7 + Math.random() * 1.3, colour: CONFETTI[i % CONFETTI.length], round: i % 4 === 0, wait: 0.42 + Math.random() * 0.1 };
  }), []);
  return (
    <div className="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <motion.i key={i} className={b.round ? 'round' : ''} style={{ background: b.colour }} initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
          animate={{ x: [0, b.x, b.x * 1.18], y: [0, b.y, b.y + 480], rotate: [0, b.turn * 0.5, b.turn], rotateX: [0, 260, 900], scale: [0, 1, 0.9], opacity: [1, 1, 0] }}
          transition={{ duration: b.ms, delay: b.wait, times: [0, 0.3, 1], ease: ['easeOut', 'easeIn'] }} />
      ))}
    </div>
  );
}

function Winner({ film, beaten, label, onAgain }) {
  return (
    <motion.div className="winner" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
      <motion.div className="rays" aria-hidden="true" initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.25, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}><i /></motion.div>
      <Confetti />
      <motion.div className="kicker" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75, duration: 0.5 }}>{label}</motion.div>
      <motion.div className="winner-art" initial={{ rotateY: -200, scale: 0.35, y: 40 }} animate={{ rotateY: 0, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 74, damping: 12, delay: 0.08 }}>
        <span className="contender-art"><Film film={film} size="w500" /><i /></span>
      </motion.div>
      <motion.h2 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>{film.name}</motion.h2>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2, duration: 0.5 }}>
        {beaten && <span>{beaten.name} came second.</span>}
        <button onClick={onAgain}><RotateCcw size={13} /> Choose again</button>
      </motion.p>
    </motion.div>
  );
}

/**
 *   films      the top five by rating, or fewer, best first
 *   level      rated the same as the last of them, with no room: if any, who's in is asked first
 *   below      rated a little lower than that, to swap in if one belongs
 *   title      'Film of 2026'
 *   places     how they came before, if it's been played, the winner first (an early one kept only
 *              that); onPick(films) keeps it
 *   takeTap    a ref: a function here gets every tap first, and returns true if it used it
 *   run(ms)    lets the story go on by itself after that long; run(null) has it wait
 */
export default function FaceOff({ films, level, below, title, places, onPick, takeTap, run, onNext }) {
  const entry = useMemo(() => entryOf(films, level), [films, level]);
  const [asking, setAsking] = useState(level.length > 0);
  const [field, setField] = useState(films);         // who plays
  const [answers, setAnswers] = useState([]);        // [the one loved more, the other], a match each
  const [chosen, setChosen] = useState(null);        // of the match on screen
  const [result, setResult] = useState(() => (places.length ? places : null));
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => field.forEach(m => { if (m.poster_path) new Image().src = poster(m.poster_path, 'w342'); }), [field]);

  const left = useMemo(() => ordersLeft(field, answers), [field, answers]);
  const pair = useMemo(() => nextPair(field, left) || field.slice(0, 2), [field, left]);
  const top = forTheTop(left, pair), even = pair[0].rating === pair[1].rating;

  useEffect(() => { run(result ? REVEAL_MS : null); }, [result, run]);
  // A tap beside the right poster isn't a wish to leave: Skip does that.
  useEffect(() => {
    takeTap.current = (step, how) => !result && step > 0 && how === 'tap';
    return () => { takeTap.current = null; };
  }, [result, takeTap]);

  const choose = (film) => {
    if (chosen) return;
    setChosen(film);
    const next = [...answers, [film, pair.find(m => m !== film)]], after = ordersLeft(field, next), over = after.length === 1;
    if (over) onPick(after[0]);
    timer.current = setTimeout(() => {
      if (over) setResult(after[0]);
      else setAnswers(next);
      setChosen(null);
    }, over ? 1050 : 760);
  };
  // Who was in the last time is in to begin with.
  const before = (result || places).map(m => m.film_key);
  const last = [...entry.level, ...below].filter(m => before.includes(m.film_key));
  const start = [...last, ...entry.level.filter(m => !last.includes(m))].slice(0, entry.places);
  const others = level.length + below.length > 0;
  const again = () => { setAnswers([]); setResult(null); setAsking(others); };

  return (
    <div className="faceoff">
      <AnimatePresence mode="wait">
        {result ? <Winner key="winner" film={result[0]} beaten={result[1]} label={`Your ${title[0].toLowerCase()}${title.slice(1)}`} onAgain={again} />
          : asking ? <Entry key="entry" title={title} entry={entry} below={below} start={start} onNext={onNext}
            onStart={(all) => { setField(all); setAsking(false); }} /> : (
          <motion.div key="choose" className="choose" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.22 } }}>
            <motion.div className="kicker gold" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>{title}</motion.div>
            <motion.h2 initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>Which did you love more?</motion.h2>
            <div className={`ring ${top ? 'final' : ''}`}>
              <AnimatePresence mode="popLayout">
                <motion.div key={answers.length} className="pair" exit={{ opacity: 0, transition: { duration: 0.24 } }}>
                  {pair.map((film, i) => <Contender key={film.film_key} film={film} side={i ? 'right' : 'left'} state={!chosen ? 'waiting' : chosen === film ? 'picked' : 'dropped'} onPick={() => choose(film)} />)}
                  <motion.span className="versus" aria-hidden="true" initial={{ scale: 3.2, opacity: 0, rotate: -30 }} animate={chosen ? { scale: 0, opacity: 0, rotate: 60 } : { scale: 1, opacity: 1, rotate: -8 }}
                    transition={chosen ? { duration: 0.18 } : { type: 'spring', stiffness: 420, damping: 18, delay: 0.42 }}>VS</motion.span>
                </motion.div>
              </AnimatePresence>
            </div>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={answers.length} className="round" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.3 }}>
                {top ? 'For the top spot' : even ? <>Both <Stars rating={pair[0].rating} className="stars-white" /></> : <><Stars rating={pair[0].rating} className="stars-white" /> or <Stars rating={pair[1].rating} className="stars-white" /></>}
              </motion.div>
            </AnimatePresence>
            <Bracket films={field} up={pair} place={m => placeOf(left, m)} />
            {field.length > 2 && <div className="stay">All {field.length} stay in your top {field.length}. This is for the order.</div>}
            <motion.div className="skip" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
              {others && !answers.length && !chosen && <button onClick={() => setAsking(true)}>Change who plays</button>}
              <button onClick={onNext}>Skip</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
