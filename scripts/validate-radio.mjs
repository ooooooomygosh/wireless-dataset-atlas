// Validate the vendored radio datasheet bundle and its links to the catalog. Usage: node scripts/validate-radio.mjs
import fs from "node:fs";
import path from "node:path";
import * as yaml from "js-yaml";

const root = path.resolve(import.meta.dirname, "..");
const raw = fs.readFileSync(path.join(root, "data/radio/radio-datasheets.json"), "utf8");
const bundle = JSON.parse(raw);
const links = yaml.load(fs.readFileSync(path.join(root, "data/radio/catalog-links.yaml"), "utf8")) ?? {};

// Releases that state each item in full (grade 3) and at least in part (grade 2 or 3), in matrix order.
// The matrix prints both columns; audit/RUBRIC.md of the radio-datasheet repository lists the same numbers.
const IN_FULL = { index_map: 5, units_reference: 5, probe_set_order_timing: 2, report_format: 0, scene_unit_map: 0, responses: 2 };
const IN_PART = { index_map: 15, units_reference: 15, probe_set_order_timing: 15, report_format: 4, scene_unit_map: 15, responses: 9 };
// The index page says that no release states more than this many items in full.
const MOST_IN_FULL = 2;
const ITEMS = Object.keys(IN_FULL);
const RELEASES = 15;
const SOURCES = 160;
const RATING = { 3: "Full", 2: "Partial", 1: "Inferred", 0: "Not found" };
// The pages word "graded from" by evidence level; the two columns of the audit must agree.
const GRADED = { documentation_only: "documentation, papers, and public code", public_documentation_and_release_metadata: "documentation, papers, code, and release files" };
// radio.scope.access in src/i18n names the releases graded without their data files.
const DOCS_ONLY = ["flash", "indoor_60ghz_beam_map", "mmwave_radio_slam", "usc_beam_pair_iq_60"];
const RELEASE_KEYS = ["id", "short_name", "group", "name", "sheet_name", "url", "version_or_date", "graded_from", "evidence_level", "scope", "maintainer_review", "datasheet_version", "json_url", "pdf_url", "grades", "radio_units", "cells"];
const CELL_KEYS = ["grade", "rating", "documented", "open", "sources", "fields"];

let bad = 0;
const fail = (m) => { bad++; console.error(`radio: ${m}`); };
const text = (v) => typeof v === "string" && v.trim().length > 0;
const https = (v) => typeof v === "string" && /^https:\/\/\S+$/.test(v);

if (bundle.source !== "https://github.com/ooooooomygosh/radio-datasheet") fail("unexpected source repository");
if (!/^\d+\.\d+\.\d+$/.test(bundle.source_version ?? "")) fail("source_version must be x.y.z");
if (!/^\d{4}-\d{2}-\d{2}$/.test(bundle.source_date ?? "")) fail("source_date must be a date");
if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bundle.read_in ?? "")) fail("read_in must be a month, YYYY-MM");
if (bundle.items.map((i) => i.id).join() !== ITEMS.join()) fail(`items must be ${ITEMS.join(", ")} in this order`);
for (const i of bundle.items) {
  if (i.tier !== (i.id === "responses" ? 1 : 0)) fail(`${i.id}: wrong tier`);
  if (!text(i.what)) fail(`${i.id}: no description`);
}
// The pages show no maintainer's address, and version 1.1.0 of the audit dropped verbatim quotations.
if (/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(raw)) fail("the bundle holds an e-mail address");
if (/"(quotation|contact)"\s*:/.test(raw)) fail("the bundle holds a quotation or contact field");

