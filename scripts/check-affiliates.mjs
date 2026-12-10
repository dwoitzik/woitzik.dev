#!/usr/bin/env node
// Guards the affiliate disclosure contract.
//
// Every Amazon link in an article goes through /go/<key>, which redirects via
// the ASIN map in api/go/[key].ts. The articles promise the reader, in a
// disclosure line, that affiliate links are "marked with *". That promise is
// enforced by nothing: /go/ is just a path, so a plain `[Synology DS225+]
// (/go/4hmdcNX)` renders as an unmarked link on a page whose disclosure claims
// otherwise. That is exactly what happened: the NAS guide, the highest
// earning page, shipped with zero marked links.
//
// Three failure modes are checked here:
//   1. an affiliate link that is not visibly marked
//   2. an article carrying affiliate links without the canonical disclosure
//   3. a /go/ key with no entry in the ASIN or PARTNERS map, i.e. a redirect
//      to nowhere
//
// Keys in PARTNERS (non-Amazon programmes such as KodeKloud via Awin) need a
// disclosure that does not claim the links are Amazon links: PARTNER_* when a
// post links only partner keys, MIXED_* when it links Amazon keys as well.
//
// Published articles are fatal. Queued articles are reported as warnings only,
// because a draft is allowed to be incomplete until the day it ships.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const BLOG_DIR = "src/content/blog";
const QUEUE_DIR = "content-queue/blog";
const MAP_FILE = "api/go/[key].ts";

const DISCLOSURE_EN =
  "<em>Disclosure: This post contains Amazon affiliate links (marked with " +
  "&#42;). As an Amazon Associate I earn from qualifying purchases. Buying " +
  "through them costs you nothing extra.</em>";

// German articles get the German notice, not the English one. A German reader
// is entitled to the disclosure in the language the article is written in, and
// the German text is not a translation of the English one verbatim.
const DISCLOSURE_DE =
  "<em>Werbung: Dieser Beitrag enthält Amazon-Affiliate-Links (mit &#42; " +
  "markiert). Als Amazon-Partner verdiene ich an qualifizierten Verkäufen. " +
  "Für dich kostet es nichts extra.</em>";

// Posts that link a key with a non-Amazon partner target (DIRECT_DE in the
// redirect handler) must say that other shops pay commission too.
const MIXED_EN =
  "<em>Disclosure: This post contains affiliate links (marked with &#42;). " +
  "As an Amazon Associate I earn from qualifying purchases, and other partner " +
  "shops linked here pay me a commission as well. Buying through them costs " +
  "you nothing extra.</em>";

const MIXED_DE =
  "<em>Werbung: Dieser Beitrag enthält Affiliate-Links (mit &#42; markiert). " +
  "Als Amazon-Partner verdiene ich an qualifizierten Verkäufen, und auch " +
  "andere hier verlinkte Partnershops zahlen mir eine Provision. Für dich " +
  "kostet es nichts extra.</em>";

// Posts whose only affiliate links point at PARTNERS keys must not claim to be
// Amazon links, so they get a notice without the Amazon Associate sentence.
const PARTNER_EN =
  "<em>Disclosure: This post contains affiliate links (marked with &#42;). " +
  "The partners linked here pay me a commission when you buy through them. " +
  "It costs you nothing extra.</em>";

const PARTNER_DE =
  "<em>Werbung: Dieser Beitrag enthält Affiliate-Links (mit &#42; markiert). " +
  "Die hier verlinkten Partner zahlen mir eine Provision, wenn du über sie " +
  "kaufst. Für dich kostet es nichts extra.</em>";

// AffiliateLink.astro appends &#42; itself, so a link wrapped in that
// component is marked by construction and needs no literal asterisk.
const COMPONENT = /<AffiliateLink\b/;

function asinKeys() {
  const src = readFileSync(MAP_FILE, "utf8");
  const start = src.indexOf("const ASINS: Record<string, string> = {");
  if (start < 0) throw new Error("ASINS map not found in " + MAP_FILE);
  const open = src.indexOf("{", start);
  const close = src.indexOf("\n};", open);
  const keys = new Set();
  for (const m of src.slice(open + 1, close).matchAll(/"([a-zA-Z0-9-]+)":/g)) {
    keys.add(m[1]);
  }
  return keys;
}

