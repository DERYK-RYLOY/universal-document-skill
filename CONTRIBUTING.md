# Contributing

Thanks for improving the skill. The goal is a procedure that works on *any*
document, so please keep contributions general and honest.

## Ground rules

1. **No invented content.** Examples must transcribe real, visible text or use
   clearly labelled synthetic fixtures. Never "improve" a sample document's
   wording.
2. **Generality over specificity.** A fix that only helps one poster belongs in
   `instructions/08-ADAPTATION-PATTERNS.md`, not in the core scripts. Core code
   should take paths and parameters, never hard-code a document.
3. **Keep native coordinates.** Anything that scales before the export phase is
   a bug.
4. **Preserve the fidelity/vector distinction.** Do not add features that blur
   the two modes or claim vector output is pixel-exact.
5. **Test on at least two document types** when changing a script (for example a
   dense poster and a simple text page).

## Repository conventions

- Markdown with YAML frontmatter only in `SKILL.md`; GitHub-flavored Markdown
  everywhere else.
- Mermaid for architecture/flow diagrams; fenced code blocks for all commands
  and code.
- Scripts are ESM TypeScript (`"type": "module"`), run with `tsx`.
- Document-facing paths come from environment variables or CLI flags; document
  data lives in a module exporting `pages: PageDefinition[]` (see
  `references/types.ts`).

## Adding an adaptation pattern

Use this template in `instructions/08-ADAPTATION-PATTERNS.md`:

```markdown
## <Document type>

- **Typical source:** …
- **Audit expectations:** …
- **Tiling settings:** tile size / overlap / reading order
- **Icons & assets:** traced, hand-authored, or raster crops
- **Data-model notes:** which fields matter, which can be empty
- **Verification focus:** what is most likely to be wrong
```

## Pull request checklist

- [ ] `npx tsc --noEmit` passes on the scripts and references
- [ ] A one-page smoke test completes end to end
- [ ] README/SKILL links still resolve
- [ ] New rules are reflected in `references/checklist.md`
- [ ] No source document or generated raster is committed

## Reporting a problem

Open an issue with: the document type, the Phase that failed, the exact command,
the relevant log lines, and (if possible) a tiny reproducible fixture. Do not
upload copyrighted documents publicly.
