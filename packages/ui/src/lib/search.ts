import type { SchemaGraph } from './api';

type SearchTable = Pick<SchemaGraph['nodes'][number], 'name' | 'type'> & {
  columns: { name: string; type: string }[];
};

export interface Match {
  table: string;
  column: string | null;
  type: string;
}

export function searchSchema(tables: SearchTable[], text: string): Match[] {
  const query = text.trim().toLowerCase();
  const terms = query.split(/\s+/);
  const exact: Match[] = [],
    prefix: Match[] = [],
    partial: Match[] = [];
  function add(match: Match) {
    const name = (match.column ?? match.table).toLowerCase();
    const full = match.column === null ? name : match.table.toLowerCase() + '.' + name;
    if (name === query || full === query) exact.push(match);
    else if (name.startsWith(query) || full.startsWith(query)) prefix.push(match);
    else if (terms.every((term) => full.includes(term))) partial.push(match);
  }
  for (const table of tables) {
    add({ table: table.name, column: null, type: table.type });
    if (query) {
      for (const column of table.columns) add({ table: table.name, column: column.name, type: column.type });
    }
  }
  return [...exact, ...prefix, ...partial];
}
