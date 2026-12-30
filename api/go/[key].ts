import type { IncomingMessage, ServerResponse } from "http";

// key -> ASIN. Keys reuse the original amzn.to shortlink codes so swapping
// the blog content over was a pure domain replacement. ASINs are shared
// across Amazon marketplaces for the same edition in the large majority of
// cases, so one map drives all three storefronts below.
const ASINS: Record<string, string> = {
  "3QZejZn": "B07ZLCVKPV",
  "3RiBttM": "B09M6W23ZM",
  "3STKPwD": "B09BFT7NZJ",
  "3T4phNT": "B0BJVX5K5R", // QNAP TS-264 8GB. Spanish-titled listing, the only bare TS-264 on amazon.de. No main offer on 2026-12-30, third-party offers from 536 EUR.
  "44vgXJy": "B07HC7P3HJ",
  "456lv9g": "B08T1TTQQC",
  "4aUt06I": "B0BLTG7TN6",
  "4aUtkCs": "1098119061",
  "4bnvY3K": "B0B12S22WV",
  "4bv3yF1": "B0GHY46K1B", // BMAX with Ryzen 7 8745HS, the successor of the B5A Pro (5825U) the posts describe as "current model". Deliberate: five posts say so in the link text. Unavailable on amazon.de on 2026-12-21 and 2026-12-30, so amazon.de visitors get a BMAX search for now (NO_OFFER_DE below); the B5A Pro itself is B0DM1ZY7FN (439,99 EUR, out of stock the same day).
  "4f2yuid": "B09P1KD19W", // FRITZ!Box 6690 Cable. No main offer on 2026-12-30, third-party offers only.
  "4f3kTar": "3747510094",
  "4f4RHQf": "1942788290",
  "4f5WDEI": "B0DSPXJ2LS",
  "4fqnkmc": "B0D2K9J5TY", // UGREEN DXP2800. Back in stock on 2026-12-30 at 359,99 EUR.
  "4gEAhv9": "1718504527",
  // The 2026-09-29 audit found these keys pointing at products amazon.de no
  // longer sells, so the linked product contradicted the article text. Replaced
  // with listings that were verified live on amazon.de on that date.
  "4gGnuZ3": "B0DPM4N1SL", // Beelink S12 Pro N100/16GB/500GB. Was B0BZR8P4YS (Beelink EQ12) -> 404, and the EQ12 is not sold on amazon.de at all.
  "4gN53Sv": "B0FNM2KG6R", // GMKtec M5 Ultra 7730U/16GB/1TB. Verified 2026-11-03: title and set name are 16+1TB, so the article now matches the 16GB listing and documents the 64GB upgrade path.
  "4yvrdiy": "B0C4GWYL6K", // Beelink SER5 MAX 7735U/16GB/500GB. Was B0BW2HTGSX (SER5 5500U); there is no SER5 Pro with a 5625U on amazon.de.
  "3T4phgR": "B0H2D1HN27", // TerraMaster F2-425/4GB. Was B0FH2HTHQD, same unit but a listing that intermittently showed no buy box; the F2-223 is discontinued on amazon.de.
  "4ptIiVP": "B0FB2XPTKC", // Synology DS425+ 4-bay. Was already this ASIN; it is a DS425+, not a DS423+, and the article now says so. No main offer on 2026-12-30, third-party offers from 639 EUR.
  "4hmdcNX": "B0FB7KQLR1", // Synology DS225+ 2-bay. Correct product all along, but was showing a multi-month backorder on amazon.de when checked 2026-09-29. Unavailable on 2026-12-30: amazon.de visitors get a DS225+ search for now (NO_OFFER_DE below).
  "4pGBkxb": "B086NHM33N",
  "4plOgZ5": "B06XCXNB59",
  "4vxwLpY": "B07CRG94G3",
  "4w08b21": "B09GW641SL",
  "4wETNfv": "B0CRPF47RG",
  "4wKbVEW": "B0DZF4VL35",
  "4wNS0oI": "B0DZQK5ZWN",
  "4wcr4PG": "B01MZXL61M",
  "4yvKX5s": "B0C1YKGGWY",
  "zero-trust-networks-book": "1491962194",
  "gitops-kubernetes-book": "1617297275",
  // Home Assistant on a Raspberry Pi (2026-12-19 post), both owned. ASINs from amazon.de listings checked 2026-12-06.
  "sonoff-dongle-plus-mg24": "B0FMJD288B", // SONOFF Zigbee 3.0 USB Dongle Plus MG24 (EFR32MG24), used as Thread RCP.
  "tapo-l900-5": "B098FJ6LXB", // TP-Link Tapo L900-5 Wi-Fi LED strip, 5 m.
  "devolo-magic-2-wifi-next": "B0876WR26T", // devolo Magic 2 WiFi next single adapter (the second Wi-Fi adapter in use).
  "devolo-magic-2-wifi-next-starter-kit": "B086B2GZ1F", // devolo Magic 2 WiFi next Starter Kit (8614): one WiFi next and one LAN adapter.
  // UniFi alternatives guide (2026-12-21 post). None of these four is owned; the post says so. Product pages and titles checked on amazon.de 2026-12-19.
  "mikrotik-hex-s": "B0FHSQXTVK", // MikroTik hEX S (2025) E60iUGS. Not the older hEX S (RB760iGS), which is still listed under a similar name.
  "omada-er707": "B0C3XLCD3X", // TP-Link Omada ER707-M2. amazon.de only: 404 on amazon.co.uk and amazon.com, so those fall back to search.
  "omada-er605": "B08MH4VLR3", // TP-Link Omada ER605. 404 on amazon.co.uk; the amazon.com page under this ASIN has a vague title, left unconfirmed.
  "gl-inet-flint-2": "B0CP7S3117", // GL.iNet GL-MT6000 (Flint 2).
  // Intel NUC alternatives guide (2026-12-26 post) and the mini PC guide. None of these is owned; the posts say so. Product pages, titles and stock checked on amazon.de 2026-12-21.
  "asus-nuc-15-pro-kit": "B0DY852CPN", // ASUS NUC 15 Pro Tall Kit RNUC15CRHU500002, Core Ultra 5 225H, barebone (no RAM, SSD or OS). 404 on amazon.co.uk.
  "minisforum-ms-01": "B0D45JQCN7", // Minisforum MS-01 with Core i5-12600H, barebone. Not the i9 or the 32GB/1TB sets listed under similar titles.
  "minisforum-um890-pro": "B0HCVMNN4X", // Minisforum UM890 Pro, Ryzen 9 8945HS, barebone.
  "crucial-ddr5-sodimm-32gb": "B0BLTDRRLF", // Crucial 32GB kit (2x16GB) DDR5-5600 SO-DIMM, CT2K16G56C46S5.
  "crucial-ddr4-sodimm-32gb": "B08C4X9VR5", // Crucial 32GB kit (2x16GB) DDR4-3200 SO-DIMM. The 64GB kit is the older key 3QZejZn.
  // RAID levels guide (2026-12-30 post). None owned. Checked on amazon.de 2026-12-21; both Seagate titles say "All-CMR", the WD Red Plus line is CMR per the WD listings.
  "seagate-ironwolf-4tb": "B09NHV3CK9", // Seagate IronWolf 4TB ST4000VNZ06.
  "seagate-ironwolf-8tb": "B0BM4T2L86", // Seagate IronWolf 8TB ST8000VNZ02.
  "wd-red-plus-4tb": "B08VH8C3WZ", // WD Red Plus 4TB (WD40EFZX on amazon.co.uk).
  "wd-red-plus-8tb": "B0DR8YBN5X", // WD Red Plus 8TB.
};

