"""Translate original PDF text with the reader's provider and persist completed pages."""
import hashlib
import sqlite3
import threading

from .study import complete

# Serialize overlapping requests for a page without holding a database transaction
# while the model is working. The local server runs in a single process.
_LOCKS = [threading.Lock() for _ in range(64)]


def chunks(text, limit=4500):
    text = text.strip()
    while len(text) > limit:
        end = max(text.rfind("\n", limit // 2, limit), text.rfind(" ", limit // 2, limit))
        if end < 0:
            end = limit
        yield text[:end]
        text = text[end:].lstrip()
    if text:
        yield text


def page_translation(store, data, pages):
    paper = data["paper"]
    digests = [hashlib.sha256(text.encode()).hexdigest() for text in pages]
    with sqlite3.connect(store / "study.sqlite") as db:
        db.execute("""CREATE TABLE IF NOT EXISTS page_translations (
            paper TEXT, page INTEGER, digest TEXT, translation TEXT NOT NULL,
            model TEXT NOT NULL, PRIMARY KEY (paper, page, digest))""")
        if data.get("action") == "list":
            rows = db.execute("SELECT page,digest,translation FROM page_translations WHERE paper=?", (paper,))
            return {page: translation for page, digest, translation in rows
                    if 1 <= page <= len(pages) and digests[page-1] == digest}
        page = data.get("page")
        if data.get("action") != "translate" or type(page) is not int or not 1 <= page <= len(pages):
            raise ValueError("无效的原文页码。")
        identity = (paper, page, digests[page-1])
        with _LOCKS[hash(identity) % len(_LOCKS)]:
            saved = db.execute("SELECT translation FROM page_translations WHERE paper=? AND page=? AND digest=?", identity).fetchone()
            if saved:
                return saved[0]
            text = pages[page-1]
            if not text.strip():
                raise ValueError("本页没有可提取的文字。")
            translated = "\n\n".join(complete({**data, "task":"translate", "question":"", "context":part})
                                      for part in chunks(text))
            db.execute("INSERT INTO page_translations VALUES (?,?,?,?,?)", (*identity, translated, data["model"]))
            db.commit()
            return translated
