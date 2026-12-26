// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import { defineConfig } from 'vite';

// No third-party requests of any kind: names and numbers stay on the device.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "img-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
  optimizeDeps: { exclude: ['manifold-3d'] },
  plugins: [
    {
      name: 'content-security-policy',
      apply: 'build',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
      ],
    },
  ],
});
