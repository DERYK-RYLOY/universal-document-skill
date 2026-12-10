# Reconstruction QA checklist

> Copy this file into the reconstruction project and tick it as you work. Leave
> open items **unchecked** and list them in the honesty report. Never tick
> speculatively.

## 0 — Intake

- [ ] Source document path recorded; source file untouched (hash checked)
- [ ] Licence/redistribution status confirmed
- [ ] Deliverables, target width, page range and modes written in `intake.md`
- [ ] Working directories created (`assets/{source,tiles,masks,icons,out}`, `src/data`)

## 1 — Audit

- [ ] PDF opened with `pdfjs-dist`; worker path configured
- [ ] Every page classified (image-only / text-native / vector-native / hybrid / empty)
- [ ] Every embedded image's native width/height/kind recorded
- [ ] Channel mapping checked (kind 1 → 1 ch, 2 → 3 ch, 3 → 4 ch)
- [ ] Native text layer extracted as cross-check evidence where present
- [ ] `assets/source/audit.json` written
- [ ] Decision to tile each page made explicitly

## 2 — Extraction

- [ ] Native images written losslessly to `assets/source/page-N.png`
- [ ] Native dimensions match `audit.json`
- [ ] Fidelity masters built with Lanczos3 + gentle sharpen at target width
      (or skipped because source ≥ target, with reason recorded)
- [ ] Master aspect ratio matches native; corner crop visually verified
- [ ] No alpha introduced where source had none
- [ ] `source-manifest.json` lists produced files

## 3 — Tiling and transcription

- [ ] Tiles generated from **native** images with documented size and overlap
- [ ] `tiles.json` manifest exists and matches files on disk
- [ ] Every tile id appears in the read ledger and is marked read
- [ ] Tiles read in row-major order; no sampling
- [ ] Every visible string transcribed with exact case/punctuation/line breaks
- [ ] Every node has a native-space box (tile offset applied)
- [ ] Every node has `source`, `confidence` and `status`
- [ ] Repeated strings in overlaps deduplicated
- [ ] Text crossing seams stitched into one node
- [ ] Illegible text marked `[ILLEGIBLE]`, escalated twice, listed in report
- [ ] Structural rules/panels recorded as geometry, not text
- [ ] Text ledger count reconciles with nodes

## 4 — Icons and assets

- [ ] Coordinate grid overlay generated and used for crop calibration
- [ ] Every icon has a native crop box in `icons.json`
- [ ] Otsu masks generated (or threshold override justified)
- [ ] potrace traces optimised with svgo
- [ ] Contact sheet reviewed cell by cell
- [ ] Broken traces retuned or replaced with hand-authored SVG fallback
- [ ] Photographs/textures kept as raster crops
- [ ] Every `IconDefinition.source` records the **shipped** method
- [ ] Every `file` exists and is embedded by the renderer
- [ ] Icon review ledger count reconciles with manifest

## 5 — Data model

- [ ] `types.ts` copied into project; `npx tsc --noEmit` passes
- [ ] One `PageDefinition` per page
- [ ] `page.width`/`page.height` equal native dimensions (not export size)
- [ ] No scale factor stored anywhere in the data
- [ ] Every `TextNode` has id, text, box, size and evidence
- [ ] Geometry and image regions modelled as data, not hidden in raw SVG
- [ ] Known fonts recorded; unknown fonts flagged in `note`
- [ ] `method` recorded per node/page (`vision`, `native-text`, hybrid)

## 6 — Render

- [ ] `esc()` applied to all text (ampersands/quotes survive correctly)
- [ ] Both modes produce valid standalone SVG (browser + `resvg`)
- [ ] `viewBox` equals native page dimensions
- [ ] Fidelity SVG contains one full-page raster image and no live text
- [ ] Vector SVG contains live `<text>` for every node
- [ ] Layer order: geometry → images → icons → text → diagrams
- [ ] Rotated labels rotate about box centre
- [ ] Missing icon files logged and fixed
- [ ] Font availability verified in the resvg environment

## 7 — Export

- [ ] Requested formats exist for every requested page and mode
- [ ] Output width matches request; height derived from native aspect
- [ ] File names contain mode and resolution
- [ ] PDF page count equals source page count
- [ ] PDF pages embedded at PNG pixel dimensions
- [ ] SVG files self-contained (base64 images, no broken links)
- [ ] No fidelity artifact described as editable; no vector artifact as exact

## 8 — Verification

- [ ] Fidelity output compared with source at 100% zoom
- [ ] Vector output compared with source; all visible differences listed
- [ ] Spot checks done: densest text, a rotated label, an icon cluster, a seam
- [ ] Tiles read == tiles generated
- [ ] Icons reviewed == icons in manifest
- [ ] Text nodes + illegible nodes == ledger entries
- [ ] Native-layer strings (if any) reconciled with the model
- [ ] No invented strings; every text node has evidence
- [ ] `[ILLEGIBLE]` entries remain listed in the report
- [ ] Honesty report written: exact / reconstructed / approximate / unknown
- [ ] Final message to user gives paths, modes and limitations

## Hard-rule gate (all must be yes)

- [ ] HR-1: No invented text — every string seen or explicitly marked illegible
- [ ] HR-2: No native detail claimed that does not exist (raster ≠ text/vector)
- [ ] HR-3: Fidelity and vector distinguished in files and report
- [ ] HR-4: Native coordinates everywhere; one scale at export
- [ ] HR-5: Evidence for every node and icon
- [ ] HR-6: Source document preserved
- [ ] HR-7: Every region read
- [ ] HR-8: Uncertainty reported

## Sign-off

| Field | Value |
|---|---|
| Project | |
| Source document | |
| Pages | |
| Native dimensions | |
| Target width | |
| Modes delivered | |
| Text nodes (incl. illegible) | |
| Icons (traced / vector / raster) | |
| Tiles read | / |
| Reviewer | |
| Date | |
| Open items | |

## Copy-paste honesty report stub

```markdown
## Reconstruction report
- Exact: fidelity PNG/PDF at <width> px from native <W×H> images.
- Reconstructed: <N> text nodes, <M> icons, <K> geometry nodes in vector mode.
- Approximate: fonts, wrapping heuristic, hand-authored fallbacks.
- Illegible / unresolved: <list or "none">.
- Not attempted: <list or "none">.
```