const keys = asinKeys();

function directKeys() {
  const src = readFileSync(MAP_FILE, "utf8");
  const start = src.indexOf("const DIRECT_DE: Record<string, string> = {");
  if (start < 0) throw new Error("DIRECT_DE map not found in " + MAP_FILE);
  const open = src.indexOf("{", start);
  const close = src.indexOf("}", open);
  const found = new Set();
  for (const m of src.slice(open + 1, close).matchAll(/"([a-zA-Z0-9-]+)":/g)) {
    found.add(m[1]);
  }
  return found;
}

const direct = directKeys();

// Non-Amazon partner keys (PARTNERS in the redirect handler). Values are full
// URLs, so only the keys are collected.
function partnerKeys() {
  const src = readFileSync(MAP_FILE, "utf8");
  const start = src.indexOf("const PARTNERS: Record<string, string> = {");
  if (start < 0) throw new Error("PARTNERS map not found in " + MAP_FILE);
  const open = src.indexOf("{", start);
  const close = src.indexOf("\n};", open);
  const found = new Set();
  for (const m of src
    .slice(open + 1, close)
    .matchAll(/^\s*"?([a-zA-Z0-9-]+)"?:(?=\s)/gm)) {
    found.add(m[1]);
  }
  return found;
}

const partners = partnerKeys();
const knownKey = (k) => keys.has(k) || partners.has(k);

const problems = [];
const warnings = [];

function scan(dir, file, report) {
  const raw = readFileSync(join(dir, file), "utf8");

  // Strip fenced code so example snippets cannot trigger the audit.
  const body = raw.replace(/```[\s\S]*?```/g, "");

  // English articles carry no `lang` key and rely on the collection schema
  // default, exactly as in check-translations.mjs.
  const lang = /^lang:\s*"?([a-z]{2})/m.exec(raw);
  const language = lang ? lang[1] : "en";

  // A marked link looks like [Product[*]](/go/key): the marker contributes its
  // own closing bracket, so a naive [^\]]* cannot span it. This pattern allows
  // one level of balanced brackets inside the link text and therefore matches
  // marked and unmarked links alike. Getting this wrong makes the audit match
  // only the unmarked ones, which looks like a clean bill of health.
  const rawLinks = [
    ...body.matchAll(
      /\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\/go\/([a-zA-Z0-9-]+)\)/g,
    ),
  ];
  const componentCount = (body.match(/<AffiliateLink\b/g) || []).length;
  const hasLinks = rawLinks.length > 0 || componentCount > 0;

  if (!hasLinks) return { links: 0, articles: 0, articlesWithLinks: 0 };

  for (const m of rawLinks) {
    const [, text, key] = m;
    if (!/[*∗]|&#42;/.test(text)) {
      report(
        file + ": affiliate link is not marked: [" + text + "](/go/" + key + ")",
      );
    }
    // Brackets inside the link text render literally, so "[Product[*]]" shows
    // the reader "[Product[*]]" instead of "Product*". A correct marker is a
    // bare asterisk, so any bracket in the text is a defect.
    if (/[[\]]/.test(text)) {
      report(
        file +
          ": affiliate link text contains brackets and will render them: [" +
          text +
          "](/go/" +
          key +
          ")",
      );
    }
    if (!knownKey(key)) {
      report(
        file +
          ": /go/" +
          key +
          " has no entry in the ASIN or PARTNERS map (" +
          MAP_FILE +
          ")",
      );
    }
  }

  // Every /go/ key must be reachable through the map, including the ones that
  // only appear inside AffiliateLink components.
  for (const m of body.matchAll(/\/go\/([a-zA-Z0-9-]+)/g)) {
    if (!knownKey(m[1])) {
      report(
        file +
          ": /go/" +
          m[1] +
          " has no entry in the ASIN or PARTNERS map (" +
          MAP_FILE +
          ")",
      );
    }
  }

  const linkedKeys = [...body.matchAll(/\/go\/([a-zA-Z0-9-]+)/g)].map(
    (m) => m[1],
  );
  const usesDirect = linkedKeys.some((k) => direct.has(k));
  const usesPartner = linkedKeys.some((k) => partners.has(k));
  const usesAmazon = linkedKeys.some((k) => keys.has(k));
  const mixed = language === "de" ? MIXED_DE : MIXED_EN;
  const partnerOnly = language === "de" ? PARTNER_DE : PARTNER_EN;
  const needsMixed = usesDirect || (usesPartner && usesAmazon);
  const needsPartnerOnly = usesPartner && !usesAmazon;
  if (needsMixed && !body.includes(mixed)) {
    report(
      file +
        ": links a key with a non-Amazon partner target but lacks the mixed disclosure line",
    );
  }
  if (!needsMixed && body.includes(mixed)) {
    report(
      file +
        ": carries the mixed disclosure but does not link both Amazon and a non-Amazon partner",
    );
  }
  if (needsPartnerOnly && !body.includes(partnerOnly)) {
    report(
      file +
        ": links only non-Amazon partner keys but lacks the partner disclosure line (expected: *" +
        (language === "de"
          ? "Werbung: Dieser Beitrag enthält Affiliate-Links"
          : "Disclosure: This post contains affiliate links") +
        "... The partners linked here ...*)",
    );
  }
  if (!needsPartnerOnly && body.includes(partnerOnly)) {
    report(
      file +
        ": carries the partner-only disclosure but also links Amazon keys",
    );
  }
  if (
    !needsMixed &&
    !needsPartnerOnly &&
    !body.includes(language === "de" ? DISCLOSURE_DE : DISCLOSURE_EN)
  ) {
    report(
      file +
        ": has affiliate links but no " +
        (language === "de" ? "German" : "English") +
        " disclosure line (expected: *" +
        (language === "de"
          ? "Werbung: Dieser Beitrag enthält Amazon-Affiliate-Links"
          : "Disclosure: This post contains Amazon affiliate links") +
        "...*)",
    );
  }

  return { links: rawLinks.length + componentCount, articles: 1, articlesWithLinks: 1 };
}

