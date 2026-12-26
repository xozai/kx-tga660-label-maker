// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

// The label as read on the phone (unmirrored), with the rail window and safe area.
import { EDGE, PLATE_L, PLATE_R, PLATE_W, SAFE_W, WINDOW_W } from '../geometry/constants.ts';
import type { Layout } from '../geometry/layout.ts';
import type { Point } from '../geometry/mesh.ts';

const NS = 'http://www.w3.org/2000/svg';

function el(name: string, attributes: Record<string, string | number>) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

const path = (polygons: Point[][]) =>
  polygons.map((p) => `M${p.map(([x, y]) => `${x.toFixed(3)} ${(-y).toFixed(3)}`).join('L')}Z`).join('');

export function drawPreview(host: HTMLElement, laid: Layout, textColor: string, bodyColor: string) {
  const svg = el('svg', {
    viewBox: `${-PLATE_W / 2 - 1} ${-PLATE_L / 2 - 1} ${PLATE_W + 2} ${PLATE_L + 2}`,
    role: 'img',
    'aria-label': 'Label preview',
  });
  svg.append(el('rect', { x: -PLATE_W / 2, y: -PLATE_L / 2, width: PLATE_W, height: PLATE_L, rx: PLATE_R, fill: bodyColor }));
  const bad = new Set(laid.issues.filter((i) => i.level === 'error').map((i) => i.entry));
  for (const line of laid.lines)
    svg.append(el('path', { d: path(line.polygons), fill: bad.has(line.entry) ? '#ef4444' : textColor }));
  for (const s of laid.separators)
    svg.append(el('rect', { x: s.x0, y: -s.y1, width: s.x1 - s.x0, height: s.y1 - s.y0, fill: textColor }));
  // the strips hidden under the sleeve rails
  for (const x of [-PLATE_W / 2, WINDOW_W / 2])
    svg.append(el('rect', { x, y: -PLATE_L / 2, width: (PLATE_W - WINDOW_W) / 2, height: PLATE_L, fill: '#8888', 'data-rail': '' }));
  svg.append(
    el('rect', {
      x: -SAFE_W / 2,
      y: -PLATE_L / 2 + EDGE,
      width: SAFE_W,
      height: PLATE_L - 2 * EDGE,
      fill: 'none',
      stroke: '#3b82f6',
      'stroke-width': 0.15,
      'stroke-dasharray': '0.8 0.6',
    }),
  );
  host.replaceChildren(svg);
}
