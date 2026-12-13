import type { ForeignKey } from './api';
import type { JsonObject } from './json';
import { buildHash, tableRoute } from './route';

export interface RowReference {
  id: number;
  label: string;
  href: string;
}

// One link per constraint, accessible from each column of a composite key.
export function rowReferences(row: JsonObject, keys: ForeignKey[]) {
  const links = new Map<string, RowReference[]>();
  for (const key of keys) {
    if (key.pairs.some(({ source }) => !Object.hasOwn(row, source) || row[source] == null)) continue;
    const filter = Object.fromEntries(key.pairs.map(({ source, target }) => [target, row[source]]));
    const target = key.pairs.map((pair) => pair.target).join(', ');
    const link = {
      id: key.id,
      label: key.table + (key.pairs.length === 1 ? '.' + target : ' (' + target + ')'),
      href: buildHash(tableRoute(key.table, { filter: JSON.stringify(filter), row: '1' })),
    };
    for (const { source } of key.pairs) {
      if (!links.has(source)) links.set(source, []);
      links.get(source)!.push(link);
    }
  }
  return links;
}
