# 03 — Tile and Transcribe (Phase 3)

This is the phase where the document is actually *read*. It is the most
important and the easiest to do carelessly.

## Why tile at all

An agent asked to read a 2625 × 3375 poster in one image will reliably miss fine
print. Tiling gives every region a dedicated, legible view and gives each
transcribed string a precise native-space origin.

```mermaid
flowchart LR
    P[Native page 2625x3375] --> T[Tile 1200px, 15% overlap]
    T --> R1[tile-r0c0]
    T --> R2[tile-r0c1]
    T --> R3[tile-r1c0]
    T --> R4[...]
    R1 --> V[Vision read each tile]
    R2 --> V
    R3 --> V
    R4 --> V
    V --> L[Transcription ledger]
    L --> D[Dedupe overlaps + stitch seams]
    D --> N[TextNodes in native coordinates]
```

Overlap geometry (step = tile × (1 − overlap)):

```text
tile width  = 1200
overlap     = 0.15            → 180 px shared edge
step        = 1200 × 0.85      = 1020 px
tile r0c0 box = [0,    0, 1200, 1200]
tile r0c1 box = [1020, 0, 1200, 1200]   ← 180 px overlap
```

## Generate tiles

```bash
$env:SRC_IMAGE = "assets/source/page-1.png"
$env:TILE_SIZE = "1200"
$env:OVERLAP = "0.15"
$env:OUT_DIR = "assets/tiles/page-1"
npx tsx scripts/tile.ts
```

| Variable | Meaning | Default | Guidance |
|---|---|---|---|
| `SRC_IMAGE` | Native page image | required | Always the *native*, not the 8K master |
| `PAGE` | Page number for labels | `1` | Matches `PageDefinition.number` |
| `TILE_SIZE` | Tile side in px | `1200` | 800–1000 for dense posters; 1400–1600 for clean book pages |
| `OVERLAP` | Fraction of overlap | `0.15` | 0.20–0.25 for tiny/dense text |
| `OUT_DIR` | Tile directory | `assets/tiles/page-N` | One folder per page |
| `GRID_STEP` | Grid line spacing | `250` | Lower for dense icon maps |
| `MAX_VISION_EDGE` | Optional downscale cap for viewing | unset | Only if your reader downsamples aggressively |

Outputs:

```text
assets/tiles/page-1/
├── tile-r0c0.png
├── tile-r0c1.png
├── ...
├── tiles.json           ← manifest: id, row, col, box
├── grid.svg             ← native page with coordinate grid + tile ids
└── grid.png             ← rasterised grid for quick visual calibration
```

Manifest example:

```json
{
  "page": 1,
  "native": { "width": 2625, "height": 3375 },
  "tileSize": 1200,
  "overlap": 0.15,
  "step": 1020,
  "tiles": [
    { "id": "r0c0", "row": 0, "col": 0, "box": [0, 0, 1200, 1200], "file": "tile-r0c0.png" },
    { "id": "r0c1", "row": 0, "col": 1, "box": [1020, 0, 1200, 1200], "file": "tile-r0c1.png" }
  ]
}
```

## Reading protocol

Follow this exactly; it is what makes coverage provable.

1. **Build the ledger.** Copy the tile ids from `tiles.json` into a checklist.
2. **Read in row-major order**: `r0c0 → r0c1 → r0c2 → … → r1c0 → …`. Never jump
   around; never sample.
3. **For each tile**, visually inspect it in full, then transcribe:
   - every literal string, preserving case, punctuation, quotations and line breaks;
   - its approximate local box `(lx, ly, lw, lh)`;
   - observed style: `size`, `family`, `weight`, `italic`, `fill`, `align`,
     `tracking`, `rotate`;
   - `confidence`: `high` (crisp), `medium` (readable but small/compressed),
     `low` (doubtful);
   - `status`: `verified`, `uncertain`, or `illegible`.
4. **Convert to native coordinates** immediately:

   ```text
   nativeBox = { x: tile.box.x + lx, y: tile.box.y + ly, w: lw, h: lh }
   ```

   Store the conversion in the ledger so it can be re-checked.
5. **Mark the tile read** in the ledger, with the count of strings found.
6. **Never write text you did not see.** Unknown glyph → `[ILLEGIBLE]` plus a
   note about visible length (HR-1).

