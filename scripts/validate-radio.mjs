// Validate the vendored radio datasheet bundle and its links to the catalog. Usage: node scripts/validate-radio.mjs
import fs from "node:fs";
import path from "node:path";
import * as yaml from "js-yaml";

const root = path.resolve(import.meta.dirname, "..");
const bundle = JSON.parse(fs.readFileSync(path.join(root, "data/radio/radio-datasheets.json"), "utf8"));
const links = yaml.load(fs.readFileSync(path.join(root, "data/radio/catalog-links.yaml"), "utf8")) ?? {};

// Releases that state each item in full, in matrix order. The pages print these numbers.
const IN_FULL = { index_map: 7, units_reference: 5, probe_set_order_timing: 2, report_format: 0, scene_unit_map: 0, responses: 3 };
const ITEMS = Object.keys(IN_FULL);
const RELEASES = 15;

let bad = 0;
const fail = (m) => { bad++; console.error(`radio: ${m}`); };
const text = (v) => typeof v === "string" && v.trim().length > 0;

if (bundle.source !== "https://github.com/ooooooomygosh/radio-datasheet") fail("unexpected source repository");
if (!/^\d{4}-\d{2}-\d{2}$/.test(bundle.read_on ?? "")) fail("read_on must be a date");
if (bundle.items.map((i) => i.id).join() !== ITEMS.join()) fail(`items must be ${ITEMS.join(", ")} in this order`);
for (const i of bundle.items) {
  if (i.tier !== (i.id === "responses" ? 1 : 0)) fail(`${i.id}: wrong tier`);
  if (!text(i.what)) fail(`${i.id}: no description`);
}

const rs = bundle.releases;
if (rs.length !== RELEASES) fail(`expected ${RELEASES} releases, found ${rs.length}`);
const ids = new Set(), slugs = new Set();
let cells = 0;
for (const r of rs) {
  const at = (m) => fail(`${r.id}: ${m}`);
  if (!/^[a-z0-9_]+$/.test(r.id ?? "")) at("id must be lowercase letters, digits and underscores");
  const slug = r.id.replaceAll("_", "-");
  if (ids.has(r.id) || slugs.has(slug)) at("duplicate id or slug");
  ids.add(r.id); slugs.add(slug);
  for (const k of ["name", "short_name", "group", "graded_from", "version_or_date", "maintainer_review"]) if (!text(r[k])) at(`${k} is empty`);
  if (!bundle.groups.includes(r.group)) at(`group ${r.group} is not listed`);
  // The pages word "graded from" by evidence level; the two columns of the audit must agree.
  const GRADED = { documentation_only: "public documentation", public_documentation_and_release_metadata: "documentation and release files" };
  if (GRADED[r.evidence_level] !== r.graded_from) at(`evidence_level ${r.evidence_level} does not match graded_from "${r.graded_from}"`);
  for (const k of ["url", "json_url", "pdf_url"]) if (!/^https:\/\/\S+$/.test(r[k] ?? "")) at(`${k} must be an https URL`);
  if (Object.keys(r.cells).join() !== ITEMS.join()) at("cells must cover the six items in order");
  for (const item of ITEMS) {
    const c = r.cells[item];
    if (!c) continue;
    cells++;
    const cat = (m) => at(`${item}: ${m}`);
    if (![0, 1, 2, 3].includes(c.grade)) cat(`grade ${c.grade} is outside 0-3`);
    if (r.grades[item] !== c.grade) cat("matrix grade and cell grade differ");
    if (!text(c.finding)) cat("no finding");
    if (!text(c.quotation)) cat("no quotation");
    if (!text(c.locator)) cat("no locator");
    if (!/^https:\/\/\S+$/.test(c.source_url ?? "")) cat("source_url must be an https URL");
    if (c.source_display.includes(":~:") || !c.source_url.startsWith(c.source_display)) cat("source_display must be the source URL without its text fragment");
    if (!(Number.isInteger(c.entries_total) && Number.isInteger(c.entries_stated) && c.entries_total > 0 && c.entries_stated >= 0 && c.entries_stated <= c.entries_total)) cat("entry counts are inconsistent");
    if (c.grade === 3 && c.entries_stated !== c.entries_total) cat("stated in full, but not every required entry is counted");
    if (c.inferred && c.grade > 1) cat("marked as inferred, but graded as stated");
    for (const s of c.sheet_sources) if (!/^https:\/\/\S+$/.test(s.url) || !text(s.locator)) cat("a datasheet source has no https URL or no locator");
  }
}
if (cells !== RELEASES * ITEMS.length) fail(`expected ${RELEASES * ITEMS.length} cells, found ${cells}`);
for (const item of ITEMS) {
  const n = rs.filter((r) => r.grades[item] === 3).length;
  if (n !== IN_FULL[item]) fail(`${item}: ${n} releases state it in full, expected ${IN_FULL[item]}`);
}
// The index page says that no release states all six items in full.
for (const r of rs) if (ITEMS.every((i) => r.grades[i] === 3)) fail(`${r.id}: states all six items in full; update the index page text`);

for (const [release, dataset] of Object.entries(links)) {
  if (!ids.has(release)) fail(`catalog-links: unknown release ${release}`);
  if (!fs.existsSync(path.join(root, "data/datasets", `${dataset}.yaml`))) fail(`catalog-links: no dataset ${dataset}`);
}

console.log(`${rs.length} radio datasheets, ${cells} cells, ${Object.keys(links).length} catalog links checked, ${bad} problems`);
process.exit(bad ? 1 : 0);
