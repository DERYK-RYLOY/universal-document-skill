# 04 — Icon and Asset Pipeline (Phase 4)

## Purpose

Convert every emblem, stamp, glyph, seal or pictogram into a reusable SVG asset
with **known provenance**, choosing the right method per icon instead of forcing
one technique on all of them.

```mermaid
flowchart TD
    G[Grid overlay] --> B[Native-space crop box]
    B --> C{Background uniform<br/>and silhouette clear?}
    C -->|yes| D[Otsu threshold → smaller class = foreground]
    D --> E[Binary mask]
    E --> F[potrace trace]
    F --> G2[svgo optimise]
    G2 --> H{Contact sheet review}
    C -->|no| I[Hand-author geometric SVG<br/>or keep raster crop]
    H -->|clean| J[IconDefinition source: traced]
    H -->|broken| K[Tune threshold / turdSize / crop]
    K --> H
    K -->|still broken| I
    I --> L[IconDefinition source: vector or raster]
```

## 1. Calibrate crop boxes with the grid

Open `assets/tiles/page-N/grid.png` (or `grid.svg`). For each icon:

1. Read the grid coordinates around the emblem.
2. Write a box `[left, top, width, height]` in **native** pixels.
3. Pad 4–10 px around the visible mark so antialiased edges are included but
   neighbouring text is excluded.
4. Give the icon a stable `id` (kebab-case) and a human `label`.

Manifest (`src/data/icons.json`):

```json
{
  "note": "Crop boxes in native source coordinates. Otsu mask → potrace → svgo; complex symbols use hand-authored vector fallbacks.",
  "icons": [
    { "id": "compass",   "page": 1, "box": [1100, 2215, 165, 170], "label": "square and compass", "strategy": "vector",  "threshold": 0 },
    { "id": "star",      "page": 1, "box": [1010, 2095, 80, 80],   "label": "star of david",     "strategy": "vector",  "threshold": 0 },
    { "id": "p2-scales", "page": 2, "box": [875, 1495, 95, 100],   "label": "scales",            "strategy": "traced",  "threshold": 0 },
    { "id": "seal-photo","page": 2, "box": [300, 2100, 220, 220],  "label": "photographic seal", "strategy": "raster",  "threshold": 0 }
  ]
}
```

`strategy` is the *intended* method; the data model's `source` field records the
method actually used after review.

## 2. Otsu thresholding

The script crops natively, converts to greyscale, builds a 256-bin histogram and
finds the between-class-variance maximum:

```ts
const { data: grey } = await sharp(crop).greyscale().removeAlpha()
  .raw().toBuffer({ resolveWithObject: true });
const hist = new Uint32Array(256);
for (let i = 0; i < grey.length; i++) hist[grey[i]]++;

const total = grey.length;
let sum = 0;
for (let t = 0; t < 256; t++) sum += t * hist[t];

let wB = 0, wF = 0, sumB = 0, best = -1, otsu = 0;
for (let t = 0; t < 256; t++) {
  wB += hist[t];
  wF = total - wB;
  if (!wB || !wF) continue;
  sumB += t * hist[t];
  const mB = sumB / wB;
  const mF = (sum - sumB) / wF;
  const between = wB * wF * (mB - mF) * (mB - mF);
  if (between > best) { best = between; otsu = t; }
}
```

Then choose the **smaller luminance class as the subject**. This is the key
generality trick: it works for gold-on-dark and black-on-pink crops alike,
without per-icon tuning.

```ts
let brightCount = 0;
for (let i = 0; i < grey.length; i++) if (grey[i] > otsu) brightCount++;
const foregroundIsBright = brightCount < total - brightCount;

const maskRaw = Buffer.alloc(grey.length);
for (let i = 0; i < grey.length; i++) {
  const bright = grey[i] > otsu;
  maskRaw[i] = bright === foregroundIsBright ? 0 : 255; // subject = black
}
await sharp(maskRaw, { raw: { width, height, channels: 1 } })
  .png().toFile(path.join(MASKS, `${icon.id}.png`));
```

