// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import type { TriMesh } from '../src/geometry/mesh.ts';

/** Edges that are not shared by exactly two triangles with opposite directions. */
export function badEdges({ triangles }: TriMesh): number {
  const edges = new Map<string, number>();
  for (let t = 0; t < triangles.length; t += 3)
    for (let j = 0; j < 3; j++) {
      const key = `${triangles[t + j]}>${triangles[t + ((j + 1) % 3)]}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  let bad = 0;
  for (const [key, n] of edges) {
    const [a, b] = key.split('>');
    if (n !== 1 || edges.get(`${b}>${a}`) !== 1) bad++;
  }
  return bad;
}

export function volume({ vertices: v, triangles }: TriMesh): number {
  let total = 0;
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [triangles[t]! * 3, triangles[t + 1]! * 3, triangles[t + 2]! * 3];
    total +=
      v[a]! * (v[b + 1]! * v[c + 2]! - v[b + 2]! * v[c + 1]!) -
      v[a + 1]! * (v[b]! * v[c + 2]! - v[b + 2]! * v[c]!) +
      v[a + 2]! * (v[b]! * v[c + 1]! - v[b + 1]! * v[c]!);
  }
  return total / 6;
}

export function bounds({ vertices }: TriMesh) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  vertices.forEach((value, i) => {
    lo[i % 3] = Math.min(lo[i % 3]!, value);
    hi[i % 3] = Math.max(hi[i % 3]!, value);
  });
  return { lo, hi };
}
