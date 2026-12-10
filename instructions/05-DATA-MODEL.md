# 05 — The Data Model (Phase 5)

The typed model is the contract between reading (Phases 3–4) and rendering
(Phases 6–7). Copy `references/types.ts` into the project and extend it only
when a document genuinely requires a new node kind.

```bash
cp references/types.ts src/types.ts
npx tsc --noEmit
```

## Guiding invariant

```text
page.width × page.height  == native source image dimensions
every Box / crop / point  == native pixels
scale                     == targetWidth / page.width   (applied only in export)
```

If you ever see an export width stored in `page.width`, stop and fix it.

## Type-by-type guide

### `Box`

```ts
export interface Box { x: number; y: number; w: number; h: number }
```

The universal rectangle: top-left origin, x right, y down, in native pixels.
Used by text, icons, images and shapes alike.

### `TextNode`

```ts
export interface TextNode {
  id: string;
  text: string;
  box: Box;
  size: number;
  align?: 'start' | 'middle' | 'end';
  fill?: string;
  family?: 'display' | 'body' | 'mono' | string;
  tracking?: number;
  italic?: boolean;
  weight?: number;
  rotate?: number;
  // provenance
  source?: string;
  confidence?: 'high' | 'medium' | 'low';
  status?: 'verified' | 'uncertain' | 'illegible';
  method?: 'native-text' | 'vision' | 'vision+ocr-crosschecked';
  note?: string;
}
```

Rules:

- **One node per literal string.** Use `\n` inside `text` for a block that reads
  as a single unit; use separate nodes for visually separate labels.
- `size` is the *native* font size. It scales at export.
- `family` may be one of the three semantic defaults defined in `svg.ts`
  (`display`, `body`, `mono`) or an explicit font name. If the exact face is
  unknown, use the semantic default and record the caveat in `note`.
- `rotate` is degrees clockwise about the box centre.
- Provenance fields are not decoration — HR-5 requires them.

Example:

```ts
{
  id: 'apex-title',
  text: 'WORLD HIERARCHY',
  box: { x: 1770, y: 320, w: 560, h: 55 },
  size: 42, family: 'display', weight: 700,
  fill: '#f5f5f5', tracking: 2,
  source: 'r0c0', confidence: 'high', status: 'verified',
  method: 'vision',
  note: 'Exact face unknown; Arial Narrow used as display fallback.',
}
```

Illegible example (HR-1):

```ts
{
  id: 'margin-note',
  text: '[ILLEGIBLE: ~14 chars]',
  box: { x: 410, y: 2208, w: 180, h: 16 },
  size: 9, fill: '#222222',
  source: 'r2c1', confidence: 'low', status: 'illegible',
  method: 'vision',
  note: 'Retiled at 600px; glyphs still ambiguous. Do not guess.',
}
```

### Geometry nodes

Geometry observed in the source is data, not decoration. Use a tagged union so
the renderer can emit it faithfully:

```ts
export type GeometryNode =
  | { kind: 'rect';    box: Box; fill?: string; stroke?: string; strokeWidth?: number; opacity?: number; rx?: number }
  | { kind: 'line';    x1: number; y1: number; x2: number; y2: number; stroke?: string; strokeWidth?: number; opacity?: number; dash?: string }
  | { kind: 'polygon'; points: [number, number][]; fill?: string; stroke?: string; strokeWidth?: number; opacity?: number }
  | { kind: 'circle';  cx: number; cy: number; r: number; fill?: string; stroke?: string; strokeWidth?: number; opacity?: number }
  | { kind: 'path';    d: string; fill?: string; stroke?: string; strokeWidth?: number; opacity?: number }
  | { kind: 'raw';     svg: string };   // gradients, patterns, defs authored from observation
```

`raw` is an escape hatch for gradients/patterns and complex artwork. Keep it
small, comment it, and never hide text inside it — text belongs in `TextNode`s.

Example:

```ts
{
  kind: 'polygon',
  points: [[1180, 235], [1460, 235], [1430, 345], [1210, 345]],
  fill: '#f2f6f4', stroke: '#2a1a12', strokeWidth: 2,
}
```

### `ImageNode`

For regions that must remain raster (photographs, textures, seals):

