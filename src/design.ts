// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 the project contributors

// The user's design: what is saved to and loaded from JSON.
export interface Entry {
  name: string;
  number: string;
  /** cap height override in mm */
  nameCap?: number;
  numberCap?: number;
}

export interface Design {
  version: 1;
  font: string;
  nameCap: number;
  numberCap: number;
  separators: boolean;
  autoFit: boolean;
  entries: Entry[];
}

export const MAX_ENTRIES = 6;
export const CAP_MIN = 1;
export const CAP_MAX = 12;

export const defaultDesign = (): Design => ({
  version: 1,
  font: 'heros',
  nameCap: 3.4,
  numberCap: 4.4,
  separators: true,
  autoFit: true,
  entries: ['Alex', 'Sam', 'Jordan', 'Casey', 'Riley'].map((name, i) => ({ name, number: `555-010-012${i}` })),
});

/** Parse a design file. The file is untrusted, so every field is checked. */
export function parseDesign(json: string): Design {
  const fail = (what: string): never => {
    throw new Error(`Not a valid design file: ${what}.`);
  };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    fail('it is not JSON');
  }
  const obj = (v: unknown, what: string) =>
    typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : fail(what);
  const text = (v: unknown, what: string) => (typeof v === 'string' && v.length <= 100 ? v : fail(what));
  const cap = (v: unknown, what: string) =>
    typeof v === 'number' && v >= CAP_MIN && v <= CAP_MAX ? v : fail(what);
  const bool = (v: unknown, what: string) => (typeof v === 'boolean' ? v : fail(what));

  const d = obj(raw, 'it is not an object');
  if (d.version !== 1) fail('unknown version');
  const list = Array.isArray(d.entries) ? d.entries : fail('entries is missing');
  if (list.length < 1 || list.length > MAX_ENTRIES) fail(`it must have 1 to ${MAX_ENTRIES} entries`);
  return {
    version: 1,
    font: text(d.font, 'font'),
    nameCap: cap(d.nameCap, 'nameCap'),
    numberCap: cap(d.numberCap, 'numberCap'),
    separators: bool(d.separators, 'separators'),
    autoFit: bool(d.autoFit, 'autoFit'),
    entries: list.map((item) => {
      const e = obj(item, 'entry');
      const entry: Entry = { name: text(e.name, 'name'), number: text(e.number, 'number') };
      if (e.nameCap !== undefined) entry.nameCap = cap(e.nameCap, 'nameCap');
      if (e.numberCap !== undefined) entry.numberCap = cap(e.numberCap, 'numberCap');
      return entry;
    }),
  };
}
