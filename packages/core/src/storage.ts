import type { DatabaseSync } from 'node:sqlite';

export function measureStorage(db: DatabaseSync, tables: { name: string; type: string }[]) {
  const pages = db
    .prepare(
      `
    SELECT page_count, page_size, freelist_count
    FROM pragma_page_count, pragma_page_size, pragma_freelist_count
  `,
    )
    .get()!;
  const pageSize = Number(pages.page_size);
  const total = Number(pages.page_count) * pageSize;
  const free = Number(pages.freelist_count) * pageSize;
  const visible = new Set(tables.filter((t) => t.type === 'table').map((t) => t.name));

  // Aggregate once per b-tree. sqlite_schema assigns explicit and automatic
  // indexes to their owner, including tables with no rowid.
  const sizes = db
    .prepare(
      `
    SELECT s.tbl_name AS name,
           sum(CASE WHEN s.type = 'table' THEN d.payload ELSE 0 END) AS payload,
           sum(CASE WHEN s.type = 'table' THEN d.pgsize ELSE 0 END) AS tableBytes,
           sum(CASE WHEN s.type = 'index' THEN d.pgsize ELSE 0 END) AS indexBytes,
           sum(d.pgsize) AS total
    FROM dbstat('main') AS d
    JOIN main.sqlite_schema AS s ON s.name = d.name AND s.type IN ('table', 'index')
    WHERE d.aggregate = 1
    GROUP BY s.tbl_name
    ORDER BY total DESC, s.tbl_name COLLATE NOCASE
  `,
    )
    .all()
    .filter((entry) => visible.has(String(entry.name)));
  return { total, free, pageSize, tables: sizes };
}