```ts
export interface ImageNode {
  id: string;
  box: Box;
  file: string;
  preserveAspectRatio?: string;
  opacity?: number;
}
```

The renderer embeds the file as base64. Label these honestly in the report:
an image region in vector mode is still a raster.

### `IconDefinition`

```ts
export interface IconDefinition {
  id: string;
  label: string;
  box: Box;
  page: number;
  source: 'traced' | 'vector' | 'raster';
  file: string;
  note?: string;
}
```

`source` records what was *actually shipped*, after contact-sheet review — not
the intended strategy from the manifest.

### `DiagramDefinition`

Useful for manuals, flowcharts and comics:

```ts
export interface DiagramNode { id: string; label: string; box: Box }
export interface DiagramEdge { from: string; to: string; dashed?: boolean }
export interface DiagramDefinition {
  id: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}
```

Edges are rendered as straight lines between box centres; note in the report if
the source used curved or orthogonal connectors.

### `PageDefinition`

```ts
export interface PageDefinition {
  number: number;
  width: number;
  height: number;
  nodes: TextNode[];
  geometry: GeometryNode[];
  images: ImageNode[];
  diagrams: DiagramDefinition[];
  icons: IconDefinition[];
  raster: string;        // path to the extracted native page image
  method?: 'image-only' | 'native-text' | 'hybrid' | 'vector-native';
  note?: string;
}
```

### `ExportOptions`

```ts
export interface ExportOptions {
  width: number;
  height?: number;
  format: 'png' | 'svg' | 'pdf' | 'all';
  page: number | 'all';
  mode: 'fidelity' | 'vector';
  outDir: string;
}
```

The `mode` field flows all the way to file names and the final report — this is
how HR-3 is enforced mechanically.

## The document module

`export.ts` imports pages from a module that exports `pages: PageDefinition[]`:

```ts
// src/document.ts
import type { PageDefinition } from './types';
import { page1 } from './data/page1';
import { page2 } from './data/page2';

export const pages: PageDefinition[] = [page1, page2];
```

A minimal page:

```ts
// src/data/page1.ts
import type { PageDefinition } from '../types';

export const page1: PageDefinition = {
  number: 1,
  width: 2625,        // native!
  height: 3375,
  nodes: [
    {
      id: 'title', text: 'FIELD GUIDE', box: { x: 200, y: 120, w: 900, h: 80 },
      size: 56, family: 'display', weight: 700, fill: '#111111',
      source: 'r0c0', confidence: 'high', status: 'verified', method: 'vision',
    },
  ],
  geometry: [
    { kind: 'rect', box: { x: 100, y: 80, w: 1100, h: 140 },
      fill: 'none', stroke: '#111111', strokeWidth: 4 },
  ],
  images: [],
  diagrams: [],
  icons: [],
  raster: 'assets/source/page-1.png',
  method: 'image-only',
};
```

## Ledgers (completeness proof)

Keep machine-readable ledgers next to the data:

```text
src/data/tiles-read-page-1.json   ← all tile ids marked read
src/data/icons-reviewed.json      ← all icon ids reviewed, with source kind
src/data/text-ledger.json         ← node count and provenance summary
```

Phase 8 compares them to the generated data:

```text
tilesRead.length            == tiles.json.tiles.length
iconsReviewed.length        == icons.json.icons.length
nodes.length (+ il legibles) == textLedger.entries.length
```

## Type-checking is QA

```bash
npx tsc --noEmit
```

Treat failures as content errors, not as annoyances. Common ones:

| Error | Meaning |
|---|---|
| `mode` not assignable to `'fidelity' \| 'vector'` | A mode string is wrong — likely a labelling bug (HR-3) |
| `source` not assignable | An icon kind was left at the manifest default instead of the reviewed value |
| Missing `box` | A node was transcribed without positional evidence (HR-4/5) |
| `PageDefinition.width` mismatch | Native dimensions were overwritten by export dimensions |

## Done when

- [ ] `references/types.ts` copied and `tsc --noEmit` passes
- [ ] One `PageDefinition` per page, with native dimensions
- [ ] Every node has id, text, native box, evidence and status
- [ ] Geometry and raster regions modelled as data, not hidden in SVG strings
- [ ] Ledgers written and counts reconciled
