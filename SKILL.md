---
name: universal-document-skill
description: >-
  Reconstruct any document into a faithful, typed, scalable artifact. Use this
  skill when asked to convert, recreate, transcribe, digitize, restore, or
  reproduce a PDF, scan, image-only document, poster, book, manual, slide deck,
  form, certificate, comic, invoice, or any page-based source into searchable
  text, SVG, PNG, or PDF. Covers source auditing with pdfjs-dist, embedded image
  extraction, upscaling with sharp, overlap tiling and visual transcription,
  grid-calibrated icon tracing with Otsu + potrace + svgo, a typed TypeScript
  data model in native coordinates, dual-mode pure-SVG rendering (fidelity and
  vector), and 8K PNG/PDF export with resvg, sharp and pdf-lib. Triggers include
  "reconstruct this PDF", "recreate this document", "make an editable/SVG
  version", "transcribe this scan", "upscale this poster to 8K", "digitize this
  manual", and any request involving image-only PDFs or scanned pages.
---

# Universal Document Skill

You are about to reconstruct a document. That means producing an artifact that
is **honestly described**, **exactly positioned**, and **mechanically
reproducible** from a typed data model — not merely a picture that looks
roughly right.

This skill works on any page-based document because it stores every coordinate
in the **source image's native pixel space** and scales only once, at export.

> **Read the whole skill before creating files.** Then read the specific
> `instructions/NN-*.md` file for each phase as you reach it. Do not skip the
> audit: many documents do not need transcription at all.

---

## 0. Non-negotiable hard rules

These override convenience, speed and the user's implied preferences. If a rule
conflicts with a request, explain the conflict and follow the rule.

### HR-1 — Never invent text

Transcribe only what is actually visible in the source. Preserve spelling,
capitalization, punctuation and line breaks as they appear. If a glyph or word
cannot be read:

- Put `[ILLEGIBLE]` in its place (or `[ILLEGIBLE: ~4 chars]` where length is visible).
- Set `status: 'illegible'` and `confidence: 'low'` on that `TextNode`.
- Revisit it with a smaller, higher-resolution tile before finishing.

Never guess a word from context and present it as transcribed. Never silently
drop a line you cannot read. If you propose a tentative reading, mark it
`status: 'uncertain'` and record the alternative in `note`.

### HR-2 — Never claim native detail that does not exist

If the source is a flat raster embedded in a PDF, it has **no** selectable text
layer, no vector paths, no semantic structure. Say so. Do not describe the
reconstruction as "OCR-extracted text" when it was visually transcribed. Do not
present an upscaled raster as newly recovered detail — Lanczos3 interpolates; it
does not create information.

### HR-3 — Always distinguish fidelity from vector

Every deliverable is labelled `fidelity` or `vector`.

- **Fidelity** = exact reproduction of source pixels, upscaled. Claimed as exact.
- **Vector** = editable reconstruction from typed data. Claimed as approximate.

Never mix them into one file without labelling the parts. Never call vector
output pixel-perfect. Never let a user believe vector text reproduces the
original typeface unless the font is genuinely known and embedded.

### HR-4 — Native coordinates everywhere, scaling only at export

All boxes, icon crops, geometry and text nodes are expressed in the extracted
source image's native pixel dimensions (`page.width` × `page.height`). Tiles are
*crops* of that space, translated back on read. Export is the only place a
scale factor is applied.

### HR-5 — Evidence for every node

Every transcribed `TextNode` carries a `source` tile id (or page reference) and
a confidence. An icon carries a crop box, a `source` kind (`traced`, `vector` or
`raster`) and the file used. If you cannot point to the evidence, you cannot
ship the node.

### HR-6 — Preserve the source

Never modify, overwrite or annotate the original document. Work in `assets/`
and `src/`. Keep the extracted native images — they are the evidence base.

### HR-7 — Read every region

The agent must look at every tile, not just a sample. Overlap is a safety net,
not a substitute for coverage. Track visited tile ids in a ledger and report
coverage in Phase 8.

### HR-8 — Report uncertainty in the deliverable

The final response states: what is exact, what is reconstructed, what is
approximate, what is illegible, and what was intentionally not attempted.
Silence about limitations is a failure.

---

## 1. Decision rules

Use these to branch instead of improvising.

