import { DatabaseSync } from 'node:sqlite';
import { expect, test } from 'vitest';
import { query } from '../src/database.js';

test('redaction covers generated columns and prevents filtering by their values', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec("CREATE TABLE people (secret TEXT, alias TEXT AS (upper(secret))); INSERT INTO people VALUES ('private')");
    const options = { redactColumns: ['secret'], includeTables: [], excludeTables: [] };
    const url = new URL('http://localhost/api/rows?table=people');
    expect(query(db, options, 'example', url)).toMatchObject({ rows: [{ secret: '[REDACTED]', alias: '[REDACTED]' }] });
    url.searchParams.set('filter', JSON.stringify({ alias: 'PRIVATE' }));
    expect(() => query(db, options, 'example', url)).toThrow(/redacted/);
  } finally {
    db.close();
  }
});

test('diagram maps composite keys, implicit targets, case and self references without hidden metadata', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE parent(a TEXT, b INTEGER, PRIMARY KEY (b,a)) WITHOUT ROWID;
      CREATE TABLE hidden(id INTEGER PRIMARY KEY);
      CREATE TABLE child(id INTEGER PRIMARY KEY, x INTEGER, y TEXT, other INTEGER REFERENCES hidden,
        previous INTEGER REFERENCES CHILD(ID), FOREIGN KEY(x,y) REFERENCES Parent);
      INSERT INTO child(id,y) VALUES (1,'private value');
    `);
    const options = { redactColumns: ['y'], includeTables: [], excludeTables: ['hidden'] };
    const data = query(db, options, 'example', new URL('http://localhost/api/diagram'));
    expect(JSON.stringify(data)).not.toMatch(/hidden|private value/);
    expect(data).toMatchObject({
      nodes: [{ name: 'child' }, { name: 'parent' }],
      links: expect.arrayContaining([
        expect.objectContaining({ from: 'child', column: 'x', to: 'parent', target: 'b' }),
        expect.objectContaining({ column: 'y', to: 'parent', target: 'a' }),
        expect.objectContaining({ column: 'previous', to: 'child', target: 'id' }),
      ]),
    });
  } finally {
    db.close();
  }
});

test('storage accounts for overflow, automatic indexes, empty tables, and reusable pages', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      PRAGMA page_size=1024;
      CREATE TABLE entries(key TEXT PRIMARY KEY, data BLOB) WITHOUT ROWID;
      CREATE TABLE empty(name TEXT UNIQUE);
      CREATE VIEW alias AS SELECT * FROM entries;
      INSERT INTO entries VALUES ('key',zeroblob(64000));
      CREATE TABLE scratch (body BLOB);
      INSERT INTO scratch VALUES (zeroblob(16384));
      DROP TABLE scratch;
    `);
    const data = query(
      db,
      { includeTables: [], excludeTables: [], redactColumns: [] },
      'test',
      new URL('http://localhost/api/storage'),
    );
    expect(data).toMatchObject({
      pageSize: 1024,
      tables: [
        { name: 'entries', indexBytes: 0 },
        { name: 'empty', payload: 0, total: 2048, tableBytes: 1024, indexBytes: 1024 },
      ],
    });
    if (!('free' in data)) throw new Error('Expected storage');
    expect(data.free).toBeGreaterThan(0);
    expect(Number(data.tables[0]!.payload)).toBeGreaterThanOrEqual(64000);
    expect(Number(data.tables[0]!.total) + 2048 + data.free + 1024).toBe(data.total);
  } finally {
    db.close();
  }
});

test('row navigation resolves entire constraints and skips hidden or masked relationships', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE parent (a TEXT, b INTEGER, PRIMARY KEY(b,a)) WITHOUT ROWID;
      CREATE TABLE hidden (id INTEGER PRIMARY KEY);
      CREATE TABLE child (id INTEGER PRIMARY KEY, x INTEGER, y TEXT, private INTEGER REFERENCES hidden,
        previous INTEGER REFERENCES CHILD(ID), FOREIGN KEY(x,y) REFERENCES Parent);
    `);
    const rows = (redactColumns: string[]) =>
      query(
        db,
        { includeTables: [], excludeTables: ['hidden'], redactColumns },
        'test',
        new URL('http://localhost/api/rows?table=child'),
      );
    const self = { table: 'child', pairs: [{ source: 'previous', target: 'id' }] };
    expect(rows([])).toMatchObject({
      foreignKeys: expect.arrayContaining([
        expect.objectContaining(self),
        expect.objectContaining({
          table: 'parent',
          pairs: [
            { source: 'x', target: 'b' },
            { source: 'y', target: 'a' },
          ],
        }),
      ]),
    });
    for (const key of ['x', 'y', 'a', 'b']) expect(rows([key])).toMatchObject({ foreignKeys: [self] });
    expect(rows(['previous', 'x'])).toMatchObject({ foreignKeys: [] });
  } finally {
    db.close();
  }
});

test('target filters preserve blob keys, 64-bit integers and integer references to text', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`CREATE TABLE parent (a BLOB, b INTEGER, c TEXT, PRIMARY KEY(a,b,c));
      INSERT INTO parent VALUES (X'00FF',9223372036854775807,'3');`);
    const url = new URL('http://localhost/api/rows?table=parent');
    const read = () => query(db, { includeTables: [], excludeTables: [], redactColumns: [] }, 'test', url);
    url.searchParams.set('filter', JSON.stringify({ a: { $blob: 'AP8=' }, b: '9223372036854775807', c: 3 }));
    expect(read()).toMatchObject({ total: 1 });
    url.searchParams.set('filter', JSON.stringify({ a: { $blob: 'bad-base64!' } }));
    expect(read).toThrow(/base64/);
  } finally {
    db.close();
  }
});
