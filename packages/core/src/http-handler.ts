import { Worker } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import type { RequestListener } from 'node:http';
import { extname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { query, QueryError, type ExplorerOptions } from './database.js';

const mime = new Map([
  ['.js', 'text/javascript'],
  ['.css', 'text/css'],
  ['.woff2', 'font/woff2'],
  ['.svg', 'image/svg+xml'],
  ['.html', 'text/html; charset=utf-8'],
]);

interface HandlerOptions extends ExplorerOptions {
  db: DatabaseSync;
  database: string;
  assetsPath: string;
  /** File-backed explorers can scan pages on a separate read-only connection. */
  file?: string;
}

export function createExplorerHandler(options: HandlerOptions): RequestListener {
  const { db, database, assetsPath } = options;
  // Share a scan between concurrent requests. Never block row browsing on dbstat.
  let scan: Promise<unknown> | undefined;
  function storage() {
    if (scan) return scan;
    const { file, includeTables, excludeTables, redactColumns } = options;
    scan = new Promise((resolve, reject) => {
      const worker = new Worker(new URL('./storage-worker.js', import.meta.url), {
        workerData: { file, options: { includeTables, excludeTables, redactColumns } },
      });
      worker.once('message', resolve);
      worker.once('error', reject);
      worker.once('exit', () => reject(new Error('Storage scan ended without a result.')));
    }).finally(() => {
      scan = undefined;
    });
    return scan;
  }
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
    );
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' }).end();
      return;
    }
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        const data =
          url.pathname === '/api/storage' && options.file ? await storage() : query(db, options, database, url);
        if (res.destroyed) return;
        const body = JSON.stringify(data);
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(body);
        return;
      }
      const path = url.pathname === '/' ? '/index.html' : url.pathname;
      const type = mime.get(extname(path));
      if (type && (path === '/index.html' || /^\/assets\/[a-zA-Z0-9_.-]+$/.test(path))) {
        try {
          const body = readFileSync(join(assetsPath, path));
          res.writeHead(200, { 'Content-Type': type }).end(body);
          return;
        } catch {
          /* missing asset */
        }
      }
      res.writeHead(404).end();
    } catch (err) {
      const known = err instanceof QueryError;
      if (!known) console.error(err);
      res
        .writeHead(known ? err.status : 500, { 'Content-Type': 'application/json' })
        .end(JSON.stringify({ error: { message: known ? err.message : 'Could not read the database.' } }));
    }
  };
}
