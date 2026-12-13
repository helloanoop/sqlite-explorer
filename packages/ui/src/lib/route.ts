import { useCallback, useMemo, useSyncExternalStore } from 'react';

export type RowsView = 'table' | 'json';
export type TableTab = 'rows' | 'schema';

export interface TableRoute {
  name: 'table';
  table: string;
  tab: TableTab;
  column: string | null;
  /** Filter and sort exactly as typed, so a reload restores the query boxes. */
  filter: string;
  sort: string;
  /** 1-based. */
  page: number;
  /** Null means the server default. */
  size: number | null;
  view: RowsView;
  /** One-based position of the open row on this page. */
  row: string | null;
}

export type Route = { name: 'home' } | { name: 'diagram' } | { name: 'storage' } | TableRoute;

export const tableRoute = (table: string, overrides: Partial<TableRoute> = {}): TableRoute => ({
  name: 'table',
  table,
  tab: 'rows',
  column: null,
  filter: '',
  sort: '',
  page: 1,
  size: null,
  view: 'table',
  row: null,
  ...overrides,
});

const positiveInteger = (text: string | null): number | null => {
  const value = Number(text);
  return text !== null && Number.isSafeInteger(value) && value >= 1 ? value : null;
};

/**
 * The whole view state lives in the URL hash, so any view can be shared as a
 * link: `#/t/users?filter={status:"active"}&page=2`. A hash route needs no
 * cooperation from the server, whatever path the explorer is mounted on.
 */
export function parseHash(hash: string): Route {
  const [path = '', search = ''] = hash.replace(/^#/, '').split(/\?(.*)/s);
  const segments = path.split('/').filter(Boolean);
  if (segments[0] === 'storage') return { name: 'storage' };
  if (segments[0] === 'diagram') return { name: 'diagram' };
  if (segments[0] !== 't' || segments[1] === undefined) return { name: 'home' };

  let table: string;
  try {
    table = decodeURIComponent(segments[1]);
  } catch {
    return { name: 'home' };
  }
  const params = new URLSearchParams(search);
  return tableRoute(table, {
    tab: params.get('tab') === 'schema' ? 'schema' : 'rows',
    column: params.get('tab') === 'schema' ? params.get('column') : null,
    filter: params.get('filter') ?? '',
    sort: params.get('sort') ?? '',
    page: positiveInteger(params.get('page')) ?? 1,
    size: positiveInteger(params.get('size')),
    view: params.get('view') === 'json' ? 'json' : 'table',
    row: params.get('row'),
  });
}

export function buildHash(route: Route): string {
  if (route.name === 'storage') return '#/storage';
  if (route.name === 'diagram') return '#/diagram';
  if (route.name === 'home') return '#/';
  const params = new URLSearchParams();
  if (route.tab !== 'rows') params.set('tab', route.tab);
  if (route.tab === 'schema' && route.column !== null) params.set('column', route.column);
  if (route.filter.trim()) params.set('filter', route.filter);
  if (route.sort.trim()) params.set('sort', route.sort);
  if (route.page > 1) params.set('page', String(route.page));
  if (route.size !== null) params.set('size', String(route.size));
  if (route.view !== 'table') params.set('view', route.view);
  if (route.row !== null) params.set('row', route.row);
  const search = params.toString();
  return `#/t/${encodeURIComponent(route.table)}${search ? `?${search}` : ''}`;
}

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};

export type Navigate = (route: Route, options?: { replace?: boolean }) => void;

export function useRoute(): [Route, Navigate] {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  const route = useMemo(() => parseHash(hash), [hash]);
  const navigate = useCallback<Navigate>((next, options) => {
    const target = buildHash(next);
    if (options?.replace) {
      window.location.replace(`${window.location.pathname}${window.location.search}${target}`);
    } else {
      window.location.hash = target;
    }
  }, []);
  return [route, navigate];
}