### Transcription ledger format

```json
{
  "page": 1,
  "tilesRead": ["r0c0", "r0c1", "r1c0", "r1c1"],
  "entries": [
    {
      "id": "title",
      "text": "WORLD HIERARCHY",
      "tile": "r0c0",
      "nativeBox": [1770, 320, 560, 55],
      "size": 42,
      "family": "display",
      "weight": 700,
      "fill": "#f5f5f5",
      "confidence": "high",
      "status": "verified",
      "note": ""
    },
    {
      "id": "footnote-3",
      "text": "[ILLEGIBLE: ~12 chars]",
      "tile": "r2c1",
      "nativeBox": [430, 2210, 180, 14],
      "size": 9,
      "confidence": "low",
      "status": "illegible",
      "note": "Retry with TILE_SIZE=600 before finalising"
    }
  ]
}
```

## Dedupe and stitch

Overlaps produce duplicate reads. Resolve them deterministically:

| Case | Rule |
|---|---|
| Same string appears in two tiles | Keep the copy with the larger visible box; record both tile ids in `note` |
| One tile shows a partial string, neighbor shows full | Keep the full one; extend box to cover the complete string |
| A line is split across the seam | Merge into one `TextNode` whose `box` spans both halves; set `source` to the tile where the line starts |
| Two genuinely repeated strings (e.g. a header on each column) | Keep both, with distinct ids and distinct boxes |
| Conflicting readings of the same glyph | Do not pick silently. Re-read at smaller tile size; if still ambiguous, mark `uncertain` with both readings in `note` |

```mermaid
flowchart TD
    A[Duplicate candidates] --> B{Same native box?}
    B -->|yes| C[Keep most complete node]
    B -->|no| D{One box contains the other?}
    D -->|yes| C
    D -->|no| E{Boxes touch across seam?}
    E -->|yes| F[Stitch into one node]
    E -->|no| G[Keep both — genuinely distinct strings]
```

## Escalation for illegible text

1. Re-tile the region with `TILE_SIZE=600`, `OVERLAP=0.25`.
2. Re-read the smaller tiles.
3. If still unreadable, zoom the crop (sharp upscale ×2 with lanczos3) and read
   that. Do not treat zoomed pixels as recovered detail — only as a reading aid.
4. If still unreadable, keep `[ILLEGIBLE]`, `status: 'illegible'`, and list it in
   the final honesty report.

## Reading order and structure

- The *storage* order of nodes follows the reading order you choose, but boxes
  are authoritative. Never reorder boxes to force a narrative.
- Multi-column documents: read column by column; store a `column` hint in `note`
  if useful.
- Tables: transcribe each cell as a node; record rules/dividers as
  `GeometryNode`s, not text.
- Rotated text: keep the string upright in `text` and set `rotate` in degrees;
  the renderer rotates about the box centre.
- Right-to-left and vertical scripts: transcribe in visual/logical order and note
  the script in `note`; the reference renderer uses SVG `tspan`, which handles
  Unicode but does not implement full bidi — flag this in the report.
- Handwriting: treat as visual content; if a word is genuinely unreadable, mark
  it. Do not "correct" spelling.

## OCR cross-check (optional)

If an OCR tool is available:

```text
OCR output is a *cross-check*, never the source of truth.
For each OCR string:
  - if it matches a vision node → no action
  - if it differs → re-read the tile visually and keep the visual reading
  - if a vision node has no OCR match → verify visually; keep it if real
```

Record `method: 'vision' | 'vision+ocr-crosschecked'` in the ledger.

## Using the grid overlay

`grid.svg` / `grid.png` draw 250 px grid lines and tile ids over the native page.
Use it to:

- sanity-check that converted native boxes land in the right place;
- estimate boxes for large labels without counting pixels one by one;
- calibrate icon crop boxes in Phase 4.

## Done when

- [ ] Every tile id in the ledger is marked read
- [ ] Every visible string has a node with native box, evidence and confidence
- [ ] Overlaps deduplicated; seams stitched
- [ ] All illegible strings escalated at least twice and honestly marked
- [ ] Node count equals ledger entry count after dedupe