const rs = bundle.releases;
if (rs.length !== RELEASES) fail(`expected ${RELEASES} releases, found ${rs.length}`);
const ids = new Set(), slugs = new Set();
let cells = 0, sources = 0;
for (const r of rs) {
  const at = (m) => fail(`${r.id}: ${m}`);
  if (!/^[a-z0-9_]+$/.test(r.id ?? "")) at("id must be lowercase letters, digits and underscores");
  if (Object.keys(r).join() !== RELEASE_KEYS.join()) at(`fields must be ${RELEASE_KEYS.join(", ")}`);
  const slug = r.id.replaceAll("_", "-");
  if (ids.has(r.id) || slugs.has(slug)) at("duplicate id or slug");
  ids.add(r.id); slugs.add(slug);
  for (const k of ["name", "short_name", "group", "graded_from", "version_or_date", "scope", "maintainer_review"]) if (!text(r[k])) at(`${k} is empty`);
  if (!bundle.groups.includes(r.group)) at(`group ${r.group} is not listed`);
  if (GRADED[r.evidence_level] !== r.graded_from) at(`evidence_level ${r.evidence_level} does not match graded_from "${r.graded_from}"`);
  for (const k of ["url", "json_url", "pdf_url"]) if (!https(r[k])) at(`${k} must be an https URL`);
  // The Release button opens a page for people, not an API endpoint.
  if (/\/api\//.test(r.url ?? "")) at("url must be the release page, not an API address");
  if (r.json_url !== `${bundle.source}/blob/main/datasheets/${r.id}.json`) at("json_url must point at the datasheet on main");
  if (r.pdf_url !== `${bundle.source}/blob/main/datasheets/pdf/${r.id}.pdf`) at("pdf_url must point at the PDF on main");
  if (Object.keys(r.cells).join() !== ITEMS.join()) at("cells must cover the six items in order");
  for (const item of ITEMS) {
    const c = r.cells[item];
    if (!c) continue;
    cells++;
    const cat = (m) => at(`${item}: ${m}`);
    if (Object.keys(c).join() !== CELL_KEYS.join()) cat(`fields must be ${CELL_KEYS.join(", ")}`);
    if (![0, 1, 2, 3].includes(c.grade)) cat(`grade ${c.grade} is outside 0-3`);
    if (r.grades[item] !== c.grade) cat("matrix grade and cell grade differ");
    if (c.rating !== RATING[c.grade]) cat(`rating "${c.rating}" does not go with grade ${c.grade}`);
    if (!text(c.documented)) cat("nothing under what is documented");
    if (!text(c.open)) cat("nothing under what remains open");
    if (!Array.isArray(c.sources) || c.sources.length === 0) { cat("no source"); continue; }
    for (const s of c.sources) {
      sources++;
      if (!text(s.label) || !text(s.locator) || !https(s.url)) cat("a source needs a label, an https URL and a locator");
    }
  }
  if (ITEMS.filter((i) => r.grades[i] === 3).length > MOST_IN_FULL) at(`states more than ${MOST_IN_FULL} items in full; update radio.matrix.none in src/i18n`);
}
if (cells !== RELEASES * ITEMS.length) fail(`expected ${RELEASES * ITEMS.length} cells, found ${cells}`);
if (sources !== SOURCES) fail(`expected ${SOURCES} sources, found ${sources}`);
for (const item of ITEMS) {
  const full = rs.filter((r) => r.grades[item] === 3).length;
  const part = rs.filter((r) => r.grades[item] >= 2).length;
  if (full !== IN_FULL[item]) fail(`${item}: ${full} releases state it in full, expected ${IN_FULL[item]}`);
  if (part !== IN_PART[item]) fail(`${item}: ${part} releases state it at least in part, expected ${IN_PART[item]}`);
}
if (!rs.some((r) => ITEMS.filter((i) => r.grades[i] === 3).length === MOST_IN_FULL)) fail(`no release states ${MOST_IN_FULL} items in full; update radio.matrix.none in src/i18n`);
const docsOnly = rs.filter((r) => r.evidence_level === "documentation_only").map((r) => r.id).sort();
if (docsOnly.join() !== DOCS_ONLY.join()) fail(`releases graded without their data files are ${docsOnly.join(", ")}; update radio.scope.access in src/i18n`);

for (const [release, dataset] of Object.entries(links)) {
  if (!ids.has(release)) fail(`catalog-links: unknown release ${release}`);
  if (!fs.existsSync(path.join(root, "data/datasets", `${dataset}.yaml`))) fail(`catalog-links: no dataset ${dataset}`);
}

console.log(`radio-datasheet ${bundle.source_version}: ${rs.length} radio datasheets, ${cells} cells, ${sources} sources, ${Object.keys(links).length} catalog links checked, ${bad} problems`);
process.exit(bad ? 1 : 0);