// The handler checks PARTNERS first, so a key in both maps would silently
// stop going to Amazon.
for (const k of partners) {
  if (keys.has(k)) {
    problems.push(
      "/go/" + k + " is in both the ASIN and the PARTNERS map (" + MAP_FILE + ")",
    );
  }
}

let pubArticles = 0;
let pubWithLinks = 0;
let pubLinks = 0;
for (const f of readdirSync(BLOG_DIR).filter((x) => x.endsWith(".mdx"))) {
  pubArticles++;
  const r = scan(BLOG_DIR, f, (m) => problems.push(m));
  pubLinks += r.links;
  if (r.articlesWithLinks) pubWithLinks++;
}

let queuedWithLinks = 0;
let queuedArticles = 0;
for (const f of readdirSync(QUEUE_DIR).filter((x) => x.endsWith(".mdx"))) {
  queuedArticles++;
  const r = scan(QUEUE_DIR, f, (m) => warnings.push(m));
  if (r.articlesWithLinks) queuedWithLinks++;
}

console.log("published articles:          " + pubArticles);
console.log("  with affiliate links:      " + pubWithLinks);
console.log("  affiliate links:           " + pubLinks);
console.log("queued articles:             " + queuedArticles);
console.log("  with affiliate links:      " + queuedWithLinks);
console.log("ASIN map entries:            " + keys.size);
console.log("partner map entries:         " + partners.size);
console.log("");

if (warnings.length) {
  console.log(warnings.length + " queue warning(s) - not blocking:");
  for (const w of warnings) console.log("  ~ " + w);
  console.log("");
}

if (problems.length === 0) {
  console.log("affiliate disclosure consistent");
} else {
  console.log(problems.length + " PROBLEM(S):");
  for (const p of problems) console.log("  - " + p);
  process.exit(1);
}
