// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { strFromU8, unzipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ManifoldToplevel } from 'manifold-3d';
import { loadKernel } from '../src/geometry/manifold.ts';
import { labelMeshes } from '../src/geometry/mesh.ts';
import { readStl, writeStl } from '../src/export/stl.ts';
import { write3mf } from '../src/export/threemf.ts';
import { labelAndSleeve, labelOnly } from '../src/export/plate.ts';
import { badEdges, bounds, volume } from './helpers.ts';

const sleeveBytes = readFileSync(new URL('../public/sleeve-curved-v2.stl', import.meta.url));
let k: ManifoldToplevel;
beforeAll(async () => {
  k = await loadKernel();
});

const sample = () => {
  const ink = new k.CrossSection([[[-10, -5], [10, -5], [10, 0], [-5, 0], [-5, 20], [-10, 20]]]);
  return labelMeshes(k, ink);
};

describe('label meshes', () => {
  it('are watertight and together equal the plate', () => {
    const { body, text } = sample();
    expect(badEdges(body)).toBe(0);
    expect(badEdges(text)).toBe(0);
    // rounded plate, corners approximated by 16 segments
    expect(volume(body) + volume(text)).toBeCloseTo((38 * 70.5 - (4 - Math.PI)) * 0.6, 1);
  });
  it('measure exactly 38.0 x 70.5 x 0.6 with text in the first 0.2', () => {
    const { body, text } = sample();
    const b = bounds(body);
    [-19, -35.25, 0].forEach((v, i) => expect(b.lo[i]).toBeCloseTo(v, 5));
    [19, 35.25, 0.6].forEach((v, i) => expect(b.hi[i]).toBeCloseTo(v, 5));
    expect(bounds(text).lo[2]).toBeCloseTo(0, 6);
    expect(bounds(text).hi[2]).toBeCloseTo(0.2, 6);
  });
});

describe('sleeve asset', () => {
  it('is byte-for-byte the supplied file', () => {
    expect(createHash('sha256').update(sleeveBytes).digest('hex')).toBe(
      'fb19515270b57c87be7135242cd04573399424876b6fd830bb8784fdc0bb8006',
    );
  });
  it('reads as a watertight mesh', () => {
    expect(badEdges(readStl(sleeveBytes))).toBe(0);
  });
});

describe('STL', () => {
  it('round-trips and stays watertight', () => {
    const { text } = sample();
    const back = readStl(writeStl(text));
    expect(badEdges(back)).toBe(0);
    expect(volume(back)).toBeCloseTo(volume(text), 3);
  });
});

describe('3MF', () => {
  const unzip = (data: Uint8Array) =>
    Object.fromEntries(Object.entries(unzipSync(data)).map(([n, d]) => [n, strFromU8(d)]));

  it('contains exactly the four expected files', () => {
    const { body, text } = sample();
    expect(Object.keys(unzip(write3mf(labelOnly(body, text)))).sort()).toEqual([
      '3D/3dmodel.model',
      'Metadata/model_settings.config',
      '[Content_Types].xml',
      '_rels/.rels',
    ]);
  });
  it('puts sleeve, body and text on the right filaments and positions', () => {
    const { body, text } = sample();
    const files = unzip(write3mf(labelAndSleeve(body, text, readStl(sleeveBytes))));
    const config = files['Metadata/model_settings.config']!;
    const parts = [...config.matchAll(/<part id="(\d+)"[\s\S]*?"name" value="([^"]*)"[\s\S]*?"extruder" value="(\d)"/g)];
    expect(parts.map((m) => m.slice(1))).toEqual([
      ['1', 'Sleeve (black)', '1'],
      ['3', 'Label body (black)', '1'],
      ['4', 'Label text (white)', '2'],
    ]);
    const model = files['3D/3dmodel.model']!;
    expect(model).toContain('<metadata name="Application">BambuStudio-01.09.00.70</metadata>');
    expect(model).toContain('transform="1 0 0 0 1 0 0 0 1 98 128 0"');
    expect(model).toContain('transform="1 0 0 0 1 0 0 0 1 160 128 0"');
    expect(model.match(/<components>/g)).toHaveLength(2);
  });
});
