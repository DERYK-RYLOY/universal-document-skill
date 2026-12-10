# 06 — Render Modes (Phase 6)

## Purpose

Turn the typed `PageDefinition` into a standalone SVG using pure functions. No
DOM, no browser, no hidden state — the same data always produces the same SVG.

Use `references/svg.ts` and `references/render.ts` as the reusable core. Copy
them into `src/core/` and adapt only the document-specific geometry (which by
now lives in `page.geometry`, so usually no changes are needed).

```mermaid
flowchart TD
    P[PageDefinition] --> M{Mode}
    M -->|fidelity| F[Embed native raster<br/>as a base64 image element]
    M -->|vector| V[geometry → shapes<br/>nodes → text elements<br/>images and icons → embedded elements<br/>diagrams → lines]
    F --> S[svgDoc: viewBox 0 0 W H]
    V --> S
    S --> O[resvg / browser / file]
```

---

## The SVG core (`references/svg.ts`)

### Escaping is mandatory

```ts
export const esc = (s: string): string => s
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');
```

Every piece of transcribed text passes through `esc()`. Without this, a source
containing `&` or `<` breaks the SVG or injects markup. This is not optional.

### Font families

```ts
const FAMILIES: Record<string, string> = {
  display: "'Arial Narrow','Helvetica Neue',Arial,sans-serif",
  body: "Georgia,'Times New Roman',serif",
  mono: "'Courier New',monospace",
};
```

Three semantic defaults keep data portable. Explicit font names are allowed in
`TextNode.family` but must be available to `resvg` at export time; otherwise you
get silent substitution. **Disclose any substitution in the report.**

### Wrapping is an approximation

```ts
function charWidth(size: number, family: string): number {
  return size * (family === 'body' ? 0.48 : 0.56);
}
function wrap(text: string, maxWidth: number, size: number, family: string): string[]
```

This estimates line breaks from average character width. It is explicitly **not
a layout engine**:

- Prefer explicit `\n` in `text` when the source line breaks are known from
  transcription — those become separate `<tspan>` lines.
- When auto-wrapping differs from the source, adjust `box.w` or add explicit
  newlines, and record the deviation in `note`.

### Text layout

```ts
export function textNode(node: TextNode): string {
  const { x, y, w, h } = node.box;
  const family = FAMILIES[node.family ?? 'body'];
  const align = node.align ?? 'start';
  const anchor = align === 'middle' ? 'middle' : align === 'end' ? 'end' : 'start';
  const anchorX = anchor === 'middle' ? x + w / 2 : anchor === 'end' ? x + w : x;
  const lines = wrap(node.text, w, node.size, node.family ?? 'body');
  const lineHeight = node.size * 1.16;
  const totalHeight = lines.length * lineHeight;
  const startY = y + h / 2 - totalHeight / 2 + node.size * 0.86;
  const tspans = lines.map((line, i) =>
    `<tspan x="${anchorX.toFixed(2)}" y="${(startY + i * lineHeight).toFixed(2)}">${esc(line)}</tspan>`
  ).join('');
  const transform = node.rotate
    ? ` transform="rotate(${node.rotate} ${(x + w / 2).toFixed(2)} ${(y + h / 2).toFixed(2)})"`
    : '';
  return `<text font-family="${family}" font-size="${node.size}" fill="${node.fill ?? '#111111'}"`
    + ` font-style="${node.italic ? 'italic' : 'normal'}" font-weight="${node.weight ?? 400}"`
    + ` letter-spacing="${node.tracking ?? 0}" text-anchor="${anchor}"${transform}>${tspans}</text>`;
}
```

Key ideas:

- Text is vertically centred in its native box (`y + h/2`), then offset by
  `0.86 × size` to approximate the baseline of a centred line.
- `text-anchor` implements `start`/`middle`/`end` alignment at `anchorX`.
- Rotation is about the box centre, matching how `rotate` was recorded.
- Coordinates are rounded to 2 decimals — plenty at native scale, tiny SVG.

### Document wrapper

```ts
export const svgDoc = (width: number, height: number, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" `
  + `width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
```

`width`/`height` are **native**; export scales the SVG uniformly via `resvg`
`fitTo.width` (or a browser CSS transform). Never bake the export width here.

---

## The renderer (`references/render.ts`)

### Geometry layer

Each `GeometryNode` kind maps to an SVG primitive with attributes rounded to 2
decimals:

| Kind | Emitted element |
|---|---|
| `rect` | `<rect x y width height rx fill stroke stroke-width opacity>` |
| `line` | `<line x1 y1 x2 y2 stroke stroke-width stroke-dasharray opacity>` |
| `polygon` | `<polygon points="x,y x,y …" fill stroke stroke-width opacity>` |
| `circle` | `<circle cx cy r fill stroke stroke-width opacity>` |
| `path` | `<path d fill stroke stroke-width opacity>` |
| `raw` | inserted verbatim (gradients, patterns, defs) |

`raw` nodes are emitted first so `fill="url(#id)"` on later shapes resolves.
Keep raw SVG minimal and commented.

### Image regions

```ts
function imageLayer(page: PageDefinition): string {
  return page.images.map((img) => {
    const href = `data:image/png;base64,${fs.readFileSync(path.resolve(img.file)).toString('base64')}`;
    const { x, y, w, h } = img.box;
    return `<image x="${x}" y="${y}" width="${w}" height="${h}" href="${href}"`
      + ` preserve-aspect-ratio="${img.preserveAspectRatio ?? 'xMidYMid meet'}"`
      + ` opacity="${img.opacity ?? 1}"/>`;
  }).join('');
}
```

