import type { TableSummary, Meta } from '../lib/api';
import { formatBytes, formatCount, plural } from '../lib/format';
import { buildHash, tableRoute } from '../lib/route';
import type { AsyncState } from '../lib/useAsync';
import { ErrorNotice, Notice } from './Notice';

/** The landing view: every visible table of the database with its size. */
export function Overview({ meta, tables }: { meta: Meta; tables: AsyncState<TableSummary[]> }) {
  const list = tables.data;
  const views = list?.filter((item) => item.type === 'view').length ?? 0;
  const rows = list?.reduce((total, table) => total + (table.count ?? 0), 0) ?? 0;

  return (
    <div className="page">
      <header className="page-header">
        <div className="page-title-row">
          <h1 className="page-title">{meta.database}</h1>
        </div>
        {list && (
          <p className="page-subtitle">
            {plural(list.length - views, 'table')}
            {views > 0 && ` · ${plural(views, 'view')}`} · {plural(rows, 'row')} in regular tables · Read-only
          </p>
        )}
      </header>

      <div className="page-body">
        {tables.error && <ErrorNotice error={tables.error} onRetry={tables.reload} />}
        {!tables.error && !list && <Notice title="Loading tables…" />}
        {list?.length === 0 && (
          <Notice title="No tables to show">
            <p className="notice-detail">This database is empty, or every table is hidden by the explorer settings.</p>
          </Notice>
        )}
        {list && list.length > 0 && (
          <div className="table-scroll">
            <table className="data-table overview-table">
              <thead>
                <tr>
                  <th>Table</th>
                  <th>Type</th>
                  <th className="is-numeric">Rows</th>
                  <th className="is-numeric" title="Record payload">
                    Data
                  </th>
                  <th className="is-numeric" title="Table and index pages">
                    Total size
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((table) => (
                  <tr key={table.name}>
                    <td>
                      <a className="table-link" href={buildHash(tableRoute(table.name))}>
                        {table.name}
                      </a>
                    </td>
                    <td className="is-muted">{table.type}</td>
                    <td className="is-numeric">{table.count === null ? '–' : formatCount(table.count)}</td>
                    <td className="is-numeric">{table.size ? formatBytes(table.size.payload) : '–'}</td>
                    <td className="is-numeric">
                      {table.size ? (
                        <a
                          className="table-link"
                          href={buildHash({ name: 'storage' })}
                          title={`${formatCount(table.size.total)} bytes · Open Storage`}
                        >
                          {formatBytes(table.size.total)}
                        </a>
                      ) : (
                        '–'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
