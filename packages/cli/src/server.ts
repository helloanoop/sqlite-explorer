import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { statSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { type DatabaseSync } from 'node:sqlite';
import { createExplorerHandler } from '@sqlite-explorer/core';
import { distPath } from '@sqlite-explorer/ui';
import type { CliOptions } from './args.js';

export interface RunningExplorer {
  /** Where to open the explorer in a browser. */
  url: string;
  database: string;
  /** True when other machines can reach the server. */
  exposed: boolean;
  close(): Promise<void>;
}

/** Something that went wrong while starting, with a message fit to print as is. */
export class StartError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StartError';
  }
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/** The host name of a Host header: `localhost:8018` and `[::1]:8018` give `localhost` and `::1`. */
function hostnameOf(hostHeader: string | undefined): string {
  if (!hostHeader) return '';
  const bracketed = /^\[([^\]]+)\]/.exec(hostHeader);
  return (bracketed ? bracketed[1]! : hostHeader.replace(/:\d+$/, '')).toLowerCase();
}

function listen(server: Server, port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE')
        reject(new StartError(`Port ${port} is already in use. Pick another one with --port.`));
      else if (err.code === 'EACCES')
        reject(new StartError(`Not allowed to listen on port ${port}. Pick another one with --port.`));
      else if (err.code === 'EADDRNOTAVAIL' || err.code === 'ENOTFOUND')
        reject(new StartError(`Cannot listen on "${host}": it is not an address of this machine.`));
      else reject(err);
    });
    server.listen(port, host, resolve);
  });
}

async function openFile(file: string) {
  let db: DatabaseSync | undefined;
  try {
    if (!statSync(file).isFile()) throw new Error('Expected a regular file.');
    const { DatabaseSync } = await import('node:sqlite');
    db = new DatabaseSync(file, { readOnly: true });
    db.exec('PRAGMA trusted_schema = OFF; PRAGMA query_only = ON; PRAGMA busy_timeout = 2000');
    db.prepare('SELECT count(*) FROM main.sqlite_schema').get();
    return db;
  } catch (err) {
    db?.close();
    throw new StartError(`Cannot open "${file}": ${err instanceof Error ? err.message : err}`);
  }
}

export async function startExplorer(options: CliOptions): Promise<RunningExplorer> {
  const database = resolve(options.file);
  const db = await openFile(database);
  try {
    const handler = createExplorerHandler({
      db,
      database: basename(database),
      file: database,
      assetsPath: distPath,
      includeTables: options.includeTables,
      excludeTables: options.excludeTables,
      redactColumns: options.redactColumns,
    });
    const localOnly = LOOPBACK_HOSTS.has(options.host);
    const server = createServer((req, res) => {
      // A page on another site can make a browser send requests to a local server under a
      // name of its own (DNS rebinding). Such requests never carry a local Host header.
      if (localOnly && !LOOPBACK_HOSTS.has(hostnameOf(req.headers.host))) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('SQLite Explorer only answers requests addressed to this machine.');
        return;
      }
      handler(req, res);
    });
    await listen(server, options.port, options.host);

    const { port } = server.address() as AddressInfo;
    const shownHost = options.host === '0.0.0.0' || options.host === '::' ? 'localhost' : options.host;
    return {
      url: `http://${shownHost.includes(':') ? `[${shownHost}]` : shownHost}:${port}`,
      database,
      exposed: !localOnly,
      close: async () => {
        await new Promise<void>((resolve) => {
          server.close(() => resolve());
          server.closeAllConnections();
        });
        db.close();
      },
    };
  } catch (err) {
    db.close();
    throw err;
  }
}
