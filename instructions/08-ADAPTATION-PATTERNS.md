# 08 — Adaptation Patterns

The pipeline is constant; only tile granularity, reading order, asset strategy
and verification focus change with document type. Use this file as a lookup
table, then return to the relevant phase instruction.

```mermaid
flowchart TD
    A[What kind of document?] --> B{Dense visual infographic?}
    B -->|yes| P[POSTER pattern]
    B -->|no| C{Long continuous prose?}
    C -->|yes| D{Spread or single column?}
    D -->|spread| BK[BOOK pattern]
    D -->|single column| M[MANUAL pattern]
    C -->|no| E{Structured fields / tables?}
    E -->|yes| F{Protein for numbers?}
    F -->|invoice| I[INVOICE pattern]
    F -->|form| FM[FORM pattern]
    E -->|no| G{Sequential art?}
    G -->|yes| CMC[COMIC pattern]
    G -->|no| H{Ceremonial / display?}
    H -->|yes| CT[CERTIFICATE pattern]
    H -->|no| S[SLIDE DECK pattern]
```

## At-a-glance matrix

| Type | Tile size | Overlap | Reading order | Icon strategy | Main risk |
|---|---|---|---|---|---|
| Poster / infographic | 800–1000 | 0.20–0.25 | Spatial/region-by-region | traced + hand-authored mix | missed fine print |
| Book / spread | 1400–1600 | 0.12–0.15 | page → column → paragraph | mostly none | gutter seam, reading order |
| Form | 1200 | 0.15 | field order, then reading order | checkboxes/rules as geometry | confusing labels vs values |
| Certificate | 1400 | 0.12 | headline → body → seals → signature | hand-authored seals | ornamental text mistaken for content |
| Comic | 1000–1200 | 0.15 | panel reading order | keep art as raster images | balloon text crossing panels |
| Manual | 1200–1400 | 0.15 | heading → steps → table | diagrams as DiagramDefinition | numbered-step misordering |
| Invoice | 1200 | 0.15 | header → parties → line items → totals | logos as raster | digit/alignment errors |
| Slide deck | native slide size | 0.10–0.15 | slide order, then z-order | icons traced/vector | template graphics counted as content |

---

## Poster / infographic

- **Typical source:** one or two huge image-only pages, dense labels, side
  narratives, many symbols, rotated text, colour-coded tiers.
- **Audit expectations:** one large `paintImageXObject` per page; no text layer;
  often 2500–5000 px native.
- **Tiling settings:** `TILE_SIZE=900`, `OVERLAP=0.22`; grid step 200–250 px for
  icon calibration.
- **Icons & assets:** many small emblems. Tracing works only on uniform
  backgrounds; keep a hand-authored set for geometric symbols and a raster
  fallback for complex art.
- **Data-model notes:** `TextNode.rotate` matters; store `tracking` for
  letter-spaced headings; geometry colour-coding belongs in `GeometryNode`s,
  not in text fills. Keep region/tier hints in `note`.
- **Verification focus:** read every tile (fine print hides at edges), check
  rotated labels, dedupe overlapping repeated headers, review the whole contact
  sheet.
- **Worked precedent:** the architecture in this skill was distilled from a
  two-page 2625 × 3375 poster with ~150 text nodes and ~35 icons.

## Book / book spread

- **Typical source:** scanned pages or two-page spreads; sometimes a native text
  layer from an ebook export.
- **Audit expectations:** check per page for text layers — if present, use them
  and skip transcription for those pages. Watch for gutter shadows and curved
  page edges.
- **Tiling settings:** `TILE_SIZE=1500`, `OVERLAP=0.12`; for a spread, tile the
  whole spread and record a `column`/`pageHalf` note per node.
- **Icons & assets:** drop caps and ornaments — trace if clean, hand-author if
  decorative; often better to keep as raster and note it.
- **Data-model notes:** paragraph blocks as single `TextNode`s with `\n`;
  page numbers and headers as separate nodes; chapter headings use `display`
  family. Preserve original hyphenation where visible.
- **Verification focus:** reading order across columns and gutter; page
  numbering; skip neither blank-looking pages nor footnotes.

## Form

- **Typical source:** scan of a printed form, possibly with handwriting.
- **Audit expectations:** mostly raster; rules and boxes may be vector if the
  PDF was generated digitally.
- **Tiling settings:** `TILE_SIZE=1200`, `OVERLAP=0.15`.
- **Icons & assets:** checkboxes, radio buttons and signature lines should be
  `GeometryNode`s, not icons; logos as raster `ImageNode`s.
- **Data-model notes:** transcribe the printed label and the entered value as
  separate nodes with adjacent boxes. Handwritten entries: transcribe only when
  legible; otherwise `[ILLEGIBLE]` with `status: 'illegible'`. Never infer a
  value from context.
