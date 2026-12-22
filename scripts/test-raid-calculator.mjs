// Tests the RAID calculator against the source that actually ships.
//
// The page carries the capacity arithmetic twice: in the frontmatter, which
// renders the defaults and the examples table without JavaScript, and in the
// client script, which reacts to input. This test loads both blocks out of the
// .astro file, asserts that they agree for every level, and then checks the
// results against values worked out by hand.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { transformSync } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(
  join(root, "src/pages/tools/raid-calculator.astro"),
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

function loadFrontmatter() {
  const match = source.match(/^---\n([\s\S]*?)\n---/);
  if (!match) throw new Error("Frontmatter nicht gefunden");
  const body = match[1]
    .split("\n")
    .filter((line) => !line.startsWith("import "))
    .join("\n");
  return evaluate(body, [
    "RAID_LEVELS",
    "usableCapacity",
    "toleranceFor",
    "TB_TO_TIB",
    "EXAMPLES",
  ]);
}

function loadClientScript() {
  const match = source.match(/<script>([\s\S]*?)<\/script>/);
  if (!match) throw new Error("Client-Script nicht gefunden");
  const body = match[1].replace(
    /^\s*document\.addEventListener\([\s\S]*?;\s*$/m,
    "",
  );
  return evaluate(body, [
    "LEVELS",
    "usableFor",
    "toleranceFor",
    "parseSizes",
    "TB_TO_TIB",
  ]);
}

const server = loadFrontmatter();
const client = loadClientScript();

console.log("--- Beide Implementierungen kennen dieselben Level ---");
check(
  "Level-IDs identisch",
  server.RAID_LEVELS.map((level) => level.id),
  Object.keys(client.LEVELS),
);
for (const level of server.RAID_LEVELS) {
  const other = client.LEVELS[level.id];
  check(`${level.id}: Name`, other?.name, level.name);
  check(`${level.id}: Mindestanzahl`, other?.minDrives, level.minDrives);
  check(`${level.id}: Hinweistext`, other?.note, level.note);
}
check("TB_TO_TIB identisch", client.TB_TO_TIB, server.TB_TO_TIB);

console.log("--- Beide Implementierungen liefern dasselbe ---");
const configs = [
  [4, 4],
  [4, 4, 4],
  [4, 4, 4, 4],
  [8, 8, 8, 8, 8],
  [8, 8, 8, 8, 8, 8],
  [2, 4, 4],
  [4, 4, 8, 8],
  [3.5, 3.5, 12, 16, 16],
  [1, 2, 3, 4, 5, 6, 7],
];
for (const sizes of configs) {
  for (const level of server.RAID_LEVELS) {
    if (sizes.length < level.minDrives) continue;
    const a = [
      server.usableCapacity(sizes, level),
      server.toleranceFor(sizes, level),
    ];
    const b = [
      client.usableFor(sizes, client.LEVELS[level.id]),
      client.toleranceFor(sizes, client.LEVELS[level.id]),
    ];
    check(`${level.id} mit [${sizes.join(", ")}]`, b, a);
  }
}

console.log("--- Bekannte Werte (nutzbare TB, ueberlebte Ausfaelle) ---");
const known = [
  ["raid0", [4, 4], 8, 0],
  ["raid1", [4, 4], 4, 1],
  ["raid1", [4, 8], 4, 1],
  ["raid5", [4, 4, 4], 8, 1],
  ["raid5", [4, 4, 4, 4], 12, 1],
  ["raid5", [2, 4, 4], 4, 1],
  ["raid6", [4, 4, 4, 4], 8, 2],
  ["raid6", [8, 8, 8, 8, 8, 8], 32, 2],
  ["raid10", [4, 4, 4, 4], 8, 2],
  ["raid10", [8, 8, 8, 8, 8, 8], 24, 3],
  ["raid10", [4, 4, 4, 4, 4], 8, 2],
  ["raidz1", [4, 4, 4], 8, 1],
  ["raidz2", [8, 8, 8, 8, 8, 8], 32, 2],
  ["raidz3", [8, 8, 8, 8, 8, 8, 8, 8], 40, 3],
  ["shr1", [4, 2], 2, 1],
  ["shr1", [2, 4, 4], 6, 1],
  ["shr1", [4, 4, 8, 8], 16, 1],
  ["shr2", [4, 4, 8, 8], 8, 2],
];
for (const [id, sizes, usable, tolerance] of known) {
  const level = client.LEVELS[id];
  check(
    `${id} mit [${sizes.join(", ")}]`,
    [client.usableFor(sizes, level), client.toleranceFor(sizes, level)],
    [usable, tolerance],
  );
}

console.log("--- Einheiten und Eingabe ---");
check("4 TB in TiB", (4 * client.TB_TO_TIB).toFixed(2), "3.64");
check("12 TB in TiB", (12 * client.TB_TO_TIB).toFixed(2), "10.91");
check("Komma und Leerzeichen", client.parseSizes("4, 4 8;8"), [4, 4, 8, 8]);
check("Einheit TB wird entfernt", client.parseSizes("4TB, 3.5tb"), [4, 3.5]);
check("Null und Text verworfen", client.parseSizes("0, abc, -2, 4"), [4]);

console.log("--- Beispieltabelle ---");
const ids = new Set(server.RAID_LEVELS.map((level) => level.id));
for (const example of server.EXAMPLES) {
  const level = server.RAID_LEVELS.find((entry) => entry.id === example.level);
  check(`Beispiel ${example.level} kennt sein Level`, ids.has(example.level), true);
  check(
    `Beispiel ${example.level} [${example.sizes.join(", ")}] hat genug Laufwerke`,
    example.sizes.length >= (level?.minDrives ?? Infinity),
    true,
  );
}

console.log(
  failures === 0
    ? `\nAlle ${checks} Pruefungen bestanden`
    : `\n${failures} von ${checks} Pruefungen fehlgeschlagen`,
);
process.exit(failures === 0 ? 0 : 1);
