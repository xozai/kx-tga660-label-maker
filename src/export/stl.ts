// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import type { TriMesh } from '../geometry/mesh.ts';

/** Binary STL. */
export function writeStl({ vertices, triangles }: TriMesh): Uint8Array {
  const count = triangles.length / 3;
  const out = new Uint8Array(84 + count * 50);
  const view = new DataView(out.buffer);
  view.setUint32(80, count, true);
  for (let t = 0; t < count; t++) {
    const [a, b, c] = [0, 1, 2].map((j) => {
      const i = triangles[t * 3 + j]! * 3;
      return [vertices[i]!, vertices[i + 1]!, vertices[i + 2]!] as const;
    }) as [V3, V3, V3];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    const len = Math.hypot(...n) || 1;
    [n[0] / len, n[1] / len, n[2] / len, ...a, ...b, ...c].forEach((value, i) =>
      view.setFloat32(84 + t * 50 + i * 4, value, true),
    );
  }
  return out;
}

type V3 = readonly [number, number, number];

/** Read a binary STL, merging identical vertices so the result is indexed. */
export function readStl(data: Uint8Array): TriMesh {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const count = view.getUint32(80, true);
  if (data.byteLength !== 84 + count * 50) throw new Error('Not a binary STL file');
  const seen = new Map<string, number>();
  const vertices: number[] = [];
  const triangles = new Uint32Array(count * 3);
  for (let t = 0; t < count; t++)
    for (let j = 0; j < 3; j++) {
      const at = 84 + t * 50 + 12 + j * 12;
      const p = [0, 4, 8].map((o) => view.getFloat32(at + o, true));
      const key = p.join();
      let index = seen.get(key);
      if (index === undefined) {
        index = vertices.length / 3;
        seen.set(key, index);
        vertices.push(...p);
      }
      triangles[t * 3 + j] = index;
    }
  return { vertices: Float64Array.from(vertices), triangles };
}
