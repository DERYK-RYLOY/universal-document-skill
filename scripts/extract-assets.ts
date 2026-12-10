/**
 * Universal asset extraction pipeline.
 * 1. Pulls every embedded image XObject out of the source PDF (SRC_PDF env var).
 * 2. Builds fidelity masters at TARGET_WIDTH (default 7680) with Lanczos3.
 * 3. Crops every icon in src/data/icons.json, Otsu-masks it, traces with
 *    potrace, and optimises with svgo.
 * 4. Writes a contact sheet so the crops can be checked by eye.
 *
 *   $env:SRC_PDF = "C:\path\to\document.pdf"
 *   $env:TARGET_WIDTH = "7680"
 *   npx tsx scripts/extract-assets.ts
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';
import potrace from 'potrace';
import { optimize } from 'svgo';

const ROOT = process.cwd();
const SRC_PDF = process.env.SRC_PDF ?? '';
if (!SRC_PDF) throw new Error('set SRC_PDF to the source document path');
const ASSETS = path.join(ROOT, 'assets');
const SOURCE = path.join(ASSETS, 'source');
const ICONS = path.join(ASSETS, 'icons');
const MASKS = path.join(ASSETS, 'masks');
const OUT = path.join(ASSETS, 'out');
const TARGET_WIDTH = Number(process.env.TARGET_WIDTH ?? 7680);

interface IconEntry {
  id: string;
  page: number;
  box: [number, number, number, number];
  label: string;
  threshold?: number;
  invert?: boolean;
}
interface Manifest { icons: IconEntry[] }

async function ensureDirs() {
  for (const d of [SOURCE, ICONS, MASKS, OUT]) await fs.mkdir(d, { recursive: true });
}

async function extractPages() {
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
    path.join(ROOT, 'node_modules', 'pdfjs-dist', 'legacy', 'build', 'pdf.worker.mjs')
  ).href;

  const bytes = new Uint8Array(await fs.readFile(SRC_PDF));
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const ops = await page.getOperatorList();
    for (let i = 0; i < ops.fnArray.length; i++) {
      if (ops.fnArray[i] !== pdfjs.OPS.paintImageXObject) continue;
      const img = await page.objs.get(ops.argsArray[i][0]);
      const channels = img.kind === 3 ? 4 : 3;
      const raw = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length);
      const file = path.join(SOURCE, `page-${n}.png`);
      await sharp(raw, { raw: { width: img.width, height: img.height, channels } })
        .png().toFile(file);
      console.log(`source page ${n}: ${img.width}x${img.height}`);

      const master = path.join(OUT, `page-${n}-8k.png`);
      const height = Math.round((img.height / img.width) * TARGET_WIDTH);
      await sharp(file)
        .resize({ width: TARGET_WIDTH, height, kernel: 'lanczos3' })
        .sharpen({ sigma: 0.8, m1: 0.6, m2: 1.4 })
        .png({ compressionLevel: 9, palette: false })
        .toFile(master);
      console.log(`8K master page ${n}: ${TARGET_WIDTH}x${height} -> ${master}`);
    }
  }
}

function trace(buffer: Buffer, opts: Record<string, unknown>): Promise<string> {
  return new Promise((resolve, reject) => {
    potrace.trace(buffer, opts, (err: Error | null, svg: string) => {
      if (err) reject(err); else resolve(svg);
    });
  });
}

async function buildIcons(manifest: Manifest) {
  const thumbs: Buffer[] = [];
  for (const icon of manifest.icons) {
    const src = path.join(SOURCE, `page-${icon.page}.png`);
    const [left, top, width, height] = icon.box;
    const crop = await sharp(src).extract({ left, top, width, height }).toBuffer();

    // Otsu threshold, then pick the smaller luminance class as the subject.
    // Works for gold-on-dark and black-on-pink crops without per-icon tuning.
    const { data: grey } = await sharp(crop).greyscale().removeAlpha()
      .raw().toBuffer({ resolveWithObject: true });
    const hist = new Uint32Array(256);
    for (let i = 0; i < grey.length; i++) hist[grey[i]]++;
    const total = grey.length;
    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];
    let wB = 0, wF = 0, sumB = 0, best = -1, otsu = 0;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; wF = total - wB;
      if (!wB || !wF) continue;
      sumB += t * hist[t];
      const mB = sumB / wB, mF = (sum - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; otsu = t; }
    }
    let brightCount = 0;
    for (let i = 0; i < grey.length; i++) if (grey[i] > otsu) brightCount++;
    const foregroundIsBright = brightCount < total - brightCount;
    const maskRaw = Buffer.alloc(grey.length);
    for (let i = 0; i < grey.length; i++) {
      const bright = grey[i] > otsu;
      maskRaw[i] = bright === foregroundIsBright ? 0 : 255;
    }
    const mask = await sharp(maskRaw, { raw: { width, height, channels: 1 } })
      .png().toBuffer();
    await fs.writeFile(path.join(MASKS, `${icon.id}.png`), mask);

    const rawSvg = await trace(mask, {
      turdSize: 12,
      turnPolicy: 'minority',
      alphaMax: 1,
      optCurve: true,
      optTolerance: 0.28,
      background: 'transparent',
      color: '#d4af37',
      width,
      height,
    });
    const svg = optimize(rawSvg, {
      multipass: true,
      floatPrecision: 2,
      plugins: ['preset-default'],
    }).data;
    await fs.writeFile(path.join(ICONS, `${icon.id}.svg`), svg);

    thumbs.push(await sharp(Buffer.from(svg))
      .resize({ width: 150, height: 150, fit: 'inside', background: '#1a1a1a' })
      .png().toBuffer());
    console.log(`icon ${icon.id}: ${svg.length} bytes`);
  }

  const cols = 8;
  const cell = 160;
  const rows = Math.ceil(thumbs.length / cols);
  const composites = await Promise.all(thumbs.map((buf, i) => ({
    input: buf,
    left: (i % cols) * cell + 5,
    top: Math.floor(i / cols) * cell + 5,
  })));
  await sharp({
    create: { width: cols * cell, height: rows * cell, channels: 4, background: '#101010' },
  }).composite(composites).png().toFile(path.join(ASSETS, 'icon-contact-sheet.png'));
  console.log(`contact sheet: ${cols * cell}x${rows * cell}`);
}

async function main() {
  await ensureDirs();
  if (process.env.SKIP_PAGES !== '1') await extractPages();
  const manifest = JSON.parse(await fs.readFile(path.join(ROOT, 'src', 'data', 'icons.json'), 'utf8')) as Manifest;
  await buildIcons(manifest);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
