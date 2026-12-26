// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import { INLAY, PLATE_L, PLATE_R, PLATE_T, PLATE_W } from './constants.ts';

export interface TriMesh {
  /** x, y, z triples */
  vertices: Float64Array;
  /** vertex indices, three per triangle, counter-clockwise from outside */
  triangles: Uint32Array;
}

export type Point = [number, number];

/** Plate outline centred on the origin. 16 segments per corner, as in the reference. */
export function plateOutline(segments = 16): Point[] {
  const hw = PLATE_W / 2 - PLATE_R;
  const hl = PLATE_L / 2 - PLATE_R;
  const centres: Point[] = [[hw, hl], [-hw, hl], [-hw, -hl], [hw, -hl]];
  return centres.flatMap(([cx, cy], quadrant) =>
    Array.from({ length: segments + 1 }, (_, i): Point => {
      const a = (quadrant + i / segments) * (Math.PI / 2);
      return [cx + PLATE_R * Math.cos(a), cy + PLATE_R * Math.sin(a)];
    }),
  );
}

export function toTriMesh(m: Manifold): TriMesh {
  const mesh = m.getMesh();
  const n = mesh.vertProperties.length / mesh.numProp;
  const vertices = new Float64Array(n * 3);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) vertices[i * 3 + k] = mesh.vertProperties[i * mesh.numProp + k]!;
  return { vertices, triangles: Uint32Array.from(mesh.triVerts) };
}

/**
 * Split the plate into "body" and "text". `ink` is in print coordinates
 * (already mirrored in X) with the origin at the plate centre.
 */
export function labelMeshes(k: ManifoldToplevel, ink: CrossSection): { body: TriMesh; text: TriMesh } {
  const outline = new k.CrossSection([plateOutline()]);
  const plate = outline.extrude(PLATE_T);
  const column = ink.extrude(INLAY * 2);
  const tool = column.translate(0, 0, -INLAY);
  const body = plate.subtract(tool);
  const text = plate.intersect(tool);
  try {
    return { body: toTriMesh(body), text: toTriMesh(text) };
  } finally {
    for (const o of [outline, plate, column, tool, body, text]) o.delete();
  }
}
