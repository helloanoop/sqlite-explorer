import { useLayoutEffect, useRef } from 'react';
import { api } from '../lib/api';
import { useAsync } from '../lib/useAsync';
import { ErrorNotice, Notice } from './Notice';

export function SchemaPanel({ table, selected }: { table: string; selected: string | null }) {
  const info = useAsync((signal) => api.info(table, signal), table);
  const match = useRef<HTMLTableRowElement>(null);
  useLayoutEffect(() => {
    match.current?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, [selected, info.data]);
  if (info.error) return <ErrorNotice error={info.error} onRetry={info.reload} />;
  if (!info.data) return <Notice title="Loading schema…" />;
  const { columns, indexes } = info.data;
  return (
    <div className="page-body">
      <h2 className="section-title">Columns</h2>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Declared type</th>
              <th>Not null</th>
              <th>Primary key order</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((column) => (
              <tr
                key={column.name}
                ref={selected === column.name ? match : undefined}
                className={selected === column.name ? 'schema-match' : undefined}
              >
                <td>
                  {column.name} {column.redacted && <span className="badge">redacted</span>}
                </td>
                <td>{column.type || '–'}</td>
                <td>{column.required ? 'Yes' : 'No'}</td>
                <td>{column.pk || '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="section-title">Indexes</h2>
      {indexes.length === 0 ? (
        <p>No indexes.</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Columns</th>
                <th>Unique</th>
                <th>Partial</th>
              </tr>
            </thead>
            <tbody>
              {indexes.map((index) => (
                <tr key={index.name}>
                  <td>{index.name}</td>
                  <td>{index.columns.join(', ')}</td>
                  <td>{index.isUnique ? 'Yes' : 'No'}</td>
                  <td>{index.partial ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