// Amazon Associates tracking IDs. Every other country falls back to the DE
// storefront, the marketplace the ASIN catalog above was sourced from and one
// that ships across the EU.
//
// FR, ES, PL and NL accounts exist (tags woitzikdev0f0-21, woitzikdev0a-21,
// woitzikdev00-21, woitzikdev03-21) but are deliberately not routed here.
// Every account needs three qualifying sales within 180 days of sign-up or
// Amazon closes it, and as of 2026-11-23 no account had a single sale: the
// ~30 clicks a month were split across seven storefronts. Sending EU visitors
// to amazon.de concentrates roughly two thirds of all clicks on the DE account
// (deadline about 2027-01-11). Re-add a storefront once traffic can carry it.
const MARKETPLACES: Record<string, { domain: string; tag: string }> = {
  GB: { domain: "amazon.co.uk", tag: "woitzikdev0e-21" },
  US: { domain: "amazon.com", tag: "woitzikdev-20" },
};
const DEFAULT_MARKETPLACE = { domain: "amazon.de", tag: "woitzikdev-21" };

// ASINs confirmed to have a product page on each non-DE storefront (checked
// 2026-11-11). Not every ASIN exists everywhere: a /dp/ link to a missing ASIN
// lands on Amazon's 404 page and the visit is lost. Confirmed ASINs go
// straight to the product page; anything unconfirmed goes to a storefront
// search for that ASIN, which shows the product when it exists and related
// listings when it doesn't. Either way the visitor stays in their own store
// with the right tag. Add an ASIN here once its product page is confirmed.
const VERIFIED: Record<string, Set<string>> = {
  "amazon.co.uk": new Set([
    "1098119061",
    "1491962194",
    "1617297275",
    "1718504527",
    "1942788290",
    "3747510094",
    "B01MZXL61M",
    "B06XCXNB59",
    "B07CRG94G3",
    "B07HC7P3HJ",
    "B07ZLCVKPV",
    "B086NHM33N",
    "B08T1TTQQC",
    "B09BFT7NZJ",
    "B09GW641SL",
    "B09M6W23ZM",
    "B09P1KD19W",
    "B0BJVX5K5R",
    "B0BLTG7TN6",
    "B0C1YKGGWY",
    "B0CRPF47RG",
    "B0D2K9J5TY",
    "B0DZF4VL35",
    "B0DZQK5ZWN",
    "B0FB2XPTKC",
    "B0FB7KQLR1",
    // B0FNM2KG6R removed 2026-12-19: on amazon.co.uk this ASIN shows a GMKtec G5S N5095, not the M5 Ultra. Falls back to search.
    "B0CP7S3117", // checked 2026-12-19
    "B0FHSQXTVK", // checked 2026-12-19
    "B0D45JQCN7", // checked 2026-12-21
    "B0HCVMNN4X", // checked 2026-12-21
    "B0BLTDRRLF", // checked 2026-12-21
    "B08C4X9VR5", // checked 2026-12-21
    "B09NHV3CK9", // checked 2026-12-21
    "B0BM4T2L86", // checked 2026-12-21
    "B08VH8C3WZ", // checked 2026-12-21
    "B0DR8YBN5X", // checked 2026-12-21
  ]),
  "amazon.com": new Set([
    "1098119061",
    "1491962194",
    "1617297275",
    "1718504527",
    "1942788290",
    "B07CRG94G3",
    "B07HC7P3HJ",
    "B07ZLCVKPV",
    "B086NHM33N",
    "B08T1TTQQC",
    "B09BFT7NZJ",
    "B09GW641SL",
    "B09M6W23ZM",
    "B09P1KD19W",
    "B0BJVX5K5R",
    "B0BLTG7TN6",
    "B0C1YKGGWY",
    "B0CRPF47RG",
    "B0DZF4VL35",
    "B0FB2XPTKC",
    "B0FB7KQLR1",
    "B0CP7S3117", // checked 2026-12-19
    "B0FHSQXTVK", // checked 2026-12-19
  ]),
  "amazon.fr": new Set([
    "1098119061",
    "1491962194",
    "1617297275",
    "1718504527",
    "1942788290",
    "3747510094",
    "B01MZXL61M",
    "B06XCXNB59",
    "B07CRG94G3",
    "B07HC7P3HJ",
    "B07ZLCVKPV",
    "B086NHM33N",
    "B08T1TTQQC",
    "B09BFT7NZJ",
    "B09GW641SL",
    "B09M6W23ZM",
    "B09P1KD19W",
    "B0B12S22WV",
    "B0BJVX5K5R",
    "B0BLTG7TN6",
    "B0C1YKGGWY",
    "B0C4GWYL6K",
    "B0CRPF47RG",
    "B0D2K9J5TY",
    "B0DPM4N1SL",
    "B0DSPXJ2LS",
    "B0DZF4VL35",
    "B0DZQK5ZWN",
    "B0FB2XPTKC",
    "B0FB7KQLR1",
    "B0FNM2KG6R",
  ]),
  "amazon.es": new Set([
    "1098119061",
    "1491962194",
    "1617297275",
    "1718504527",
    "1942788290",
    "3747510094",
    "B01MZXL61M",
    "B06XCXNB59",
    "B07CRG94G3",
    "B07HC7P3HJ",
    "B07ZLCVKPV",
    "B086NHM33N",
    "B08T1TTQQC",
    "B09BFT7NZJ",
    "B09GW641SL",
    "B09M6W23ZM",
    "B09P1KD19W",
    "B0B12S22WV",
    "B0BJVX5K5R",
    "B0BLTG7TN6",
    "B0C1YKGGWY",
    "B0C4GWYL6K",
    "B0CRPF47RG",
    "B0D2K9J5TY",
    "B0DPM4N1SL",
    "B0DSPXJ2LS",
    "B0DZF4VL35",
    "B0DZQK5ZWN",
    "B0FB2XPTKC",
    "B0FB7KQLR1",
    "B0FNM2KG6R",
    "B0GHY46K1B",
  ]),
  "amazon.pl": new Set([
    "1098119061",
    "1491962194",
    "1617297275",
    "1718504527",
    "1942788290",
    "3747510094",
    "B01MZXL61M",
    "B06XCXNB59",
    "B07CRG94G3",
    "B07HC7P3HJ",
    "B07ZLCVKPV",
    "B086NHM33N",
    "B08T1TTQQC",
    "B09BFT7NZJ",
    "B09GW641SL",
    "B09M6W23ZM",
    "B09P1KD19W",
    "B0B12S22WV",
    "B0BJVX5K5R",
    "B0BLTG7TN6",
    "B0C1YKGGWY",
    "B0C4GWYL6K",
    "B0CRPF47RG",
  ]),
};

