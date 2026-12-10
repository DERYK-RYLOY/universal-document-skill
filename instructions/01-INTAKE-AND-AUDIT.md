# 01 — Intake and Audit (Phases 0–1)

## Phase 0 — Intake

### Purpose

Convert a vague request ("reconstruct this") into a concrete contract. The
contract prevents mode confusion later.

### Intake contract template

Write this to `intake.md` in the working directory:

```markdown
# Intake contract

- Source document: <absolute path>
- Source type observed so far: <unknown | PDF | image | scan>
- Goal: <one sentence>
- Pages: <all | explicit list>
- Deliverables:
  - [ ] fidelity PNG @ <width> px
  - [ ] fidelity PDF @ <width> px
  - [ ] vector SVG (editable)
  - [ ] vector PNG @ <width> px
  - [ ] transcription text (searchable)
- Native coordinate space: <to be filled in Phase 1>
- Agent / operator: <name>
- Copyright / licence status: <confirmed | unknown — do not distribute>
- Open questions: <list>
```

### Questions to resolve before proceeding

| Question | Why it matters | Default if unanswered |
|---|---|---|
| Exact pixels or editable text? | Selects the render mode | Produce both; label them |
| Target width? | Export scale | 7680 px |
| All pages or a subset? | Work volume | All |
| Is redistribution licensed? | Legal | Work locally; do not publish artifacts |
| Is there a deadline / budget? | Tile granularity | Prefer accuracy over speed |
| Known language/script? | Font and reading-order handling | Auto-detect visually |

### Working layout

Create these directories before extraction:

```bash
mkdir -p assets/source assets/tiles assets/masks assets/icons assets/out src/data
```

PowerShell equivalent:

```powershell
'source','tiles','masks','icons','out' | ForEach-Object {
  New-Item -ItemType Directory -Force "assets/$_" | Out-Null
}
New-Item -ItemType Directory -Force 'src/data' | Out-Null
```

---

## Phase 1 — Audit

### Purpose

Determine what the PDF *actually contains*: embedded rasters, native text,
vector art, or a mixture. This decides whether tiling is needed at all.

### Tooling

`pdfjs-dist` (already a dependency of the extraction script). A minimal audit
script can be written inline:

```ts
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
  path.resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')
).href;

const bytes = new Uint8Array(await fs.readFile(process.env.SRC_PDF!));
const doc = await pdfjs.getDocument({ data: bytes }).promise;

for (let n = 1; n <= doc.numPages; n++) {
  const page = await doc.getPage(n);
  const ops = await page.getOperatorList();
  const images: Array<{ id: number; width: number; height: number; kind: number }> = [];
  let textOps = 0;
  let vectorOps = 0;

  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i] as number;
    if (fn === pdfjs.OPS.paintImageXObject) {
      const id = ops.argsArray[i][0] as string;
      const img = await page.objs.get(id);
      images.push({ id: i, width: img.width, height: img.height, kind: img.kind });
    } else if (fn === pdfjs.OPS.showText || fn === pdfjs.OPS.showTextAdjusted) {
      textOps++;
    } else if (
      fn === pdfjs.OPS.moveTo || fn === pdfjs.OPS.lineTo ||
      fn === pdfjs.OPS.curveTo || fn === pdfjs.OPS.rectangle ||
      fn === pdfjs.OPS.fill || fn === pdfjs.OPS.stroke
    ) {
      vectorOps++;
    }
  }

  console.log({ page: n, images, textOps, vectorOps });
}
```

### Image kind → channel mapping

`pdfjs-dist` decodes images into raw buffers. The `kind` field determines the
number of channels — getting this wrong produces corrupted PNGs:

| `img.kind` | Meaning | Channels |
|---|---|---|
| 1 | GRAYSCALE_1BPP / grayscale | 1 |
| 2 | RGB_24BPP | 3 |
| 3 | RGBA_32BPP | 4 |

```ts
const channels = img.kind === 3 ? 4 : img.kind === 2 ? 3 : 1;
const raw = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length);
```

### Classification decision tree

```mermaid
flowchart TD
    A[Inspect operator list] --> B{Images present?}
    B -->|yes| C{Text layer present?}
    B -->|no| D{Vector paint ops present?}
    C -->|no| E[IMAGE-ONLY<br/>full tile + transcribe pipeline]
    C -->|yes| F[HYBRID<br/>native text + tiled flat regions]
    D -->|yes| G[VECTOR-NATIVE<br/>extract text/vector; minimal tiling]
    D -->|no| H[EMPTY / PLACEHOLDER<br/>report and stop]
```

Classification rules:

- **IMAGE-ONLY** — one or more large `paintImageXObject` per page, no `showText`.
  This is the classic scan/poster case and the main target of this skill.
- **TEXT-NATIVE** — `showText` ops with no significant image; use the text layer,
  do not transcribe visually unless layout fidelity is required.
- **VECTOR-NATIVE** — path operators dominate; export vectors directly where
  possible.
- **HYBRID** — decide *per page* and even per region. Record the method per node.

### Audit output

Write `assets/source/audit.json`:

```json
{
  "source": "/absolute/path/document.pdf",
  "pages": [
    {
      "number": 1,
      "classification": "image-only",
      "hasTextLayer": false,
      "vectorOpCount": 0,
      "images": [
        { "id": "img-1", "width": 2625, "height": 3375, "kind": 2 }
      ],
      "native": { "width": 2625, "height": 3375 },
      "chosenImage": "img-1",
      "method": "vision-tiling"
    }
  ]
}
```

### Text-layer cross-check (when present)

```ts
const content = await page.getTextContent();
const strings = content.items
  .filter((i): i is pdfjs.TextItem => 'str' in i)
  .map((i) => i.str);
await fs.writeFile('assets/source/page-1-native-text.txt', strings.join('\n'));
```

Keep this file even if you later transcribe visually — it is an independent
check against invented text (HR-1).

### Choosing the native image

If a page contains several images:

1. Prefer the largest by `width × height` — it is normally the page bitmap.
2. Ignore tiny images (icons, masks, stamps) unless they are the content itself.
3. If the page is a collage of equally large images, tile the *rendered page*
   and record that the native space is the page box, not any single image.

### Common pitfalls

| Pitfall | Symptom | Fix |
|---|---|---|
| Worker path not configured | `getDocument` hangs or throws | Set `GlobalWorkerOptions.workerSrc` to the `pdf.worker.mjs` URL |
| Reading page boxes instead of images | Native size wrong | Use `img.width`/`img.height`, not `page.getViewport()` |
| Treating a scanned page with OCR text as text-native | Missing layout/text nodes | Classify as image-only; use text layer only as cross-check |
| Ignoring coloured masks (SMask) | Icons have white/black background holes | Note it; extract mask if needed in Phase 4 |

### Done when

- [ ] Every page has a classification and native dimensions
- [ ] `audit.json` exists and is committed with the reconstruction (not the skill)
- [ ] The decision to tile each page is explicit
- [ ] Any native text layer is preserved as cross-check evidence
