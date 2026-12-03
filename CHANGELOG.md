# Changelog

## 2.3.1

- Radio datasheets follow version 1.1.0 of the `radio-datasheet` audit, a second pass over all 90 grades that changed ten marks. In full, of 15 releases: beam index map 5 (was 7), value units and reference 5, probe set, order and timing 2, report format 0, scene-to-unit map 0, measured per-beam responses 2 (was 3). No release states more than two items in full.
- Each matrix cell and each item of a release page now shows what is documented, what remains open, and the cited sources with their locators. Verbatim quotations and the count of required entries are gone, as they are from the audit.
- The matrix has a second count column for items stated at least in part. Grades 0 and 1 keep one mark and are labeled "Not found" and "Inferred by the auditors".
- Release pages state what was read for the sheet, and their Release button opens the release's own page. The index page gives the scope rule, the two passes with a link to the audit's changelog, and the four releases graded without their data files.
- `scripts/sync-radio.mjs` reads `audit/sources.csv` and the `maintainer_review` block of each datasheet and stops when the tables and the datasheets disagree. `scripts/validate-radio.mjs` checks the new shape, both count columns and the 160 sources.

## 2.3.0

- Added a Radio datasheets section (`/en/radio/`, `/zh/radio/`): an audit of what 15 public measured millimeter-wave beam-sweep releases state about the radio that recorded them. A matrix covers the six items of the radio record (beam index map, value units and reference, probe set, order and timing, report format, scene-to-unit map, measured per-beam responses), and every cell opens its finding, the quotation it rests on and the source.
- Each audited release has its own page with the six items, the values recorded in its datasheet, and links to the JSON and PDF sheets in the `radio-datasheet` repository. Catalog entries that the audit covers link to their radio datasheets.
- The audit data are vendored in `data/radio/` by `scripts/sync-radio.mjs` and checked by `scripts/validate-radio.mjs` as part of `npm test`.
- The header keeps seven sections on one line: the search box collapses to an icon below 1180 px, and the navigation scrolls sideways instead of widening the page.

## 2.2.0

- Added 14 radio-map datasets: SpectrumNet was added earlier in 2.1.2; this release adds RadioMap-PCE, FARM, FR3 UxNB CKM, 3DCKM, DeepREM, Map2APS, optimal radio maps and deployments, Rome 4G/NB-IoT/5G passive measurements, Oslo and Rome NB-IoT coverage, Manaus mobile coverage, Yunnan campus 5G drive test, two indoor radio-map sets and a measured multi-source spectrum map set.
- Each new record has the 28-item capability matrix, a pipeline and a version history.

## 2.1.2

- Added SpectrumNet (multiband 3D radio maps, IEEE TCCN 2025).

## 2.1.1

- The task and data-type matrix now counts what can be obtained: provided, derivable by a standard transform, or produced by the generator or by a ray tracer on the released 3D scene. A toggle switches to directly provided data only.
- A second matrix covers scenario and propagation conditions (multi-user, multi-BS, paired bands, near field, high mobility, blockage, reflection, diffraction, scattering, transmission, polarization, EM field).
- The datasets list has a separate "directly provided" filter next to the "obtainable" one; matrix cells link to the matching filter.
- Added capability data for WINNER II and inference rules for CIR, CSI, power and beam labels; fixed three records whose signal list contradicted the capability matrix.

## 2.1.0

- Every dataset now carries a 28-item capability matrix (CSI, CIR, paths, power, I/Q, beam labels, position, geometry, materials, RGB, depth, LiDAR, radar, IMU, time series, multi-user, multi-BS, cross-frequency, near field, high mobility, dynamic blockage, reflection, diffraction, scattering, transmission, polarization, EM field), each marked provided, derivable, simulated, absent or unknown with a source-backed note.
- Added a version history per dataset: dataset releases, archive snapshots and paper revisions, newest first.
- The datasets list can be filtered by capability, and the compare view shows capability and version rows.
- Dataset pages are split into tabs (Overview, Generation pipeline, Specification, Versions, Notes, Papers and resources) with a key-facts strip.
- All 135 records were re-checked against their official pages and papers; incorrect or unsupported statements were corrected or removed.

## 2.0.0

- Rebuilt the site with Astro: one URL per dataset, task and language (`/en/`, `/zh/`).
- Data moved to one YAML file per dataset with schema validation.
- Added tasks beyond beam management: channel estimation, CSI feedback, channel prediction, DoA estimation, localization, radio maps, MIMO detection, modulation classification, RF fingerprinting, spectrum sensing, Wi-Fi sensing, ISAC, multimodal sensing, RIS, near-field, foundation models, network traffic.
- Each dataset lists its dataset paper and citing studies, with metadata from OpenAlex.
- Added filters with shareable URLs, comparison view with CSV export, and search.
- Dataset pages gain an overview, per-signal capture details and a data generation pipeline. Pipelines, field notes, history and usage steps from the 1.x catalog are kept for the datasets they covered.
- Added a Tools page with the 13 pipeline tools and the 7 runnable examples from 1.x, and restored the redistributable official materials under `public/materials/`.
- Removed the research-route wizard, topic pages and recommendation texts; the previous version stays available at the `v1.4.0` tag.

## 1.4.0

- Chinese and English interface for the single-page version.
