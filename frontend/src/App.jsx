import { Suspense, lazy, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from './store.jsx';
import { computeStats } from './lib/stats.js';
import { isSeries, listsToAsk, oneFilmEach, theatreFromLists, theatreUnknown } from './lib/diary.js';
import { homeCountry } from './lib/region.js';
import { monthToShow, monthsIn } from './lib/month.js';
import { whenIdle } from './lib/idle.js';
import { lockScroll } from './lib/scrollLock.js';
import { Busy, Footer, Toast, TopBar } from './components/Chrome.jsx';
import Start from './components/Start.jsx';
import StatsPage from './components/StatsPage.jsx';
import FilmsPage from './components/FilmsPage.jsx';
import FilmModal from './components/FilmModal.jsx';
import Settings from './components/Settings.jsx';
import Intro from './components/Intro.jsx';
import TheatreAsk from './components/TheatreAsk.jsx';
import ListAsk from './components/ListAsk.jsx';
import KeepAsk from './components/KeepAsk.jsx';
// The story (and its book, share pictures and face-off) is the biggest part of the app, and only
// needed once Play is tapped: it comes separately, fetched in the background once the stats show.
const loadWrapped = () => import('./components/Wrapped.jsx');
const Wrapped = lazy(loadWrapped);
const loadMonth = () => import('./components/MonthShare.jsx');
const MonthShare = lazy(loadMonth);

const COUNTRY = homeCountry();

const pageMotion = {
  initial: { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } },
  exit: { opacity: 0, y: -12, transition: { duration: 0.2 } },
};

