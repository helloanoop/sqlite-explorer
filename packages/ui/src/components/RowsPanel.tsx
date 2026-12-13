import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { api, type RowsPage, type RowsQuery, type Meta } from '../lib/api';
import { toClipboardJson } from '../lib/json';
import { formatCount } from '../lib/format';
import { parseQueryText, parseSortText, sortTextFor } from '../lib/queryText';
import type { TableRoute, RowsView, Navigate } from '../lib/route';
import { useAsync } from '../lib/useAsync';
import { CopyButton } from './CopyButton';
import { RowDrawer } from './RowDrawer';
import { RowTable } from './RowTable';
import { Icon } from './Icon';
import { ErrorNotice, Notice } from './Notice';
import { JsonTree } from './Value';

const PAGE_SIZES = [10, 25, 50, 100];

interface QueryBarProps {
  filter: string;
  sort: string;
  error: string | null;
  onRun: (filter: string, sort: string) => void;
}

/** Filter, sort and their buttons, drawn as one continuous control. */
function QueryBar({ filter, sort, error, onRun }: QueryBarProps) {
  const [filterDraft, setFilterDraft] = useState(filter);
  const [sortDraft, setSortDraft] = useState(sort);
  // Follow the address when it changes underneath: back button, a column header click.
  useEffect(() => setFilterDraft(filter), [filter]);
  useEffect(() => setSortDraft(sort), [sort]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onRun(filterDraft.trim(), sortDraft.trim());
  };

  return (
    <form className="query-form" onSubmit={submit}>
      <div className="query-fields">
        <label className="field field-filter">
          <span className="field-label">Filter</span>
          <input
            value={filterDraft}
            onChange={(event) => setFilterDraft(event.target.value)}
            placeholder='{ status: "active" }'
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
          />
        </label>
        <label className="field field-sort">
          <span className="field-label">Sort</span>
          <input
            value={sortDraft}
            onChange={(event) => setSortDraft(event.target.value)}
            placeholder="{ createdAt: -1 }"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
          />
        </label>
        <button type="submit" className="button button-primary">
          Find
        </button>
        {(filter || sort || filterDraft || sortDraft) && (
          <button
            type="button"
            className="button"
            onClick={() => {
              setFilterDraft('');
              setSortDraft('');
              onRun('', '');
            }}
          >
            Reset
          </button>
        )}
      </div>
      {error && (
        <p className="query-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

interface ViewToggleProps {
  view: RowsView;
  onChange: (view: RowsView) => void;
}

/** Icons only, to leave the row to the query; the names are in the tooltips. */
function ViewToggle({ view, onChange }: ViewToggleProps) {
  const options = [
    { view: 'table', icon: 'table', label: 'Table' },
    { view: 'json', icon: 'braces', label: 'JSON' },
  ] as const;
  return (
    <div className="segmented" role="group" aria-label="View">
      {options.map((option) => (
        <button
          key={option.view}
          type="button"
          className={view === option.view ? 'is-active' : undefined}
          aria-pressed={view === option.view}
          aria-label={option.label}
          title={option.label}
          onClick={() => onChange(option.view)}
        >
          <Icon name={option.icon} />
        </button>
      ))}
    </div>
  );
}

interface PageSizeSelectProps {
  value: number;
  sizes: number[];
  onChange: (size: number) => void;
}

function PageSizeSelect({ value, sizes, onChange }: PageSizeSelectProps) {
  return (
    <span className="select">
      <select value={value} onChange={(event) => onChange(Number(event.target.value))} aria-label="Rows per page">
        {sizes.map((size) => (
          <option key={size} value={size}>
            {size} / page
          </option>
        ))}
      </select>
      <Icon name="chevronDown" size={12} />
    </span>
  );
}

interface PagerProps {
  /** What sits between the arrows. */
  label: ReactNode;
  hasPrevious: boolean;
  hasNext: boolean;
  onStep: (delta: 1 | -1) => void;
}

function Pager({ label, hasPrevious, hasNext, onStep }: PagerProps) {
  return (
    <div className="pager">
      <button
        type="button"
        className="icon-button"
        disabled={!hasPrevious}
        onClick={() => onStep(-1)}
        aria-label="Previous page"
        title="Previous page"
      >
        <Icon name="chevronLeft" />
      </button>
      <span className="pager-label" aria-live="polite">
        {label}
      </span>
      <button
        type="button"
        className="icon-button"
        disabled={!hasNext}
        onClick={() => onStep(1)}
        aria-label="Next page"
        title="Next page"
      >
        <Icon name="chevronRight" />
      </button>
    </div>
  );
}

function rangeText(page: RowsPage): string {
  const { rows, total, skip } = page;
  if (rows.length === 0) return `0 of ${formatCount(total)}`;
  return `${formatCount(skip + 1)}–${formatCount(skip + rows.length)} of ${formatCount(total)}`;
}

interface RowsPanelProps {
  route: TableRoute;
  navigate: Navigate;
  meta: Meta;
}

export function RowsPanel({ route, navigate, meta }: RowsPanelProps) {
  const filter = useMemo(() => parseQueryText(route.filter), [route.filter]);
  const sort = useMemo(() => parseSortText(route.sort), [route.sort]);
  const pageSize = Math.min(route.size ?? meta.limits.defaultPageSize, meta.limits.maxPageSize);
  const queryError = !filter.ok ? `Filter: ${filter.error}` : !sort.ok ? `Sort: ${sort.error}` : null;

  const request: RowsQuery | null =
    filter.ok && sort.ok
      ? {
          filter: Object.keys(filter.value).length > 0 ? JSON.stringify(filter.value) : undefined,
          sort: Object.keys(sort.value).length > 0 ? JSON.stringify(sort.value) : undefined,
          skip: (route.page - 1) * pageSize,
          limit: pageSize,
        }
      : null;
  const page = useAsync(
    async (signal) => (request ? api.rows(route.table, request, signal) : undefined),
    JSON.stringify([route.table, request]),
  );

  const rows = page.data?.rows ?? [];
  const openIndex = Number(route.row) - 1;
  const selected = page.data?.skip === request?.skip ? rows[openIndex] : undefined;
  const openRow = (index: number) => navigate({ ...route, row: String(index + 1) });
  const closeDrawer = useCallback(() => navigate({ ...route, row: null }), [route, navigate]);

  const run = (nextFilter: string, nextSort: string) => {
    if (nextFilter === route.filter && nextSort === route.sort && route.page === 1) {
      page.reload();
    } else {
      navigate({ ...route, filter: nextFilter, sort: nextSort, page: 1, row: null });
    }
  };

  /** Column headers cycle ascending, descending, unsorted. */
  const sortBy = (field: string) => {
    const current = sort.ok && Object.keys(sort.value).length === 1 ? sort.value[field] : undefined;
    const nextSort = current === undefined ? sortTextFor(field, 1) : current === 1 ? sortTextFor(field, -1) : '';
    navigate({ ...route, sort: nextSort, page: 1, row: null });
  };

  const hasNext = !!page.data && page.data.skip + rows.length < page.data.total;
  const sizes = [...new Set([...PAGE_SIZES.filter((size) => size <= meta.limits.maxPageSize), pageSize])].sort(
    (a, b) => a - b,
  );

  return (
    <div className="rows">
      {/* One row: the query, then the view, the page size and the pager. */}
      <div className="rows-bar">
        <QueryBar filter={route.filter} sort={route.sort} error={queryError} onRun={run} />
        <ViewToggle view={route.view} onChange={(view) => navigate({ ...route, view })} />
        <PageSizeSelect
          value={pageSize}
          sizes={sizes}
          onChange={(size) => navigate({ ...route, size, page: 1, row: null })}
        />
        <Pager
          // The range doubles as the page indicator: "26–50 of 600".
          label={page.data ? rangeText(page.data) : '\u00a0'}
          hasPrevious={route.page > 1}
          hasNext={hasNext}
          onStep={(delta) => navigate({ ...route, page: route.page + delta, row: null })}
        />
      </div>

      <div className="results-area">
        <div className={`results${page.loading && page.data ? ' is-stale' : ''}`}>
          {queryError ? (
            <Notice title="Fix the query to see rows" />
          ) : page.error ? (
            <ErrorNotice error={page.error} onRetry={page.reload} />
          ) : !page.data ? (
            <Notice title="Loading rows…" />
          ) : rows.length === 0 ? (
            <EmptyResult route={route} navigate={navigate} />
          ) : route.view === 'table' ? (
            <RowTable
              page={page.data}
              loading={page.loading || page.data.skip !== request?.skip}
              onMove={(page, index) =>
                navigate(
                  { ...route, page, row: route.row === null ? null : String(index + 1) },
                  { replace: route.row !== null },
                )
              }
              sort={sort.ok ? sort.value : {}}
              openIndex={openIndex}
              onSort={sortBy}
              onOpen={openRow}
            />
          ) : (
            <div className="row-cards">
              {rows.map((row, index) => (
                <article key={index} className="row-card">
                  <header className="row-card-header">
                    <span className="row-card-id">#{formatCount((page.data?.skip ?? 0) + index + 1)}</span>
                    <CopyButton label="Copy JSON" text={() => toClipboardJson(row)} />
                    <button type="button" className="button button-quiet" onClick={() => openRow(index)}>
                      Open
                    </button>
                  </header>
                  <JsonTree value={row} expandDepth={0} foreignKeys={page.data?.foreignKeys} />
                </article>
              ))}
            </div>
          )}
        </div>

        {selected && page.data && (
          <RowDrawer key={route.row} row={selected} foreignKeys={page.data.foreignKeys} onClose={closeDrawer} />
        )}
      </div>
    </div>
  );
}

function EmptyResult({ route, navigate }: { route: TableRoute; navigate: Navigate }) {
  if (route.page > 1) {
    return (
      <Notice title="Nothing on this page">
        <button type="button" className="button" onClick={() => navigate({ ...route, page: 1 })}>
          Back to the first page
        </button>
      </Notice>
    );
  }
  if (route.filter.trim()) {
    return (
      <Notice title={route.row ? 'No matching row found' : 'No rows match this filter'}>
        <button type="button" className="button" onClick={() => navigate({ ...route, filter: '', page: 1, row: null })}>
          Clear the filter
        </button>
      </Notice>
    );
  }
  return <Notice title="This table is empty" />;
}
