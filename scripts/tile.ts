/**
 * Universal overlap tiling + coordinate grid (Phase 3).
 *
 * Tiles a NATIVE page image into overlapping crops, writes a manifest whose
 * boxes are in native coordinates, and draws a grid overlay for calibrating
 * icon crop boxes.
 *
 * Usage:
 *   $env:SRC_IMAGE = "assets/source/page-1.png"
 *   $env:TILE_SIZE = "1200"
 *   $env:OVERLAP = "0.15"
 *   npx tsx scripts/tile.ts
 *
 * Optional: PAGE, OUT_DIR, GRID_STEP
 * Dependencies: sharp
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { TileDefinition, TileManifest } from '../references/types';

const ROOT = process.cwd();
const SRC_IMAGE = process.env.SRC_IMAGE;
const PAGE = Number(process.env.PAGE ?? 1);
const TILE_SIZE = Math.max(64, Number(process.env.TILE_SIZE ?? 1200));
const OVERLAP = Math.min(0.5, Math.max(0, Number(process.env.OVERLAP ?? 0.15)));
const OUT_DIR = process.env.OUT_DIR ?? path.join('assets', 'tiles', `page-${PAGE}`);
const GRID_STEP = Math.max(50, Number(process.env.GRID_STEP ?? 250));

if (!SRC_IMAGE) {
  console.error('SRC_IMAGE is required. Example: $env:SRC_IMAGE = "assets/source/page-1.png"');
  process.exit(1);
}

const OUT = path.resolve(ROOT, OUT_DIR);
const STEP = Math.max(1, Math.round(TILE_SIZE * (1 - OVERLAP)));

function gridSvg(width: number, height: number, tiles: TileDefinition[]): string {
  const lines: string[] = [];
  for (let x = 0; x <= width; x += GRID_STEP) {
    lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="#ff4d4d" stroke-width="1" opacity="0.5"/>`);
    lines.push(`<text x="${x + 3}" y="18" fill="#ff4d4d" font-size="16" font-family="monospace">${x}</text>`);
  }
  for (let y = 0; y <= height; y += GRID_STEP) {
    lines.push(`<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="#ff4d4d" stroke-width="1" opacity="0.5"/>`);
    lines.push(`<text x="3" y="${y + 18}" fill="#ff4d4d" font-size="16" font-family="monospace">${y}</text>`);
  }
  for (const t of tiles) {
    const [x, y, w, h] = t.box;
    lines.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#00e5ff" stroke-width="4" opacity="0.8"/>`);
    lines.push(`<text x="${x + 8}" y="${y + 28}" fill="#00e5ff" font-size="22" font-family="monospace" stroke="#000" stroke-width="3" paint-order="stroke">${t.id}</text>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" `
    + `viewBox="0 0 ${width} ${height}">${lines.join('')}</svg>`;
}

async function main(): Promise<void> {
  await fs.mkdir(OUT, { recursive: true });
  const abs = path.resolve(ROOT, SRC_IMAGE!);
  const meta = await sharp(abs).metadata();
  if (!meta.width || !meta.height) throw new Error(`Cannot read dimensions of ${SRC_IMAGE}`);
  const { width, height } = meta;

  const tiles: TileDefinition[] = [];
  for (let y = 0; y < height; y += STEP) {
    for (let x = 0; x < width; x += STEP) {
      const w = Math.min(TILE_SIZE, width - x);
      const h = Math.min(TILE_SIZE, height - y);
      if (w <= 0 || h <= 0) continue;
      const row = Math.round(y / STEP);
      const col = Math.round(x / STEP);
      const id = `r${row}c${col}`;
      const file = `tile-${id}.png`;
      await sharp(abs)
        .extract({ left: x, top: y, width: w, height: h })
        .png()
        .toFile(path.join(OUT, file));
      tiles.push({ id, row, col, box: [x, y, w, h], file });
    }
  }

  const manifest: TileManifest = {
    page: PAGE,
    native: { width, height },
    tileSize: TILE_SIZE,
    overlap: OVERLAP,
    step: STEP,
    tiles,
  };
  await fs.writeFile(path.join(OUT, 'tiles.json'), JSON.stringify(manifest, null, 2) + '\n');

  const svg = gridSvg(width, height, tiles);
  await fs.writeFile(path.join(OUT, 'grid.svg'), svg);
  await sharp(Buffer.from(svg)).png().toFile(path.join(OUT, 'grid.png'));

  console.log(`native page: ${width}x${height}`);
  console.log(`tile ${TILE_SIZE}px, overlap ${(OVERLAP * 100).toFixed(0)}%, step ${STEP}px`);
  console.log(`tiles: ${tiles.length} -> ${OUT_DIR}`);
  console.log('ledger: mark EVERY tile id read, row-major, before declaring Phase 3 done.');
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
