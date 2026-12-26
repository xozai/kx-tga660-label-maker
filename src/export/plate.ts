// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

// What goes on the build plate for the two export choices.
import type { TriMesh } from '../geometry/mesh.ts';
import type { PlateObject } from './threemf.ts';

const label = (body: TriMesh, text: TriMesh, at: [number, number]): PlateObject => ({
  name: 'Label',
  at,
  parts: [
    { name: 'Label body (black)', mesh: body, filament: 1 },
    { name: 'Label text (white)', mesh: text, filament: 2 },
  ],
});

export const labelOnly = (body: TriMesh, text: TriMesh): PlateObject[] => [label(body, text, [128, 128])];

/** `sleeve` is the unmodified STL; here it is only moved so it is centred and sits on z = 0. */
export function labelAndSleeve(body: TriMesh, text: TriMesh, sleeve: TriMesh): PlateObject[] {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  sleeve.vertices.forEach((v, i) => {
    lo[i % 3] = Math.min(lo[i % 3]!, v);
    hi[i % 3] = Math.max(hi[i % 3]!, v);
  });
  const shift = [-(lo[0]! + hi[0]!) / 2, -(lo[1]! + hi[1]!) / 2, -lo[2]!];
  const moved = { vertices: sleeve.vertices.map((v, i) => v + shift[i % 3]!), triangles: sleeve.triangles };
  return [
    { name: 'Sleeve', at: [98, 128], parts: [{ name: 'Sleeve (black)', mesh: moved, filament: 1 }] },
    label(body, text, [160, 128]),
  ];
}
