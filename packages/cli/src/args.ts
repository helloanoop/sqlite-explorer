import type { ExplorerOptions } from '@sqlite-explorer/core';
import { parseArgs } from 'node:util';

export const DEFAULT_PORT = 8018;
export const DEFAULT_HOST = '127.0.0.1';

export interface CliOptions extends ExplorerOptions {
  file: string;
  host: string;
  /** 0 lets the operating system pick a free port. */
  port: number;
}

export type Command = { kind: 'run'; options: CliOptions } | { kind: 'help' } | { kind: 'version' };

/** A mistake in how the command was called, reported without a stack trace. */
export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UsageError';
  }
}

export const USAGE = `Browse an existing SQLite file in your browser, read-only.

Usage
  npx @sqlite-explorer/cli --path <file> [options]

  The file path may also come from SQLITE_FILE.

Options
      --path <file>       Existing SQLite database file
  -p, --port <number>     Port to serve on (default: ${DEFAULT_PORT})
  -H, --host <address>    Address to listen on (default: ${DEFAULT_HOST}, this machine only)
      --redact <fields>   Column names to mask across all tables, comma-separated
      --exclude <names>   Tables to hide, comma-separated
      --include <names>   Show only these tables, comma-separated
  -h, --help              Show this help
  -v, --version           Show the version

Examples
  npx @sqlite-explorer/cli --path shop.db
  npx @sqlite-explorer/cli --path "./data/my shop.sqlite" --port 9000 --redact passwordHash,ssn --exclude sessions
`;

/** `--redact a,b --redact c` and `--redact a,b,c` both mean three fields. */
const list = (values: string[] | undefined): string[] =>
  (values ?? [])
    .flatMap((value) => value.split(','))
    .map((value) => value.trim())
    .filter(Boolean);

function parsePort(text: string | undefined): number {
  if (text === undefined) return DEFAULT_PORT;
  const port = Number(text);
  if (!/^\d+$/.test(text) || port > 65535)
    throw new UsageError(`--port must be a number from 0 to 65535, not "${text}".`);
  return port;
}

export function parseCommand(argv: string[], env: Record<string, string | undefined> = process.env): Command {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        path: { type: 'string', multiple: true },
        port: { type: 'string', short: 'p' },
        host: { type: 'string', short: 'H' },
        redact: { type: 'string', multiple: true },
        exclude: { type: 'string', multiple: true },
        include: { type: 'string', multiple: true },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (err) {
    throw new UsageError(err instanceof Error ? err.message : String(err));
  }
  const { values, positionals } = parsed;

  if (values.help) return { kind: 'help' };
  if (values.version) return { kind: 'version' };

  const paths = [...(values.path ?? []), ...positionals];
  if (paths.length > 1) throw new UsageError('Expected one SQLite file. Quote paths containing spaces.');
  const file = paths[0] ?? env.SQLITE_FILE;
  if (!file) throw new UsageError('Pass --path <file> or set SQLITE_FILE.');
  if (values.include && !list(values.include).length) throw new UsageError('--include requires a table name.');

  return {
    kind: 'run',
    options: {
      file,
      host: values.host?.trim() || DEFAULT_HOST,
      port: parsePort(values.port),
      redactColumns: list(values.redact),
      includeTables: list(values.include),
      excludeTables: list(values.exclude),
    },
  };
}
