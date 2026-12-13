import JSON5 from 'json5';
import { isObject, type Json, type JsonObject } from './json';

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

function assertFiniteNumbers(value: Json): void {
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error('NaN and Infinity are not supported here');
  }
  if (Array.isArray(value)) value.forEach(assertFiniteNumbers);
  else if (isObject(value)) Object.values(value).forEach(assertFiniteNumbers);
}

export function parseQueryText(text: string): Parsed<JsonObject> {
  if (!text.trim()) return { ok: true, value: {} };
  try {
    const value = JSON5.parse(text) as Json;
    if (!isObject(value)) return { ok: false, error: 'Expected an object, for example { status: "active" }' };
    assertFiniteNumbers(value);
    return { ok: true, value };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message.replace(/^JSON5: /, '') };
  }
}

export type SortSpec = Record<string, 1 | -1>;

const DIRECTIONS: Record<string, 1 | -1> = { '1': 1, '-1': -1, asc: 1, desc: -1, ascending: 1, descending: -1 };

/** Parses the sort box: `{ createdAt: -1 }`. `asc` and `desc` are accepted too. */
export function parseSortText(text: string): Parsed<SortSpec> {
  const parsed = parseQueryText(text);
  if (!parsed.ok) return parsed;

  const sort: SortSpec = Object.create(null);
  for (const [field, raw] of Object.entries(parsed.value)) {
    const direction = DIRECTIONS[String(raw).toLowerCase()];
    if (typeof direction !== 'number' || isObject(raw) || Array.isArray(raw)) {
      return { ok: false, error: `The direction of "${field}" must be 1 or -1` };
    }
    sort[field] = direction;
  }
  return { ok: true, value: sort };
}

/** The sort box text for sorting on a single field. */
export const sortTextFor = (field: string, direction: 1 | -1) => `{ ${JSON.stringify(field)}: ${direction} }`;
