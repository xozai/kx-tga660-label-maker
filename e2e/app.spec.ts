// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';

const errors: string[] = [];
const requests: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  requests.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/');
  await expect(page.locator('#preview svg')).toBeVisible();
  await expect(exportButton(page, 'both')).toBeEnabled();
});

test.afterEach(({ baseURL }) => {
  expect(errors).toEqual([]);
  // nothing goes anywhere but the site itself
  expect(requests.filter((u) => !u.startsWith(baseURL!) && !/^(blob|data):/.test(u))).toEqual([]);
});

const exportButton = (page: Page, kind: string) => page.locator(`[data-export="${kind}"]`);

async function download(page: Page, kind: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), exportButton(page, kind).click()]);
  return readFile(await file.path());
}

test('exports both 3MF choices and both STL files', async ({ page }) => {
  for (const [kind, parts] of [['label', 2], ['both', 3]] as const) {
    const zip = unzipSync(await download(page, kind));
    expect(Object.keys(zip)).toHaveLength(4);
    expect(strFromU8(zip['Metadata/model_settings.config']!).match(/<part /g)).toHaveLength(parts);
  }
  for (const kind of ['body', 'text']) {
    const stl = await download(page, kind);
    expect(stl.length).toBe(84 + 50 * stl.readUInt32LE(80));
  }
});

test('edits, adds and reorders entries', async ({ page }) => {
  await page.getByLabel('Name 1', { exact: true }).fill('Morgan');
  await page.getByRole('button', { name: 'Move entry 1 down' }).click();
  await expect(page.getByLabel('Name 2', { exact: true })).toHaveValue('Morgan');
  await page.getByRole('button', { name: 'Add entry' }).click();
  await expect(page.locator('#entries li')).toHaveCount(6);
  await expect(page.locator('#entries .final').first()).toContainText('name 2.69 mm');
  await expect(page.getByRole('button', { name: 'Add entry' })).toBeDisabled();
});

test('blocks export on errors', async ({ page }) => {
  await page.getByLabel('Auto-fit').uncheck();
  await page.getByLabel('Number height (mm)').fill('9');
  await expect(page.locator('#issues .error').first()).toBeVisible();
  await expect(exportButton(page, 'label')).toBeDisabled();
});

test('saves and loads a design', async ({ page }) => {
  await page.getByLabel('Name 1', { exact: true }).fill('Taylor');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save design' }).click()]);
  const saved = await readFile(await file.path());
  await page.getByLabel('Name 1', { exact: true }).fill('changed');
  await page.locator('#load').setInputFiles({ name: 'design.json', mimeType: 'application/json', buffer: saved });
  await expect(page.getByLabel('Name 1', { exact: true })).toHaveValue('Taylor');
});

test('takes another font, bundled or uploaded', async ({ page }) => {
  const path = () => page.locator('#preview svg path').first().getAttribute('d');
  const original = await path();
  await page.locator('#font').selectOption('barlow');
  await expect.poll(path).not.toBe(original);
  await page.locator('#upload').setInputFiles('public/fonts/PTSansNarrow-Bold.ttf');
  await expect(page.locator('#font')).toHaveValue('upload:PTSansNarrow-Bold.ttf');
});

test('shows the 3D preview and fits the screen', async ({ page, browserName }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  test.skip(browserName === 'firefox' && !!process.env.CI, 'headless Firefox has no WebGL on CI');
  await page.getByLabel('3D preview').check();
  await expect(page.locator('#preview3d canvas')).toBeVisible();
});
