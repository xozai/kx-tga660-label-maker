// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

// 3MF laid out the way make_project_3mf.py writes it, for Bambu Studio.
import { strToU8, zipSync } from 'fflate';
import type { TriMesh } from '../geometry/mesh.ts';

export interface Part {
  name: string;
  mesh: TriMesh;
  /** 1-based filament slot */
  filament: number;
}

export interface PlateObject {
  name: string;
  /** position on the build plate */
  at: [number, number];
  parts: Part[];
}

const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';
const IDENTITY = '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1';

const escapeXml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function meshXml({ vertices, triangles }: TriMesh): string {
  const v: string[] = [];
  for (let i = 0; i < vertices.length; i += 3)
    v.push(`<vertex x="${vertices[i]!.toFixed(5)}" y="${vertices[i + 1]!.toFixed(5)}" z="${vertices[i + 2]!.toFixed(5)}"/>`);
  const t: string[] = [];
  for (let i = 0; i < triangles.length; i += 3)
    t.push(`<triangle v1="${triangles[i]}" v2="${triangles[i + 1]}" v3="${triangles[i + 2]}"/>`);
  return `<mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh>`;
}

export function threeMfFiles(objects: PlateObject[]): Record<string, string> {
  let resources = '';
  let items = '';
  let config = `${XML}<config>\n`;
  let id = 0;
  for (const { name, at, parts } of objects) {
    const ids = parts.map((part) => {
      resources += `<object id="${++id}" type="model">${meshXml(part.mesh)}</object>`;
      return id;
    });
    const whole = ++id;
    resources += `<object id="${whole}" type="model"><components>${ids.map((i) => `<component objectid="${i}"/>`).join('')}</components></object>`;
    items += `<item objectid="${whole}" transform="1 0 0 0 1 0 0 0 1 ${at[0]} ${at[1]} 0" printable="1"/>`;
    config += `  <object id="${whole}">\n    <metadata key="name" value="${escapeXml(name)}"/>\n    <metadata key="extruder" value="${parts[0]!.filament}"/>\n`;
    parts.forEach((part, i) => {
      config +=
        `    <part id="${ids[i]}" subtype="normal_part">\n      <metadata key="name" value="${escapeXml(part.name)}"/>\n` +
        `      <metadata key="matrix" value="${IDENTITY}"/>\n      <metadata key="extruder" value="${part.filament}"/>\n    </part>\n`;
    });
    config += '  </object>\n';
  }
  config += '</config>\n';
  const model =
    `${XML}<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">` +
    '<metadata name="Application">BambuStudio-01.09.00.70</metadata><metadata name="BambuStudio:3mfVersion">1</metadata>' +
    `<resources>${resources}</resources><build>${items}</build></model>`;
  const types =
    `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>' +
    '<Default Extension="config" ContentType="text/xml"/></Types>';
  const rels =
    `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    '<Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
  return {
    '[Content_Types].xml': types,
    '_rels/.rels': rels,
    '3D/3dmodel.model': model,
    'Metadata/model_settings.config': config,
  };
}

export function write3mf(objects: PlateObject[]): Uint8Array {
  const files = Object.entries(threeMfFiles(objects)).map(([path, text]) => [path, strToU8(text)]);
  return zipSync(Object.fromEntries(files), { level: 6 });
}
