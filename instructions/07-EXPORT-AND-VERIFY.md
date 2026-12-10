# 07 — Export and Verify (Phases 7–8)

## Phase 7 — Export

### Purpose

Produce the requested files at the requested size, with mode labels baked into
file names so no one can confuse exact rasters with editable reconstructions.

### Command

```bash
npx tsx scripts/export.ts \
  --document src/document.ts \
  --width 7680 --format all --mode fidelity --page all --out assets/out

npx tsx scripts/export.ts \
  --document src/document.ts \
  --width 7680 --format all --mode vector --page all --out assets/out
```

| Flag | Meaning | Default |
|---|---|---|
| `--document` | Module exporting `pages: PageDefinition[]` | `src/document.ts` |
| `--width` | Output width in px | `7680` |
| `--height` | Output height; auto from page aspect if absent | auto |
| `--format` | `png`, `svg`, `pdf`, `all` | `png` |
| `--mode` | `fidelity`, `vector` | `fidelity` |
| `--page` | `all` or explicit page numbers | `all` |
| `--out` | Output directory | `assets/out` |

### Rasterisation paths

**Vector → PNG** uses `resvg`, at native `viewBox` scaled by `fitTo.width`:

```ts
const resvg = new Resvg(svg, {
  fitTo: { mode: 'width', value: width },
  font: { loadSystemFonts: true, defaultFontFamily: 'Arial' },
  imageRendering: 1,    // smooth image scaling
  shapeRendering: 2,    // geometric precision
  textRendering: 1,
});
const png = Buffer.from(resvg.render().asPng());
```

Height is derived automatically:

```ts
const height = opts.height ?? Math.round((page.height / page.width) * opts.width);
```

**Fidelity → PNG** uses `sharp` with Lanczos3 from the extracted native image
(or returns the master bytes unchanged when widths match):

```ts
sharp(bytes).resize({ width: opts.width, kernel: 'lanczos3' }).png().toBuffer();
```

**PDF** embeds each PNG at its pixel dimensions with `pdf-lib`:

```ts
const pdf = await PDFDocument.create();
for (const png of buffers) {
  const image = await pdf.embedPng(png);
  const p = pdf.addPage([image.width, image.height]);
  p.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
}
await fs.writeFile(target, await pdf.save({ useObjectStreams: true }));
```

Using pixel dimensions (not PDF point boxes) keeps the page aspect exact.

### File naming

```text
assets/out/
├── document-page-1-fidelity-7680px.png
├── document-page-1-fidelity.svg
├── document-fidelity-7680px.pdf
├── document-page-1-vector-7680px.png
├── document-page-1-vector.svg
└── document-vector-7680px.pdf
```

Both the resolution and the mode are visible in every file name. Never write an
unlabelled `output.png`.

### Export checklist

- [ ] Requested formats exist for every requested page
- [ ] Dimensions match `width` and the native aspect ratio
- [ ] PDF page count equals source page count
- [ ] File names include mode
- [ ] SVGs are standalone (embedded images, no broken relative links)
- [ ] No fidelity artifact is described as editable; no vector artifact as exact

### Performance notes

- 7680 px PNGs can be 30–80 MB each; `pdf-lib` embeds them uncompressed, so PDFs
  can be large. This is expected for lossless 8K output.
- If memory is tight, export one page at a time with `--page N`.
- `resvg` rasterises at target size directly; do not render at native size and
  upscale (that loses vector crispness).
- Re-running export is deterministic given the same data and font environment.

---

## Phase 8 — Verification

Verification is not "it looks fine". It is three mechanical audits plus a visual
comparison.

```mermaid
flowchart TD
    A[Visual comparison] --> D{Differences explained?}
    B[Coverage audit] --> E{Counts reconcile?}
    C[Rule audit] --> F{No inventions / no mislabels?}
    D -->|no| FIX[Return to Phase 3 or 4]
    E -->|no| FIX
    F -->|no| FIX
    D -->|yes| G[Honesty report]
    E -->|yes| G
    F -->|yes| G
    FIX --> A
```

