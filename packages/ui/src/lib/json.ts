export type Json = null | boolean | number | string | Json[] | JsonObject;
export type JsonObject = { [key: string]: Json };

export const isObject = (value: Json): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const toClipboardJson = (value: Json) => JSON.stringify(value, null, 2);

export function describe(value: Json): { kind: string; type: string; text: string; tag?: string } {
  if (value === null) return { kind: 'null', type: 'NULL', text: 'null' };
  if (Array.isArray(value)) return { kind: 'array', type: 'Array', text: String(value.length) };
  if (isObject(value)) {
    if (typeof value.$blob === 'string' && Object.keys(value).length === 1) {
      return { kind: 'special', type: 'BLOB', text: value.$blob, tag: 'BLOB · base64' };
    }
    return { kind: 'object', type: 'Object', text: String(Object.keys(value).length) };
  }
  return { kind: typeof value, type: typeof value, text: JSON.stringify(value) };
}

export function preview(value: Json, length = 300) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > length ? text.slice(0, length) + '…' : text;
}