Note the attribute is `preserveAspectRatio` (camelCase) in actual SVG; keep the
reference implementation's exact spelling when you copy it.

### Icon layer

```ts
function iconLayer(page: PageDefinition): string {
  return page.icons.map((icon) => {
    const abs = path.resolve(process.cwd(), icon.file);
    if (!fs.existsSync(abs)) return '';          // never silently substitute
    const mime = icon.source === 'raster'
      ? 'image/png'
      : 'image/svg+xml';
    const b64 = fs.readFileSync(abs).toString('base64');
    const { x, y, w, h } = icon.box;
    return `<image x="${x}" y="${y}" width="${w}" height="${h}" `
      + `href="data:${mime};base64,${b64}" preserveAspectRatio="xMidYMid meet"/>`;
  }).join('');
}
```

Icons are embedded, not linked — the SVG is self-contained and portable. Missing
files are skipped and reported (do not hide the gap; log it and fix the data).

### Diagram layer

Nodes become labelled boxes; edges become lines between centres:

```ts
function diagramLayer(page: PageDefinition): string {
  return page.diagrams.map((d) => {
    const byId = new Map(d.nodes.map((n) => [n.id, n]));
    const lines = d.edges.map((e) => {
      const a = byId.get(e.from)!, b = byId.get(e.to)!;
      const ax = a.box.x + a.box.w / 2, ay = a.box.y + a.box.h / 2;
      const bx = b.box.x + b.box.w / 2, by = b.box.y + b.box.h / 2;
      return `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#333" `
        + `stroke-width="2"${e.dashed ? ' stroke-dasharray="8 6"' : ''}/>`;
    }).join('');
    const boxes = d.nodes.map((n) =>
      `<rect x="${n.box.x}" y="${n.box.y}" width="${n.box.w}" height="${n.box.h}" `
      + `fill="none" stroke="#333" stroke-width="2"/>`
      + textNode({ id: n.id, text: n.label, box: n.box, size: 16, align: 'middle' })
    ).join('');
    return lines + boxes;
  }).join('');
}
```

### The two modes

```ts
/** Fidelity master: the original page raster referenced from a minimal SVG. */
export function renderFidelity(page: PageDefinition): string {
  const abs = path.resolve(process.cwd(), page.raster);
  const href = `data:image/png;base64,${fs.readFileSync(abs).toString('base64')}`;
  return svgDoc(page.width, page.height,
    `<image x="0" y="0" width="${page.width}" height="${page.height}" href="${href}"/>`);
}

/** Full vector reconstruction: geometry, text, images, icons and diagrams. */
export function renderVector(page: PageDefinition): string {
  const body =
      page.geometry.map(geometryNode).join('')
    + page.nodes.map(textNode).join('')
    + imageLayer(page)
    + iconLayer(page)
    + diagramLayer(page);
  return svgDoc(page.width, page.height, body);
}

export const render = (page: PageDefinition, mode: 'fidelity' | 'vector'): string =>
  mode === 'fidelity' ? renderFidelity(page) : renderVector(page);
```

### Layer order matters

Draw in this order: `geometry → images → icons → text → diagrams`. Text on top
stays readable; icons above background geometry do not disappear.

---

## Validation

```bash
# Render both modes via export (writes SVG when --format svg|all)
npx tsx scripts/export.ts --document src/document.ts --format svg --mode fidelity --page 1
npx tsx scripts/export.ts --document src/document.ts --format svg --mode vector  --page 1
```

Checks:

- [ ] SVG opens in a browser and in `resvg` without parse errors
- [ ] `viewBox` equals native page dimensions
- [ ] Fidelity SVG contains exactly one full-page `<image>` and no live text
- [ ] Vector SVG contains `<text>` elements for every node and no full-page
      raster cover-up
- [ ] `&`, `<`, `>` in source text are escaped correctly
- [ ] Rotated labels rotate about the right centre
- [ ] Missing icon files are logged, not silently dropped

## Common render bugs

| Symptom | Cause | Fix |
|---|---|---|
| Blank text in resvg | Font family unavailable | Install fonts; set `font.defaultFontFamily`; disclose |
| Text in wrong place | Tile-local coordinates leaked into nodes | Add tile `x`/`y` (HR-4) |
| SVG huge (>50 MB) | Base64 rasters embedded repeatedly | Keep only necessary image regions; use fidelity mode for full page |
| Icons invisible | Wrong MIME type or `preserveAspectRatio` typo | Use `image/svg+xml` for SVG files, `image/png` for raster |
| Lines of text collide | Auto-wrap disagrees with source | Add explicit `\n` from transcription; adjust `box.w` |
| XML parse error | Unescaped text | Route all text through `esc()` |
| Geometry behind wrong layer | Layer order | Emit geometry first, text last |

## Honesty reminders

- Rendering the source raster under live text and calling it "vector" is a
  fidelity render with decoration — label it as such (HR-3).
- A hand-authored SVG icon is an approximation of the source artwork; note it.
- `raw` SVG geometry is authored from observation, not extracted from the PDF
  unless the page was vector-native and you genuinely exported paths.
