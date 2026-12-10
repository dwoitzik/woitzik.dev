"""Post a reply to a dev.to comment through the logged-in Studio Chromium (CDP 127.0.0.1:9222).

Forem's API cannot create comments. Usage:
  ~/.local/share/woitzik-labs/venv/bin/python scripts/devto-reply.py ARTICLE_URL COMMENT_ID reply.txt        # dry run, screenshot
  ~/.local/share/woitzik-labs/venv/bin/python scripts/devto-reply.py ARTICLE_URL COMMENT_ID reply.txt go     # submit
Run under flock /tmp/claude-1000/yt-studio.lock. Verify afterwards with scripts/devto-comments.py.
"""
import asyncio, sys
from playwright.async_api import async_playwright
URL, CID = sys.argv[1].split("#")[0], sys.argv[2]
TEXT = open(sys.argv[3]).read().strip()
SHOT = "/tmp/claude-1000/devto-reply"
async def main(go):
    async with async_playwright() as p:
        b = await p.chromium.connect_over_cdp("http://127.0.0.1:9222")
        pg = await b.contexts[0].new_page()
        await pg.set_viewport_size({"width": 1400, "height": 1000})
        try:
            await pg.goto(URL, wait_until="domcontentloaded"); await pg.wait_for_timeout(5000)
            node = pg.locator(f"details:has(a[href$='#comment-{CID}']), div.comment:has(a[href$='#comment-{CID}'])").last
            if not await node.count():
                node = pg.locator(f"[id='comment-{CID}'], a[name='comment-{CID}']").locator("xpath=ancestor::*[contains(@class,'comment')][1]")
            print("node", await node.count())
            btn = node.get_by_role("button", name="Reply").last
            if not await btn.count(): btn = node.get_by_text("Reply", exact=True).last
            await btn.scroll_into_view_if_needed(); await btn.click(); await pg.wait_for_timeout(1500)
            ta = pg.locator("form textarea:visible").last
            await ta.fill(TEXT); await pg.wait_for_timeout(800)
            await ta.scroll_into_view_if_needed()
            await pg.screenshot(path=SHOT + ".png")
            if go:
                await pg.locator("form:has(textarea:visible) button[type=submit]:visible").last.click()
                await pg.wait_for_timeout(6000)
                await pg.screenshot(path=SHOT + "-done.png")
                print("submitted")
        finally:
            await pg.close()
asyncio.run(main(len(sys.argv) > 4 and sys.argv[4] == "go"))
