import type { TableSummary, Meta } from '../lib/api';
import { formatBytes, formatCount, plural } from '../lib/format';
import { buildHash, type TableRoute, type Navigate } from '../lib/route';
import { RowsPanel } from './RowsPanel';
import { SchemaPanel } from './SchemaPanel';
import { Notice } from './Notice';

interface TableViewProps {
  route: TableRoute;
  navigate: Navigate;
  meta: Meta;
  /** Undefined while the table list is loading. */
  tables: TableSummary[] | undefined;
}

export function TableView({ route, navigate, meta, tables }: TableViewProps) {
  const summary = tables?.find((table) => table.name === route.table);
  const missing = tables !== undefined && summary === undefined;

  return (
    <div className="page">
      <header className={`page-header${missing ? '' : ' has-tabs'}`}>
        <div className="page-title-row">
          <h1 className="page-title">{route.table}</h1>
          {summary && summary.type !== 'table' && <span className="badge">{summary.type}</span>}
          {summary && summary.count !== null && <span className="page-count">{plural(summary.count, 'row')}</span>}
          {summary?.size && (
            <a
              className="page-count table-size"
              href={buildHash({ name: 'storage' })}
              title={`${formatCount(summary.size.total)} bytes allocated, including ${formatBytes(summary.size.indexBytes)} of indexes. Open Storage`}
            >
              {formatBytes(summary.size.payload)} data · {formatBytes(summary.size.total)} total
            </a>
          )}
        </div>
        {!missing && (
          <nav className="tabs" aria-label="Table sections">
            <a
              className={`tab${route.tab === 'rows' ? ' is-active' : ''}`}
              href={buildHash({ ...route, tab: 'rows' })}
              aria-current={route.tab === 'rows' ? 'page' : undefined}
            >
              Rows
            </a>
            <a
              className={`tab${route.tab === 'schema' ? ' is-active' : ''}`}
              href={buildHash({ ...route, tab: 'schema', row: null })}
              aria-current={route.tab === 'schema' ? 'page' : undefined}
            >
              Schema
            </a>
          </nav>
        )}
      </header>

      {missing ? (
        <div className="page-body">
          <Notice title={`No table named "${route.table}"`}>
            <p className="notice-detail">It does not exist in this database, or the explorer is set up to hide it.</p>
            <a className="button" href={buildHash({ name: 'home' })}>
              All tables
            </a>
          </Notice>
        </div>
      ) : route.tab === 'schema' ? (
        <SchemaPanel table={route.table} selected={route.column} />
      ) : (
        <RowsPanel route={route} navigate={navigate} meta={meta} />
      )}
    </div>
  );
}
