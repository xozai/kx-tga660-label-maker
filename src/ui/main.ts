// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

import type { ManifoldToplevel } from 'manifold-3d';
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { CAP_MAX, CAP_MIN, MAX_ENTRIES, defaultDesign, parseDesign, type Design, type Entry } from '../design.ts';
import { labelAndSleeve, labelOnly } from '../export/plate.ts';
import { readStl, writeStl } from '../export/stl.ts';
import { write3mf } from '../export/threemf.ts';
import { FONTS } from '../fonts.ts';
import { parseFont, type LoadedFont } from '../geometry/font.ts';
import { buildLabel } from '../geometry/label.ts';
import { layout, type Layout } from '../geometry/layout.ts';
import { loadKernel } from '../geometry/manifold.ts';
import type { TriMesh } from '../geometry/mesh.ts';
import { download } from './download.ts';
import { drawPreview } from './preview2d.ts';
import './style.css';

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as unknown as T;

let design: Design = defaultDesign();
let kernel: ManifoldToplevel;
let laid: Layout | undefined;
let sleeve: Promise<TriMesh> | undefined;
let preview3d: Promise<ReturnType<typeof import('./preview3d.ts').createPreview3d>> | undefined;
const fonts = new Map<string, Promise<LoadedFont>>();
const uploaded = new Map<string, string>();

