// Tests the power cost calculator against the source that actually ships.
//
// The arithmetic exists twice on the page: in the frontmatter, which renders
// the defaults and the reference table, and in the client script. Both blocks
// are loaded out of the .astro file, compared with each other and checked
// against values worked out by hand.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { transformSync } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(
  join(root, "src/pages/tools/power-cost-calculator.astro"),
  "utf8",
);

let failures = 0;
let checks = 0;

function check(label, got, want) {
  checks++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures++;
  const line = ok ? `  OK      ${label}` : `  FEHLER  ${label}`;
  console.log(
    ok ? line : `${line} = ${JSON.stringify(got)} (erwartet ${JSON.stringify(want)})`,
  );
}

function evaluate(body, names) {
  const js = transformSync(body, { loader: "ts", target: "es2022" }).code;
  const factory = new Function(
    `${js}\nreturn { ${names.map((n) => `${n}: ${n}`).join(", ")} };`,
  );
  return factory();
}

const names = ["energyCost", "paybackYears", "num", "money"];

function loadFrontmatter() {
  const match = source.match(/^---\n([\s\S]*?)\n---/);
  if (!match) throw new Error("Frontmatter nicht gefunden");
  const body = match[1]
    .split("\n")
    .filter((line) => !line.startsWith("import "))
    .join("\n");
  return evaluate(body, [...names, "DEFAULTS", "faqs"]);
}

function loadClientScript() {
  const match = source.match(/<script>([\s\S]*?)<\/script>/);
  if (!match) throw new Error("Client-Script nicht gefunden");
  const body = match[1].replace(
    /^\s*document\.addEventListener\([\s\S]*?;\s*$/m,
    "",
  );
  return evaluate(body, names);
}

const server = loadFrontmatter();
const client = loadClientScript();
const round = (value, digits = 4) => Number(value.toFixed(digits));

console.log("--- Beide Implementierungen liefern dasselbe ---");
const inputs = [
  [10, 24, 1, 0.35],
  [60, 24, 1, 0.35],
  [7.5, 24, 3, 0.4],
  [250, 8, 2, 0.28],
  [0, 24, 1, 0.35],
  [15, 0, 1, 0.35],
  [3, 24, 4, 0],
];
for (const input of inputs) {
  check(
    `energyCost(${input.join(", ")})`,
    client.energyCost(...input),
    server.energyCost(...input),
  );
}
for (const [purchase, saving] of [
  [350, 153.3],
  [350, 0],
  [350, -20],
  [0, 100],
]) {
  check(
    `paybackYears(${purchase}, ${saving})`,
    client.paybackYears(purchase, saving),
    server.paybackYears(purchase, saving),
  );
}
check("money identisch", client.money(30.66, "EUR"), server.money(30.66, "EUR"));
check("num identisch", client.num(87.6, 1), server.num(87.6, 1));

console.log("--- Bekannte Werte ---");
const one = client.energyCost(1, 24, 1, 0.35);
check("1 W rund um die Uhr: kWh pro Jahr", round(one.kwhYear), 8.76);
check("1 W rund um die Uhr: Kosten pro Jahr", round(one.costYear), 3.066);
const ten = client.energyCost(10, 24, 1, 0.35);
check("10 W: kWh pro Tag", round(ten.kwhDay), 0.24);
check("10 W: kWh pro Jahr", round(ten.kwhYear), 87.6);
check("10 W: Kosten pro Jahr", round(ten.costYear, 2), 30.66);
check("10 W: Kosten pro Monat", round(ten.costMonth, 3), 2.555);
const sixty = client.energyCost(60, 24, 1, 0.35);
check("60 W: Kosten pro Jahr", round(sixty.costYear, 2), 183.96);
check(
  "Zwei Geraete, 8 h am Tag",
  round(client.energyCost(250, 8, 2, 0.28).kwhYear),
  1460,
);
check(
  "Geraetezahl skaliert linear",
  round(client.energyCost(7.5, 24, 3, 0.4).costYear),
  round(client.energyCost(7.5, 24, 1, 0.4).costYear * 3),
);

console.log("--- Amortisation ---");
const saving = sixty.costYear - ten.costYear;
check("60 W gegen 10 W: Ersparnis pro Jahr", round(saving, 2), 153.3);
check("350 bei 153,30 pro Jahr", round(client.paybackYears(350, saving), 2), 2.28);
const gap20 =
  client.energyCost(30, 24, 1, 0.35).costYear - ten.costYear;
check("20 W Abstand: Jahre", round(client.paybackYears(350, gap20), 2), 5.71);
check("Keine Ersparnis: nie", client.paybackYears(350, 0), null);
check("Mehrverbrauch: nie", client.paybackYears(350, -5), null);

console.log("--- Zahlen im FAQ-Text stimmen mit der Rechnung ---");
const faqText = server.faqs.map((faq) => faq.a).join(" ");
for (const figure of ["8.76 kWh", "3.07", "30.66", "183.96", "438 kWh", "2.3 years"]) {
  check(`FAQ nennt ${figure}`, faqText.includes(figure), true);
}
check("438 kWh ist die Differenz", round(sixty.kwhYear - ten.kwhYear), 438);

console.log("--- Vorgabewerte ---");
check("Vorgabe Watt", server.DEFAULTS.watts, 10);
check("Vorgabe Stunden", server.DEFAULTS.hours, 24);

console.log(
  failures === 0
    ? `\nAlle ${checks} Pruefungen bestanden`
    : `\n${failures} von ${checks} Pruefungen fehlgeschlagen`,
);
process.exit(failures === 0 ? 0 : 1);
