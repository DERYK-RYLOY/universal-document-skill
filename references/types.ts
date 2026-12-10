/**
 * Universal document reconstruction types.
 * All coordinates are NATIVE source-image pixels. Scaling happens only at export.
 */
export type PageNumber = number;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextNode {
  id: string;
  text: string;
  box: Box;
  size: number;
  align?: 'start' | 'middle' | 'end';
  fill?: string;
  family?: 'display' | 'body' | 'mono' | string;
  tracking?: number;
  italic?: boolean;
  weight?: number;
  rotate?: number;
  // provenance — HR-5
  source?: string;
  confidence?: 'high' | 'medium' | 'low';
  status?: 'verified' | 'uncertain' | 'illegible';
  method?: 'native-text' | 'vision' | 'vision+ocr-crosschecked';
  note?: string;
}

export type GeometryNode =
  | { kind: 'rect'; box: Box; fill?: string; stroke?: string; strokeWidth?: number; opacity?: number; rx?: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; stroke?: string; strokeWidth?: number; opacity?: number; dash?: string }
  | { kind: 'polygon'; points: [number, number][]; fill?: string; stroke?: string; strokeWidth?: number; opacity?: number }
  | { kind: 'circle'; cx: number; cy: number; r: number; fill?: string; stroke?: string; strokeWidth?: number; opacity?: number }
  | { kind: 'path'; d: string; fill?: string; stroke?: string; strokeWidth?: number; opacity?: number }
  | { kind: 'raw'; svg: string };

export interface ImageNode {
  id: string;
  box: Box;
  file: string;
  preserveAspectRatio?: string;
  opacity?: number;
}

export interface IconDefinition {
  id: string;
  label: string;
  box: Box;
  page: number;
  source: 'traced' | 'vector' | 'raster';
  file: string;
  note?: string;
}

export interface DiagramNode {
  id: string;
  label: string;
  box: Box;
}

export interface DiagramEdge {
  from: string;
  to: string;
  dashed?: boolean;
}

export interface DiagramDefinition {
  id: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

export interface PageDefinition {
  number: number;
  width: number;
  height: number;
  nodes: TextNode[];
  geometry: GeometryNode[];
  images: ImageNode[];
  diagrams: DiagramDefinition[];
  icons: IconDefinition[];
  raster: string;
  method?: 'image-only' | 'native-text' | 'hybrid' | 'vector-native';
  note?: string;
}

export interface TileDefinition {
  id: string;
  row: number;
  col: number;
  box: [number, number, number, number];  // native-space [x, y, w, h]
  file?: string;
}

export interface TileManifest {
  page: number;
  native?: { width: number; height: number };
  image?: string;
  tileSize: number;
  overlap: number;
  step?: number;
  tiles: TileDefinition[];
}

export interface ExportOptions {
  width: number;
  height?: number;
  format: 'png' | 'svg' | 'pdf' | 'all';
  page: number | 'all';
  mode: 'fidelity' | 'vector';
  outDir: string;
}