// Non-Amazon partner programmes that are not tied to an ASIN: key -> full
// tracking URL, sent to every visitor regardless of country. Checked before
// the ASIN lookup, so a key must not appear in both maps. Every post that
// links one of these keys carries a non-Amazon disclosure line;
// scripts/check-affiliates.mjs enforces that.
const PARTNERS: Record<string, string> = {
  // KodeKloud via Awin (advertiser 35441). Added 2026-12-10.
  kodekloud: "https://www.awin1.com/cread.php?awinmid=35441&awinaffid=3153762",
  // Awin deep links (ued = URL-encoded landing page) to the free resources
  // KodeKloud named in its partner welcome mail, 2026-12-10.
  "kodekloud-free-labs":
    "https://www.awin1.com/cread.php?awinmid=35441&awinaffid=3153762&ued=https%3A%2F%2Fkodekloud.com%2Fstudio%2F",
  "kodekloud-free-courses":
    "https://www.awin1.com/cread.php?awinmid=35441&awinaffid=3153762&ued=https%3A%2F%2Fkodekloud.com%2Fcourses",
  "kodekloud-100-days-devops":
    "https://www.awin1.com/cread.php?awinmid=35441&awinaffid=3153762&ued=https%3A%2F%2Fkodekloud.com%2F100-days-of-devops",
};