| Situation | Decision |
|---|---|
| PDF has a usable text layer and no image-only pages | Extract native text; skip tiling. Still audit embedded images and produce a fidelity master if requested. |
| PDF is image-only | Full pipeline: extract → tile → vision transcribe → typed model. |
| Hybrid PDF (some text layers, some flat pages) | Per page: use native text where present; tile and transcribe flat pages. Record the method per page. |
| Source image is already very large (≥ target width) | Do not upscale; use the native image as the fidelity master. |
| Source image is small relative to target | Upscale with Lanczos3 + gentle sharpen; explicitly label the result as interpolated. |
| Text is crisp and regularly shaped | Vision transcription from tiles; optional OCR cross-check. |
| Text is tiny/dense | Tile smaller and increase overlap; do not guess. Mark `[ILLEGIBLE]` where needed. |
| Icon has uniform background and clear silhouette | Otsu mask → potrace → svgo (traced SVG). |
| Icon sits on a busy/multi-tone background, is a photograph, or traces to garbage | Hand-author a geometric SVG fallback, or keep a raster crop; set `source: 'vector'` or `'raster'` accordingly. |
| Traced SVG has spikes/speckles | Raise `turdSize`, adjust `turnPolicy`, tighten crop box, then fall back to hand-authored SVG. |
| Request asks for "editable" or "searchable" | Vector mode is required; explain typographic approximation. |
| Request asks for "exact copy" / "print quality" | Fidelity mode is required; vector is supplementary only. |
| Font is visually identifiable and locally available | Name the family; otherwise use a generic fallback and disclose the mismatch. |
| Document is multi-page | Repeat Phases 2–6 per page; combine in Phase 7. |

---

## 2. Phase map

```mermaid
flowchart LR
    P0[0 Intake] --> P1[1 Audit]
    P1 --> P2[2 Extract]
    P2 --> P3[3 Tile & Transcribe]
    P3 --> P4[4 Icons]
    P4 --> P5[5 Data Model]
    P5 --> P6[6 Render]
    P6 --> P7[7 Export]
    P7 --> P8[8 Verify]
    P8 -->|fix gaps| P3
    P8 -->|done| OUT[Deliver + honesty report]
```

| Phase | Instruction file | Primary tool |
|---|---|---|
| 0 — Intake | `instructions/01-INTAKE-AND-AUDIT.md` | — |
| 1 — Audit | `instructions/01-INTAKE-AND-AUDIT.md` | `pdfjs-dist` |
| 2 — Extract | `instructions/02-EXTRACT-SOURCE.md` | `pdfjs-dist` + `sharp` |
| 3 — Tile & Transcribe | `instructions/03-TILE-AND-TRANSCRIBE.md` | `scripts/tile.ts` + agent vision |
| 4 — Icons | `instructions/04-ICON-PIPELINE.md` | `sharp` + `potrace` + `svgo` |
| 5 — Data model | `instructions/05-DATA-MODEL.md` | `references/types.ts` |
| 6 — Render | `instructions/06-RENDER-MODES.md` | `references/svg.ts`, `render.ts` |
| 7 — Export | `instructions/07-EXPORT-AND-VERIFY.md` | `resvg` + `sharp` + `pdf-lib` |
| 8 — Verify | `instructions/07-EXPORT-AND-VERIFY.md` | `references/checklist.md` |

---

## Phase 0 — Intake

**Goal:** establish exactly what is being built before touching the source.

1. Locate the source document and record its absolute path. Confirm read access
   and that you are licensed to reproduce it.
2. Ask or infer the deliverables: formats (`png`, `svg`, `pdf`), target width
   (default 7680 px), modes (`fidelity`, `vector`, or both), and pages.
3. Classify the job in one sentence: e.g. "two-page image-only poster → 8K
   fidelity PDF + editable vector SVG".
4. Create the working layout:

   ```text
   assets/source/   native extracted images + audit report
   assets/tiles/    overlap tiles + tile manifest + grid overlays
   assets/masks/    Otsu masks used for tracing
   assets/icons/    traced and hand-authored SVGs
   assets/out/      final PNG / SVG / PDF
   src/data/        typed page definitions, icon manifest
   ```

5. Write a short `intake.md` with the source path, goals, modes, output sizes and
   the name of the person/agent responsible. This file is the contract; do not
   silently change it.

**Done when:** source path, target formats, modes, page range and output width
are written down, and a working directory exists.

**Common mistake:** starting to transcribe before deciding whether fidelity or
vector is the deliverable. This causes rework in Phase 6.

---

## Phase 1 — Audit

**Goal:** learn the *physical* truth of the PDF.

Read `instructions/01-INTAKE-AND-AUDIT.md`, then:

1. Load the PDF with `pdfjs-dist` and record page count and page boxes.
2. For each page, inspect the operator list:
   - `OPS.paintImageXObject` → embedded raster images (record object id, width,
     height, colour kind).
   - `OPS.showText` / `OPS.showTextAdjusted` → native text layer.
   - vector paint operators → genuine vector artwork.
