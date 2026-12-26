// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

// Port of build_label() from build_sleeve_v3.py, plus auto-fit and validation.
// Coordinates: mm, origin at the plate centre, y up, unmirrored (as read).
import type { CrossSection, ManifoldToplevel } from 'manifold-3d';
import type { Design } from '../design.ts';
import { EDGE, PLATE_L, SAFE_W, SEP_T, SEP_W } from './constants.ts';
import type { LoadedFont } from './font.ts';
import type { Point } from './mesh.ts';

const GAP = 2;
/** closest auto-fit may move a row toward a separator or row boundary */
const CLEAR = 0.3;
export const MIN_STROKE = 0.45;
export const MIN_CAP = 2.5;
/** area a part of a letter must lose to count as thinner than MIN_STROKE */
const THIN_AREA = 0.15;

export interface Box { x0: number; x1: number; y0: number; y1: number }

export interface Line {
  entry: number;
  kind: 'name' | 'number';
  text: string;
  requestedCap: number;
  cap: number;
  baseline: number;
  polygons: Point[][];
  box: Box;
}

export interface Issue {
  level: 'error' | 'warning';
  message: string;
  entry?: number;
}

export interface Layout {
  lines: Line[];
  separators: Box[];
  issues: Issue[];
}

const boxOf = (polygons: Point[][]): Box => {
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const polygon of polygons)
    for (const [x, y] of polygon) {
      box.x0 = Math.min(box.x0, x);
      box.x1 = Math.max(box.x1, x);
      box.y0 = Math.min(box.y0, y);
      box.y1 = Math.max(box.y1, y);
    }
  return box;
};

/** Outline of one line, centred on x = 0 by its ink, baseline at y = 0. */
function ink(k: ManifoldToplevel, font: LoadedFont, text: string, cap: number): Point[][] {
  const glyphs = font
    .glyphs(text, cap)
    .filter((contours) => contours.length)
    .map((contours) => k.CrossSection.nonZero(contours));
  if (!glyphs.length) return [];
  const all = k.CrossSection.union(glyphs);
  const polygons = all.toPolygons() as Point[][];
  for (const o of [all, ...glyphs]) o.delete();
  const { x0, x1 } = boxOf(polygons);
  const dx = -(x0 + x1) / 2;
  return polygons.map((p) => p.map(([x, y]): Point => [x + dx, y]));
}