// Non-Amazon partner deeplinks (Awin: Thalia, Reichelt, Conrad), used only
// for visitors from Germany, because those programmes pay for German orders.
// Empty until a merchant approves the account. Once a key has an entry here,
// every post that links the key must carry the mixed disclosure;
// scripts/check-affiliates.mjs enforces that.
const DIRECT_DE: Record<string, string> = {};

// amazon.de listings that had no offer at all at the last check (no buy box,
// no third-party offers), so the product page cannot be ordered from. Until
// the listing is back, German visitors get an amazon.de search for the same
// brand and model instead of a dead end. Remove the entry when the product
// page has an offer again; the listing check is a row in sops/statuscheck.md.
const NO_OFFER_DE: Record<string, string> = {
  // BMAX 8745HS: "Derzeit nicht verfügbar" on 2026-12-21 and 2026-12-30. The
  // search lists the BMAX Ryzen models that can be ordered, the B5A Pro among them.
  B0GHY46K1B: "BMAX Mini PC Ryzen 7",
  // Synology DS225+ bare enclosure: unavailable on 2026-12-30, the second
  // listing (B0FC2888KF) has no offer either. The search lists DS225+ bundles
  // with drives; both NAS guides say so next to the link.
  B0FB7KQLR1: "Synology DS225+",
};