- **Verification focus:** label/value pairing (a shifted box is a wrong form);
  checkboxes state; cross-field consistency is a *check*, not a basis for
  guessing.

## Certificate

- **Typical source:** high-resolution scan or design-export PDF with ornate
  borders, seals, signatures, gold foil.
- **Audit expectations:** ornamental vector borders may exist alongside a raster
  seal; do not mistake decoration for text.
- **Tiling settings:** `TILE_SIZE=1400`, `OVERLAP=0.12`; grid step 150 for seal
  calibration.
- **Icons & assets:** seals and crests — hand-authored SVG fallback usually
  beats tracing foil/metallic gradients; signatures are best kept as raster
  crops (they are handwriting, not typography).
- **Data-model notes:** recipient name, issuing body, date and certificate id
  are separate nodes; `body` family for prose, `display` for the title.
- **Verification focus:** exact names and dates (never autocorrect); signature
  and seal position; foil effects are approximated in vector mode — disclose.

## Comic

- **Typical source:** scans of pages with panels, speech balloons and sound
  effects.
- **Audit expectations:** page is image-only; colour art should stay raster.
- **Tiling settings:** `TILE_SIZE=1100`, `OVERLAP=0.18`; tile by page.
- **Icons & assets:** keep panel art as `ImageNode` raster crops; speech balloons
  as geometry (ellipse/path) if reconstructing; lettering as `TextNode`s.
- **Data-model notes:** add panel order to `note` or a `DiagramDefinition` with
  panel boxes and reading-order edges. Balloon text that crosses a tile seam
  must be stitched into one node.
- **Verification focus:** panel reading order; balloon tails pointing to the
  right speaker; onomatopoeia rotated/stretched text; never vectorise the art
  itself and call it faithful.

## Manual

- **Typical source:** technical PDF, often with a real text layer plus vector
  diagrams; sometimes a scan of a printed manual.
- **Audit expectations:** hybrid is common — use native text where present;
  model diagrams separately.
- **Tiling settings:** `TILE_SIZE=1300`, `OVERLAP=0.15`.
- **Icons & assets:** warnings/caution symbols are often clean vector — trace or
  hand-author; exploded-view diagrams belong in `DiagramDefinition`, not icons.
- **Data-model notes:** numbered steps as separate nodes preserving numbers;
  use `mono` family for code/part numbers, `body` for prose; tables transcribed
  cell-by-cell with geometry rules.
- **Verification focus:** step order, part numbers, units and decimals; a
  misread `M8` vs `M6` is a real-world safety issue — escalate any doubt.

## Invoice

- **Typical source:** digital PDF (text-native or vector) or a scan of a paper
  invoice.
- **Audit expectations:** if text-native, extract directly; no need to tile. If
  scanned, tile but keep boxes extremely precise.
- **Tiling settings:** `TILE_SIZE=1200`, `OVERLAP=0.15`.
- **Icons & assets:** logo as raster `ImageNode`; no tracing needed.
- **Data-model notes:** header, seller/buyer blocks, line-item table, subtotal,
  tax and total as distinct nodes. Use `mono` for amounts and identifiers.
  Keep currency symbols and thousands separators exactly.
- **Verification focus:** numbers, alignment of columns, totals arithmetic as a
  *cross-check only* — if a number looks wrong, re-read the pixels, never
  "correct" it.

## Slide deck

- **Typical source:** PDF exported from presentation software; often already
  vector/text-native, with raster photos.
- **Audit expectations:** check for a text layer; if present, skip visual
  transcription and use native strings. Photos are `ImageNode`s.
- **Tiling settings:** one tile per slide when slides are small; otherwise
  `TILE_SIZE=1200`. `OVERLAP=0.10`.
- **Icons & assets:** template icons are usually clean vectors — trace or
  hand-author; do not treat template decorations as content.
- **Data-model notes:** one `PageDefinition` per slide; `display` family for
  titles; preserve bullet levels via separate nodes and indentation in `box.x`.
  Speaker notes are out of scope unless explicitly requested.
- **Verification focus:** slide order, title hierarchy, bullet completeness,
  and that template art was not transcribed as text.

## Cross-type rules that never change

1. Native coordinates everywhere (HR-4).
2. Evidence for every node (HR-5).
3. Read every tile (HR-7).
4. Never invent text (HR-1).
5. Label fidelity vs vector on every artifact (HR-3).
6. Report what is approximate (HR-8).

## Adding a new pattern

Follow the template in `CONTRIBUTING.md`: typical source, audit expectations,
tiling settings, icons/assets, data-model notes, verification focus. Keep
examples generic and add a row to the at-a-glance matrix.
