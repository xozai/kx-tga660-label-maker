// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import Module, { type ManifoldToplevel } from 'manifold-3d';

let loaded: Promise<ManifoldToplevel> | undefined;

/** Load the WASM kernel once. The browser passes the bundled .wasm URL. */
export function loadKernel(wasmUrl?: string): Promise<ManifoldToplevel> {
  loaded ??= Module(wasmUrl ? { locateFile: () => wasmUrl } : undefined).then((m) => {
    m.setup();
    return m;
  });
  return loaded;
}
