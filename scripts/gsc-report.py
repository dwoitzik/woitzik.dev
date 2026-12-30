#!/usr/bin/env python3
"""Read-only Search Console report for woitzik.dev.

Inspects every URL in the built sitemap with the URL Inspection API and
prints the pages Google has not indexed, grouped by coverage state, plus
the top queries and pages of the last 28 days.

Setup: a Google Cloud service account with the Search Console API enabled,
added as a user on the sc-domain property. The key lives outside the repo.
Run with the venv that has google-api-python-client installed:

    ~/.venvs/gsc/bin/python scripts/gsc-report.py [--no-inspect]

The token is requested with the read-only scope, so the script cannot
change anything in Search Console even if the account has more rights.
"""

import argparse
import datetime as dt
import glob
import json
import os
import re
import sys
from collections import defaultdict

from google.oauth2 import service_account
from googleapiclient.discovery import build
import httplib2
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from google_auth_httplib2 import AuthorizedHttp

KEY = os.path.expanduser(os.environ.get("GSC_KEY", "~/.config/gsc/service-account.json"))
SCOPES = ["https://www.googleapis.com/auth/webmasters.readonly"]


def live_sitemap_urls():
    # The live sitemap is the list Google actually sees; a local dist/ can be stale.
    # One small fetch, well below anything that trips the Vercel challenge.
    try:
        resp, body = httplib2.Http(timeout=15).request("https://woitzik.dev/sitemap-0.xml")
    except Exception:
        return []
    if resp.status != 200:
        return []
    return re.findall(r"<loc>([^<]+)</loc>", body.decode())


def sitemap_urls():
    urls = live_sitemap_urls()
    if urls:
        return urls
    for f in glob.glob(os.path.join(os.path.dirname(__file__), "..", "dist", "sitemap-*.xml")):
        if f.endswith("sitemap-index.xml"):
            continue
        urls += re.findall(r"<loc>([^<]+)</loc>", open(f, encoding="utf-8").read())
    return urls


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", default=None, help="property, e.g. sc-domain:woitzik.dev")
    ap.add_argument("--no-inspect", action="store_true", help="skip per-URL inspection")
    ap.add_argument("--json", help="write raw inspection results to this file")
    ap.add_argument("--page", action="append", default=[], help="print the top queries of this page (path or full URL); repeatable, skips the rest of the report")
    ap.add_argument("--days", type=int, default=28, help="window for --page, default 28")
    args = ap.parse_args()

    if not os.path.exists(KEY):
        sys.exit(f"service account key not found: {KEY}")
    creds = service_account.Credentials.from_service_account_file(KEY, scopes=SCOPES)
    svc = build("searchconsole", "v1", http=AuthorizedHttp(creds, http=httplib2.Http(timeout=30)), cache_discovery=False)

    sites = [s["siteUrl"] for s in svc.sites().list().execute().get("siteEntry", [])]
    site = args.site or next((s for s in sites if "woitzik.dev" in s), None)
    if not site:
        sys.exit(f"no woitzik.dev property visible to the service account; visible: {sites}")
    print(f"property: {site}")

    end = dt.date.today() - dt.timedelta(days=2)
    if args.page:
        start = end - dt.timedelta(days=args.days - 1)
        for page in args.page:
            url = page if page.startswith("http") else "https://woitzik.dev" + page
            rows = svc.searchanalytics().query(siteUrl=site, body={
                "startDate": str(start), "endDate": str(end), "dimensions": ["query"], "rowLimit": 40,
                "dimensionFilterGroups": [{"filters": [{"dimension": "page", "operator": "equals", "expression": url}]}],
            }).execute().get("rows", [])
            print(f"\nQueries for {url} {start}..{end} (clicks / impressions / ctr % / position)")
            for r in sorted(rows, key=lambda r: -r["impressions"]):
                print(f"  {r['clicks']:>4.0f} {r['impressions']:>6.0f} {100 * r['ctr']:>5.1f} {r['position']:>5.1f}  {r['keys'][0]}")
        return
    start = end - dt.timedelta(days=27)
    for dim in ("query", "page"):
        rows = svc.searchanalytics().query(siteUrl=site, body={
            "startDate": str(start), "endDate": str(end), "dimensions": [dim], "rowLimit": 15,
        }).execute().get("rows", [])
        print(f"\nTop {dim} {start}..{end} (clicks / impressions / position)")
        for r in rows:
            print(f"  {r['clicks']:>4.0f} {r['impressions']:>6.0f} {r['position']:>5.1f}  {r['keys'][0]}")

    if args.no_inspect:
        return
    urls = sitemap_urls()
    if not urls:
        sys.exit("no sitemap in dist/, run npm run build first")
    groups, raw = defaultdict(list), {}
    local = threading.local()

    def inspect(u):
        # httplib2 is not thread-safe: one client per worker thread, each with a
        # socket timeout so a stalled request fails and is retried instead of hanging.
        if not hasattr(local, "svc"):
            http = AuthorizedHttp(creds, http=httplib2.Http(timeout=30))
            local.svc = build("searchconsole", "v1", http=http, cache_discovery=False)
        res = local.svc.urlInspection().index().inspect(
            body={"inspectionUrl": u, "siteUrl": site}).execute(num_retries=3)
        return u, res.get("inspectionResult", {}).get("indexStatusResult", {})

    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(inspect, u) for u in urls]
        for i, fut in enumerate(as_completed(futures), 1):
            try:
                u, idx = fut.result()
            except Exception as e:  # keep going, report the failure as its own state
                u, idx = "?", {"coverageState": f"inspection error: {type(e).__name__}"}
            raw[u] = idx
            groups[idx.get("coverageState", "unknown")].append((u, idx.get("lastCrawlTime", "never")[:10]))
            print(f"\rinspected {i}/{len(urls)}", end="", file=sys.stderr)
    print(file=sys.stderr)
    print("\nIndex status of sitemap URLs")
    for state, items in sorted(groups.items(), key=lambda kv: -len(kv[1])):
        print(f"\n{state}: {len(items)}")
        if "indexed" in state.lower() and "not" not in state.lower():
            continue
        for u, crawled in sorted(items):
            print(f"  {crawled}  {u}")
    if args.json:
        json.dump(raw, open(args.json, "w"), indent=2)


if __name__ == "__main__":
    main()
