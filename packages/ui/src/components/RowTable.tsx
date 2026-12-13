import { rowReferences } from '../lib/references';
import type { RowsPage } from '../lib/api';
import type { JsonObject } from '../lib/json';
import type { SortSpec } from '../lib/queryText';
import { Icon } from './Icon';
import { CellValue } from './Value';

interface RowTableProps {
  rows: JsonObject[];
  sort: SortSpec;
  columns: RowsPage['columns'];
  foreignKeys: RowsPage['foreignKeys'];
  openIndex: number;
  onSort: (field: string) => void;
  onOpen: (index: number) => void;
}

export function RowTable({ rows, sort, columns, foreignKeys, openIndex, onSort, onOpen }: RowTableProps) {
  return (
    <table className="data-table rows-table">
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
      <tbody>
        {rows.map((row, index) => {
          const links = rowReferences(row, foreignKeys);
          return (
            <tr
              key={index}
              className={index === openIndex ? 'is-selected' : undefined}
              tabIndex={0}
              onClick={() => onOpen(index)}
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
