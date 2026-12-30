"""Read the Amazon Associates DE report (last 30 days) from the logged-in Chromium profile.

Read-only: opens partnernet.amazon.de/home/reports, prints the summary, closes the tab.
Run at most once a week (status check on Mondays) or when David asks; never open any other
Amazon page with this session. Needs Chromium with the woitzik-labs profile on port 9222
(see cloud-infrastructure-solutions/sops/youtube/PLAN.md) and the venv python with playwright.
"""
import re
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.connect_over_cdp("http://127.0.0.1:9222"); c=b.contexts[0]
    pg=c.new_page(); pg.set_viewport_size({"width":1500,"height":1300})
    pg.goto("https://partnernet.amazon.de/home/reports",wait_until="domcontentloaded",timeout=45000); pg.wait_for_timeout(9000)
    t=re.sub(r"[ \t]+"," ",pg.inner_text("body")); print(re.sub(r"\n+"," | ",t)[:1800])
    pg.close()
