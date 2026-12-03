// Rebuild data/radio/radio-datasheets.json from a checkout of the radio-datasheet repository.
// Usage: node scripts/sync-radio.mjs <path-to-radio-datasheet-repo> [--read-in=YYYY-MM]
// Reads CHANGELOG.md and CITATION.cff (version), audit/grades.csv, audit/evidence.csv, audit/sources.csv,
// datasheets/<id>.json and the blank template. Writes nothing else.
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const src = args.find((a) => !a.startsWith("--"));
if (!src) { console.error("usage: node scripts/sync-radio.mjs <path-to-radio-datasheet-repo> [--read-in=YYYY-MM]"); process.exit(2); }
const from = path.resolve(src);
const out = path.resolve(import.meta.dirname, "../data/radio/radio-datasheets.json");
// Month in which the public material was read. Change it together with the audit files.
const readIn = args.find((a) => a.startsWith("--read-in="))?.slice(10) ?? "2026-12";

const REPO = "https://github.com/ooooooomygosh/radio-datasheet";
// Display order: the five Tier 0 conventions, then the Tier 1 response layer.
const ITEMS = [
  ["index_map", 0], ["units_reference", 0], ["probe_set_order_timing", 0], ["report_format", 0], ["scene_unit_map", 0], ["responses", 1],
];
// audit/RUBRIC.md: the rating that goes with each grade.
const RATING = { 3: "Full", 2: "Partial", 1: "Inferred", 0: "Not found" };

const read = (file) => fs.readFileSync(path.join(from, file), "utf8").replace(/^﻿/, "");
/** RFC 4180 reader: quoted fields may hold commas, line breaks and doubled quotes. */
function csv(file) {
  const s = read(file);
  const rows = [];
  let row = [], cell = "", quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}
const json = (file) => JSON.parse(read(file));
const fail = (m) => { console.error(m); process.exit(1); };

const empty = (v) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
/** Drop the `_what` notes and every empty value, keep the release's own wording and key order. */
function prune(v) {
  if (Array.isArray(v)) { const a = v.map(prune).filter((x) => !empty(x)); return a.length ? a : null; }
  if (v && typeof v === "object") {
    const o = {};
    for (const [k, x] of Object.entries(v)) { if (k === "_what") continue; const p = prune(x); if (!empty(p)) o[k] = p; }
    return Object.keys(o).length ? o : null;
  }
  return typeof v === "string" ? v.trim() : v;
}
const int = (s, what) => { const n = Number(s); if (s === "" || !Number.isInteger(n)) fail(`${what}: not an integer: ${JSON.stringify(s)}`); return n; };
const source = (s) => ({ label: s.label.trim(), url: s.url.trim(), locator: s.locator.trim() });

// The newest entry of the changelog names the version of the audit; CITATION.cff must agree.
const release = read("CHANGELOG.md").match(/^## (\d+\.\d+\.\d+) \((\d{4}-\d{2}-\d{2})\)/m);
if (!release) fail("CHANGELOG.md: no '## x.y.z (YYYY-MM-DD)' heading");
const [, sourceVersion, sourceDate] = release;
const cited = read("CITATION.cff").match(/^version:\s*"?([\d.]+)"?\s*$/m)?.[1];
if (cited !== sourceVersion) fail(`CHANGELOG.md is at ${sourceVersion}, CITATION.cff at ${cited}`);
if (!/^\d{4}-\d{2}$/.test(readIn)) fail(`--read-in must be YYYY-MM, got ${readIn}`);

const template = json("datasheet/radio_datasheet.template.json");
const grades = csv("audit/grades.csv");
const evidence = csv("audit/evidence.csv");
const sources = csv("audit/sources.csv");

const releases = grades.map((g) => {
  const id = g.release;
  const sheet = json(`datasheets/${id}.json`);
  const review = sheet.maintainer_review;
  if (!review?.scope?.trim()) fail(`${id}: the datasheet has no maintainer_review.scope`);
  const cells = {};
  for (const [item] of ITEMS) {
    const at = `${id}/${item}`;
    const rows = evidence.filter((e) => e.release === id && e.item === item);
    if (rows.length !== 1) fail(`${at}: expected one evidence row, found ${rows.length}`);
    const e = rows[0];
    const r = review.grades?.[item];
    if (!r) fail(`${at}: the datasheet has no maintainer_review entry`);
    const grade = int(e.grade, `${at} grade`);
    if (grade !== int(g[item], `${at} matrix grade`)) fail(`${at}: grades.csv has ${g[item]}, evidence.csv has ${e.grade}`);
    if (grade !== r.grade) fail(`${at}: evidence.csv has grade ${e.grade}, the datasheet has ${r.grade}`);
    if (e.rating !== RATING[grade] || r.rating !== RATING[grade]) fail(`${at}: rating does not match grade ${grade}`);
    // The tables and the datasheet carry the same findings; a difference means one of them is stale.
    if (e.documented.trim() !== r.observed.trim() || e.open.trim() !== r.open.trim()) fail(`${at}: evidence.csv and the datasheet word the finding differently`);
    const cited = sources.filter((s) => s.release === id && s.item === item).sort((a, b) => int(a.n, `${at} source n`) - int(b.n, `${at} source n`));
    if (!cited.length) fail(`${at}: no row in sources.csv`);
    cited.forEach((s, i) => { if (int(s.n, `${at} source n`) !== i + 1) fail(`${at}: sources.csv rows are not numbered 1..${cited.length}`); });
    const list = cited.map(source);
    if (JSON.stringify(list) !== JSON.stringify((r.evidence ?? []).map(source))) fail(`${at}: sources.csv and the datasheet list different sources`);
    cells[item] = {
      grade,
      rating: e.rating,
      documented: e.documented.trim(),
      open: e.open.trim(),
      sources: list,
      fields: prune(sheet[item]) ?? {},
    };
  }
  // release.contact is left out on purpose: the pages name releases, not people.
  return {
    id,
    short_name: g.short_name,
    group: g.group,
    name: g.name,
    sheet_name: sheet.release.name,
    url: g.release_page.trim(),
    version_or_date: sheet.release.version_or_date,
    graded_from: g.graded_from,
    evidence_level: sheet.evidence_level,
    scope: review.scope.trim(),
    maintainer_review: g.maintainer_review || "pending",
    datasheet_version: sheet.datasheet_version,
    json_url: `${REPO}/blob/main/datasheets/${id}.json`,
    pdf_url: `${REPO}/blob/main/datasheets/pdf/${id}.pdf`,
    grades: Object.fromEntries(ITEMS.map(([item]) => [item, cells[item].grade])),
    radio_units: prune(sheet.radio_units) ?? [],
    cells,
  };
});
const known = (x) => releases.some((r) => r.id === x.release) && ITEMS.some(([i]) => i === x.item);
for (const [file, rows] of [["evidence.csv", evidence], ["sources.csv", sources]]) {
  const stray = rows.filter((x) => !known(x));
  if (stray.length) fail(`${file} has rows outside the matrix: ${stray.map((x) => `${x.release}/${x.item}`).join(", ")}`);
}

const bundle = {
  source: REPO,
  source_version: sourceVersion,
  source_date: sourceDate,
  read_in: readIn,
  items: ITEMS.map(([id, tier]) => ({ id, tier, what: template[id]._what })),
  groups: [...new Set(releases.map((r) => r.group))],
  releases,
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(bundle, null, 2) + "\n");
console.log(`radio-datasheet ${sourceVersion}: ${releases.length} releases, ${releases.length * ITEMS.length} cells, ${sources.length} sources written to ${path.relative(process.cwd(), out)}`);
