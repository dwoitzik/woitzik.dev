#!/usr/bin/env python3
"""Check every amazon.de listing behind the /go/ redirect map.

Reads the ASINS block in api/go/[key].ts, opens each product page in a fresh
headless browser context (curl is blocked by Amazon, and a reused context
starts getting empty pages after about 20 requests) and prints one line per
key: state, price, availability and title.

States:
  ok          add-to-cart button present
  offers      no buy box, but other sellers are listed ("Alle Angebote")
  no-offer    product page exists, nothing can be ordered
  blank       Amazon served a page without a product title, even on retry

Usage (anonymous browser, never the logged-in profile):
  nice -n 19 ~/.local/share/woitzik-labs/venv/bin/python scripts/amazon-listing-check.py
  ... scripts/amazon-listing-check.py 4bv3yF1 B0FB7KQLR1     # only these keys or ASINs
  ... scripts/amazon-listing-check.py --json out.json

A key in state no-offer belongs in NO_OFFER_DE in api/go/[key].ts (search
fallback) or gets a new ASIN; a key that is back to ok comes out of it again.
"""
import argparse
import glob
import json
import os
import random
import re
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRICE_SELECTORS = [
    "#corePriceDisplay_desktop_feature_div .a-offscreen",
    "#corePrice_feature_div .a-offscreen",
    "#corePriceDisplay_desktop_feature_div .aok-offscreen",
    "#price_inside_buybox",
    "#kindle-price",
    "#tmm-grid-swatch-PAPERBACK .slot-price",
]
OFFERS = "#olpLinkWidget_feature_div, #buybox-see-all-buying-choices, #dynamic-aod-ingress-box"


def chromium_path():
    found = sorted(glob.glob(os.path.expanduser("~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome")))
    if not found:
        sys.exit("No Playwright Chromium under ~/.cache/ms-playwright")
    return found[-1]


def text(page, selector):
    loc = page.locator(selector).first
    try:
        return re.sub(r"\s+", " ", loc.inner_text(timeout=1500)).strip() if loc.count() else ""
    except Exception:
        return ""


def check(browser, asin):
    ctx = browser.new_context(locale="de-DE", viewport={"width": 1400, "height": 1000})
    page = ctx.new_page()
    row = {"asin": asin}
    try:
        resp = page.goto(f"https://www.amazon.de/dp/{asin}", wait_until="domcontentloaded", timeout=40000)
        page.wait_for_timeout(5000)
        row["status"] = resp.status if resp else None
        row["title"] = text(page, "#productTitle")[:150]
        row["price"] = next((t for t in (text(page, s) for s in PRICE_SELECTORS) if t), "")
        row["availability"] = text(page, "#availability").split("{")[0].strip()[:90]
        cart = page.locator("#add-to-cart-button").count() > 0
        offers = text(page, OFFERS)
        if not row["title"]:
            row["state"] = "blank"
        elif cart:
            row["state"] = "ok"
        elif offers:
            row["state"] = "offers"
        else:
            row["state"] = "no-offer"
        if row["state"] != "ok":
            row["price"] = ""  # without a buy box the first price on the page belongs to an ad
    except Exception as exc:
        row["state"] = "blank"
        row["error"] = str(exc)[:120]
    ctx.close()
    return row


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("only", nargs="*", help="keys or ASINs to check, default all")
    ap.add_argument("--json", help="also write the result to this file")
    args = ap.parse_args()

    src = open(os.path.join(ROOT, "api/go/[key].ts"), encoding="utf-8").read()
    start = src.index("const ASINS")
    pairs = re.findall(r'"?([\w-]+)"?:\s*"([A-Z0-9]{10})"', src[start : src.index("};", start)])
    if args.only:
        pairs = [(k, a) for k, a in pairs if k in args.only or a in args.only]

    out = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path=chromium_path(), args=["--headless=new"])
        for key, asin in pairs:
            row = check(browser, asin)
            if row["state"] == "blank":
                time.sleep(20)
                row = check(browser, asin)
            out[key] = row
            print(
                f"{row['state']:9} {key:30.30} {asin} {row.get('price', ''):>12.12}  "
                f"{row.get('availability', '')[:32]:32}  {row.get('title', '')[:60]}",
                flush=True,
            )
            time.sleep(random.uniform(4, 7))
        browser.close()

    if args.json:
        with open(args.json, "w", encoding="utf-8") as fh:
            json.dump({"checked": time.strftime("%Y-%m-%d"), "listings": out}, fh, ensure_ascii=False, indent=1)
    bad = [k for k, r in out.items() if r["state"] in ("no-offer", "blank")]
    print(f"\n{len(out)} checked, not orderable or unreadable: {', '.join(bad) or 'none'}")


if __name__ == "__main__":
    main()
