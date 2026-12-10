import fs from 'node:fs';
import path from 'node:path';
import type { GeometryNode, PageDefinition } from './types';
import { esc, svgDoc, textNode } from './svg';

const n = (v: number) => v.toFixed(2);

/** GeometryNode → SVG element. `raw` is emitted by the caller first. */
export function geometryNode(g: GeometryNode): string {
  switch (g.kind) {
    case 'rect':
      return `<rect x="${n(g.box.x)}" y="${n(g.box.y)}" width="${n(g.box.w)}" height="${n(g.box.h)}"`
        + `${g.rx ? ` rx="${n(g.rx)}"` : ''} fill="${g.fill ?? 'none'}" stroke="${g.stroke ?? 'none'}"`
        + ` stroke-width="${g.strokeWidth ?? 0}" opacity="${g.opacity ?? 1}"/>`;
    case 'line':
      return `<line x1="${n(g.x1)}" y1="${n(g.y1)}" x2="${n(g.x2)}" y2="${n(g.y2)}"`
        + ` stroke="${g.stroke ?? '#333'}" stroke-width="${g.strokeWidth ?? 1}"`
        + `${g.dash ? ` stroke-dasharray="${g.dash}"` : ''} opacity="${g.opacity ?? 1}"/>`;
    case 'polygon':
      return `<polygon points="${g.points.map(p => `${n(p[0])},${n(p[1])}`).join(' ')}"`
        + ` fill="${g.fill ?? 'none'}" stroke="${g.stroke ?? 'none'}"`
        + ` stroke-width="${g.strokeWidth ?? 0}" opacity="${g.opacity ?? 1}"/>`;
    case 'circle':
      return `<circle cx="${n(g.cx)}" cy="${n(g.cy)}" r="${n(g.r)}" fill="${g.fill ?? 'none'}"`
        + ` stroke="${g.stroke ?? 'none'}" stroke-width="${g.strokeWidth ?? 0}" opacity="${g.opacity ?? 1}"/>`;
    case 'path':
      return `<path d="${esc(g.d)}" fill="${g.fill ?? 'none'}" stroke="${g.stroke ?? 'none'}"`
        + ` stroke-width="${g.strokeWidth ?? 0}" opacity="${g.opacity ?? 1}"/>`;
    case 'raw':
      return g.svg;
  }
}

function imageLayer(page: PageDefinition): string {
  return page.images.map((img) => {
    const abs = path.resolve(process.cwd(), img.file);
    if (!fs.existsSync(abs)) { console.warn(`missing image: ${img.file}`); return ''; }
    const b64 = fs.readFileSync(abs).toString('base64');
    const { x, y, w, h } = img.box;
    return `<image x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"`
      + ` href="data:image/png;base64,${b64}"`
      + ` preserveAspectRatio="${img.preserveAspectRatio ?? 'xMidYMid meet'}"`
      + ` opacity="${img.opacity ?? 1}"/>`;
  }).join('');
}

function iconLayer(page: PageDefinition): string {
  return page.icons.map((icon) => {
    const abs = path.resolve(process.cwd(), icon.file);
    if (!fs.existsSync(abs)) { console.warn(`missing icon: ${icon.file}`); return ''; }
    const mime = icon.source === 'raster' ? 'image/png' : 'image/svg+xml';
    const b64 = fs.readFileSync(abs).toString('base64');
    const { x, y, w, h } = icon.box;
    return `<image x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" `
      + `href="data:${mime};base64,${b64}" preserveAspectRatio="xMidYMid meet"/>`;
  }).join('');
}

function diagramLayer(page: PageDefinition): string {
  return page.diagrams.map((d) => {
    const byId = new Map(d.nodes.map(node => [node.id, node]));
    const lines = d.edges.map((e) => {
      const a = byId.get(e.from), b = byId.get(e.to);
      if (!a || !b) return '';
      const ax = a.box.x + a.box.w / 2, ay = a.box.y + a.box.h / 2;
      const bx = b.box.x + b.box.w / 2, by = b.box.y + b.box.h / 2;
      return `<line x1="${n(ax)}" y1="${n(ay)}" x2="${n(bx)}" y2="${n(by)}" stroke="#333"`
        + ` stroke-width="2"${e.dashed ? ' stroke-dasharray="8 6"' : ''}/>`;
    }).join('');
    const boxes = d.nodes.map(node =>
      `<rect x="${n(node.box.x)}" y="${n(node.box.y)}" width="${n(node.box.w)}"`
      + ` height="${n(node.box.h)}" fill="none" stroke="#333" stroke-width="2"/>`
      + textNode({ id: node.id, text: node.label, box: node.box, size: 16, align: 'middle' })
    ).join('');
    return lines + boxes;
  }).join('');
}

/** Exact pixels: the native raster, embedded once. No live text. */
export function renderFidelity(page: PageDefinition): string {
  const abs = path.resolve(process.cwd(), page.raster);
  const href = `data:image/png;base64,${fs.readFileSync(abs).toString('base64')}`;
  return svgDoc(page.width, page.height,
    `<image x="0" y="0" width="${page.width}" height="${page.height}" href="${href}"/>`);
}

/** Editable reconstruction: geometry → images → icons → text → diagrams. */
export function renderVector(page: PageDefinition): string {
  const raw = page.geometry.filter(g => g.kind === 'raw').map(geometryNode).join('');
  const rest = page.geometry.filter(g => g.kind !== 'raw').map(geometryNode).join('');
  const body = raw + rest + imageLayer(page) + iconLayer(page)
    + page.nodes.map(textNode).join('') + diagramLayer(page);
  return svgDoc(page.width, page.height, body);
}

export const render = (page: PageDefinition, mode: 'fidelity' | 'vector'): string =>
  mode === 'fidelity' ? renderFidelity(page) : renderVector(page);
