// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ManifoldToplevel } from 'manifold-3d';
import { defaultDesign, parseDesign, type Design } from '../src/design.ts';
import { parseFont, type LoadedFont } from '../src/geometry/font.ts';
import { buildLabel } from '../src/geometry/label.ts';
import { layout, type Layout } from '../src/geometry/layout.ts';
import { loadKernel } from '../src/geometry/manifold.ts';
import { badEdges, bounds, volume } from './helpers.ts';

const load = (file: string) => {
  const data = readFileSync(new URL(`../public/fonts/${file}`, import.meta.url));
  return parseFont(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);
};
let k: ManifoldToplevel;
let font: LoadedFont;
beforeAll(async () => {
  k = await loadKernel();
  font = load('texgyreheroscn-bold.otf');
});

const design = (entries: [string, string][], extra: Partial<Design> = {}): Design => ({
  ...defaultDesign(),
  entries: entries.map(([name, number]) => ({ name, number })),
  ...extra,
});
const many = (n: number) => design(Array.from({ length: n }, () => ['Alex', '555-010-0123']));
const errors = (l: Layout) => l.issues.filter((i) => i.level === 'error').map((i) => i.message);
const inside = (l: Layout) => {
  for (const { box } of l.lines) {
    expect(box.x0).toBeGreaterThanOrEqual(-16.2 - 1e-3);
    expect(box.x1).toBeLessThanOrEqual(16.2 + 1e-3);
    expect(box.y0).toBeGreaterThanOrEqual(-33.25 - 1e-3);
    expect(box.y1).toBeLessThanOrEqual(33.25 + 1e-3);
  }
};

describe('golden: five entries at default settings', () => {
  // Positions computed by build_label() in the reference, relative to the plate centre.
  it('reproduces the reference layout', () => {
    const laid = layout(k, font, defaultDesign());
    expect(errors(laid)).toEqual([]);
    laid.lines.forEach((line) => {
      const first = line.kind === 'name' ? 29.7 : 23.3;
      expect(line.baseline).toBeCloseTo(first - 14.1 * line.entry, 6);
      expect(line.cap).toBe(line.kind === 'name' ? 3.4 : 4.4);
      expect((line.box.x0 + line.box.x1) / 2).toBeCloseTo(0, 6);
    });
    expect(laid.lines).toHaveLength(10);
    const bars = laid.separators.map((s) => [s.x0, s.x1, +((s.y0 + s.y1) / 2).toFixed(4), +(s.y1 - s.y0).toFixed(4)]);
    expect(bars).toEqual([21.15, 7.05, -7.05, -21.15].map((y) => [-15.5, 15.5, y, 0.6]));
  });
});

describe('auto-fit', () => {
  it.each([1, 2, 3, 4, 5, 6])('%i entries stay inside the safe area', (n) => {
    const laid = layout(k, font, many(n));
    expect(errors(laid)).toEqual([]);
    inside(laid);
  });
  it('shrinks six entries to about 79%', () => {
    const laid = layout(k, font, many(6));
    expect(laid.lines.find((l) => l.kind === 'name')!.cap).toBeCloseTo(3.4 * (7.75 / 9.8), 1);
  });
  it('shrinks an over-wide line and reports its size', () => {
    const laid = layout(k, font, design([['Bartholomew Featherstonehaugh', '555-010-0123']]));
    const [name] = laid.lines;
    expect(name!.cap).toBeLessThan(3.4);
    expect(name!.box.x1 - name!.box.x0).toBeLessThanOrEqual(32.4);
    expect(errors(laid)).toEqual([]);
  });
  it('keeps an accented capital in the first row inside the margin without shrinking it', () => {
    const laid = layout(k, font, { ...many(5), entries: many(5).entries.map((e) => ({ ...e, name: 'Émile' })) });
    expect(errors(laid)).toEqual([]);
    inside(laid);
    expect(laid.lines[0]!.cap).toBe(3.4);
    expect(laid.lines[0]!.baseline).toBeLessThan(29.7);
  });
  it('when off, blocks export instead', () => {
    const laid = layout(k, font, { ...many(6), autoFit: false });
    expect(errors(laid).length).toBeGreaterThan(0);
    expect(() => buildLabel(k, laid)).toThrow();
  });
});

describe('validation', () => {
  it('flags overlapping lines', () => {
    const d = many(5);
    d.entries[1]!.nameCap = 9;
    const laid = layout(k, font, { ...d, autoFit: false });
    expect(errors(laid).join()).toMatch(/overlaps/);
  });
  it('warns about small and thin text', () => {
    const small = layout(k, font, { ...many(2), nameCap: 1.8, numberCap: 1.8 });
    const messages = small.issues.map((i) => i.message).join();
    expect(messages).toMatch(/hard to read/);
    expect(messages).toMatch(/thinner/);
  });
  it('does not call full-size digits thin', () => {
    const laid = layout(k, font, design([['', '555-010-0123']]));
    expect(laid.issues).toEqual([]);
  });
  it('warns about characters the font lacks', () => {
    const laid = layout(k, font, design([['Alex 中', '555-010-0123']]));
    expect(laid.issues.map((i) => i.message).join()).toMatch(/no 中/);
  });
  it('rejects a label with no text', () => {
    expect(errors(layout(k, font, design([['', '']])))).toContain('There is no text to print.');
  });
});

describe.each(['texgyreheroscn-bold.otf', 'BarlowCondensed-Bold.ttf', 'PTSansNarrow-Bold.ttf'])('meshes with %s', (file) => {
  it('are watertight, sum to the plate and measure 38.0 x 70.5 x 0.6', () => {
    const laid = layout(k, load(file), defaultDesign());
    expect(errors(laid)).toEqual([]);
    inside(laid);
    const { body, text } = buildLabel(k, laid);
    expect(badEdges(body)).toBe(0);
    expect(badEdges(text)).toBe(0);
    expect(volume(body) + volume(text)).toBeCloseTo(1606.882, 1);
    const b = bounds(body);
    [38, 70.5, 0.6].forEach((size, i) => expect(b.hi[i]! - b.lo[i]!).toBeCloseTo(size, 5));
  });
});

describe('mirroring', () => {
  it('puts the text on the print face mirrored in X', () => {
    const laid = layout(k, font, design([['L', '']], { separators: false }));
    const { text } = buildLabel(k, laid);
    // "L" has its heavy upright on the left as read, so on the right when mirrored.
    let sum = 0;
    let count = 0;
    for (let i = 0; i < text.vertices.length; i += 3) {
      sum += text.vertices[i]!;
      count++;
    }
    const read = laid.lines[0]!.polygons.flat();
    const readMean = read.reduce((a, p) => a + p[0], 0) / read.length;
    expect(Math.sign(sum / count)).toBe(-Math.sign(readMean));
  });
});

describe('design files', () => {
  it('round-trips', () => {
    expect(parseDesign(JSON.stringify(defaultDesign()))).toEqual(defaultDesign());
  });
  it.each(['nope', '[]', '{"version":2}', JSON.stringify({ ...defaultDesign(), entries: [] })])('rejects %s', (bad) => {
    expect(() => parseDesign(bad)).toThrow(/design file/);
  });
});
