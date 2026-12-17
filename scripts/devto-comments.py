#!/usr/bin/env python3
"""List dev.to comments on my articles that still need an answer.

A comment counts as open when it was written by someone else and has no
direct reply from me. A reply of mine deeper in the thread (to someone else
who answered first) does not count: the original question is still open. Uses only the public Forem API (no key needed).

    python3 scripts/devto-comments.py            # open comments from the last 30 days
    python3 scripts/devto-comments.py --open-days 0   # every open comment, any age
    python3 scripts/devto-comments.py --days 14  # also list everything from the last 14 days
"""

import argparse
import datetime as dt
import html
import json
import re
import sys
import time
import urllib.error
import urllib.request

USER = "dwoitzik"
# Comment id_codes that are handled even without a direct reply (answered
# elsewhere in the thread, or not worth a reply). One per line, # comments ok.
IGNORE_FILE = __import__("pathlib").Path(__file__).with_name("devto-comments-ignore.txt")
UA = {"User-Agent": "woitzik-dev-comment-check"}


def get(url):
    req = urllib.request.Request(url, headers=UA)
    for wait in (5, 15, 30, 60, None):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            # dev.to rate-limits bursts; back off instead of losing the whole check
            if e.code != 429 or wait is None:
                raise
            retry = e.headers.get("Retry-After", "")
            time.sleep(max(wait, int(retry)) if retry.isdigit() else wait)


def text(c):
    return html.unescape(re.sub(r"<[^>]+>", "", c.get("body_html", ""))).strip()


def walk(c, depth=0):
    yield c, depth
    for ch in c.get("children", []):
        yield from walk(ch, depth + 1)


def answered(c):
    return any(ch["user"]["username"] == USER for ch in c.get("children", []))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=0, help="also list all comments from the last N days")
    ap.add_argument("--open-days", type=int, default=30, help="only report open comments from the last N days (0 = all)")
    args = ap.parse_args()

    articles, page = [], 1
    while True:
        batch = get(f"https://dev.to/api/articles?username={USER}&per_page=100&page={page}")
        articles += batch
        if len(batch) < 100:
            break
        page += 1

    ignore = set()
    if IGNORE_FILE.exists():
        ignore = {l.split("#")[0].strip() for l in IGNORE_FILE.read_text().splitlines()} - {""}
    since = dt.date.today() - dt.timedelta(days=args.days)
    open_since = dt.date.today() - dt.timedelta(days=args.open_days) if args.open_days else dt.date.min
    open_items, recent = [], []
    for a in articles:
        if not a.get("comments_count"):
            continue
        for top in get(f"https://dev.to/api/comments?a_id={a['id']}"):
            for c, depth in walk(top):
                if c["user"]["username"] == USER:
                    continue
                row = (c["created_at"][:10], a["title"], a["url"], c["user"]["username"], c["id_code"], text(c))
                if c["id_code"] not in ignore and not answered(c) and dt.date.fromisoformat(c["created_at"][:10]) >= open_since:
                    open_items.append(row)
                if args.days and dt.date.fromisoformat(c["created_at"][:10]) >= since:
                    recent.append(row)
        time.sleep(0.3)

    def show(title, rows):
        print(f"\n{title}: {len(rows)}")
        for d, t, url, user, cid, body in sorted(rows, reverse=True):
            print(f"\n[{d}] {user} on \"{t}\"\n  {url}#comment-{cid}\n  {body[:600]}")

    print(f"{len(articles)} articles checked")
    show("Open (no reply from me)", open_items)
    if args.days:
        show(f"All comments since {since}", recent)
    return 0


if __name__ == "__main__":
    sys.exit(main())