### 1. Visual comparison

1. Open the source native page and the fidelity PNG side by side at 100% zoom.
   Fidelity should match exactly apart from interpolation/sharpening.
2. Open the vector PNG and the source side by side. List every visible
   difference: font shape, tracking, wrapping, icon simplification, missing
   texture, connector curves.
3. Spot-check three regions per page: densest text, a rotated label, and an icon
   cluster. These are where errors concentrate.

### 2. Coverage audit

```bash
# Counts must agree
node -e "const t=require('./assets/tiles/page-1/tiles.json'); console.log('tiles',t.tiles.length)"
node -e "const t=require('./src/data/tiles-read-page-1.json'); console.log('read',t.length)"
# Compare with node count in src/data/page1.ts and src/data/text-ledger.json
```

- [ ] `tilesRead.length === tiles.json.tiles.length`
- [ ] `iconsReviewed.length === icons.json.icons.length`
- [ ] `nodes.length + illegibleCount === textLedger.entries.length`
- [ ] Native text layer strings (if any) all appear in the model or are
      explicitly documented as excluded
- [ ] Every PDF page has a `PageDefinition`

### 3. Rule audit

- [ ] No invented strings — every `text` traces to a tile or native text item
- [ ] `[ILLEGIBLE]` entries were escalated twice and remain in the report
- [ ] `source` on every icon reflects the shipped asset, not the plan
- [ ] Every output file name contains its mode
- [ ] Report never calls vector output "exact" or fidelity output "editable"

### 4. Copy-paste checklist

Copy `references/checklist.md` into the project and tick it. Leave open items
unchecked and list them in the report; do not tick speculatively.

### 5. Honesty report template

Write `RECONSTRUCTION.md` in the output project:

```markdown
# Reconstruction report

## What was built
- Source: <path> (<page count> pages, native <W×H>)
- Deliverables: <files and sizes>
- Pipeline: pdfjs-dist → sharp → overlap tiles → vision transcription →
  Otsu/potrace/svgo icons → typed TS → SVG → resvg/sharp/pdf-lib

## Exact
- Fidelity PNG/PDF reproduce the extracted source pixels, upscaled to
  <width> px with Lanczos3. No new detail is claimed.

## Reconstructed
- <N> text nodes, <M> icons, <K> geometry nodes in editable vector mode.
- Method per page: <image-only | native-text | hybrid>.

## Approximate
- Typefaces: <known / fallback list>.
- Text wrapping uses an estimated character-width heuristic; explicit source
  line breaks were preserved where legible.
- Hand-authored icons: <ids>. Raster-preserved regions: <ids>.

## Illegible or unresolved
- <list, or "none">

## Not attempted
- <list, or "none">

## Verification status
- Tiles read: <n>/<n>
- Icons reviewed: <n>/<n>
- Text nodes: <n> (including <m> marked illegible)
- Visual comparison: <date, reviewer>
```

### 6. Hand-off message

The final answer to the user should be short and contain:

1. Where the files are.
2. Which mode each file is.
3. One sentence on what is exact and one on what is approximate.
4. Any unresolved illegible items.

Never answer with a bare "done".

---

## Failure playbook for export/verify

| Symptom | Likely cause | Fix |
|---|---|---|
| Blank/white vector PNG | Text fill white on white, or font missing | Check `fill` values; install fonts; inspect vector SVG directly |
| PDF opens with wrong page size | Embedded PNG dimensions wrong | Use `image.width`/`image.height`, not viewport points |
| `resvg` throws on `<image>` | Invalid data URI MIME or base64 | Use `image/svg+xml` for SVG icons, `image/png` for rasters |
| Huge PDF (>1 GB) | Too many 8K pages | Export fewer pages or lower width; state the trade-off |
| Counts do not reconcile | Lost tile ledger or dropped illegible nodes | Rebuild ledger from `tiles.json`; re-add `[ILLEGIBLE]` nodes |
| Visual diff shows shifted text | Export scale applied twice | Confirm native coords in model, single `fitTo.width` at export |
