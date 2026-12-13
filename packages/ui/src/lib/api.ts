import type { JsonObject } from './json';

export interface Meta {
  database: string;
  readOnly: boolean;
  limits: { maxPageSize: number; defaultPageSize: number };
}

export interface TableSize {
  name: string;
  payload: number;
  tableBytes: number;
  indexBytes: number;
  total: number;
}

export interface StorageReport {
  total: number;
  free: number;
  pageSize: number;
  tables: TableSize[];
}

export interface TableSummary {
  size?: TableSize;
  name: string;
  type: string;
  count: number | null;
}

interface Column {
  name: string;
  type: string;
  pk: number;
  required: boolean;
  redacted: boolean;
}

export interface SchemaGraph {
  nodes: { name: string; type: string; columns: Column[] }[];
  links: { from: string; column: string; to: string; target: string; constraint: number }[];
}

export interface ForeignKey {
  id: number;
  table: string;
  pairs: { source: string; target: string }[];
}

export interface RowsPage {
  foreignKeys: ForeignKey[];
  rows: JsonObject[];
  columns: Column[];
  total: number;
  skip: number;
  limit: number;
}

export interface TableInfo {
  columns: Column[];
  indexes: { name: string; columns: string[]; isUnique: number; partial: number }[];
}

export interface RowsQuery {
  filter?: string;
  /** JSON text. */
  sort?: string;
  skip: number;
  limit: number;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Resolved against the page address, so the UI works below any mount path.
const apiUrl = (path: string) => new URL(`api/${path}`, document.baseURI);

async function get<T>(path: string, params: Record<string, string | undefined>, signal?: AbortSignal): Promise<T> {
  const url = apiUrl(path);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, value);
  }

  let response: Response;
  try {
    response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError(0, 'network', 'Could not reach the server.');
  }

  const body = (await response.json().catch(() => undefined)) as
    { error?: { code?: string; message?: string } } | undefined;
  if (!response.ok) {
    throw new ApiError(
      response.status,
      body?.error?.code ?? 'error',
      body?.error?.message ?? `The server answered with status ${response.status}.`,
    );
  }
  return body as T;
}

export const api = {
  meta: (signal?: AbortSignal) => get<Meta>('meta', {}, signal),

  storage: (signal?: AbortSignal) => get<StorageReport>('storage', {}, signal),

  diagram: (signal?: AbortSignal) => get<SchemaGraph>('diagram', {}, signal),

  tables: (signal?: AbortSignal) => get<{ tables: TableSummary[] }>('tables', {}, signal),

  rows: (table: string, query: RowsQuery, signal?: AbortSignal) =>
    get<RowsPage>(
      'rows',
      { table, filter: query.filter, sort: query.sort, skip: String(query.skip), limit: String(query.limit) },
      signal,
    ),

  info: (table: string, signal?: AbortSignal) => get<TableInfo>('info', { table }, signal),
};
