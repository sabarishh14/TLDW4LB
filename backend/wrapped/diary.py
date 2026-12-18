"""New watches, saved for the members who said yes to it on the website.

Letterboxd's feed has only a member's last 10 films, so whoever logs more than that between two visits
to the website would miss some, and their month would be short. For those who ask, the feed is read
here twice a day too, and what it has is kept, for the website to pick up the next time they open it.

Kept: the film, the day, the stars, the heart, whether it was a rewatch, and the log's own number. Not
the review, and nothing from their export, which never leaves their browser.

A username has no password here, and anyone can type anyone's. So:
  - nothing's saved until a browser asks for it. It makes up a random code then, kept here scrambled,
    and only a browser whose code is known gets the saved watches, or can have them deleted;
  - what's saved is only ever what the member's public feed showed. A log deleted on Letterboxd while
    the feed still reaches it goes here too, and if the feed goes (a closed or hidden account), so does
    everything saved, after LOST;
  - deleting takes away all of it, whichever browser asked, and no browser is signed up again by itself;
  - after FORGET without a visit it's all deleted.

Kept in its own database (config.DIARY_PATH), copied to the Space's persistent storage (storage.py).
"""
import hashlib
import re
import sqlite3
import threading
import time
import traceback

from . import config, letterboxd, usage

CODE = re.compile(r"[A-Za-z0-9-]{16,64}")
FULL = 10                  # films in a feed that has no room for more
EVERY = 11 * 3600          # seconds: a feed read longer ago than this is read again
FORGET = 60 * 86400        # seconds without a visit, and it's all deleted
LOST = 7 * 86400           # seconds without a feed (the account's gone, or hidden), likewise
LOOK = 1800                # seconds between looks at whose feed is due
PAUSE = 1.5                # seconds between two feeds, to go easy on Letterboxd
GIVE_UP = 3                # feeds in a row Letterboxd couldn't give: the rest wait for the next look

KEPT = ("log", "logged", "title", "year", "date", "rating", "rewatch", "liked", "tmdb_id", "tmdb_tv")

_local = threading.local()
_lock = threading.Lock()
_reading = threading.Lock()


def _db():
    if getattr(_local, "path", None) != config.DIARY_PATH:
        conn = sqlite3.connect(config.DIARY_PATH, timeout=5, check_same_thread=False)
        conn.execute("PRAGMA secure_delete = ON")       # what's deleted is wiped, not just unlisted
        # seen: the last visit; read: the last time the feed was; lost: since when there's been no feed;
        # gap: when the oldest log in the feed was made, the last time nothing in it was known
        conn.execute("CREATE TABLE IF NOT EXISTS members (name TEXT PRIMARY KEY, seen REAL, read REAL, lost REAL, gap TEXT)")
        conn.execute("CREATE TABLE IF NOT EXISTS browsers (name TEXT, code TEXT, PRIMARY KEY (name, code))")
        conn.execute("CREATE TABLE IF NOT EXISTS watches (name TEXT, log TEXT, logged TEXT, title TEXT, year TEXT, date TEXT,"
                     " rating REAL, rewatch INTEGER, liked INTEGER, tmdb_id INTEGER, tmdb_tv INTEGER, PRIMARY KEY (name, log))")
        conn.commit()
        _local.db, _local.path = conn, config.DIARY_PATH
    return _local.db


def _name(username):
    return username.strip().lower()


def _scrambled(name, code):
    return hashlib.sha256(f"{name}:{code}".encode()).hexdigest()


def _known(db, name, code):
    return db.execute("SELECT 1 FROM browsers WHERE name = ? AND code = ?", (name, _scrambled(name, code))).fetchone() is not None


def _delete(db, name):
    for table in ("watches", "browsers", "members"):
        db.execute(f"DELETE FROM {table} WHERE name = ?", (name,))


