// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import type { ManifoldToplevel } from 'manifold-3d';
import { inkSection, type Layout } from './layout.ts';
import { labelMeshes } from './mesh.ts';

/** Meshes for printing: the text face is down, so the ink is mirrored in X. */
export function buildLabel(k: ManifoldToplevel, laid: Layout) {
  if (laid.issues.some((i) => i.level === 'error')) throw new Error('Fix the errors before exporting.');
  const readable = inkSection(k, laid);
  const mirrored = readable.mirror([1, 0]);
  try {
    return labelMeshes(k, mirrored);
  } finally {
    readable.delete();
    mirrored.delete();
  }
}
