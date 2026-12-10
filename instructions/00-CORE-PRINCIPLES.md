# 00 — Core Principles

Everything in this skill follows from five ideas. memorize them; the phases are
just their operational form.

```mermaid
flowchart TD
    T[Truth: the source pixels] --> C[Native coordinate space]
    C --> E[Evidence: tiles & crops]
    E --> D[Typed data model]
    D --> R[Two honest render modes]
    R --> X[Export + verification]
    H[Hard rules guard every arrow] --> C
    H --> E
    H --> D
    H --> R
    H --> X
```

---

## Principle 1 — The source is the truth, not your interpretation

The document is evidence. Your job is to **measure and report** it, not to
improve it. This has three consequences:

1. **Do not invent.** Missing, blurry or occluded text is reported as missing,
   blurry or occluded — not filled in with a plausible guess.
2. **Do not silently normalize.** If the source says `GOD'S LAW` with that exact
   apostrophe and casing, the data model says exactly that. If a line is
   centred, it stays centred. If a label is rotated −62°, the rotation is stored.
3. **Do not redesign.** Colour, weight and spacing are transcribed as observed.
   A "nicer" reconstruction is a failed reconstruction.

> If you find yourself writing text that you did not literally see, stop.

---

## Principle 2 — One coordinate space, one scale operation

Define the **native space** as the pixel dimensions of the embedded source
image: `Wₙ × Hₙ`. Every number in `Box`, every icon crop, every geometry node and
every text node lives in this space.

A tile at native box `(tx, ty, tw, th)` contains a feature at local position
`(lx, ly)`. Its native position is:

```text
nativeX = tx + lx
nativeY = ty + ly
```

The only scale factor in the entire pipeline is at export:

```text
scale = targetWidth / Wₙ
exportX = nativeX × scale
exportY = nativeY × scale
exportSize = nativeSize × scale
```

This invariant is why the same code handles a 2625 px poster and a 5000 px book
spread. **Any scaling performed earlier is a bug**, because it destroys the
ability to cross-check against the source.

---

## Principle 3 — Every claim needs evidence

A reconstruction is auditable only if each artifact points back to the pixels
that justify it.

| Artifact | Required evidence |
|---|---|
| `TextNode` | `source` tile id, native `box`, `confidence`, `status` |
| `IconDefinition` | native crop `box`, `source` kind, exact asset file |
| `GeometryNode` | native `box`/points, observed fill/stroke, source page |
| `PageDefinition` | native `width`/`height`, `raster` path to the extracted image |
| Export | target width, mode label, source page count |

If you cannot name the tile or crop that produced a node, delete the node.

---

## Principle 4 — Fidelity and vector are different products

This distinction is the ethical core of the skill.

- **Fidelity** products contain the source raster. They are *exact* about
  layout, texture and letterforms — and *inert*: no selectable text, no editing,
  no resolution beyond interpolation.
- **Vector** products contain live SVG primitives. They are *editable* and
  *infinitely scalable* — and *approximate*: font substitution, wrapping
  heuristics and simplified icons.

Never answer "yes, it's an exact editable copy". That sentence is false in both
directions. Answer with the table in `SKILL.md` §2 and the honesty report.

> Upscaling is interpolation, not recovery. A 2625 px image enlarged to 7680 px
> has 7680 px of *interpolated* pixels; it does not reveal detail that was never
> captured.

---

## Principle 5 — Coverage before completion

The reconstruction is done when every region has been read, not when it looks
plausible. Maintain a tile ledger, an icon ledger and a text ledger. Phase 8
compares them mechanically:

```text
tiles read == tiles generated
icons reviewed == icons in manifest
text nodes == transcription ledger entries
```

A single unread tile can hide an entire paragraph. Row-major reading plus
overlap is the simplest reliable strategy.

---

## The hard rules, restated

| ID | Rule | Why |
|---|---|---|
| HR-1 | Never invent text | Auditability; fabrications contaminate downstream use |
| HR-2 | Never claim native detail that does not exist | A raster is not a text layer or vector art |
| HR-3 | Distinguish fidelity from vector | They make opposite guarantees |
| HR-4 | Native coordinates; scale only at export | Reproducibility and cross-checking |
| HR-5 | Evidence for every node | Makes the result reviewable |
| HR-6 | Preserve the source | Evidence base must remain pristine |
| HR-7 | Read every region | Coverage is the only completeness proof |
| HR-8 | Report uncertainty | Users must know what to trust |

---

## Anti-patterns (reject these)

| Anti-pattern | Correct behaviour |
|---|---|
| Running OCR once and calling transcription done | Vision-read every tile; OCR only cross-checks |
| Cropping icons from the 8K master | Crop from the native image in native coordinates |
| Hard-coding a page's width into the renderer | Read `page.width` / `page.height` |
| One giant tile for the whole page | Tiling is what makes dense text legible |
| Embedding the source raster *under* vector text and calling it vector | That is fidelity mode with decoration; label it honestly |
| Skipping the grid overlay and eyeballing crop coordinates | Calibrate boxes against a coordinate grid |
| `fill="red"` guessed because the crop looked reddish | Sample or observe the actual colour; record uncertainty if unsure |
| Deleting illegible text from the ledger | Mark `[ILLEGIBLE]` and retry at higher resolution |
| Committing the source PDF to the skill repo | Keep documents outside the skill; `.gitignore` covers them |

---

## Vocabulary

| Term | Meaning |
|---|---|
| **Native space** | Pixel coordinate system of the embedded source image |
| **XObject** | PDF object containing an embedded image stream |
| **Tile** | A native-space crop with overlap, used for reading |
| **Grid overlay** | A coordinate-labelled reference image used to calibrate crop boxes |
| **Fidelity mode** | Raster-exact SVG/PNG/PDF output |
| **Vector mode** | Editable SVG reconstruction from typed data |
| **Traced icon** | SVG produced by potrace from an Otsu-masked raster crop |
| **Vector icon** | Hand-authored geometric SVG fallback |
| **Raster icon** | Cropped image retained because tracing is inappropriate |
| **Ledger** | Count/manifest used to prove completeness |

---

## Quick self-test

Before declaring any phase complete, ask:

1. Can I point to the pixels that justify each node?
2. Are all coordinates still in native space?
3. Did I read *all* tiles, not just the interesting ones?
4. Am I about to claim more precision than I actually have?
5. Does the output file name say which mode it is?

If any answer is uncomfortable, revisit the phase.
