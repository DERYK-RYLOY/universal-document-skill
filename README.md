# Universal Document Skill

> A **free, open, vendor-neutral agent skill** that teaches any AI agent how to
> reconstruct *any* document — image-only PDFs, scans, posters, manuals, books,
> slide decks, forms, certificates, comics, invoices — into a faithful, typed,
> scalable artifact using a single repeatable architecture.

No lock-in, no paid API, no proprietary model required. Just a procedure, a small
set of generic Node/TypeScript tools, and an agent with vision.

<div align="center">

[![Support this work — MTN MoMo 256780344722](https://img.shields.io/badge/%F0%9F%92%9B_Support_this_work-MTN_MoMo_256780344722-FFCC00?style=for-the-badge&labelColor=1a1a1a)](SUPPORT.md)
[![Star this repository](https://img.shields.io/badge/%E2%AD%90_Star-this_repository-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/DERYK-RYLOY/universal-document-skill/stargazers)

</div>

---

## What this is (and what it is not)

**It is:**

- An **operating procedure** (`SKILL.md`) an agent can follow from raw PDF to 8K PNG/PDF/SVG.
- A **set of generic scripts** for source extraction, overlap tiling, icon tracing, rendering and export.
- A **typed data model** that keeps every transcription in the document's *native* coordinate space.
- A **honesty framework** with hard rules that stop agents from inventing text or overclaiming fidelity.

**It is not:**

- An OCR engine. The agent's vision is the primary reader; OCR (if any) is a cross-check.
- A "make it look nicer" design tool. The target is *reconstruction*, not redesign.
- A claim that vector output is pixel-identical to the source. It never is. See [Two render modes](#two-render-modes).

The architecture was distilled from a real reconstruction of a two-page, image-only
2625 × 3375 poster with ~150 text nodes and ~35 traced emblems, exported to
7680 px PNG and PDF. Everything here is the document-agnostic version of that work.

---

## Who reads what

| Reader | Start here |
|---|---|
| **Human installing the skill** | This file → [Install](#install) |
| **AI agent given a document** | [`SKILL.md`](SKILL.md) — read it in full before touching files |
| **Agent needing a deep dive on one phase** | [`instructions/`](instructions/) |
| **Agent needing working code** | [`scripts/`](scripts/) and [`references/`](references/) |
| **Reviewer checking the result** | [`references/checklist.md`](references/checklist.md) |

---

## The architecture in one picture

```mermaid
flowchart TD
    A[Phase 0 · Intake<br/>define scope, modes, outputs] --> B[Phase 1 · Audit<br/>pdfjs-dist: pages, XObjects, text layer]
    B --> C[Phase 2 · Extract<br/>native images → PNG → Lanczos3 masters]
    C --> D[Phase 3 · Tile & Transcribe<br/>overlap tiles → vision reads → native-box text nodes]
    D --> E[Phase 4 · Icons<br/>grid-calibrated crops → Otsu → potrace → svgo<br/>+ hand-authored SVG fallback]
    E --> F[Phase 5 · Data Model<br/>typed TS, native coordinates, provenance]
    F --> G[Phase 6 · Render<br/>pure SVG: fidelity mode or vector mode]
    G --> H[Phase 7 · Export<br/>resvg + sharp + pdf-lib → 8K PNG / SVG / PDF]
    H --> I[Phase 8 · Verify<br/>visual diff, coverage audit, checklist]
    I -->|gaps found| D
    I -->|clean| J[Deliverables + honesty report]
```

The single most important idea: **every coordinate is stored in the source
image's native pixel space.** Scaling happens exactly once, at export. This is
what makes a 2625 px scan, a 1536 px slide and a 4960 px book spread all work
with the same code.

---

## Two render modes

These are deliberately separate outputs, never blended silently.

| | **Fidelity** | **Vector** |
|---|---|---|
| Source of truth | The extracted source raster, upscaled | The typed data model |
| SVG content | One `<image>` embedding the raster | Live `<text>`, `<path>`, `<rect>`, `<image>` and icons |
| Accuracy | Pixel-for-pixel layout, type and texture | Editable reconstruction; approximate |
| Selectable text | No | Yes |
| Scales past source | Upscaling only (no new detail) | Infinitely |
| Editable | No | Yes |
| Honest claim | "Exact reproduction of the source pixels" | "Editable reconstruction; typography and fine detail approximated" |

> **Never call vector output an exact match.** Never imply the source has
> selectable text or vector paths when it is a flat image.

---

## Install

### For humans

1. Get the skill. Download or clone this folder, or place it directly in your
   agent's skills directory, for example:

   ```text
   .agents/skills/universal-document-skill/     # generic agents
   .claude/skills/universal-document-skill/     # Claude Code
   .github/skills/universal-document-skill/     # GitHub Copilot / other agents
   ```

   Pointing an agent at the absolute path of `SKILL.md` works just as well.

2. Create a working project next to (or inside) the skill folder and install the
   only runtime dependencies:

   ```bash
   npm init -y
   npm i sharp pdfjs-dist potrace svgo @resvg/resvg-js pdf-lib
   npm i -D typescript tsx @types/node
   ```

3. Put your source document somewhere readable and set the path:

   ```bash
   # PowerShell
   $env:SRC_PDF = "C:\path\to\your\document.pdf"

   # bash / macOS / Linux
   export SRC_PDF="/path/to/your/document.pdf"
   ```

4. Hand the agent the document and say: *"Read SKILL.md and reconstruct this
   document."*

### For AI agents

1. Read [`SKILL.md`](SKILL.md) **in full** before creating any file.
2. Read the phase instruction(s) you are about to execute from [`instructions/`](instructions/).
3. Work inside a fresh output directory; never modify the source document.
4. Use [`scripts/`](scripts/) for mechanical work and [`references/`](references/)
   as the reusable core — copy/adapt them into the project rather than rewriting.
5. Finish with [`references/checklist.md`](references/checklist.md) and a short
   honesty report: what is exact, what is reconstructed, what is unknown.

Requirements: Node.js 20+, npm, an agent (or human) capable of reading images.

---

## Commands

Run from the working project directory (with `tsx` installed):

```bash
# Phase 1/2 — audit + extract embedded images, build fidelity masters, trace icons
npx tsx <skill>/scripts/extract-assets.ts

# Phase 3 — overlap tiles + coordinate grid for one extracted page
$env:SRC_IMAGE = "assets/source/page-1.png"
npx tsx <skill>/scripts/tile.ts

# Phase 7 — export
npx tsx <skill>/scripts/export.ts \
  --document src/document.ts \
  --width 7680 --format pdf --mode fidelity --page all --out assets/out
```

Key environment variables and flags:

| Name | Where | Meaning | Default |
|---|---|---|---|
| `SRC_PDF` | `extract-assets.ts` | Source PDF path | required |
| `TARGET_WIDTH` | `extract-assets.ts` | Fidelity master width | `7680` |
| `MANIFEST` | `extract-assets.ts` | Icon crop manifest path | `src/data/icons.json` |
| `SRC_IMAGE` | `tile.ts` | Extracted page image to tile | required |
| `TILE_SIZE` / `OVERLAP` | `tile.ts` | Tile pixels / overlap fraction | `1200` / `0.15` |
| `--width` / `--height` | `export.ts` | Output pixels | `7680` / auto |
| `--format` | `export.ts` | `png`, `svg`, `pdf`, `all` | `png` |
| `--mode` | `export.ts` | `fidelity`, `vector` | `fidelity` |
| `--page` | `export.ts` | `all` or page numbers | `all` |
| `--document` | `export.ts` | Module exporting `pages: PageDefinition[]` | `src/document.ts` |
| `--out` | `export.ts` | Output directory | `assets/out` |

---

## Repository map

```text
universal-document-skill/
├── README.md                          ← you are here
├── SKILL.md                           ← the agent-facing operating procedure
├── LICENSE                            ← MIT
├── CONTRIBUTING.md
├── .gitignore
├── instructions/
│   ├── 00-CORE-PRINCIPLES.md          ← non-negotiable rules + decision logic
│   ├── 01-INTAKE-AND-AUDIT.md         ← Phases 0–1
│   ├── 02-EXTRACT-SOURCE.md           ← Phase 2
│   ├── 03-TILE-AND-TRANSCRIBE.md      ← Phase 3
│   ├── 04-ICON-PIPELINE.md            ← Phase 4
│   ├── 05-DATA-MODEL.md               ← Phase 5
│   ├── 06-RENDER-MODES.md             ← Phase 6
│   ├── 07-EXPORT-AND-VERIFY.md        ← Phases 7–8
│   └── 08-ADAPTATION-PATTERNS.md      ← book, poster, form, comic, …
├── scripts/
│   ├── extract-assets.ts              ← pdfjs + sharp + potrace + svgo
│   ├── tile.ts                        ← overlap tiling + grid overlay
│   └── export.ts                      ← resvg + sharp + pdf-lib
├── references/
│   ├── types.ts                       ← typed data model
│   ├── svg.ts                         ← escaping, text layout, SVG document helper
│   ├── render.ts                      ← fidelity + vector renderers
│   └── checklist.md                   ← copy-paste QA checklist
└── examples/
    └── minimal/
        └── README.md                  ← end-to-end miniature worked example
```

---

## Scope

**Works well for:** image-only PDFs, scanned pages, dense infographics and
posters, manuals, books and book spreads, slide decks exported to PDF, forms,
certificates, comics, invoices, maps, and archival scans.

**Needs care:** heavily degraded scans, handwritten text, photographs as content
(raster crops must be used instead of tracing), multi-column reading order,
right-to-left and vertical scripts, documents where the PDF already contains a
good text layer (audit first — you may not need transcription at all).

**Out of scope:** translating content, fact-checking claims, improving the
document's design, and generating detail that is not visually present.

---

## License and attribution

MIT — see [`LICENSE`](LICENSE). The skill, code and instructions are free to use,
modify and redistribute, including commercially.

The architecture was validated on a third-party poster. This repository contains
no copyrighted source document; if you reconstruct a document, respect its
copyright and only distribute artifacts you are licensed to distribute.

Contributions welcome — see [`CONTRIBUTING.md`](CONTRIBUTING.md).
