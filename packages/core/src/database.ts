import { measureStorage } from './storage.js';
import type { DatabaseSync, SQLInputValue, SQLOutputValue } from 'node:sqlite';

export interface ExplorerOptions {
  redactColumns: string[];
  includeTables: string[];
  excludeTables: string[];
}

export class QueryError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const limits = { defaultPageSize: 25, maxPageSize: 100 };
const identifier = (name: string) => '"' + name.replaceAll('"', '""') + '"';

function object(text: string | null): Record<string, unknown> {
  if (!text) return {};
  try {
    const value = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    /* invalid JSON */
  }
  throw new QueryError('Expected a JSON object.');
}

function cell(value: SQLOutputValue) {
  if (typeof value === 'bigint') return Number.isSafeInteger(Number(value)) ? Number(value) : String(value);
  if (value instanceof Uint8Array) return { $blob: Buffer.from(value).toString('base64') };
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
  return value;
}

function catalog(db: DatabaseSync, options: ExplorerOptions) {
  const { includeTables, excludeTables, redactColumns } = options;
  // A view can alias a masked column or select from a hidden table.
  const restricted = includeTables.length || excludeTables.length || redactColumns.length;
  return db
    .prepare(
      `
    SELECT name, type FROM pragma_table_list
    WHERE schema = 'main' AND type IN ('table', 'view', 'virtual')
      AND lower(name) NOT GLOB 'sqlite_*' ORDER BY name COLLATE NOCASE
  `,
    )
    .all()
    .map((row) => ({ name: String(row.name), type: String(row.type) }))
    .filter(
      ({ name, type }) =>
        (!restricted || type === 'table') &&
        (!includeTables.length || includeTables.includes(name)) &&
        !excludeTables.includes(name),
    );
}

function columnsOf(db: DatabaseSync, options: ExplorerOptions, table: string) {
  const masked = new Set(options.redactColumns.map((name) => name.toLowerCase()));
  return db
    .prepare(
      `
    SELECT name, type, "notnull" AS required, pk, hidden FROM pragma_table_xinfo(?, 'main')
    WHERE hidden != 1 ORDER BY cid
  `,
    )
    .all(table)
    .map((row) => ({
      name: String(row.name),
      type: row.type,
      required: !!row.required,
      pk: row.pk,
      redacted: masked.has(String(row.name).toLowerCase()) || (masked.size > 0 && !!row.hidden),
    }));
}

// SQLite folds only ASCII letters when resolving identifiers.
const fold = (name: string) => name.replace(/[A-Z]/g, (c) => c.toLowerCase());

function diagram(db: DatabaseSync, options: ExplorerOptions, tables: ReturnType<typeof catalog>) {
  const nodes = tables.map((table) => ({ ...table, columns: columnsOf(db, options, table.name) }));
  const visible = new Map(nodes.map((node) => [fold(node.name), node]));
  const foreignKeys = db.prepare(`
    SELECT id, seq, "table" AS parent, "from" AS childColumn, "to" AS parentColumn
    FROM pragma_foreign_key_list(?, 'main') ORDER BY id, seq
  `);
  const links = nodes.flatMap((node) =>
    foreignKeys.all(node.name).flatMap((key) => {
      const parent = visible.get(fold(String(key.parent)));
      if (!parent) return [];
      const source = node.columns.find((column) => fold(column.name) === fold(String(key.childColumn)));
      // REFERENCES parent without a column list follows the parent's primary key order.
      const target = parent.columns.find((column) =>
        key.parentColumn === null
          ? column.pk === Number(key.seq) + 1
          : fold(column.name) === fold(String(key.parentColumn)),
      );
      if (!source || !target) return [];
      return [
        { from: node.name, column: source.name, to: parent.name, target: target.name, constraint: Number(key.id) },
      ];
    }),
  );
  return { nodes, links };
}

export function query(db: DatabaseSync, options: ExplorerOptions, database: string, url: URL) {
  const { pathname, searchParams: params } = url;
  if (pathname === '/api/meta') return { database, readOnly: true, limits };
  const tables = catalog(db, options);
  if (pathname === '/api/storage') return measureStorage(db, tables);
  if (pathname === '/api/diagram') return diagram(db, options, tables);
  if (pathname === '/api/tables') {
    return {
      tables: tables.map((table) => ({
        ...table,
        count:
          table.type === 'table'
            ? db.prepare(`SELECT count(*) AS n FROM main.${identifier(table.name)}`).get()!.n
            : null,
      })),
    };
  }

  const table = tables.find((item) => item.name === params.get('table'));
  if (!table) throw new QueryError('Table not found.', 404);
  const source = 'main.' + identifier(table.name);
  const columns = columnsOf(db, options, table.name);
  if (pathname === '/api/info') {
    const indexes = db
      .prepare(
        `
      SELECT name, "unique" AS isUnique, partial FROM pragma_index_list(?, 'main')
    `,
      )
      .all(table.name)
      .map((index) => ({
        ...index,
        columns: db
          .prepare("SELECT name FROM pragma_index_info(?, 'main') ORDER BY seqno")
          .all(index.name!)
          .map((row) => row.name ?? '(expression)'),
      }));
    return { columns, indexes };
  }
  if (pathname !== '/api/rows') throw new QueryError('Not found.', 404);

  const skip = Number(params.get('skip') ?? 0);
  const limit = Number(params.get('limit') ?? limits.defaultPageSize);
  if (!Number.isSafeInteger(skip) || skip < 0 || !Number.isInteger(limit) || limit < 1 || limit > limits.maxPageSize) {
    throw new QueryError('Invalid page size or offset.');
  }
  const allowed = new Set(columns.filter((c) => !c.redacted).map((c) => c.name));
  function field(name: string) {
    if (!allowed.has(name)) throw new QueryError(`Unknown or redacted column "${name}".`);
    return identifier(name);
  }

  const args: SQLInputValue[] = [];
  const filters = Object.entries(object(params.get('filter'))).map(([name, value]) => {
    const column = field(name);
    if (value === null) return column + ' IS NULL';
    if (typeof value === 'boolean') args.push(Number(value));
    else if (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) args.push(value);
    else throw new QueryError('Use a string, number, boolean or null for each filter.');
    return column + ' = ?';
  });
  const sorts = Object.entries(object(params.get('sort'))).map(([name, direction]) => {
    if (direction !== 1 && direction !== -1) throw new QueryError('Sort directions must be 1 or -1.');
    return field(name) + (direction === 1 ? ' ASC' : ' DESC');
  });
  const where = filters.length ? ' WHERE ' + filters.join(' AND ') : '';
  const order = sorts.length ? ' ORDER BY ' + sorts.join(', ') : '';
  const projection = columns.map((c) => (c.redacted ? 'NULL AS ' + identifier(c.name) : identifier(c.name)));
  const stmt = db.prepare(`SELECT ${projection.join(', ')} FROM ${source}${where}${order} LIMIT ? OFFSET ?`);
  stmt.setReadBigInts(true);
  const rows = stmt
    .all(...args, limit, skip)
    .map((row) => Object.fromEntries(columns.map((c) => [c.name, c.redacted ? '[REDACTED]' : cell(row[c.name]!)])));
  const total = db.prepare(`SELECT count(*) AS n FROM ${source}${where}`).get(...args)!.n;
  return { rows, skip, limit, total, columns };
}