const rect = ({ x0, x1, y0, y1 }: Box): Point[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Everything that gets printed, unmirrored. The caller must delete() it. */
export function inkSection(k: ManifoldToplevel, { lines, separators }: Layout): CrossSection {
  const parts = [...lines.map((l) => l.polygons), ...separators.map((s) => [rect(s)])]
    .filter((p) => p.length)
    .map((p) => new k.CrossSection(p));
  if (!parts.length) return new k.CrossSection([]);
  const all = k.CrossSection.union(parts);
  for (const p of parts) p.delete();
  return all;
}

export function layout(k: ManifoldToplevel, font: LoadedFont, design: Design): Layout {
  const n = design.entries.length;
  const pitch = PLATE_L / n;
  const issues: Issue[] = [];

  const rows = design.entries.map((e) => ({
    name: e.name.trim(),
    number: e.number.trim(),
    nameCap: e.nameCap ?? design.nameCap,
    numberCap: e.numberCap ?? design.numberCap,
  }));

  const lines: Line[] = [];
  rows.forEach((row, i) => {
    const top = PLATE_L / 2 - i * pitch;
    // A row too tall for its slot with 2 mm to spare each side is shrunk to fit.
    const scale = design.autoFit ? Math.min(1, (pitch - 2 * EDGE) / (row.nameCap + GAP + row.numberCap)) : 1;
    const block = (row.nameCap + GAP + row.numberCap) * scale;
    const pad = (pitch - block) / 2;

    const make = (kind: 'name' | 'number', requestedCap: number, baseline: number): Line | undefined => {
      const text = row[kind];
      if (!text) return undefined;
      const missing = font.missing(text);
      if (missing.length)
        issues.push({ level: 'warning', entry: i, message: `Entry ${i + 1} ${kind}: the font has no ${missing.join(' ')}` });
      let cap = requestedCap * scale;
      let polygons = ink(k, font, text, cap);
      if (!polygons.length) return undefined;
      const { x0, x1 } = boxOf(polygons);
      if (design.autoFit && x1 - x0 > SAFE_W) {
        cap *= (SAFE_W - 1e-4) / (x1 - x0);
        polygons = ink(k, font, text, cap);
      }
      polygons = polygons.map((p) => p.map(([x, y]): Point => [x, y + baseline]));
      return { entry: i, kind, text, requestedCap, cap, baseline, polygons, box: boxOf(polygons) };
    };

    const rowLines = [
      make('name', row.nameCap, top - pad - row.nameCap * scale),
      make('number', row.numberCap, top - pad - block),
    ].filter((l) => l !== undefined);

    if (design.autoFit && rowLines.length) fitEnds(rowLines, top, top - pitch, i === 0, i === n - 1);
    lines.push(...rowLines);
  });

  const separators: Box[] = design.separators
    ? Array.from({ length: n - 1 }, (_, i) => {
        const y = PLATE_L / 2 - (i + 1) * pitch;
        return { x0: -SEP_W / 2, x1: SEP_W / 2, y0: y - SEP_T / 2, y1: y + SEP_T / 2 };
      })
    : [];

  const result = { lines, separators, issues };
  validate(k, result);
  return result;
}

/**
 * Accents above the first row or descenders below the last one can cross the
 * end margin. Move the row inward if it has room, then shrink the line.
 */
function fitEnds(lines: Line[], top: number, bottom: number, first: boolean, last: boolean) {
  const limit = PLATE_L / 2 - EDGE;
  const high = Math.max(...lines.map((l) => l.box.y1));
  const low = Math.min(...lines.map((l) => l.box.y0));
  const clear = SEP_T / 2 + CLEAR;
  let dy = 0;
  if (first && high > limit) dy = -Math.min(high - limit, Math.max(0, low - (bottom + clear)));
  else if (last && low < -limit) dy = Math.min(-limit - low, Math.max(0, top - clear - high));
  for (const line of lines) {
    move(line, 1, dy);
    const above = line.box.y1 - line.baseline;
    const below = line.baseline - line.box.y0;
    let factor = 1;
    if (line.box.y1 > limit && above > 0) factor = Math.min(factor, (limit - line.baseline) / above);
    if (line.box.y0 < -limit && below > 0) factor = Math.min(factor, (line.baseline + limit) / below);
    if (factor < 1 && factor > 0) move(line, factor - 1e-5, 0);
  }
}

/** Scale a line about its baseline centre, then shift it vertically. */
function move(line: Line, factor: number, dy: number) {
  line.polygons = line.polygons.map((p) =>
    p.map(([x, y]): Point => [x * factor, line.baseline + (y - line.baseline) * factor + dy]),
  );
  line.baseline += dy;
  line.cap *= factor;
  line.box = boxOf(line.polygons);
}

function validate(k: ManifoldToplevel, { lines, separators, issues }: Layout) {
  const eps = 1e-3;
  const where = (l: Line) => `Entry ${l.entry + 1} ${l.kind}`;
  if (!lines.length) issues.push({ level: 'error', message: 'There is no text to print.' });

  const sections = lines.map((l) => new k.CrossSection(l.polygons));
  const bars = separators.map((s) => new k.CrossSection([rect(s)]));
  const touches = (a: CrossSection, b: CrossSection) => {
    const both = a.intersect(b);
    const hit = both.area() > 1e-4;
    both.delete();
    return hit;
  };

  const thin: string[] = [];
  lines.forEach((line, i) => {
    const { x0, x1, y0, y1 } = line.box;
    if (x0 < -SAFE_W / 2 - eps || x1 > SAFE_W / 2 + eps)
      issues.push({ level: 'error', entry: line.entry, message: `${where(line)} is wider than ${SAFE_W} mm.` });
    if (y0 < -PLATE_L / 2 + EDGE - eps || y1 > PLATE_L / 2 - EDGE + eps)
      issues.push({ level: 'error', entry: line.entry, message: `${where(line)} is closer than ${EDGE} mm to the end of the label.` });
    for (let j = i + 1; j < lines.length; j++)
      if (touches(sections[i]!, sections[j]!))
        issues.push({ level: 'error', entry: line.entry, message: `${where(line)} overlaps ${where(lines[j]!).toLowerCase()}.` });
    if (bars.some((bar) => touches(sections[i]!, bar)))
      issues.push({ level: 'error', entry: line.entry, message: `${where(line)} overlaps a separator line.` });

    if (line.cap < MIN_CAP - eps)
      issues.push({ level: 'warning', entry: line.entry, message: `${where(line)} is ${line.cap.toFixed(1)} mm tall; under ${MIN_CAP} mm is hard to read.` });
    if (hasThinStroke(sections[i]!)) thin.push(where(line).toLowerCase());
  });
  if (thin.length)
    issues.push({
      level: 'warning',
      message: `Some strokes are thinner than ${MIN_STROKE} mm and may print faintly: ${thin.join(', ')}. Larger text or another font can help.`,
    });
  for (const o of [...sections, ...bars]) o.delete();
}

/** Shrink then regrow by half the minimum width; whatever does not come back is too thin. */
function hasThinStroke(section: CrossSection): boolean {
  const eroded = section.offset(-MIN_STROKE / 2, 'Round', 2, 32);
  const opened = eroded.offset(MIN_STROKE / 2, 'Round', 2, 32);
  const lost = section.subtract(opened);
  const pieces = lost.decompose();
  const thin = pieces.some((p) => p.area() > THIN_AREA);
  for (const o of [eroded, opened, lost, ...pieces]) o.delete();
  return thin;
}