def _take(db, name, entries):
    """Keeps what a member's feed has now, and lets go of what was deleted from it."""
    items = [e for e in entries if e["log"] and e["logged"]]
    if items:
        known = dict(db.execute("SELECT log, logged FROM watches WHERE name = ?", (name,)).fetchall())
        logs, oldest = {e["log"] for e in items}, min(e["logged"] for e in items)
        # A full feed, all of it newer than anything known: there may have been more in between.
        if known and len(items) >= FULL and oldest > max(known.values()):
            db.execute("UPDATE members SET gap = ? WHERE name = ?", (oldest, name))
        # The feed is the latest logs: one made since the oldest of them that isn't there was deleted.
        gone = [(name, log) for log, logged in known.items() if logged > oldest and log not in logs]
        db.executemany("DELETE FROM watches WHERE name = ? AND log = ?", gone)
        db.executemany(f"INSERT OR REPLACE INTO watches (name, {', '.join(KEPT)}) VALUES (?{', ?' * len(KEPT)})",
                       [(name, *(int(e[f]) if f in ("rewatch", "liked") else e[f] for f in KEPT)) for e in items])
    db.execute("UPDATE members SET read = ?, lost = NULL WHERE name = ?", (time.time(), name))


def visit(username, code, entries, join=False):
    """A browser's here, with what the feed has just said: {saved (the watches the feed no longer
    reaches), count (all that's saved), gap}. None if this browser hasn't asked for the watches to be
    saved, or they've been deleted since. join: it asks now (None then means there's no room)."""
    name, db = _name(username), _db()
    with _lock, db:
        if not _known(db, name, code):
            if not join:
                return None
            here = db.execute("SELECT 1 FROM members WHERE name = ?", (name,)).fetchone()
            if not here and db.execute("SELECT COUNT(*) FROM members").fetchone()[0] >= config.MAX_MEMBERS:
                return None
            db.execute("INSERT OR IGNORE INTO members (name) VALUES (?)", (name,))
            db.execute("INSERT INTO browsers (name, code) VALUES (?, ?)", (name, _scrambled(name, code)))
        db.execute("UPDATE members SET seen = ? WHERE name = ?", (time.time(), name))
        _take(db, name, entries)
        rows = db.execute(f"SELECT {', '.join(KEPT)} FROM watches WHERE name = ? ORDER BY logged", (name,)).fetchall()
        gap = db.execute("SELECT gap FROM members WHERE name = ?", (name,)).fetchone()[0]
    feed = {e["log"] for e in entries}
    saved = [dict(zip(KEPT, row)) for row in rows if row[0] not in feed]
    for w in saved:
        w["rewatch"], w["liked"] = bool(w["rewatch"]), bool(w["liked"])
    return {"saved": saved, "count": len(rows), "gap": gap}


def forget(username, code):
    """Deletes everything saved for a member, for every browser. Only a browser that's signed up can."""
    name, db = _name(username), _db()
    with _lock, db:
        if not _known(db, name, code):
            return False
        _delete(db, name)
    return True


def read_due():
    """Reads the feeds that are due, one after another, and deletes what's past keeping. Returns how
    many were read. One round at a time: a second call meanwhile does nothing."""
    if not _reading.acquire(blocking=False):
        return 0
    try:
        db, now, done, failed = _db(), time.time(), 0, 0
        with _lock, db:
            for (name,) in db.execute("SELECT name FROM members WHERE seen < ? OR lost < ?", (now - FORGET, now - LOST)).fetchall():
                _delete(db, name)
        due = db.execute("SELECT name FROM members WHERE COALESCE(read, 0) < ? ORDER BY read", (now - EVERY,)).fetchall()
        for i, (name,) in enumerate(due):
            if i:
                time.sleep(PAUSE)
            try:
                entries = letterboxd.fetch_feed(name)
            except letterboxd.NotFound:
                with _lock, db:
                    db.execute("UPDATE members SET read = ?, lost = COALESCE(lost, ?) WHERE name = ?", (time.time(), time.time(), name))
                continue
            except letterboxd.Unavailable:
                failed += 1
                usage.count("feed_failed")
                if failed >= GIVE_UP:
                    break
                continue
            failed = 0
            with _lock, db:
                # Deleted while the feed was being read: it stays deleted.
                if db.execute("SELECT 1 FROM members WHERE name = ?", (name,)).fetchone():
                    _take(db, name, entries)
                    done += 1
        if done:
            usage.count("daily_reads", done)
        return done
    finally:
        _reading.release()


def _keep_reading():
    time.sleep(20)                       # the Space has only just started: visitors first
    while True:
        try:
            read_due()
        except Exception:                # one bad round never ends the rest
            traceback.print_exc()
        time.sleep(LOOK)


def start():
    threading.Thread(target=_keep_reading, name="diary", daemon=True).start()
