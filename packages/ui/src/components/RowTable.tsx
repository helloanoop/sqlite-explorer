import { rowReferences } from '../lib/references';
import type { RowsPage } from '../lib/api';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { rowDestination } from '../lib/rowNavigation';
import type { SortSpec } from '../lib/queryText';
import { Icon } from './Icon';
import { CellValue } from './Value';

interface RowTableProps {
  page: RowsPage;
  loading: boolean;
  onMove: (page: number, index: number) => void;
  sort: SortSpec;
  openIndex: number;
  onSort: (field: string) => void;
  onOpen: (index: number) => void;
}

export function RowTable({ page, loading, sort, openIndex, onMove, onSort, onOpen }: RowTableProps) {
  const { rows, columns, foreignKeys, skip, limit, total } = page;
  const body = useRef<HTMLTableSectionElement>(null);
  const [cursor, setCursor] = useState(0);
  const pending = useRef<number | null>(null);
  const previousOpen = useRef(openIndex);
  const tabIndex = openIndex >= 0 && openIndex < rows.length ? openIndex : Math.min(cursor, rows.length - 1);

  function focusRow(index: number) {
    const row = body.current?.rows[index];
    if (!row) return;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  useLayoutEffect(() => {
    if (loading) return;
    const previous = previousOpen.current;
    previousOpen.current = openIndex;
    if (pending.current !== null) {
      const index = pending.current - skip;
      pending.current = null;
      // A user may have moved to the filter while the next page loaded.
      if (document.activeElement === document.body || body.current?.contains(document.activeElement)) focusRow(index);
    } else if (previous >= 0 && openIndex < 0 && document.activeElement === document.body) {
      focusRow(previous);
    }
  }, [page, loading, openIndex, skip]);

  useEffect(() => {
    function move(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.isComposing
      )
        return;
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const inRow = target instanceof HTMLTableRowElement && target.parentElement === body.current;
      // Allow immediate navigation after opening a table from the sidebar or a link.
      if (!inRow && target !== document.body && !target.matches('.sidebar-list [aria-current="page"]')) return;
      const index = inRow ? target.sectionRowIndex : openIndex;
      const next = rowDestination(event.key, index, skip, limit, total);
      if (next === null) return;
      event.preventDefault();
      if (loading || pending.current !== null) return;
      const nextPage = Math.floor(next / limit) + 1;
      if (next >= skip && next < skip + rows.length) {
        focusRow(next - skip);
        if (openIndex < 0 || openIndex === next - skip) return;
      } else {
        pending.current = next;
      }
      onMove(nextPage, next % limit);
    }
    window.addEventListener('keydown', move);
    return () => window.removeEventListener('keydown', move);
  }, [openIndex, skip, limit, total, rows.length, loading, onMove]);

  return (
    <table className="data-table rows-table" aria-label="Table rows" aria-busy={loading}>
      <thead>
        <tr>
          {columns.map(({ name: column, redacted }) => {
            const direction = sort[column];
            return (
              <th key={column} aria-sort={direction === 1 ? 'ascending' : direction === -1 ? 'descending' : undefined}>
                <button
                  type="button"
                  className="column-button"
                  disabled={redacted}
                  onClick={() => onSort(column)}
                  title={redacted ? 'Redacted' : `Sort by ${column}`}
                >
                  {column}
                  {direction !== undefined && <Icon name={direction === 1 ? 'arrowUp' : 'arrowDown'} size={12} />}
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody ref={body}>
        {rows.map((row, index) => {
          const links = rowReferences(row, foreignKeys);
          return (
            <tr
              key={index}
              className={index === openIndex ? 'is-selected' : undefined}
              tabIndex={index === tabIndex ? 0 : -1}
              onFocus={(event) => {
                if (event.target === event.currentTarget) setCursor(index);
              }}
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                onOpen(index);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') onOpen(index);
              }}
            >
              {columns.map(({ name: column }) => (
                <td key={column}>
                  <CellValue value={row[column]} references={links.get(column)} />
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
