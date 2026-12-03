// Rebuild data/radio/radio-datasheets.json from a checkout of the radio-datasheet repository.
// Usage: node scripts/sync-radio.mjs <path-to-radio-datasheet-repo> [--read-on=YYYY-MM-DD]
// Reads audit/grades.csv, audit/evidence.csv, datasheets/<id>.json and the blank template. Writes nothing else.
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const src = args.find((a) => !a.startsWith("--"));
if (!src) { console.error("usage: node scripts/sync-radio.mjs <path-to-radio-datasheet-repo> [--read-on=YYYY-MM-DD]"); process.exit(2); }
const from = path.resolve(src);
const out = path.resolve(import.meta.dirname, "../data/radio/radio-datasheets.json");
// Day the public material was read. Change it together with the audit files.
const readOn = args.find((a) => a.startsWith("--read-on="))?.slice(10) ?? "2026-12-01";

const REPO = "https://github.com/ooooooomygosh/radio-datasheet";
// Display order: the five Tier 0 conventions, then the Tier 1 response layer.
const ITEMS = [
  ["index_map", 0], ["units_reference", 0], ["probe_set_order_timing", 0], ["report_format", 0], ["scene_unit_map", 0], ["responses", 1],
];

/** RFC 4180 reader: quoted fields may hold commas, line breaks and doubled quotes. */
function csv(file) {
  const s = fs.readFileSync(path.join(from, file), "utf8").replace(/^﻿/, "");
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
const json = (file) => JSON.parse(fs.readFileSync(path.join(from, file), "utf8"));
const fail = (m) => { console.error(m); process.exit(1); };

/** The `:~:text=` directive selects the quoted passage in a browser; the visible text of a link leaves it out. */
const display = (url) => url.replace(/:~:text=.*$/s, "").replace(/#$/, "");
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
/** A sheet lists its sources per item as "url — locator | url — locator". */
const sheetSources = (s) => (s ?? "").split(" | ").map((x) => x.trim()).filter(Boolean).map((x) => {
  const m = x.match(/^(https:\/\/\S+) — (.+)$/s);
  return m ? { url: m[1], display: display(m[1]), locator: m[2].trim() } : { url: "", display: "", locator: x };
});

const template = json("datasheet/radio_datasheet.template.json");
const grades = csv("audit/grades.csv");
const evidence = csv("audit/evidence.csv");
const int = (s, what) => { const n = Number(s); if (!Number.isInteger(n)) fail(`${what}: not an integer: ${JSON.stringify(s)}`); return n; };

const releases = grades.map((g) => {
  const id = g.release;
  const sheet = json(`datasheets/${id}.json`);
  const cells = {};
  for (const [item] of ITEMS) {
    const rows = evidence.filter((e) => e.release === id && e.item === item);
    if (rows.length !== 1) fail(`${id}/${item}: expected one evidence row, found ${rows.length}`);
    const e = rows[0];
    const grade = int(e.grade, `${id}/${item} grade`);
    if (grade !== int(g[item], `${id}/${item} matrix grade`)) fail(`${id}/${item}: grades.csv has ${g[item]}, evidence.csv has ${e.grade}`);
    cells[item] = {
      grade,
      entries_total: int(e.required_entries_total, `${id}/${item} required_entries_total`),
      entries_stated: int(e.required_entries_stated, `${id}/${item} required_entries_stated`),
      inferred: sheet.inferred?.[item] === true,
      finding: e.finding.trim(),
      quotation: e.quotation.trim(),
      source_url: e.source_url.trim(),
      source_display: display(e.source_url.trim()),
      locator: e.locator.trim(),
      fields: prune(sheet[item]) ?? {},
      sheet_sources: sheetSources(sheet.sources?.[item]),
    };
  }
  return {
    id,
    short_name: g.short_name,
    group: g.group,
    name: g.name,
    sheet_name: sheet.release.name,
    url: sheet.release.url_or_doi,
    version_or_date: sheet.release.version_or_date,
    contact: sheet.release.contact || null,
    graded_from: g.graded_from,
    evidence_level: sheet.evidence_level,
    maintainer_review: g.maintainer_review || "pending",
    datasheet_version: sheet.datasheet_version,
    json_url: `${REPO}/blob/main/datasheets/${id}.json`,
    pdf_url: `${REPO}/blob/main/datasheets/pdf/${id}.pdf`,
    grades: Object.fromEntries(ITEMS.map(([item]) => [item, cells[item].grade])),
    radio_units: prune(sheet.radio_units) ?? [],
    cells,
  };
});
const stray = evidence.filter((e) => !releases.some((r) => r.id === e.release) || !ITEMS.some(([i]) => i === e.item));
if (stray.length) fail(`evidence.csv has rows outside the matrix: ${stray.map((e) => `${e.release}/${e.item}`).join(", ")}`);

const bundle = {
  source: REPO,
  read_on: readOn,
  items: ITEMS.map(([id, tier]) => ({ id, tier, what: template[id]._what })),
  groups: [...new Set(releases.map((r) => r.group))],
  releases,
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(bundle, null, 2) + "\n");
console.log(`${releases.length} releases, ${releases.length * ITEMS.length} cells written to ${path.relative(process.cwd(), out)}`);