A per-icon `threshold` override (0 = auto Otsu) can be supplied when the
automatic choice splits a symbol badly.

## 3. Trace and optimise

```ts
const svg = await trace(mask, {
  turdSize: 12,           // ignore speckles smaller than ~12 px
  turnPolicy: 'minority',  // resolve ambiguous turns toward the minority
  alphaMax: 1,             // crisp corners
  optCurve: true,          // curve fitting
  optTolerance: 0.28,
  background: 'transparent',
  color: '#d4af37',
  width, height,
});
const optimised = optimize(svg, {
  multipass: true,
  floatPrecision: 2,
  plugins: ['preset-default'],
}).data;
```

| Parameter | Effect | When to change |
|---|---|---|
| `turdSize` | Speckle suppression | Raise to 20–40 for noisy scans; lower for fine filigree |
| `turnPolicy` | Ambiguous turn resolution | `minority` default; try `majority`/`left` for odd shapes |
| `alphaMax` | Corner sharpness | Keep 1 for icons; lower for rounded marks |
| `optTolerance` | Curve simplification | Lower for detail, raise for smaller SVG |
| `optCurve` | Fit Bézier curves | Off for pixel-like glyphs |
| `floatPrecision` | Coordinate decimals | 2 is enough at native scale |

Write the result to `assets/icons/<id>.svg`. Keep the mask — it is evidence and
makes retuning cheap.

## 4. Contact sheet review (mandatory)

The script composites all traced icons into `assets/icon-contact-sheet.png`
(8 columns, 160 px cells, dark background). **Look at it.** For each cell:

- Is the whole icon present?
- Are there spikes, speckles, filled holes or a black rectangle background?
- Is the silhouette recognisable at 150 px?

An unreviewed trace is not a finished asset.

## 5. Failure → fallback

Run one tuning pass (tighter crop, `threshold`, `turdSize`). If still broken,
switch strategy:

### Hand-authored geometric SVG fallback

Use when the icon is a clean geometric symbol on a busy background (stars,
crosses, fleur-de-lis, yin-yang, dice, compass, chess pieces). Author a compact
SVG in `assets/icons/vector/<name>.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <circle cx="50" cy="50" r="46" fill="none" stroke="#d4af37" stroke-width="3"/>
  <path d="M50 8 L88 75 L12 75 Z" fill="none" stroke="#d4af37" stroke-width="3"/>
  <path d="M50 92 L12 25 L88 25 Z" fill="none" stroke="#d4af37" stroke-width="3"/>
</svg>
```

Keep geometry simple, symmetric and parameterised by the viewBox so it scales to
any box. Match observed colour; if the source colour is ambiguous, choose the
closest and note the approximation.

### Raster crop fallback

Use for photographs, gradients, textures or seals where vectorisation would
destroy content:

```ts
{ id: 'seal-photo', page: 2, box: [300, 2100, 220, 220],
  label: 'photographic seal', source: 'raster',
  file: 'assets/icons/raster/seal-photo.png' }
```

The renderer embeds it as a base64 `<image>` (see `references/render.ts`). This
is honest: a raster icon inside an otherwise vector page is still labelled.

## 6. Provenance rules

Every `IconDefinition` must answer:

- Which native crop box produced it? (`box`)
- What method was used? (`source: 'traced' | 'vector' | 'raster'`)
- Which exact file is embedded? (`file`)
- Was it reviewed on the contact sheet? (ledger, Phase 8)

Never leave an icon as `source: 'traced'` if a hand-authored fallback was
actually used. Never silently replace a bad trace with a generic stock icon.

## Rerunning only icons

```bash
$env:SKIP_PAGES = "1"
$env:SRC_PDF = "C:\path\to\document.pdf"
npx tsx scripts/extract-assets.ts
```

This keeps native images and masters, re-crops and re-traces icons only.

## Done when

- [ ] Every manifest icon has a crop box calibrated against the grid
- [ ] Masks and traces exist for traced icons
- [ ] Contact sheet reviewed; broken traces retuned or replaced
- [ ] `source` kind and `file` recorded accurately for every icon
- [ ] Raster fallback used where tracing would destroy content