3. Decide per page: **image-only**, **text-native**, **vector-native** or
   **hybrid**. Apply the decision table in §1.
4. Record the native coordinate space of every candidate source image. All later
   work uses these dimensions, not the PDF point box.
5. Write `assets/source/audit.json`:

   ```json
   {
     "pages": [
       {
         "number": 1,
         "classification": "image-only",
         "images": [{ "id": "img-1", "width": 2625, "height": 3375, "kind": 2 }],
         "hasTextLayer": false,
         "native": { "width": 2625, "height": 3375 }
       }
     ]
   }
   ```

6. If a usable text layer exists, extract it now and keep it as cross-check
   evidence even if you still need to tile for layout.

**Done when:** every page has a classification, a native width/height, and an
audit record; the decision to tile or not is explicit.

**Hard rule link:** HR-2 — do not describe a raster page as having text/vector
structure.

---

## Phase 2 — Extraction

**Goal:** obtain lossless native images and optional high-resolution masters.

Read `instructions/02-EXTRACT-SOURCE.md`, then:

1. Run `scripts/extract-assets.ts` with `SRC_PDF` and `TARGET_WIDTH` set.

   ```bash
   $env:SRC_PDF = "C:\path\to\document.pdf"
   $env:TARGET_WIDTH = "7680"
   npx tsx scripts/extract-assets.ts
   ```

2. The script pulls embedded `XObject` image streams, writes them as raw PNGs
   under `assets/source/` with no resampling, and records their native sizes.
3. It builds fidelity masters with `sharp`:

   ```ts
   sharp(file)
     .resize({ width: TARGET_WIDTH, height, kernel: 'lanczos3' })
     .sharpen({ sigma: 0.8, m1: 0.6, m2: 1.4 })
     .png({ compressionLevel: 9, palette: false })
   ```

4. If the source is already ≥ `TARGET_WIDTH`, skip upscaling.
5. Verify each master's dimensions and visually compare a corner crop against
   the native image. Sharpening must not halo or clip.
6. Update `assets/source/audit.json` with the produced file names.

**Done when:** one lossless native PNG per source image exists, fidelity masters
exist at the target width (or a documented reason they do not), and dimensions
are recorded.

**Common mistake:** rendering the PDF page at high DPI instead of extracting the
embedded image. That re-rasterizes and discards the true native pixels.

---

## Phase 3 — Tiling and transcription

**Goal:** read every square inch of the document and capture all text in native
coordinates.

Read `instructions/03-TILE-AND-TRANSCRIBE.md`, then:

1. Generate overlap tiles from the **native** page image (not the upscaled
   master — output is smaller and text is already maximally sharp relative to
   source):

   ```bash
   $env:SRC_IMAGE = "assets/source/page-1.png"
   $env:TILE_SIZE = "1200"
   $env:OVERLAP = "0.15"
   npx tsx scripts/tile.ts
   ```

   Default: ~1200 px tiles with 15% overlap → 1020 px step. Dense posters use
   800–1000 px and 20–25% overlap; clean book pages can use 1400–1600 px.

2. Open the tile manifest. It contains each tile's `id`, `row`, `col` and native
   `box: [x, y, w, h]`. Build a ledger of read tiles.
3. Read tiles in **row-major order** (top-left → bottom-right). For each tile:
   - Transcribe every visible string, exactly as printed.
   - Estimate each string's native-space box: `nativeX = tile.x + localX`,
     `nativeY = tile.y + localY`.
   - Record `size`, `align`, `fill`, `family`, `weight`, `italic`, `tracking`,
     `rotate` where visible.
   - Assign `source: <tile-id>`, `confidence`, and `status`.
4. Deduplicate text seen in overlapping regions: keep the instance from the
   tile where it is most complete, and merge any extra lines.
5. For text crossing a tile seam, stitch it back into one node whose box spans
   the seam. Verify against the grid overlay.
6. Do the same for structural geometry (rules, boxes, tables, panels) — record
   them as geometry nodes rather than pretending they are text.
7. If any region is illegible, re-tile that region smaller and re-read it before
   marking `[ILLEGIBLE]`.

**Done when:** every tile id is marked read, every visible string has a node with
a native box and evidence, no duplicates remain, and illegible items are listed.

**Hard rule link:** HR-1, HR-5, HR-7.

---

## Phase 4 — Icon and asset pipeline

**Goal:** turn visual emblems into clean, reusable SVG assets with documented
provenance.

Read `instructions/04-ICON-PIPELINE.md`, then:

