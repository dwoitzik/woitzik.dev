#!/usr/bin/env node
import stringWidth from "string-width";
import fs from "node:fs";
// Re-pads GFM tables. Cell text is never changed, only the whitespace around it.
const DELIM = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const split = (r) => {
  let s = r.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.trim());
};
function pad(rows) {
  const cells = rows.map(split);
  const n = cells[0].length;
  if (cells.some((r) => r.length !== n)) return null;
  const align = cells[1].map((d) =>
    d.startsWith(":") && d.endsWith(":")
      ? "c"
      : d.endsWith(":")
        ? "r"
        : d.startsWith(":")
          ? "l"
          : "",
  );
  const w = Array.from({ length: n }, (_, c) =>
    Math.max(
      3,
      ...cells.filter((_, k) => k !== 1).map((r) => stringWidth(r[c])),
    ),
  );
  return cells.map(
    (r, k) =>
      "| " +
      r
        .map((t, c) => {
          if (k === 1) {
            const a = align[c];
            const d = "-".repeat(w[c] - (a === "c" ? 2 : a ? 1 : 0));
            return a === "c"
              ? ":" + d + ":"
              : a === "r"
                ? d + ":"
                : a === "l"
                  ? ":" + d
                  : d;
          }
          const p = w[c] - stringWidth(t);
          return align[c] === "r"
            ? " ".repeat(p) + t
            : align[c] === "c"
              ? " ".repeat(p >> 1) + t + " ".repeat(p - (p >> 1))
              : t + " ".repeat(p);
        })
        .join(" | ") +
      " |",
  );
}
let files = 0,
  tables = 0;
for (const path of process.argv.slice(2)) {
  const lines = fs.readFileSync(path, "utf8").split("\n");
  const out = [];
  let fence = null,
    gen = false,
    i = 0,
    changed = false;
  while (i < lines.length) {
    const l = lines[i];
    const m = l.match(/^\s*(`{3,}|~{3,})/);
    if (/<!-- BEGIN_TF_DOCS -->/.test(l)) gen = true;
    if (/<!-- END_TF_DOCS -->/.test(l)) gen = false;
    if (m) {
      fence = fence && m[1][0] === fence ? null : fence || m[1][0];
      out.push(l);
      i++;
      continue;
    }
    if (
      !fence &&
      !gen &&
      l.includes("|") &&
      !/^\s/.test(l) &&
      i + 1 < lines.length &&
      DELIM.test(lines[i + 1]) &&
      lines[i + 1].includes("-")
    ) {
      let j = i + 2;
      while (
        j < lines.length &&
        lines[j].trim() &&
        lines[j].includes("|") &&
        !/^\s*(`{3,}|~{3,})/.test(lines[j])
      )
        j++;
      const src = lines.slice(i, j);
      const p = pad(src);
      if (p && p.join("\n") !== src.join("\n")) {
        out.push(...p);
        changed = true;
        tables++;
      } else out.push(...src);
      if (!p) console.error(`SKIP column mismatch ${path}:${i + 1}`);
      i = j;
      continue;
    }
    out.push(l);
    i++;
  }
  if (changed) {
    fs.writeFileSync(path, out.join("\n"));
    files++;
  }
}
if (files) console.log(`padded ${tables} table(s) in ${files} file(s)`);
