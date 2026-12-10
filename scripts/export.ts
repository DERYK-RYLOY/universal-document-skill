/**
 * Universal 8K export pipeline.
 * Usage:
 *   npx tsx scripts/export.ts --document src/document.ts \
 *     --width 7680 --format all --mode fidelity --page all --out assets/out
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { Resvg } from '@resvg/resvg-js';
import { PDFDocument } from 'pdf-lib';
import type { ExportOptions, PageDefinition } from '../references/types';
import { render } from '../references/render';

function arg(name: string, fallback: string): string {
  const flag = `--${name}`;
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

async function loadPages(file: string): Promise<PageDefinition[]> {
  const abs = path.resolve(process.cwd(), file);
  const mod = await import(pathToFileURL(abs).href);
  if (Array.isArray(mod.pages)) return mod.pages as PageDefinition[];
  throw new Error(`${file} must export a pages: PageDefinition[] array`);
}

async function toPng(page: PageDefinition, opts: ExportOptions, svg: string): Promise<Buffer> {
  if (opts.mode === 'fidelity') {
    const master = path.resolve(process.cwd(), `assets/out/page-${page.number}-8k.png`);
    const bytes = await fs.readFile(master);
    if (opts.width === page.width) return bytes;
    return sharp(bytes).resize({ width: opts.width, kernel: 'lanczos3' }).png().toBuffer();
  }
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: opts.width },
    font: { loadSystemFonts: true, defaultFontFamily: 'Arial' },
    imageRendering: 1,
    shapeRendering: 2,
    textRendering: 1,
  });
  return Buffer.from(resvg.render().asPng());
}

async function writePdf(buffers: Buffer[], target: string): Promise<void> {
  const pdf = await PDFDocument.create();
  for (const png of buffers) {
    const image = await pdf.embedPng(png);
    const p = pdf.addPage([image.width, image.height]);
    p.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }
  await fs.writeFile(target, await pdf.save({ useObjectStreams: true }));
}

export async function runExport(opts: ExportOptions, pages: PageDefinition[]): Promise<string[]> {
  await fs.mkdir(opts.outDir, { recursive: true });
  const selected = opts.page === 'all' ? pages : pages.filter(p => p.number === opts.page);
  if (!selected.length) throw new Error(`no page ${opts.page} in document`);

  const written: string[] = [];
  const pngs: Buffer[] = [];

  for (const page of selected) {
    const svg = render(page, opts.mode);
    const height = opts.height ?? Math.round((page.height / page.width) * opts.width);
    const png = await toPng(page, opts, svg);
    pngs.push(png);

    if (opts.format === 'png' || opts.format === 'all') {
      const file = path.join(opts.outDir, `page-${page.number}-${opts.mode}-${opts.width}px.png`);
      await fs.writeFile(file, png);
      written.push(file);
      console.log(`PNG  ${page.number} [${opts.mode}]: ${file} (${opts.width}x${height})`);
    }
    if (opts.format === 'svg' || opts.format === 'all') {
      const file = path.join(opts.outDir, `page-${page.number}-${opts.mode}.svg`);
      await fs.writeFile(file, svg);
      written.push(file);
      console.log(`SVG  ${page.number} [${opts.mode}]: ${file}`);
    }
  }

  if (opts.format === 'pdf' || opts.format === 'all') {
    const file = path.join(opts.outDir, `document-${opts.mode}-${opts.width}px.pdf`);
    await writePdf(pngs, file);
    written.push(file);
    console.log(`PDF  [${opts.mode}]: ${file}`);
  }
  return written;
}

const opts: ExportOptions = {
  width: Number(arg('width', '7680')),
  height: arg('height', '') ? Number(arg('height', '')) : undefined,
  format: arg('format', 'all') as ExportOptions['format'],
  page: arg('page', 'all') === 'all' ? 'all' : Number(arg('page', 'all')),
  mode: arg('mode', 'fidelity') as ExportOptions['mode'],
  outDir: path.resolve(process.cwd(), arg('out', 'assets/out')),
};

const pages = await loadPages(arg('document', 'src/document.ts'));
await runExport(opts, pages);
