# Minimal worked example

This example shows the smallest complete project that uses the skill.

## Source

A one-page image-only PDF (`sample.pdf`) containing a title, a paragraph and one emblem. Native image size: 1654 × 2339 px (A4 at 200 dpi).

## Steps

1. **Intake.** Write `intake.md`: source path, target `png + svg`, width 4962 (= 3× native), mode `both`, page 1.
2. **Audit.** Run pdfjs on the file. Record: one page, one `paintImageXObject`, image 1654 × 2339, kind 2, no text layer. Write `assets/source/audit.json`.
3. **Extract.**

   ```bash
   $env:SRC_PDF = (Resolve-Path .\sample.pdf)
   $env:TARGET_WIDTH = "4962"
   npx tsx scripts/extract-assets.ts
   ```

4. **Tile.**

   ```bash
   $env:SRC_IMAGE = "assets/source/page-1.png"
   $env:TILE_SIZE = "1200"
   $env:OVERLAP = "0.2"
   npx tsx scripts/tile.ts
   ```

5. **Transcribe.** Read every tile; write three `TextNode`s with native boxes, `source` tile ids, `confidence`, `status`, `method`.
6. **Icons.** One emblem. Grid overlay gives box `[820, 300, 180, 180]`. Mask traces cleanly → `assets/icons/emblem.svg` with `source: 'traced'`.
7. **Document module.**

   ```ts
   // src/document.ts
   import type { PageDefinition } from '../references/types';
   export const pages: PageDefinition[] = [{
     number: 1, width: 1654, height: 2339,
     nodes: [
       { id: 'title', text: 'SAMPLE', box: { x: 160, y: 120, w: 900, h: 90 },
         size: 58, family: 'display', weight: 700, source: 'r0c0',
         confidence: 'high', status: 'verified', method: 'vision' },
     ],
     geometry: [], images: [], diagrams: [],
     icons: [{ id: 'emblem', label: 'emblem', box: { x: 820, y: 300, w: 180, h: 180 },
               page: 1, source: 'traced', file: 'assets/icons/emblem.svg' }],
     raster: 'assets/source/page-1.png', method: 'image-only',
   }];
   ```

8. **Export.**

   ```bash
   npx tsx scripts/export.ts --document src/document.ts --width 4962 --format all --mode fidelity
   npx tsx scripts/export.ts --document src/document.ts --width 4962 --format all --mode vector
   ```

9. **Verify.** Open both PNGs. Fidelity matches exactly. Vector shows live text and a clean emblem. Write the honesty report: exact = fidelity PNG; reconstructed = 3 text nodes, 1 icon; approximate = typeface and wrapping; illegible = none; not attempted = none.

## Lesson

Even for one page, the three-layer discipline (source truth → data model → render/export) prevents the two classic errors: losing text and mislabelling an upscale as new detail.
