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
}

export function createExplorerHandler(options: HandlerOptions): RequestListener {
  const { db, database, assetsPath } = options;
  return (req, res) => {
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
        const data = query(db, options, database, url);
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
