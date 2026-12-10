# 02 — Extract Source (Phase 2)

## Purpose

Obtain two kinds of image per page:

1. **Native images** — the embedded XObject pixels, written losslessly. These are
   the evidence base and the coordinate reference for everything downstream.
2. **Fidelity masters** — optional large PNGs upscaled from the native images,
   used by the fidelity render/export mode.

Do **not** skip native extraction and simply render the PDF at high DPI: that
re-rasterizes and throws away the exact source pixels.

## Inputs

| Variable | Meaning | Default |
|---|---|---|
| `SRC_PDF` | Absolute path to the source PDF | required |
| `TARGET_WIDTH` | Width of fidelity masters in px | `7680` |
| `OUT_DIR` | Artifact root | `assets` |
| `MANIFEST` | Icon crop manifest | `src/data/icons.json` |
| `SKIP_PAGES` | `1` skips page extraction/masters (icon-only rerun) | unset |
| `KEEP_ALL_IMAGES` | `1` writes every XObject, not just the largest per page | unset |

Run:

```bash
$env:SRC_PDF = "C:\path\to\document.pdf"
$env:TARGET_WIDTH = "7680"
npx tsx scripts/extract-assets.ts
```

## What the script does

### 1. Extract embedded image XObjects

For every page, walk `page.getOperatorList()`. On `OPS.paintImageXObject`, get
the object with `page.objs.get(id)` and reconstruct a raw buffer:

```ts
const channels = img.kind === 3 ? 4 : img.kind === 2 ? 3 : 1;
const raw = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length);
await sharp(raw, {
  raw: { width: img.width, height: img.height, channels },
})
  .png()
  .toFile(path.join(SOURCE, `page-${n}.png`));
```

The largest image on a page becomes `page-N.png`; others are written as
`page-N-img-M.png` when `KEEP_ALL_IMAGES=1`. Native dimensions are logged and can
be copied into the audit file.

### 2. Build fidelity masters

```ts
const height = Math.round((img.height / img.width) * TARGET_WIDTH);
await sharp(file)
  .resize({ width: TARGET_WIDTH, height, kernel: 'lanczos3' })
  .sharpen({ sigma: 0.8, m1: 0.6, m2: 1.4 })
  .png({ compressionLevel: 9, palette: false })
  .toFile(master);
```

Why these settings:

- **Lanczos3** preserves edges better than bilinear/bicubic for scanned line art
  and type.
- **Gentle unsharp mask** (`sigma 0.8`, `m1 0.6`, `m2 1.4`) counteracts the softness
  of interpolation without visible halos. Increase carefully; never chase detail
  that is not there.
- **compressionLevel 9, palette false** keeps a true-colour master suitable for
  further processing.

If `img.width >= TARGET_WIDTH`, skip this step and use the native file as the
master (HR-2: do not interpolate unnecessarily).

### 3. Icon stage

The same script reads `MANIFEST` and traces the icon crops described in
`instructions/04-ICON-PIPELINE.md`. If no manifest exists it writes a template
and continues — extraction must never fail because icons are not ready yet.

Template written on first run:

```json
{
  "icons": [
    {
      "id": "example-icon",
      "page": 1,
      "box": [100, 100, 80, 80],
      "label": "replace me",
      "strategy": "traced",
      "threshold": 0
    }
  ]
}
```

## Outputs

```text
assets/
├── source/
│   ├── page-1.png                 ← native, lossless, coordinate reference
│   ├── page-2.png
│   └── source-manifest.json      ← native dims + produced files
├── out/
│   ├── page-1-7680px.png         ← fidelity master
│   └── page-2-7680px.png
├── masks/                        ← Otsu masks (Phase 4)
├── icons/                        ← traced SVGs (Phase 4)
└── icon-contact-sheet.png        ← QA sheet (Phase 4)
```

## Verification

```bash
# PowerShell
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile("assets/source/page-1.png")
"$($img.Width)x$($img.Height)"
$img.Dispose()
```

Or with `sharp` in Node:

```bash
node -e "require('sharp')('assets/source/page-1.png').metadata().then(m=>console.log(m.width,m.height,m.channels))"
```

Checks:

- [ ] Native dimensions equal those in `audit.json`
- [ ] Master width equals `TARGET_WIDTH` and aspect ratio matches native
- [ ] A corner crop of the master looks like a smooth enlargement, not a blur
      hallucination or a sharpened halo
- [ ] No alpha channel appears where the source had none
- [ ] Source PDF unchanged (compare file hash before/after)

## Failure modes

| Failure | Cause | Recovery |
|---|---|---|
| `Unsupported color space` | PDF uses CMYK/JPX/ICC stream | Try `pdfjs-dist/legacy`, or use `pdftoppm` as a *fallback* and record that native pixels were unavailable |
| Image looks like noise | Wrong channel count | Re-check `img.kind` mapping (1→1, 2→3, 3→4) |
| All-black / all-white PNG | `img.data` is a different typed array layout | Slice with `byteOffset` and `length` exactly as shown |
| Master is enormous (>200 MB) | Target width too high for source channels | Lower `TARGET_WIDTH`; PNG is lossless, consider a lower width or later tiling |
| Memory error | Many large images in one process | Run with `SKIP_PAGES=1` for icon-only reruns; process pages one at a time |

## Hard rules reminder

- HR-4: coordinates derived from these native images only.
- HR-6: never overwrite the source PDF.
- HR-2: a master is an interpolation of the native image — say so in the report.
