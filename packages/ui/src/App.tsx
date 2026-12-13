import { Diagram } from './components/Diagram';
import { useEffect } from 'react';
import { TableView } from './components/TableView';
import { ErrorNotice, Notice } from './components/Notice';
import { Overview } from './components/Overview';
import { Sidebar } from './components/Sidebar';
import { api } from './lib/api';
import { useRoute } from './lib/route';
import { useAsync } from './lib/useAsync';

export function App() {
  const [route, navigate] = useRoute();
  const meta = useAsync((signal) => api.meta(signal), 'meta');
  const tables = useAsync(async (signal) => (await api.tables(signal)).tables, 'tables');

  const pageName = route.name === 'table' ? route.table : meta.data?.database;
  useEffect(() => {
    document.title = pageName ? `${pageName} · SQLite Explorer` : 'SQLite Explorer';
  }, [pageName]);

  if (meta.error) {
    return (
      <div className="app-message">
        <ErrorNotice error={meta.error} onRetry={meta.reload} />
      </div>
    );
  }
  if (!meta.data) {
    return (
      <div className="app-message">
        <Notice title="Connecting…" />
      </div>
    );
  }

  return (
    <div className="app">
      <Sidebar meta={meta.data} tables={tables} route={route} />
      <main className="main">
        {route.name === 'diagram' ? (
          <Diagram database={meta.data.database} onRefresh={tables.reload} />
        ) : route.name === 'home' ? (
          <Overview meta={meta.data} tables={tables} />
        ) : (
          // Keyed by table so that nothing of one table lingers while the next one loads.
          <TableView key={route.table} route={route} navigate={navigate} meta={meta.data} tables={tables.data} />
        )}
      </main>
    </div>
  );
}