export default function App() {
  const { ready, entries: all, films, settings, busy, fresh, seenFresh, lists, seenLists, setTheatre, answerTheatre, retryUnmatched, updateSettings, canKeep, startKeeping, declineKeeping, closeGap } = useStore();
  // Series (Letterboxd lists some miniseries) are kept, but nothing counts or shows them.
  const entries = useMemo(() => oneFilmEach(all.filter(e => !isSeries(films[e.filmKey])), films), [all, films]);
  const [page, setPage] = useState('stats');
  const [year, setYear] = useState(null);
  const [filter, setFilter] = useState(null);       // the Films page's; this year until something's picked
  const [openFilm, setOpenFilm] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [sharedMonth, setSharedMonth] = useState(null);       // '2026-12', while its picture's open
  const [made, setMade] = useState(null);           // the month's page made ahead (below): {month, entries, films}
  const [visits, setVisits] = useState(0);          // each opening of it is a new one
  // The opening: once a visit (a reload doesn't count), not for those who'd rather nothing moved.
  const [intro, setIntro] = useState(() => {
    try { return !sessionStorage.getItem('tldw-intro') && !window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
  });
  const endIntro = useCallback(() => {
    try { sessionStorage.setItem('tldw-intro', '1'); } catch { /* private mode: it plays again, that's all */ }
    setIntro(false);
  }, []);
  // Before paint, so the header's word shows the moment the flying one goes.
  useLayoutEffect(() => {
    document.body.classList.toggle('intro-on', intro && ready);
    return intro && ready ? lockScroll() : undefined;
  }, [intro, ready]);

  const years = useMemo(() => [...new Set(entries.map(e => Number(e.date.slice(0, 4))))].sort((a, b) => b - a), [entries]);
  const shownYear = year && (year === 'all' || years.includes(Number(year))) ? year : years.length ? String(years[0]) : 'all';
  const month = useMemo(() => monthToShow(monthsIn(entries), shownYear), [entries, shownYear]);
  const latest = useMemo(() => ({ year: years.length ? String(years[0]) : 'all' }), [years]);
  const stats = useMemo(() => computeStats(entries, films, shownYear, new Date(), COUNTRY), [entries, films, shownYear]);
  // Films with no TMDB facts: not found, or not looked up yet (the server couldn't be reached).
  const unmatched = useMemo(() => [...new Map(entries.filter(e => !films[e.filmKey]).map(e => [e.filmKey, e])).values()], [entries, films]);
  const hasFeedOnly = all.length > 0 && !all.some(e => e.source === 'export');
  const hasData = all.length > 0;
  // When a sync brings in new watches: which of them were in a theatre? (Letterboxd's feed has no
  // tags.) It waits until nothing else is open. Mark visits shows the year's watches any time.
  const unknown = useMemo(() => theatreUnknown(entries), [entries]);
  const [asking, setAsking] = useState(null);       // {list, mark, suggest}
  const [keeping, setKeeping] = useState('');       // '' | 'ask' | 'asked' (this visit): saving new watches, below
  // After an import: is one of its lists the films seen in theatres? Once it's done and nothing's open.
  // The lists ticked pick their watches on the theatre sheet, to check before they're saved.
  const askLists = useMemo(() => (lists ? listsToAsk(lists, entries, settings) : null), [lists, entries, settings]);
  const listing = !!askLists && !busy && !intro && !asking && !openFilm && !settingsOpen && !playing && !sharedMonth;
  useEffect(() => { if (lists && !busy && !askLists) seenLists(); }, [lists, busy, askLists, seenLists]);
  const doneLists = (names) => {
    updateSettings({ theatreLists: names, listsSeen: [...new Set([...(settings.listsSeen || []), ...lists.map(l => l.name)])] });
    seenLists();
  };
  const pickLists = (names) => {
    doneLists(names);
    const { list, suggest } = theatreFromLists(askLists.filter(l => names.includes(l.name)), entries, films, COUNTRY);
    const from = names.length === 1 ? `From “${names[0]}”` : 'From your lists';
    if (list.length) setAsking({ list, mark: from, suggest: { ids: suggest, title: 'Picked from your list' } });
  };
  useEffect(() => {
    if (!fresh.length || intro || asking || listing || keeping === 'ask' || openFilm || settingsOpen || playing || sharedMonth) return;
    const ids = new Set(fresh), list = unknown.filter(e => ids.has(e.id));
    seenFresh();
    if (list.length) setAsking({ list });
  }, [fresh, intro, asking, listing, keeping, openFilm, settingsOpen, playing, sharedMonth, unknown, seenFresh]);
  // Once for a username: may the server save its new watches between visits? After anything else there is
  // to ask, and a moment on the page. If turning it on doesn't go through, it's asked the next visit.
  const mayKeep = canKeep && hasData && !!settings.username && !settings.keep && settings.keepAsked !== settings.username
    && !keeping && !busy && !lists && !fresh.length && !intro && !asking && !openFilm && !settingsOpen && !playing && !sharedMonth;
  useEffect(() => {
    if (!mayKeep) return undefined;
    const soon = setTimeout(() => setKeeping('ask'), 1500);
    return () => clearTimeout(soon);
  }, [mayKeep]);
  // The story's button stands out till the story's been played once.
  const playStory = () => { setPlaying(true); setMade(null); if (!settings.storyPlayed) updateSettings({ storyPlayed: true }); };
  // The face-off's word on a year's top five, or what was changed by hand on a picture: the later one.
  const keepFavourites = (keys) => updateSettings({ favourites: { ...settings.favourites, [shownYear]: keys }, tops: { ...settings.tops, [shownYear]: undefined } });
  const keepTop = (period, { own, fresh: without }) => updateSettings({ tops: { ...settings.tops, [period]: own || undefined }, freshTops: without });
  const inYear = (e) => shownYear === 'all' || e.date.startsWith(shownYear);
  const markVisits = () => setAsking(shownYear === 'all' ? { list: entries.slice(-60), mark: 'Your latest watches' }
    : { list: entries.filter(inYear), mark: `Your ${shownYear} watches` });
  // The start page's button is at its foot; the stats open from the top.
  useEffect(() => { window.scrollTo(0, 0); }, [hasData]);
  // The story's code, fetched while the browser's idle once there are stats, so Play opens at once.
  useEffect(() => {
    if (!hasData) return undefined;
    const idle = window.requestIdleCallback || ((go) => setTimeout(go, 1500));
    const id = idle(() => { loadWrapped().catch(() => {}); loadMonth().catch(() => {}); }, { timeout: 4000 });
    return () => (window.cancelIdleCallback || clearTimeout)(id);
  }, [hasData]);

  // The month's page is made ahead, out of sight, once nothing else is going on: a full month takes a phone
  // a moment, and then the tap only has to show it. Made again when what's on it has changed.
  const kept = !!made && made.month === month && made.entries === entries && made.films === films;
  const quiet = hasData && page === 'stats' && !!month && !busy && !intro && !listing && !asking && keeping !== 'ask' && !openFilm && !settingsOpen && !playing && !sharedMonth;
  useEffect(() => {
    if (!quiet || kept || navigator.connection?.saveData) return undefined;
    return whenIdle(() => startTransition(() => setMade({ month, entries, films })), 1200);
  }, [quiet, kept, month, entries, films]);
  const monthPage = sharedMonth || (kept && page === 'stats' ? month : null);
  const closeMonth = () => { setSharedMonth(null); setMade(null); setVisits(n => n + 1); };

  // The diary's still coming out of the browser's database: a moment, on a plain page.
  if (!ready) return null;

  const showFilms = (f) => { setFilter(f); setPage('films'); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  return (
    <>
      <div className="backdrop" aria-hidden="true"><span /><span /><span /></div>
      <TopBar page={page} setPage={setPage} hasData={hasData} onSettings={() => setSettingsOpen(true)}
        onBrand={() => { if (page === 'stats') { window.scrollTo(0, 0); setIntro(true); } setPage('stats'); }} />
      <main className="page">
        <AnimatePresence mode="wait">
          {!hasData ? (
            <motion.div key="start" {...pageMotion}><Start /></motion.div>
          ) : page === 'films' ? (
            <motion.div key="films" {...pageMotion}>
              <FilmsPage entries={entries} films={films} country={COUNTRY} filter={filter || latest} setFilter={setFilter} onOpen={setOpenFilm} />
            </motion.div>
          ) : (
            <motion.div key="stats" {...pageMotion}>
              <StatsPage stats={stats} year={shownYear} country={COUNTRY} years={years} setYear={setYear} onPlay={playStory} firstStory={!settings.storyPlayed} calm={intro || listing || keeping === 'ask' || !!asking || !!openFilm || settingsOpen || playing || !!sharedMonth}
                month={month} onMonth={setSharedMonth}
                onOpen={setOpenFilm} onFilter={showFilms} unmatched={busy ? [] : unmatched} onRetry={retryUnmatched} hasFeedOnly={hasFeedOnly} noUsername={!settings.username}
                gap={settings.gap} onGapSeen={closeGap}
                syncing={busy?.quiet ? busy : null} toMark={unknown.filter(inYear).length} onMark={markVisits} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
      <Footer />

      <AnimatePresence>
        {openFilm && <FilmModal key="film" filmKey={openFilm} entries={entries} films={films} onClose={() => setOpenFilm(null)} onTheatre={setTheatre} />}
      </AnimatePresence>
      <AnimatePresence>
        {listing && <ListAsk key="lists" lists={askLists} chosen={settings.theatreLists} onPick={pickLists} onNone={() => doneLists([])} />}
      </AnimatePresence>
      <AnimatePresence>
        {asking && <TheatreAsk key="theatre" entries={asking.list} mark={asking.mark} suggest={asking.suggest} films={films} country={COUNTRY}
          diary={entries} onSave={(picked, shown, tags) => { setAsking(null); answerTheatre(picked, shown, tags); }} onClose={() => setAsking(null)} />}
      </AnimatePresence>
      <AnimatePresence>
        {keeping === 'ask' && <KeepAsk key="keep" username={settings.username} onYes={() => { setKeeping('asked'); startKeeping(); }} onNo={() => { setKeeping('asked'); declineKeeping(); }} />}
      </AnimatePresence>
      <AnimatePresence>{settingsOpen && <Settings key="settings" onClose={() => setSettingsOpen(false)} />}</AnimatePresence>
      {intro && <Intro entries={entries} films={films} favourites={settings.topFour} onDone={endIntro} />}
      <AnimatePresence>
        {playing && (
          <Suspense key="wrapped" fallback={null}>
            <Wrapped stats={stats} year={shownYear} theme={settings.theme} username={settings.username}
              favourites={settings.favourites} tops={settings.tops} fresh={settings.freshTops} onPick={keepFavourites} onTop={keepTop} onClose={() => setPlaying(false)} />
          </Suspense>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {monthPage && (
          <Suspense key={`${visits} ${monthPage}`} fallback={null}>
            <MonthShare open={!!sharedMonth} start={monthPage} entries={entries} films={films} country={COUNTRY} favourites={settings.favourites} tops={settings.tops} fresh={settings.freshTops} onTop={keepTop}
              username={settings.username} theme={settings.theme} onClose={closeMonth} />
          </Suspense>
        )}
      </AnimatePresence>
      <Busy />
      <Toast />
    </>
  );
}