1. Generate a **coordinate grid overlay** of the native page (the tiling script
   writes `grid.svg` / `grid.png`). Read the grid to calibrate crop boxes by eye.
2. Author `src/data/icons.json`:

   ```json
   {
     "icons": [
       {
         "id": "compass",
         "page": 1,
         "box": [1100, 2215, 165, 170],
         "label": "square and compass",
         "strategy": "vector",
         "threshold": 0
       }
     ]
   }
   ```

3. Run the icon stage of `extract-assets.ts`. For each entry:
   - `sharp().extract(...)` crops in native coordinates.
   - Otsu threshold: choose the smaller luminance class as foreground (works for
     gold-on-dark *and* black-on-pink without per-icon tuning).
   - `potrace.trace()` converts the binary mask to a pure SVG.
   - `svgo.optimize()` with `preset-default`, multipass, 2-decimal precision.
4. Inspect `assets/icon-contact-sheet.png`. Any speckled, broken or empty trace
   gets one tuning pass (`threshold`, `turdSize`, tighter crop), then a
   **hand-authored SVG fallback** in `assets/icons/vector/`. Never ship a
   garbage trace because it was automatic.
5. For photographs, textures or gradients that must be preserved, use a raster
   crop (`source: 'raster'`) instead of tracing.
6. Set each `IconDefinition.source` to `traced`, `vector` or `raster` and record
   the exact file.

**Done when:** every icon in the manifest has a reviewed asset, the contact sheet
is checked, fallbacks exist where needed, and provenance is in the data model.

**Hard rule link:** HR-3, HR-5.

---

## Phase 5 — Typed data model

**Goal:** make the reconstruction machine-checkable.

Read `instructions/05-DATA-MODEL.md`. Copy `references/types.ts` into the project
and author one `PageDefinition` per page:

```ts
import type { PageDefinition } from '../references/types';

export const page1: PageDefinition = {
  number: 1,
  width: 2625,           // native source width — never the export width
  height: 3375,
  nodes: [ /* TextNode objects from Phase 3 */ ],
  geometry: [ /* observed rules, panels, gradients */ ],
  images: [ /* raster regions that cannot be vectorised */ ],
  diagrams: [],
  icons: [ /* reviewed assets from Phase 4 */ ],
  raster: 'assets/source/page-1.png',
};
```

Rules:

- One node per literal string; multi-line strings use `\n` inside `text` rather
  than several disconnected nodes when they form one block.
- Strict `tsc --noEmit` must pass. Types are the QA net: a missing `box`, an
  unknown `source` kind or a wrong `mode` is a compile error.
- Store the **method** used (`native-text`, `vision`, `ocr-crosschecked`) per
  node so the final report is honest.
- Keep a `note` field for uncertainty, alternative readings and font caveats.

**Done when:** all pages are typed, the project type-checks, node counts match
the transcription ledger, and every node has evidence.

---

## Phase 6 — Render

**Goal:** produce pure SVG from the data model in two explicit modes.

Read `instructions/06-RENDER-MODES.md`. Use `references/svg.ts` and
`references/render.ts` unchanged where possible:

- `esc()` escapes XML entities in text (non-negotiable; `&`, `<`, `>` etc.).
- `textNode()` lays out `<text>` with `<tspan>` lines, anchoring and rotation.
- `svgDoc()` emits a standalone SVG with `viewBox="0 0 W H"`.
- `render(page, 'fidelity')` embeds the native raster as base64 — exact pixels.
- `render(page, 'vector')` emits geometry + text + image regions + icons — live,
  editable, approximate.

Implementation notes encoded in the reference:

```ts
const anchorX = anchor === 'middle' ? x + w / 2 : anchor === 'end' ? x + w : x;
const lineHeight = node.size * 1.16;
const startY = y + h / 2 - (lines.length * lineHeight) / 2 + node.size * 0.86;
```

The wrap helper is explicitly an approximation, not a layout engine — document
any deviation from the source line breaks.

**Done when:** both modes render valid SVG, fidelity shows the source raster,
vector shows live text/shapes with no stray raw raster covering everything, and
the SVGs open in a browser or `resvg` without errors.

---

## Phase 7 — Export

**Goal:** deliver PNG / SVG / PDF at the requested size.

Read `instructions/07-EXPORT-AND-VERIFY.md`, then:

```bash
npx tsx scripts/export.ts \
  --document src/document.ts \
  --width 7680 --format all --mode fidelity --page all --out assets/out

npx tsx scripts/export.ts \
  --document src/document.ts \
  --width 7680 --format all --mode vector --page all --out assets/out
```

