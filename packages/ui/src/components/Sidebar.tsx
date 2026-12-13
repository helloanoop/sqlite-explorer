import { GlobalSearch } from './GlobalSearch';
import feather from '../assets/feather.svg';
import type { TableSummary, Meta } from '../lib/api';
import { formatCompact, formatCount } from '../lib/format';
import { buildHash, tableRoute, type Route } from '../lib/route';
import type { AsyncState } from '../lib/useAsync';
import { Icon } from './Icon';
import { SettingsMenu } from './SettingsMenu';

interface SidebarProps {
  meta: Meta;
  tables: AsyncState<TableSummary[]>;
  route: Route;
}

export function Sidebar({ meta, tables, route }: SidebarProps) {
  const current = route.name === 'table' ? route.table : null;

  return (
    <aside className="sidebar">
      <div className="sidebar-top">
        <a className="brand" href={buildHash({ name: 'home' })}>
          <img className="brand-mark" src={feather} alt="" />
          SQLite Explorer
        </a>
      </div>

      <a className="sidebar-database" href={buildHash({ name: 'home' })} title={`Database ${meta.database}`}>
        <Icon name="database" />
        <span className="sidebar-database-name">{meta.database}</span>
      </a>

      <GlobalSearch />
      <a
        className={`sidebar-item diagram-link${route.name === 'diagram' ? ' is-active' : ''}`}
        href={buildHash({ name: 'diagram' })}
        aria-current={route.name === 'diagram' ? 'page' : undefined}
      >
        <Icon name="diagram" /> Schema diagram
      </a>

      <a
        className={`sidebar-item diagram-link${route.name === 'storage' ? ' is-active' : ''}`}
        href={buildHash({ name: 'storage' })}
        aria-current={route.name === 'storage' ? 'page' : undefined}
      >
        <Icon name="storage" /> Storage
      </a>

      <div className="sidebar-tables">
        <h2 id="tables-heading">Tables</h2>
        <button
          type="button"
          className="icon-button"
          onClick={tables.reload}
          title="Reload tables"
          aria-label="Reload tables"
        >
          <Icon name="refresh" />
        </button>
      </div>

      <nav className="sidebar-list" aria-labelledby="tables-heading">
        {tables.error && <p className="sidebar-empty">Could not load tables: {tables.error.message}</p>}
        {!tables.error && !tables.data && <p className="sidebar-empty">Loading…</p>}
        {tables.data?.length === 0 && <p className="sidebar-empty">No tables.</p>}
        {tables.data?.map((table) => (
          <a
            key={table.name}
            className={`sidebar-item${table.name === current ? ' is-active' : ''}`}
            href={buildHash(tableRoute(table.name))}
            aria-current={table.name === current ? 'page' : undefined}
            title={table.name}
          >
            <span className="sidebar-item-name">{table.name}</span>
            {table.type !== 'table' && <span className="badge">{table.type}</span>}
            {table.count !== null && (
              <span className="sidebar-item-count" title={`${formatCount(table.count)} rows`}>
                {formatCompact(table.count)}
              </span>
            )}
          </a>
        ))}
      </nav>

      <SettingsMenu />
    </aside>
  );
}