async function fetchBytes(path: string): Promise<ArrayBuffer> {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`);
  if (!response.ok) throw new Error(`Could not load ${path}.`);
  return response.arrayBuffer();
}

function currentFont(): Promise<LoadedFont> {
  let font = fonts.get(design.font);
  if (!font) {
    const bundled = FONTS.find((f) => f.id === design.font) ?? FONTS[0]!;
    font = fetchBytes(`fonts/${bundled.file}`).then(parseFont);
    fonts.set(design.font, font);
    font.catch(() => fonts.delete(design.font));
  }
  return font;
}

function loadSleeve(): Promise<TriMesh> {
  if (!sleeve) {
    sleeve = fetchBytes('sleeve-curved-v2.stl').then((b) => readStl(new Uint8Array(b)));
    sleeve.catch(() => (sleeve = undefined)); // allow a retry
  }
  return sleeve;
}

// ---------------------------------------------------------------- updating

let scheduled = false;
let generation = 0;
function update() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(async () => {
    scheduled = false;
    const mine = ++generation;
    try {
      const font = await currentFont();
      if (mine !== generation) return;
      laid = layout(kernel, font, design);
      render();
      // the 3D view is optional: its failure must not block the export
      await render3d(mine).catch((error: Error) => {
        preview3d = undefined;
        $('preview3d').textContent = `3D preview is not available: ${error.message}`;
      });
    } catch (error) {
      laid = undefined;
      showIssues([{ level: 'error', message: (error as Error).message }]);
    }
  });
}

function showIssues(issues: Layout['issues']) {
  $('issues').replaceChildren(
    ...issues.map(({ level, message }) => {
      const item = document.createElement('li');
      item.className = level;
      item.textContent = `${level === 'error' ? 'Error' : 'Warning'}: ${message}`;
      return item;
    }),
  );
  const blocked = !laid || issues.some((i) => i.level === 'error');
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-export]')) button.disabled = blocked;
}

function render() {
  if (!laid) return;
  drawPreview($('preview'), laid, $('textColor').value, $('bodyColor').value);
  document.querySelectorAll('#entries li').forEach((item, i) => {
    const sizes = (['name', 'number'] as const).map((kind) => {
      const line = laid!.lines.find((l) => l.entry === i && l.kind === kind);
      return line ? `${kind} ${line.cap.toFixed(2)} mm` : `no ${kind}`;
    });
    item.querySelector('.final')!.textContent = `Printed height: ${sizes.join(', ')}`;
  });
  showIssues(laid.issues);
}

async function render3d(mine: number) {
  const host = $('preview3d');
  host.hidden = !$('show3d').checked;
  if (host.hidden || !laid || laid.issues.some((i) => i.level === 'error')) return;
  preview3d ??= import('./preview3d.ts').then((m) => m.createPreview3d(host));
  const [view, sleeveMesh] = await Promise.all([preview3d, loadSleeve()]);
  if (mine !== generation) return;
  const { body, text } = buildLabel(kernel, laid);
  view.show(body, text, sleeveMesh, $('bodyColor').value, $('textColor').value);
}

// ---------------------------------------------------------------- the form

function button(label: string, title: string, onClick: () => void, disabled = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.title = title;
  b.setAttribute('aria-label', title);
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

function field(label: string, value: string, attributes: Record<string, string>, onInput: (v: string) => void) {
  const wrapper = document.createElement('label');
  const input = document.createElement('input');
  for (const [k, v] of Object.entries(attributes)) input.setAttribute(k, v);
  input.value = value;
  input.addEventListener('input', () => {
    onInput(input.value);
    update();
  });
  wrapper.append(label, input);
  return wrapper;
}

function capField(entry: Entry, key: 'nameCap' | 'numberCap', label: string) {
  return field(
    label,
    entry[key]?.toString() ?? '',
    { type: 'number', min: String(CAP_MIN), max: String(CAP_MAX), step: '0.1', placeholder: 'default' },
    (v) => {
      const n = Number(v);
      if (v && n >= CAP_MIN && n <= CAP_MAX) entry[key] = n;
      else delete entry[key];
    },
  );
}

function move(from: number, to: number) {
  const [entry] = design.entries.splice(from, 1);
  design.entries.splice(to, 0, entry!);
  buildEntries();
}

function buildEntries() {
  const text = { type: 'text', maxlength: '100', autocomplete: 'off' };
  const count = design.entries.length;
  $('entries').replaceChildren(
    ...design.entries.map((entry, i) => {
      const item = document.createElement('li');
      const names = document.createElement('div');
      names.className = 'fields';
      names.append(
        field(`Name ${i + 1}`, entry.name, text, (v) => (entry.name = v)),
        capField(entry, 'nameCap', 'Height'),
        field(`Number ${i + 1}`, entry.number, { ...text, type: 'tel' }, (v) => (entry.number = v)),
        capField(entry, 'numberCap', 'Height'),
      );
      const tools = document.createElement('div');
      tools.className = 'row';
      const final = document.createElement('span');
      final.className = 'final';
      tools.append(
        final,
        button('↑', `Move entry ${i + 1} up`, () => move(i, i - 1), i === 0),
        button('↓', `Move entry ${i + 1} down`, () => move(i, i + 1), i === count - 1),
        button('Remove', `Remove entry ${i + 1}`, () => {
          design.entries.splice(i, 1);
          buildEntries();
        }, count === 1),
      );
      item.append(names, tools);
      return item;
    }),
  );
  $<HTMLButtonElement>('add').disabled = count >= MAX_ENTRIES;
  update();
}

function buildFontList() {
  const options = [...FONTS.map((f) => [f.id, f.name]), ...uploaded];
  $<HTMLSelectElement>('font').replaceChildren(...options.map(([id, name]) => new Option(name, id)));
  $<HTMLSelectElement>('font').value = design.font;
}

function fillForm() {
  buildFontList();
  $('nameCap').value = String(design.nameCap);
  $('numberCap').value = String(design.numberCap);
  $('separators').checked = design.separators;
  $('autoFit').checked = design.autoFit;
  buildEntries();
}

async function exportFile(kind: string) {
  if (!laid) return;
  const { body, text } = buildLabel(kernel, laid);
  if (kind === 'body') download('label-body.stl', writeStl(body), 'model/stl');
  else if (kind === 'text') download('label-text.stl', writeStl(text), 'model/stl');
  else if (kind === 'label') download('phone-directory-label.3mf', write3mf(labelOnly(body, text)), 'model/3mf');
  else
    download(
      'phone-directory-sleeve-and-label.3mf',
      write3mf(labelAndSleeve(body, text, await loadSleeve())),
      'model/3mf',
    );
}

function bind() {
  $('add').addEventListener('click', () => {
    if (design.entries.length < MAX_ENTRIES) design.entries.push({ name: '', number: '' });
    buildEntries();
  });
  for (const key of ['nameCap', 'numberCap'] as const)
    $(key).addEventListener('input', () => {
      const n = Number($(key).value);
      if (n >= CAP_MIN && n <= CAP_MAX) design[key] = n;
      update();
    });
  for (const key of ['separators', 'autoFit'] as const)
    $(key).addEventListener('change', () => {
      design[key] = $(key).checked;
      update();
    });
  $('fit').addEventListener('click', async () => {
    const fitted = layout(kernel, await currentFont(), { ...design, autoFit: true });
    for (const line of fitted.lines)
      if (line.cap < line.requestedCap - 1e-3)
        design.entries[line.entry]![`${line.kind}Cap`] = Math.max(CAP_MIN, Math.floor(line.cap * 100) / 100);
    buildEntries();
  });
  $<HTMLSelectElement>('font').addEventListener('change', () => {
    design.font = $<HTMLSelectElement>('font').value;
    update();
  });
  $('upload').addEventListener('change', async () => {
    const file = $('upload').files?.[0];
    if (!file) return;
    try {
      const font = parseFont(await file.arrayBuffer());
      const id = `upload:${file.name}`.slice(0, 100);
      fonts.set(id, Promise.resolve(font));
      uploaded.set(id, `${file.name} (uploaded)`);
      design.font = id;
      buildFontList();
      update();
    } catch (error) {
      showIssues([{ level: 'error', message: `Could not read that font: ${(error as Error).message}` }]);
    }
  });
  $('save').addEventListener('click', () =>
    download('label-design.json', JSON.stringify(design, null, 2), 'application/json'),
  );
  $('load').addEventListener('change', async () => {
    const file = $('load').files?.[0];
    if (!file) return;
    try {
      const loaded = parseDesign(await file.text());
      const known = FONTS.some((f) => f.id === loaded.font) || uploaded.has(loaded.font);
      if (!known) {
        alert('This design used a font that is not loaded. Using the default font; upload it again to restore the look.');
        loaded.font = FONTS[0]!.id;
      }
      design = loaded;
      fillForm();
    } catch (error) {
      alert((error as Error).message);
    }
    $('load').value = '';
  });
  for (const id of ['textColor', 'bodyColor', 'show3d']) $(id).addEventListener('input', update);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-export]'))
    b.addEventListener('click', () => {
      exportFile(b.dataset.export!).catch((error: Error) => alert(error.message));
    });
}

showIssues([]);
try {
  kernel = await loadKernel(wasmUrl);
  bind();
  fillForm();
} catch (error) {
  showIssues([{ level: 'error', message: `The app could not start: ${(error as Error).message}` }]);
}
