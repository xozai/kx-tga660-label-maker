// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  webServer: { command: 'npm run build && npx vite preview --port 4188 --strictPort --bypass-lock', url: 'http://localhost:4188', reuseExistingServer: false },
  use: { baseURL: 'http://localhost:4188' },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
    { name: 'phone', use: devices['iPhone 13'] },
  ],
});