function productUrl(domain: string, tag: string, asin: string) {
  const search = NO_OFFER_DE[asin];
  if (domain === DEFAULT_MARKETPLACE.domain && search) {
    return `https://www.${domain}/s?k=${encodeURIComponent(search)}&tag=${tag}`;
  }
  const confirmed =
    domain === DEFAULT_MARKETPLACE.domain || VERIFIED[domain]?.has(asin);
  return confirmed
    ? `https://www.${domain}/dp/${asin}?tag=${tag}`
    : `https://www.${domain}/s?k=${asin}&tag=${tag}`;
}

export default async function handler(
  req: IncomingMessage & { query?: Record<string, string | string[]> },
  res: ServerResponse,
) {
  const url = new URL(req.url ?? "", "https://woitzik.dev");
  const key = url.pathname.split("/").pop() ?? "";

  // Server-side logging for go/ redirects to support attribution (privacy-preserving)
  const logGoRedirect = (p: Record<string, unknown>) => {
    try {
      // no-op in dev/build; Vercel will capture stdout/stderr
      console.log(JSON.stringify(p));
    } catch (e) {
      // ignore
    }
  };
  const country = (req.headers["x-vercel-ip-country"] as string) ?? "";

  const partner = Object.prototype.hasOwnProperty.call(PARTNERS, key)
    ? PARTNERS[key]
    : undefined;
  if (partner) {
    logGoRedirect({
      ts: new Date().toISOString(),
      key,
      country,
      domain: new URL(partner).hostname,
      ua: req.headers["user-agent"] ?? "",
      referer: req.headers["referer"] ?? req.headers["referrer"] ?? "",
      path: url.pathname,
      query: url.search,
    });
    res.writeHead(302, { Location: partner, "Cache-Control": "no-store" });
    res.end();
    return;
  }

  const asin = Object.prototype.hasOwnProperty.call(ASINS, key)
    ? ASINS[key]
    : undefined;

  if (!asin) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Unknown link");
    return;
  }

  const { domain, tag } = MARKETPLACES[country] ?? DEFAULT_MARKETPLACE;
  const direct = country === "DE" ? DIRECT_DE[key] : undefined;

  logGoRedirect({
    ts: new Date().toISOString(),
    key,
    asin,
    country,
    domain: direct ? new URL(direct).hostname : domain,
    ua: req.headers["user-agent"] ?? "",
    referer: req.headers["referer"] ?? req.headers["referrer"] ?? "",
    path: url.pathname,
    query: url.search,
  });
  res.writeHead(302, {
    Location: direct ?? productUrl(domain, tag, asin),
    "Cache-Control": "no-store",
  });
  res.end();
}
