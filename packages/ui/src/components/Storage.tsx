import { useState } from 'react';
import type { StorageReport, TableSize } from '../lib/api';
import { formatBytes, formatCount, plural } from '../lib/format';
import { buildHash, tableRoute } from '../lib/route';
import type { AsyncState } from '../lib/useAsync';
import { ErrorNotice, Notice } from './Notice';
import { Icon } from './Icon';
import './storage.css';

const columns: { key: keyof TableSize; label: string }[] = [
  { key: 'name', label: 'Table' },
  { key: 'payload', label: 'Data' },
  { key: 'tableBytes', label: 'Table pages' },
  { key: 'indexBytes', label: 'Indexes' },
  { key: 'total', label: 'Total size' },
];

function breakdown(data: StorageReport) {
  const sum = (key: 'tableBytes' | 'indexBytes' | 'payload') => data.tables.reduce((n, t) => n + t[key], 0);
  const payload = sum('payload');
  const allocated = sum('tableBytes');
  const indexes = sum('indexBytes');
  return [
    { name: 'Row data', bytes: payload, color: 'var(--accent-fill)' },
    { name: 'Table overhead', bytes: allocated - payload, color: 'var(--storage-overhead)' },
    { name: 'Indexes', bytes: indexes, color: 'var(--c-string)' },
    { name: 'Other', bytes: data.total - data.free - allocated - indexes, color: 'var(--muted)' },
    { name: 'Free pages', bytes: data.free, color: 'var(--border)' },
  ];
}

interface StorageProps {
  database: string;
  storage: AsyncState<StorageReport>;
  onRefresh: () => void;
}

export function Storage({ database, storage, onRefresh }: StorageProps) {
  const [bytes, setBytes] = useState(false);
  const [sort, setSort] = useState<{ key: keyof TableSize; asc: boolean }>({ key: 'total', asc: false });
  const { data, error, loading } = storage;
  const size = (n: number) => (bytes ? formatCount(n) + ' B' : formatBytes(n));
  const percent = (n: number) => (data?.total ? (100 * n) / data.total : 0);
  const parts = data ? breakdown(data) : [];
  const rows = data?.tables.slice().sort((a, b) => {
    const diff = sort.key === 'name' ? a.name.localeCompare(b.name) : a[sort.key] - b[sort.key];
    return sort.asc ? diff : -diff;
  });

  return (
    <div className="page storage">
      <header className="page-header storage-header">
        <div>
          <h1 className="page-title">Storage</h1>
          <p className="page-subtitle">
            {database}
            {data && (
              <>
                {' '}
                · {plural(data.total / data.pageSize, 'page')} · {formatBytes(data.pageSize)} per page
              </>
            )}
          </p>
        </div>
        <div className="storage-controls">
          <button type="button" className="button" aria-pressed={bytes} onClick={() => setBytes(!bytes)}>
            {bytes ? 'Auto units' : 'Show bytes'}
          </button>
          <button
            type="button"
            className="icon-button"
            disabled={loading}
            onClick={onRefresh}
            title="Refresh storage"
            aria-label="Refresh storage"
          >
            <Icon name="refresh" />
          </button>
        </div>
      </header>
      <div className="page-body">
        {loading && (
          <p className="page-subtitle" role="status">
            Measuring storage…
          </p>
        )}
        {error && !loading && <ErrorNotice error={error} onRetry={onRefresh} />}
        {data && rows && (
          <>
            <div className="storage-total">
              <strong title={formatCount(data.total) + ' bytes'}>{size(data.total)}</strong> Database size
            </div>
            <div className="storage-bar" aria-hidden="true">
              {parts.map((part) => (
                <span
                  key={part.name}
                  style={{ width: percent(part.bytes) + '%', background: part.color }}
                  title={part.name + ' · ' + formatCount(part.bytes) + ' bytes'}
                />
              ))}
            </div>
            <dl className="storage-legend">
              {parts.map((part) => (
                <div key={part.name}>
                  <dt>
                    <i style={{ background: part.color }} />
                    {part.name}
                  </dt>
                  <dd title={formatCount(part.bytes) + ' bytes'}>{size(part.bytes)}</dd>
                </div>
              ))}
            </dl>
            <h2 className="section-title">Storage by table</h2>
            {!rows.length ? (
              <Notice title="No visible regular tables" />
            ) : (
              <div className="table-scroll">
                <table className="data-table storage-table">
                  <thead>
                    <tr>
                      {columns.map(({ key, label }) => (
                        <th
                          key={key}
                          className={key === 'name' ? '' : 'is-numeric'}
                          aria-sort={sort.key === key ? (sort.asc ? 'ascending' : 'descending') : undefined}
                        >
                          <button onClick={() => setSort({ key, asc: sort.key === key ? !sort.asc : key === 'name' })}>
                            {label} {sort.key === key && <Icon name={sort.asc ? 'arrowUp' : 'arrowDown'} size={12} />}
                          </button>
                        </th>
                      ))}
                      <th>Share of database</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((t) => (
                      <tr key={t.name}>
                        <td>
                          <a className="table-link" href={buildHash(tableRoute(t.name))}>
                            {t.name}
                          </a>
                        </td>
                        {[t.payload, t.tableBytes, t.indexBytes, t.total].map((value, i) => (
                          <td key={i} className="is-numeric" title={formatCount(value) + ' bytes'}>
                            {size(value)}
                          </td>
                        ))}
                        <td>
                          <div className="storage-share">
                            <div className="storage-bar" aria-hidden="true">
                              <span style={{ width: percent(t.payload) + '%', background: parts[0]!.color }} />
                              <span
                                style={{ width: percent(t.tableBytes - t.payload) + '%', background: parts[1]!.color }}
                              />
                              <span style={{ width: percent(t.indexBytes) + '%', background: parts[2]!.color }} />
                            </div>
                            {percent(t.total) < 0.1 && t.total > 0 ? '<0.1' : percent(t.total).toFixed(1)}%
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="storage-note">
              <p>
                Table pages include row data, internal structures and unused space. Total size includes table pages and
                indexes.
              </p>
              <p>
                Other includes SQLite metadata and storage outside visible regular tables. Free pages can be reused. The
                database size excludes separate journal and WAL files.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
