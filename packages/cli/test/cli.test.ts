import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { parseCommand } from '../src/args.js';
import { startExplorer, type RunningExplorer } from '../src/server.js';

let dir: string;
let file: string;
let server: RunningExplorer | undefined;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'sqlite-explorer-'));
  file = join(dir, 'shop demo.db');
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE orders (id INTEGER PRIMARY KEY, status TEXT, secret TEXT, payload BLOB, n INTEGER);
    CREATE INDEX by_status ON orders(status);
    INSERT INTO orders VALUES (1,'paid','private',X'00FF',9223372036854775807),
      (2,NULL,'hidden',NULL,1),(3,'paid','secret',NULL,2);
    CREATE VIEW exposed AS SELECT secret AS alias FROM orders;
    CREATE TABLE "a/b"("a""b" TEXT PRIMARY KEY, v INTEGER) WITHOUT ROWID;
    INSERT INTO "a/b" VALUES ('key',12);
  `);
  db.close();
});

afterEach(async () => {
  await server?.close();
  server = undefined;
  rmSync(dir, { recursive: true, force: true });
});

async function launch(...args: string[]) {
  const command = parseCommand(['--path', file, '-p', '0', ...args]);
  if (command.kind !== 'run') throw new Error('expected run');
  server = await startExplorer(command.options);
  return server.url;
}

test('parses CLI flags, environment and usage errors', () => {
  expect(parseCommand(['--redact', 'a,b', '--redact', 'c'], { SQLITE_FILE: file })).toMatchObject({
    options: { file, host: '127.0.0.1', port: 8018, redactColumns: ['a', 'b', 'c'] },
  });
  expect(parseCommand(['-h'])).toEqual({ kind: 'help' });
  expect(parseCommand(['--version'])).toEqual({ kind: 'version' });
  for (const args of [[], [file, '--port', '65536'], [file, 'second.db'], [file, '--include', '']]) {
    expect(() => parseCommand(args, {})).toThrow();
  }
});

test('rejects missing or invalid files before listening', async () => {
  file = join(dir, 'missing.db');
  await expect(launch()).rejects.toThrow(/Cannot open/);
  expect(existsSync(file)).toBe(false);
  writeFileSync(file, 'this is not a database');
  await expect(launch()).rejects.toThrow(/Cannot open/);
});

test('lists tables and views, describes indexes and handles quoted identifiers', async () => {
  const url = await launch();
  expect(await (await fetch(url + '/api/tables')).json()).toMatchObject({
    tables: [
      { name: 'a/b', count: 1 },
      { name: 'exposed', type: 'view', count: null },
      { name: 'orders', count: 3 },
    ],
  });
  expect(await (await fetch(url + '/api/info?table=orders')).json()).toMatchObject({
    indexes: [{ name: 'by_status', columns: ['status'] }],
  });
  const params = new URLSearchParams({ table: 'a/b', filter: JSON.stringify({ 'a"b': 'key' }) });
  expect(await (await fetch(url + '/api/rows?' + params)).json()).toMatchObject({ rows: [{ v: 12 }] });
  expect(await (await fetch(url + '/api/rows?table=exposed')).json()).toMatchObject({ total: 3 });
});

test('filters, orders and pages without changing the file or losing integer precision', async () => {
  const original = readFileSync(file);
  const url = await launch();
  const rows = (filter: string) => fetch(url + '/api/rows?table=orders&filter=' + encodeURIComponent(filter));
  const result = await fetch(url + '/api/rows?table=orders&filter={"status":"paid"}&sort={"id":-1}&limit=1&skip=1');
  expect(await result.json()).toMatchObject({
    total: 2,
    rows: [{ id: 1, payload: { $blob: 'AP8=' }, n: '9223372036854775807' }],
  });
  expect(await (await rows('{"status":null}')).json()).toMatchObject({ total: 1 });
  expect(await (await rows(JSON.stringify({ status: "' OR 1=1 --" }))).json()).toMatchObject({ total: 0 });
  expect((await fetch(url + '/api/rows?table=orders', { method: 'POST' })).status).toBe(405);
  for (const invalid of ['limit=101', 'skip=-1', 'filter=[]', 'sort={"id":2}', 'filter={"unknown":1}']) {
    expect((await fetch(url + '/api/rows?table=orders&' + invalid)).status).toBe(400);
  }
  expect(readFileSync(file)).toEqual(original);
});

test('enforces exclusions and masking on direct requests', async () => {
  const url = await launch('--include', 'a/b,orders,exposed', '--exclude', 'a/b', '--redact', 'SECRET');
  expect(await (await fetch(url + '/api/tables')).json()).toMatchObject({ tables: [{ name: 'orders' }] });
  expect((await fetch(url + '/api/info?table=a/b')).status).toBe(404);
  expect((await fetch(url + '/api/rows?table=exposed')).status).toBe(404);
  const body = await (await fetch(url + '/api/rows?table=orders')).text();
  expect(body).toContain('[REDACTED]');
  expect(body).not.toContain('private');
  for (const op of ['filter', 'sort']) {
    expect((await fetch(url + '/api/rows?table=orders&' + op + '={"secret":1}')).status).toBe(400);
  }
});

test('serves the UI workspace and its feather favicon', async () => {
  const url = await launch();
  const html = await (await fetch(url)).text();
  expect(html).toContain('SQLite Explorer');
  const icon = html.match(/href="(.\/assets\/feather-[^"]+\.svg)"/)?.[1];
  expect(icon).toBeDefined();
  const response = await fetch(new URL(icon!, url));
  expect(response.headers.get('content-type')).toBe('image/svg+xml');
  expect(await response.text()).toContain('<svg');
});

test('accepts one --path and gives it precedence over SQLITE_FILE', () => {
  for (const args of [['--path', file], ['--path=' + file], [file]]) {
    expect(parseCommand(args, { SQLITE_FILE: 'fallback.db' })).toMatchObject({ options: { file } });
  }
  for (const args of [['--path'], ['--path='], ['--path', file, 'other.db'], ['--path', file, '--path', 'other.db']]) {
    expect(() => parseCommand(args, { SQLITE_FILE: 'fallback.db' })).toThrow();
  }
});

test('storage counts allocated pages and row data without exposing excluded names or views', async () => {
  const original = readFileSync(file);
  const url = await launch('--exclude', 'a/b');
  const response = await fetch(url + '/api/storage');
  expect(response.status).toBe(200);
  const report = (await response.json()) as {
    total: number;
    free: number;
    pageSize: number;
    tables: { name: string; payload: number; tableBytes: number; indexBytes: number; total: number }[];
  };
  expect(report.total).toBe(original.length);
  expect(report.tables.map((t) => t.name)).toEqual(['orders']);
  const orders = report.tables[0]!;
  expect(orders.tableBytes).toBe(report.pageSize);
  expect(orders.indexBytes).toBe(report.pageSize);
  expect(orders.total).toBe(orders.tableBytes + orders.indexBytes);
  expect(orders.payload).toBeGreaterThan(0);
  expect(orders.payload).toBeLessThan(orders.tableBytes);
  expect(readFileSync(file)).toEqual(original);
});
