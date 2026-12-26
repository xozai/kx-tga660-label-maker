// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import * as opentype from 'opentype.js';
import type { Point } from './mesh.ts';

export interface LoadedFont {
  /**
   * Outlines of one line, grouped per glyph, in mm with y up. The baseline is
   * y = 0 and `cap` is the height of a capital H.
   */
  glyphs(text: string, cap: number): Point[][][];
  missing(text: string): string[];
}

const STEPS = 8;

export function parseFont(buffer: ArrayBuffer): LoadedFont {
  const font = opentype.parse(buffer);
  const h = font.charToGlyphIndex('H') ? font.charToGlyph('H').getBoundingBox() : undefined;
  const capUnits = h ? h.y2 - h.y1 : font.tables.os2?.sCapHeight;
  if (!capUnits) throw new Error('This font has no capital H to size text by.');

  return {
    glyphs(text, cap) {
      const size = (cap / capUnits) * font.unitsPerEm;
      const paths = font.getPaths(text, 0, 0, size, { kerning: true, features: { liga: false, rlig: false } });
      return paths.map(({ commands }) => {
        const contours: Point[][] = [];
        let current: Point[] = [];
        let [px, py] = [0, 0];
        const add = (x: number, y: number) => {
          current.push([x, -y]);
          [px, py] = [x, y];
        };
        const close = () => {
          const first = current[0];
          const last = current.at(-1);
          if (first && last && current.length > 1 && Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6)
            current.pop();
          if (current.length >= 3) contours.push(current);
          current = [];
        };
        for (const c of commands) {
          if (c.type === 'Z') close();
          else if (c.type === 'M') {
            close();
            add(c.x!, c.y!);
          } else if (c.type === 'L') add(c.x!, c.y!);
          else {
            const [x0, y0] = [px, py];
            for (let i = 1; i <= STEPS; i++) {
              const t = i / STEPS;
              const u = 1 - t;
              if (c.type === 'Q')
                add(u * u * x0 + 2 * u * t * c.x1! + t * t * c.x!, u * u * y0 + 2 * u * t * c.y1! + t * t * c.y!);
              else
                add(
                  u ** 3 * x0 + 3 * u * u * t * c.x1! + 3 * u * t * t * c.x2! + t ** 3 * c.x!,
                  u ** 3 * y0 + 3 * u * u * t * c.y1! + 3 * u * t * t * c.y2! + t ** 3 * c.y!,
                );
            }
          }
        }
        close();
        return contours;
      });
    },
    missing(text) {
      return [...new Set([...text].filter((c) => c.trim() && !font.charToGlyphIndex(c)))];
    },
  };
}