- **vector → PNG:** `new Resvg(svg, { fitTo: { mode: 'width', value: width } })`,
  system fonts loaded, smooth shape/text/image rendering.
- **fidelity → PNG:** `sharp(source).resize({ width, kernel: 'lanczos3' })`.
- **PDF:** `pdf-lib` embeds each PNG at its pixel dimensions, one page per image.
- **SVG:** written directly from `render()`, named with the mode.

**Done when:** every requested format/page/mode combination exists at the right
pixel size, file names carry the mode, and PDF page count equals the source.

---

## Phase 8 — Verification

**Goal:** prove the reconstruction and disclose its limits.

1. Copy `references/checklist.md` into the project and work through it.
2. Visual checks:
   - Overlay or side-by-side compare fidelity output vs source at 100% zoom.
   - Compare vector output vs source and list visible differences (font shape,
     spacing, icon simplification).
3. Coverage checks:
   - `nodes.length` equals the transcription ledger count.
   - Every tile id is marked read; every icon has a reviewed asset.
   - Search the source text layer (if any) for strings missing from `nodes`.
4. Rule checks: no `[ILLEGIBLE]` left unresolved without a second attempt; no
   invented strings; no fidelity/vector mislabelling.
5. Write the final **honesty report**:

   ```markdown
   ## Reconstruction report
   - Exact: fidelity PNG/PDF at 7680 px from native 2625 × 3375 images.
   - Reconstructed: N text nodes, M icons in editable vector mode.
   - Approximate: typeface families, text wrapping, hand-authored fallbacks.
   - Illegible / unresolved: <list or "none">.
   - Not attempted: <list or "none">.
   ```

**Done when:** the checklist is fully ticked (or open items are listed), the
report is written, and the deliverables are in `assets/out/`.

---

## Completion checklist (summary)

Full copy-paste version: `references/checklist.md`.

- [ ] Intake contract written; source untouched
- [ ] Every page audited and classified; native dimensions recorded
- [ ] Native images extracted losslessly; fidelity masters verified
- [ ] Every tile read; text coverage complete; overlaps deduplicated
- [ ] Grid-calibrated icon crops; contact sheet reviewed; fallbacks authored
- [ ] Typed model compiles with `tsc --noEmit`; evidence on every node
- [ ] Both render modes produce valid SVG; fidelity vs vector never conflated
- [ ] Requested PNG/SVG/PDF exports exist at target size
- [ ] Visual comparison done; differences documented
- [ ] Honesty report delivered (exact / reconstructed / approximate / unknown)

---

## Failure playbook

| Symptom | Likely cause | Fix |
|---|---|---|
| No images found in PDF | PDF uses vector text/art, or images are inline | Use text-layer extraction; skip Phase 2 extraction; audit operators more broadly |
| Extracted image is 1-channel garbage | Wrong `kind`→channels mapping | Use kind 1 = 1 channel, 2 = 3, 3 = 4 in `extract-assets.ts` |
| Tiles cut words in half | Overlap too small | Increase `OVERLAP` to 0.2–0.25, stitch split nodes |
| Text boxes drift when scaled | Coordinates recorded in tile space | Convert to native space by adding tile `x`/`y` |
| Icon trace is a black blob | Background too complex | Tighten crop, adjust threshold, or hand-author SVG fallback |
| Vector render has blank text | Font unavailable in resvg | Install fonts or set `defaultFontFamily`; disclose substitution |
| PDF pages wrong size | PDF built from point boxes, not PNG pixels | Embed PNGs at their pixel dimensions with `pdf-lib` |
| Output claims "exact" for vector | Mode labelling lost | Restore `mode` on file names and in report (HR-3) |

---

## Reference index

- Core principles and decision logic: `instructions/00-CORE-PRINCIPLES.md`
- Intake + audit: `instructions/01-INTAKE-AND-AUDIT.md`
- Extraction: `instructions/02-EXTRACT-SOURCE.md`
- Tiling + transcription: `instructions/03-TILE-AND-TRANSCRIBE.md`
- Icon pipeline: `instructions/04-ICON-PIPELINE.md`
- Data model: `instructions/05-DATA-MODEL.md`
- Render modes: `instructions/06-RENDER-MODES.md`
- Export + verification: `instructions/07-EXPORT-AND-VERIFY.md`
- Document-type patterns: `instructions/08-ADAPTATION-PATTERNS.md`
- Scripts: `scripts/extract-assets.ts`, `scripts/tile.ts`, `scripts/export.ts`
- Code core: `references/types.ts`, `references/svg.ts`, `references/render.ts`
- QA: `references/checklist.md`
- Worked example: `examples/minimal/README.md`
