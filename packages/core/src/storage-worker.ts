import { DatabaseSync } from 'node:sqlite';
import { parentPort, workerData } from 'node:worker_threads';
import { query } from './database.js';

const { file, options } = workerData;
const db = new DatabaseSync(file, { readOnly: true });
try {
  // Hold a single snapshot for the catalog, page counts and dbstat traversal.
  db.exec('PRAGMA trusted_schema = OFF; PRAGMA query_only = ON; PRAGMA busy_timeout = 2000; BEGIN');
  parentPort!.postMessage(query(db, options, '', new URL('http://localhost/api/storage')));
} finally {
  db.close();
}
